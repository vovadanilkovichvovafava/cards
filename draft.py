# Черновик нового дизайна по адресу PATH — видят только вошедшие в админку. Покупателям и поисковикам он недоступен.
#
# Папка draft/ — только изменённые файлы; всё остальное (карты, данные каталога, отзывы) берётся с основного сайта.
# Заказы, отзывы и статистика отсюда не отправляются. Правки пишут кнопкой «Правки» (draft/notes.js), хранятся в базе.
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(ROOT, "draft")
SITE = os.path.join(ROOT, "site")
# Случайный адрес, чтобы на черновик не попадали нечаянно. Защищает не он, а вход: репозиторий открытый
PATH = "/maket-m9pnus7xrbvh9x"
INCLUDE = re.compile(r"<!--#include ([a-z]+)-->")
# Вход тем же аккаунтом, что и в админку. Cookie входа браузер не шлёт при переходе по ссылке из мессенджера
# (SameSite=Strict), поэтому страница сначала один раз переоткрывает себя сама — вошедший увидит черновик сразу
CLOSED = """<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Черновик Aniverse Flip</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b090c;color:#fbeff0;font:16px/1.5 system-ui,sans-serif}
form{display:grid;gap:14px;width:min(340px,100vw - 40px)}h1{margin:0;font-size:26px}p{margin:0;color:#cfc5ca}label{display:grid;gap:6px}
input{padding:13px;border:1px solid #4a4147;border-radius:12px;background:#16131a;color:#fff;font:16px system-ui}button{padding:15px;border:0;border-radius:12px;background:#d8112f;color:#fff;font:700 16px system-ui}#e{min-height:24px;color:#ff8093}</style></head>
<body><form><h1>Черновик нового дизайна</h1><p>Войди с почтой и паролем от админки.</p>
<label>Почта<input id="m" type="email" autocomplete="username" required></label><label>Пароль<input id="p" type="password" autocomplete="current-password" required></label>
<button>Войти</button><p id="e" role="alert"></p></form><script>
try{if(!sessionStorage.draftTry){sessionStorage.draftTry=1;location.replace(location.href.split("#")[0])}}catch(e){}
document.forms[0].onsubmit=async function(ev){ev.preventDefault();var e=document.getElementById("e");e.textContent="";
try{var r=await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:m.value,password:p.value})}),d=await r.json();
if(d.ok)location.replace(location.href.split("#")[0]);else e.textContent=d.error||"Не получилось войти"}catch(x){e.textContent="Нет связи, попробуй ещё раз"}}
</script></body></html>"""


class Draft:
    def __init__(self, store, admin):
        self.store, self.admin, self.ready = store, admin, False

    def table(self):
        if not self.ready:
            self.store.run("""CREATE TABLE IF NOT EXISTS draft_notes (
                id SERIAL PRIMARY KEY, page TEXT NOT NULL, spot TEXT NOT NULL, sel TEXT NOT NULL, width INT NOT NULL,
                text TEXT NOT NULL, author INT NOT NULL, name TEXT NOT NULL, done BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
            self.ready = True

    def _send(self, h, code, body, ctype):
        h.send_response(code)
        h.send_header("Content-Type", ctype)
        h.send_header("X-Robots-Tag", "noindex, nofollow")
        h.send_header("Content-Length", str(len(body)))
        h.end_headers()
        if h.command != "HEAD":
            h.wfile.write(body)

    def _json(self, h, code, data):
        self._send(h, code, json.dumps(data, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def page(self, name):
        part = lambda m: open(os.path.join(DIR, "partials", m[1] + ".html"), encoding="utf-8").read()
        src = next(p for p in (os.path.join(DIR, name), os.path.join(SITE, name)) if os.path.isfile(p))
        out = INCLUDE.sub(part, open(src, encoding="utf-8").read()).replace('<base href="/">', f'<base href="{PATH}/">')
        out = re.sub(r'\s*<script src="track\.js[^>]*></script>', "", out)  # статистика — только с настоящего сайта
        return out.replace("</body>", '<script src="notes.js?v=1" defer></script>\n</body>')

    def get(self, h, path, pages, collection):
        """path — адрес без PATH. Возвращает True, если ответ отправлен; False — файл общий, его отдаст основной сайт."""
        try:
            me = self.admin and self.admin.current(h)
        except Exception as e:
            print("draft auth error:", repr(e), file=sys.stderr)
            me = None
        name = pages.get(path) or ("collection.html" if collection.match(path.lower()) else None)
        if not me:
            self._send(h, 403, CLOSED.encode() if name else b"", "text/html; charset=utf-8")
            return True
        if name:
            h.send_text(self.page(name).encode(), "text/html; charset=utf-8")
            return True
        if path == "/api/notes":
            self.table()
            rows = self.store.run("SELECT id, page, spot, sel, width, text, author, name, done, created_at FROM draft_notes ORDER BY id DESC LIMIT 500")
            keys = ("id", "page", "spot", "sel", "width", "text", "author", "name", "done")
            self._json(h, 200, {"ok": True, "me": me["id"], "edit": me["role"] in ("owner", "admin"),
                                "items": [{**dict(zip(keys, r)), "at": r[9].isoformat()} for r in rows]})
            return True
        full = os.path.realpath(os.path.join(DIR, path.lstrip("/")))
        if full.startswith(os.path.realpath(DIR) + os.sep) and os.path.isfile(full) and not full.endswith(".html"):
            body, ctype = open(full, "rb").read(), h.guess_type(full)
            h.send_text(body, ctype) if full.endswith((".css", ".js")) else h.send_body(200, ctype, body)
            return True
        return False

    def post(self, h, path):
        me = self.admin and self.admin.current(h)
        if not me:
            return self._json(h, 403, {"ok": False, "error": "Войди в админку"})
        if path != "/api/notes":
            return self._json(h, 200, {"ok": False, "error": "Это черновик, отсюда ничего не отправляется"})
        try:
            d = json.loads(h.read_body(8 * 1024) or b"{}")
            assert isinstance(d, dict)
        except Exception:
            return self._json(h, 400, {"ok": False, "error": "Не получилось прочитать правку"})
        self.table()
        cut = lambda k, n: str(d.get(k) or "").strip()[:n]
        if d.get("id"):
            nid, edit = int(d["id"]), me["role"] in ("owner", "admin")
            if d.get("act") == "delete":
                self.store.run("DELETE FROM draft_notes WHERE id = :i AND (author = :a OR :e)", i=nid, a=me["id"], e=edit)
            elif edit:
                self.store.run("UPDATE draft_notes SET done = :d WHERE id = :i", d=bool(d.get("done")), i=nid)
            return self._json(h, 200, {"ok": True})
        if not cut("text", 2000):
            return self._json(h, 400, {"ok": False, "error": "Напиши, что поправить"})
        width = d.get("width") if isinstance(d.get("width"), int) else 0
        self.store.run("""INSERT INTO draft_notes (page, spot, sel, width, text, author, name) VALUES (:p, :s, :c, :w, :t, :a, :n)""",
                       p=cut("page", 200), s=cut("spot", 120), c=cut("sel", 300), w=max(0, min(width, 9999)), t=cut("text", 2000),
                       a=me["id"], n=str(me["name"] or me["email"])[:80])
        return self._json(h, 200, {"ok": True})
