// Кнопка «Правки» на черновике: нажал на место, написал, отправил. Список общий для всех, кто вошёл в админку.
(() => {
  const css = document.createElement("style");
  css.textContent = `
  .nt-btn{position:fixed;right:14px;bottom:calc(var(--tab,0px) + 14px);z-index:400;min-height:46px;padding:0 18px;border:0;border-radius:99px;background:#ffd23f;color:#17130a;font:700 15px/1 var(--body);box-shadow:0 8px 24px rgba(0,0,0,.5)}
  .nt{position:fixed;inset:auto 0 0 auto;z-index:401;display:flex;flex-direction:column;width:min(400px,100vw);max-height:min(78vh,680px);border-radius:18px 18px 0 0;background:#fff;color:#1a1719;font:15px/1.45 var(--body);box-shadow:0 -10px 50px rgba(0,0,0,.6)}
  .nt[hidden]{display:none!important}.nt *{box-sizing:border-box}
  .nt-h{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid #e8e3e5}.nt-h b{flex:1;font-size:17px}
  .nt button{min-height:42px;padding:0 14px;border:1px solid #d8d1d4;border-radius:10px;background:#fff;color:#1a1719;font:600 14px/1.2 var(--body)}
  .nt button.nt-main{border-color:#d8112f;background:#d8112f;color:#fff}
  .nt-l{overflow:auto;padding:4px 16px 16px}.nt-i{padding:12px 0;border-bottom:1px solid #eee9eb}.nt-i p{margin:0 0 4px;white-space:pre-wrap;overflow-wrap:anywhere}
  .nt-i small{display:block;color:#6d6367;font-size:13px}.nt-i.is-done p{color:#6d6367;text-decoration:line-through}.nt-i div{display:flex;gap:8px;margin-top:8px}.nt-i div button{min-height:36px}
  .nt-f{padding:14px 16px calc(16px + env(safe-area-inset-bottom))}.nt-f textarea{display:block;width:100%;min-height:96px;margin:8px 0;padding:10px;border:1px solid #bfb6ba;border-radius:10px;background:#fff;color:#1a1719;font:16px/1.4 var(--body)}
  .nt-f small{color:#6d6367}.nt-err{color:#b00d26}
  .nt-pick{position:fixed;inset:12px 12px auto;z-index:402;display:flex;align-items:center;gap:12px;padding:10px 10px 10px 16px;border-radius:14px;background:#ffd23f;color:#17130a;font:700 15px/1.3 var(--body)}.nt-pick span{flex:1}
  .nt-pick button{min-height:40px;padding:0 14px;border:0;border-radius:10px;background:#17130a;color:#fff;font:inherit}
  .nt-on{outline:3px solid #ffd23f!important;outline-offset:2px!important}`;
  document.head.append(css);
  const el = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstChild; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const btn = el('<button type="button" class="nt-btn" data-noi18n>Правки</button>');
  const box = el('<section class="nt" data-noi18n aria-label="Правки к черновику" hidden></section>');
  document.body.append(btn, box);
  const page = () => location.pathname.replace(/^\/draft/, "") + location.search;
  let items = [], me = 0, edit = false, spot = null, on = null;
  const api = async (body) => { const r = await fetch("api/notes", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}); return r.json(); };
  async function load() {
    try { const r = await api(); if (!r.ok) throw 0; ({ items, me, edit } = r); } catch { items = null; }
    btn.textContent = items?.some((x) => !x.done) ? `Правки: ${items.filter((x) => !x.done).length}` : "Правки";
  }
  const where = (x) => `${x.page || "/"}${x.spot ? `, «${x.spot}»` : ""}, ${x.width < 720 ? "телефон" : "компьютер"} ${x.width}px`;
  function list(msg = "") {
    box.hidden = false; btn.hidden = true;
    box.innerHTML = `<div class="nt-h"><b>Правки</b><button type="button" data-a="copy">Скопировать все</button><button type="button" data-a="close" aria-label="Закрыть">✕</button></div>
      <div class="nt-f"><button type="button" class="nt-main" data-a="pick">Показать место и написать</button> <button type="button" data-a="page">Про всю страницу</button><p style="color:#1b7a3d" role="status">${esc(msg)}</p></div>
      <div class="nt-l">${items === null ? "<p>Не удалось загрузить список. Обнови страницу.</p>" : items.length ? items.map((x) => `<div class="nt-i ${x.done ? "is-done" : ""}"><p>${esc(x.text)}</p><small>${esc(where(x))}</small><small>${esc(x.name)}, ${new Date(x.at).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</small>
        <div>${edit ? `<button type="button" data-a="done" data-id="${x.id}">${x.done ? "Вернуть" : "Готово"}</button>` : ""}${edit || x.author === me ? `<button type="button" data-a="del" data-id="${x.id}">Удалить</button>` : ""}</div></div>`).join("") : "<p>Правок пока нет.</p>"}</div>`;
  }
  function form() {
    box.hidden = false; btn.hidden = true;
    box.innerHTML = `<form class="nt-f"><b>Что поправить?</b><br><small>${esc(spot.spot ? `Место: «${spot.spot}»` : "Вся страница")}</small>
      <textarea required maxlength="2000" aria-label="Правка" placeholder="Например: сделать крупнее"></textarea><p class="nt-err" role="alert"></p><button class="nt-main">Отправить</button> <button type="button" data-a="list">Отмена</button></form>`;
    box.querySelector("textarea").focus();
    box.querySelector("form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const send = e.target.querySelector(".nt-main"), err = e.target.querySelector(".nt-err");
      send.disabled = true;
      const r = await api({ ...spot, text: e.target.querySelector("textarea").value }).catch(() => ({ error: "Нет связи, попробуй ещё раз" }));
      if (!r.ok) return void ((send.disabled = false), (err.textContent = r.error || "Не отправилось, попробуй ещё раз"));
      await load(); list("Правка сохранена");
    });
  }
  const path = (n) => { const a = []; for (; n && n !== document.body && a.length < 5; n = n.parentElement) { if (n.id) { a.unshift("#" + n.id); break; } a.unshift(n.tagName.toLowerCase() + (n.classList[0] ? "." + n.classList[0] : "")); } return a.join(" > "); };
  const name = (n) => { const s = (x) => (x.getAttribute?.("aria-label") || x.innerText || x.alt || "").replace(/\s+/g, " ").trim(); let t = s(n); for (let p = n.parentElement; !t && p && p !== document.body; p = p.parentElement) t = s(p); return t.slice(0, 80); };
  // Выбор места: следующее нажатие отмечает элемент и ничего на странице не открывает
  let bar = null;
  function pick() {
    box.hidden = true; btn.hidden = true;
    bar = el('<div class="nt-pick" data-noi18n><span>Нажми на место, которое нужно поправить</span><button type="button">Отмена</button></div>');
    document.body.append(bar);
  }
  const unpick = () => { on?.classList.remove("nt-on"); on = null; bar?.remove(); bar = null; };
  const block = (e) => { if (bar && !bar.contains(e.target)) e.stopImmediatePropagation(); };
  ["pointerdown", "mousedown", "touchstart"].forEach((t) => addEventListener(t, block, { capture: true, passive: true }));
  addEventListener("click", (e) => {
    if (!bar) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (bar.contains(e.target)) return void (unpick(), list());
    const n = e.target; unpick(); n.classList.add("nt-on"); setTimeout(() => n.classList.remove("nt-on"), 2500);
    spot = { page: page(), spot: name(n), sel: path(n), width: innerWidth }; form();
  }, true);
  btn.addEventListener("click", async () => { await load(); list(); });
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const a = b.dataset.a, id = +b.dataset.id;
    if (a === "close") box.hidden = true, btn.hidden = false;
    if (a === "list") list();
    if (a === "pick") pick();
    if (a === "page") spot = { page: page(), spot: "", sel: "", width: innerWidth }, form();
    if (a === "done") await api({ id, done: !items.find((x) => x.id === id).done }), await load(), list();
    if (a === "del" && confirm("Удалить правку?")) await api({ id, act: "delete" }), await load(), list();
    if (a === "copy") { try { await navigator.clipboard.writeText((items || []).filter((x) => !x.done).map((x, i) => `${i + 1}. ${x.text}\n   ${where(x)}${x.sel ? `, ${x.sel}` : ""}`).join("\n")); list("Скопировано"); } catch { list("Браузер не дал скопировать"); } }
  });
  // Печатаешь правку — страница под ней не должна ловить стрелки и Escape
  box.addEventListener("keydown", (e) => e.stopPropagation());
  load();
})();
