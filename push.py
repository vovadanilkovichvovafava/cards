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
    _ready = True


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
