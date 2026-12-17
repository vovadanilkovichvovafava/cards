# Пуш-уведомления в браузер покупателя (Web Push).
# Покупатель после заказа нажимает «Включить уведомления» — подписка его браузера хранится в базе вместе с номером заказа.
# Влад из бота отправляет: «не можем вас найти — напишите нам», «заказ отправлен» или свой текст.
# Ключи VAPID создаются один раз и хранятся в базе (admin_meta), настраивать на хостинге ничего не нужно.
import base64
import hashlib
import hmac
import json
import secrets
import sys

TTL = 3 * 24 * 3600  # сколько сервис доставки держит уведомление, если телефон выключен


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


_ready = False


def ensure(store):
    global _ready
    if _ready:
        return
    store.run("CREATE TABLE IF NOT EXISTS admin_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
    store.run("""CREATE TABLE IF NOT EXISTS push_subs (
        id SERIAL PRIMARY KEY, order_id INT NOT NULL, endpoint TEXT NOT NULL UNIQUE, sub TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
    # Покупатель нажал «Следить за заказом в Telegram» — его чат с ботом привязан к заказу
    store.run("""CREATE TABLE IF NOT EXISTS tg_order_links (
        order_id INT NOT NULL, chat_id BIGINT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (order_id, chat_id))""")
    # Шаблоны уведомлений — Влад правит их в боте («🔔 Шаблоны уведомлений»). key — у двух первых, встроенных
    store.run("""CREATE TABLE IF NOT EXISTS push_templates (
        id SERIAL PRIMARY KEY, key TEXT, label TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL)""")
    if not store.run("SELECT 1 FROM admin_meta WHERE k = 'push_tpl_v1'"):
        for key, label, title, body in DEFAULTS:
            store.run("INSERT INTO push_templates (key, label, title, body) VALUES (:k, :l, :t, :b)", k=key, l=label, t=title, b=body)
        store.run("INSERT INTO admin_meta (k, v) VALUES ('push_tpl_v1', '1') ON CONFLICT (k) DO NOTHING")
    _ready = True


DEFAULTS = [
    ("nf", "🙈 Не можем найти — напишите нам", "Не можем вас найти 🙈",
     "Мы не нашли вас по контакту из заказа №{номер}. Нажмите сюда и напишите нам в Telegram — оформим заказ."),
    ("sent", "📦 Заказ отправлен", "Заказ отправлен 📦", "Заказ №{номер} уже в пути! Трек-номер пришлём в чат. Нажмите, чтобы написать нам."),
]
LIMITS = {"label": 40, "title": 60, "body": 200}


def fill(text, order_id):
    """{номер} в тексте шаблона — номер заказа."""
    return text.replace("{номер}", str(order_id)).replace("{oid}", str(order_id))


def templates(store):
    ensure(store)
    return [dict(zip(("id", "key", "label", "title", "body"), r))
            for r in store.run("SELECT id, key, label, title, body FROM push_templates ORDER BY id")]


def template(store, tid=None, key=None):
    return next((t for t in templates(store) if (tid is not None and t["id"] == tid) or (key and t["key"] == key)), None)


def save_template(store, tid, label, title, body):
    ensure(store)
    label, title, body = label[:LIMITS["label"]], title[:LIMITS["title"]], body[:LIMITS["body"]]
    if tid:
        store.run("UPDATE push_templates SET label = :l, title = :t, body = :b WHERE id = :i", l=label, t=title, b=body, i=tid)
        return tid
    return store.run("INSERT INTO push_templates (label, title, body) VALUES (:l, :t, :b) RETURNING id", l=label, t=title, b=body)[0][0]


def delete_template(store, tid):
    ensure(store)
    store.run("DELETE FROM push_templates WHERE id = :i", i=tid)


def _meta(store, key, make):
    ensure(store)
    rows = store.run("SELECT v FROM admin_meta WHERE k = :k", k=key)
    if rows:
        return rows[0][0]
    store.run("INSERT INTO admin_meta (k, v) VALUES (:k, :v) ON CONFLICT (k) DO NOTHING", k=key, v=make())
    return store.run("SELECT v FROM admin_meta WHERE k = :k", k=key)[0][0]


def _vapid(store):
    from py_vapid import Vapid02

    def make():
        v = Vapid02()
        v.generate_keys()
        return v.private_pem().decode()
    return Vapid02.from_pem(_meta(store, "vapid_pem", make).encode())


def public_key(store):
    from cryptography.hazmat.primitives import serialization
    raw = _vapid(store).public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return b64u(raw)


def order_token(store, order_id):
    """Подпись номера заказа: подписаться на уведомления заказа может только тот, кто его оформил."""
    key = _meta(store, "push_secret", lambda: secrets.token_hex(32)).encode()
    return hmac.new(key, str(order_id).encode(), hashlib.sha256).hexdigest()[:32]


def subscribe(store, order_id, token, sub):
    ensure(store)
    if not hmac.compare_digest(order_token(store, order_id), str(token or "")):
        return "Неверная подпись заказа"
    endpoint = str((sub or {}).get("endpoint", ""))
    keys = (sub or {}).get("keys") or {}
    if not endpoint.startswith("https://") or len(endpoint) > 1000 \
            or not all(isinstance(keys.get(k), str) and 10 < len(keys[k]) < 200 for k in ("p256dh", "auth")):
        return "Некорректная подписка"
    clean = {"endpoint": endpoint, "keys": {"p256dh": keys["p256dh"], "auth": keys["auth"]}}
    store.run("""INSERT INTO push_subs (order_id, endpoint, sub) VALUES (:o, :e, :s)
                 ON CONFLICT (endpoint) DO UPDATE SET order_id = :o, sub = :s, created_at = now()""",
              o=int(order_id), e=endpoint, s=json.dumps(clean))
    return None


def count(store, order_id):
    ensure(store)
    return store.run("SELECT count(*) FROM push_subs WHERE order_id = :o", o=order_id)[0][0]


# --- Telegram: ссылка t.me/<бот>?start=o<номер>_<подпись> с экрана «Заказ отправлен» ---
def start_param(store, order_id):
    return f"o{order_id}_{order_token(store, order_id)[:16]}"


def link_tg(store, param, chat_id):
    """Возвращает номер заказа, если ссылка настоящая, и запоминает чат покупателя."""
    import re
    m = re.match(r"^o(\d{1,9})_([0-9a-f]{16})$", param or "")
    if not m or not hmac.compare_digest(order_token(store, int(m[1]))[:16], m[2]):
        return None
    store.run("INSERT INTO tg_order_links (order_id, chat_id) VALUES (:o, :c) ON CONFLICT DO NOTHING", o=int(m[1]), c=int(chat_id))
    return int(m[1])


def tg_chats(store, order_id):
    ensure(store)
    return [r[0] for r in store.run("SELECT chat_id FROM tg_order_links WHERE order_id = :o", o=order_id)]


def unlink_tg(store, order_id, chat_id):
    store.run("DELETE FROM tg_order_links WHERE order_id = :o AND chat_id = :c", o=order_id, c=int(chat_id))


def send(store, order_id, title, body, url, site_url=""):
    """Отправляет уведомление на все устройства, подписанные на заказ. Возвращает, сколько дошло."""
    ensure(store)
    from pywebpush import WebPushException, webpush
    vapid = _vapid(store)
    claims_sub = site_url.rstrip("/") if site_url.startswith("https://") else "https://aniverse.invalid"
    ok = 0
    for sid, sub in store.run("SELECT id, sub FROM push_subs WHERE order_id = :o", o=order_id):
        try:
            webpush(json.loads(sub), json.dumps({"title": title, "body": body, "url": url}, ensure_ascii=False),
                    vapid_private_key=vapid, vapid_claims={"sub": claims_sub}, ttl=TTL, timeout=15)
            ok += 1
        except WebPushException as e:
            code = getattr(e.response, "status_code", None)
            if code in (404, 410):  # человек отключил уведомления или удалил браузер — подписка больше не работает
                store.run("DELETE FROM push_subs WHERE id = :i", i=sid)
            else:
                print("push error:", code, e, file=sys.stderr)
        except Exception as e:
            print("push error:", repr(e), file=sys.stderr)
    return ok
