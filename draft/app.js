(() => {
  const { CONFIG, UNIVERSES, CHARACTERS, VIDEOS } = window;
  // Карточки, которые Влад добавил через бота: тот же персонаж дополняется новой версией,
  // новый — встаёт в конец своей коллекции
  // Коллекции, созданные через бота: рубашка — она же обложка и иконка
  (window.EXTRA_UNIVERSES || []).forEach(({ id, name, back }) => {
    if (!UNIVERSES.some((u) => u.id === id)) UNIVERSES.push({ id, name, icon: back, banner: null, back, accent: "#d8112f", glow: "#d8112f" });
  });
  // Новые рубашки из бота (/collections); у коллекций из бота рубашка — она же обложка
  Object.entries(window.COLLECTION_BACKS || {}).forEach(([id, src]) => {
    const u = UNIVERSES.find((x) => x.id === id);
    if (u) Object.assign(u, { back: src }, /^c\d+$/.test(id) ? { icon: src } : {});
  });
  // Встроенные коллекции, скрытые через бота, — вместе с их карточками
  const HIDDEN = new Set(window.HIDDEN_UNIVERSES || []);
  for (let i = UNIVERSES.length - 1; i >= 0; i--) if (HIDDEN.has(UNIVERSES[i].id)) UNIVERSES.splice(i, 1);
  for (let i = CHARACTERS.length - 1; i >= 0; i--) if (HIDDEN.has(CHARACTERS[i].universe)) CHARACTERS.splice(i, 1);
  // Известный персонаж (по имени из бота) получает русское имя и описание для блока «О персонаже»
  const normName = (s) => s.toLowerCase().replace(/18\+/g, "").replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
  const known = (name) => (window.KNOWN_CHARACTERS || []).find((k) => k.names.some((n) => normName(n) === normName(name)));
  (window.EXTRA_CARDS || []).forEach(({ id, universe, name, rarity, about }) => {
    if (!UNIVERSES.some((u) => u.id === universe)) return;
    const pair = [`assets/cards/db/${id}-a.jpg?v=3`, `assets/cards/db/${id}-b.jpg?v=3`];
    let c = CHARACTERS.find((x) => x.universe === universe && [x.name, x.nameRu].some((n) => n && n.toLowerCase() === name.toLowerCase()));
    if (c) c.variants[rarity] = pair;
    else {
      const k = known(name);
      // В английской версии русское имя из бота — по справочнику или латиницей
      const shown = window.LANG === "en" && /[а-яё]/i.test(name)
        ? (k ? k.names[0] + (/18\+/.test(name) ? " 18+" : "") : window.I18N.translit(name)) : name;
      c = { id: `db${id}`, universe, name: shown, nameRu: name, variants: { [rarity]: pair } };
      if (k) Object.assign(c, { full: k.full + (/18\+/.test(name) ? " 18+" : ""), about: k.about });
      CHARACTERS.push(c);
    }
    // Описание из бота написано по-русски — в английской версии остаётся описание известного героя
    if (/[a-zа-яё]/i.test(about || "") && !(window.LANG === "en" && /[а-яё]/i.test(about))) c.about = about, c.ownAbout = true;  // одна точка — не описание
  });
  // Роль и описание героя — из heroes.js; текст, написанный в боте, важнее
  const HEROES = window.HEROES || [];
  CHARACTERS.forEach((c) => {
    const h = HEROES.find((x) => x.ids.includes(c.id)) || HEROES.find((x) => x.name && x.uni === c.universe && normName(x.name) === normName(c.nameRu || c.name));
    if (!h) return;
    const [role, text] = window.LANG === "en" ? h.en || [] : [h.role, h.about];
    c.role = role;
    if (!c.ownAbout) c.about = text || c.about || (h.known && known(h.known)?.about) || "";
  });
  // Упаковки серий: своя картинка, цвет сцены и короткое имя
  const BOOSTERS = window.BOOSTERS || {};
  UNIVERSES.forEach((u) => {
    const b = BOOSTERS[u.id];
    if (!b) return;
    Object.assign(u, { booster: b.img, glow: b.glow });
    if (b.short && !u.short) u.short = window.LANG === "en" ? b.en : b.short;
  });
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const uni = (id) => UNIVERSES.find((u) => u.id === id);
  // События для админки (site/track.js); без него — просто ничего не делает
  const track = (type, data) => { try { window.track?.(type, data); } catch {} };
  const char = (id) => CHARACTERS.find((c) => c.id === id);
  // Валюта выбирается переключателем BYN | RUS в шапке и запоминается
  // Английская версия (браузер не на русском) — USD | EUR, русская — BYN | RUS; выбор в шапке запоминается.
  // По умолчанию: BYN для белорусского языка/региона, EUR для европейских языков и стран, иначе RUS или USD
  const EN = window.LANG === "en";
  const LANGS = navigator.languages || [navigator.language];
  const EURO = /^(de|fr|es|it|nl|pt|fi|el|sk|sl|et|lv|lt|ga|mt|hr|lb)\b|-(de|at|fr|be|nl|lu|ie|it|es|pt|fi|gr|sk|si|ee|lv|lt|mt|cy|hr)$/i;
  let REGION = EN ? (EURO.test(LANGS[0] || "") ? "EUR" : "USD") : LANGS.some((l) => /^be\b|-by$/i.test(l || "")) ? "BYN" : "RUS";
  try { const r = localStorage.getItem(EN ? "regionEn" : "region"); if (EN ? r === "USD" || r === "EUR" : r === "BYN" || r === "RUS") REGION = r; } catch {}
  // В английской версии переключатель в шапке — USD | EUR
  if (EN) $$(".region").forEach((g) => (g.innerHTML = '<button type="button" data-region="USD" aria-pressed="false">USD</button><span aria-hidden="true">|</span><button type="button" data-region="EUR" aria-pressed="false">EUR</button>'));
  // В BYN каждая цена карточки округляется до целого, а суммы считаются из уже округлённых цен —
  // поэтому «2 × 25 BYN» всегда даёт 50 BYN. Все цены сайта — кратны цене одной карточки.
  const UNIT_PRICES = () => Object.values(window.CONFIG.prices);
  const toByn = (rub) => {
    for (const p of UNIT_PRICES()) if (p && rub % p === 0) return (rub / p) * Math.max(1, Math.round(p * CONFIG.bynPerRub));
    return Math.max(1, Math.round(rub * CONFIG.bynPerRub));
  };
  // Доллары и евро задаются отдельно на каждую цену (CONFIG.pricesUsd / pricesEur), суммы — из них же
  const toFx = (rub, table) => {
    for (const [k, p] of Object.entries(CONFIG.prices)) if (p && table[k] && rub % p === 0) return (rub / p) * table[k];
    return Math.max(1, Math.round((rub * (table.common || 10)) / (CONFIG.prices.common || 700)));
  };
  const money = (v) => REGION === "USD" ? `$${toFx(v, CONFIG.pricesUsd || {}).toLocaleString("en-US")}`
    : REGION === "EUR" ? `€${toFx(v, CONFIG.pricesEur || CONFIG.pricesUsd || {}).toLocaleString("en-US")}`
    : REGION === "BYN" ? `${toByn(v).toLocaleString("ru-RU")} BYN`
    : `${v.toLocaleString("ru-RU")} ${CONFIG.currency}`;
  // Версии карточки — в этом порядке они и показываются (переключатель в окне карточки, конструктор)
  const RARITY = { common: "Обычная", special: "Особая", bonus: "Бонус" };
  const rarityOrder = (keys) => Object.keys(RARITY).filter((r) => keys.includes(r));
  // Уменьшенная копия карточки (400 px) — для сеток и миниатюр
  const sm = (src) => src.replace("assets/cards/", "assets/cards/sm/");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Движение из скрипта: время и кривые — из общей шкалы (:root в styles.css). frames — откуда ехать: [кадр, {}],
  // пустой последний кадр значит «обычный вид элемента». При «меньше движения» ничего не двигаем
  const scale = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const animate = (el, frames, time = "--t-2", ease = "--ease") =>
    reduceMotion || !el?.animate ? null : el.animate(frames, { duration: parseFloat(scale(time)) * 1000, easing: scale(ease) });
  // Едет с чужого места (r — прямоугольник на экране) на своё
  function moveFrom(el, r, frame) {
    if (reduceMotion || !el.animate) return null;
    el.getAnimations().forEach((a) => a.cancel());
    const to = el.getBoundingClientRect();
    return animate(el, [{ translate: `${r.x + r.width / 2 - to.x - to.width / 2}px ${r.y + r.height / 2 - to.y - to.height / 2}px`, scale: r.height / to.height, ...frame }, {}]);
  }
  // Скрипт опоздал, и пустые места под содержимое уже успели показать — оно проявится в них мягко (правила — в styles.css)
  const painted = performance.getEntriesByType?.("paint")[0];
  if (painted && performance.now() - painted.startTime > 300) document.documentElement.classList.add("is-late");
  // Двойной щелчок по плитке или кнопке: первый открыл окно, второй попадает уже в него — там он ничего не нажимает и окно не закрывает
  let firstClick = null;
  addEventListener("click", (e) => {
    const win = e.detail && e.target.closest(".drawer, .lightbox, .omodal, .leave"), a = firstClick;
    if (win && a && e.timeStamp - a.timeStamp < 400 && Math.hypot(e.clientX - a.clientX, e.clientY - a.clientY) < 20 && !win.contains(a.target)) return e.stopImmediatePropagation(), e.preventDefault();
    firstClick = e;
  }, true);
  // Тач-экран: «наведение» остаётся на том, чего коснулись, и кнопка так и стоит подсвеченной (а снятое сердечко — красным).
  // Там вид «под курсором» показываем, только пока палец прижат. О нажатии iPhone сообщает стилям, если страница слушает касания
  if (matchMedia("(hover: none)").matches) {
    const press = (r) => r.selectorText?.includes(":hover") ? (r.selectorText = r.selectorText.replace(/:hover/g, ":active")) : [...(r.cssRules || [])].forEach(press);
    const css = $('link[href^="styles.css"]')?.sheet;
    try { css && press(css); } catch {}  // стили не загрузились или не читаются — сайт работает как раньше
    document.addEventListener("touchstart", () => {}, { passive: true });
  }
  // Какая это страница сайта (body data-page): index, catalog, collection, builder, how, about, contacts, privacy, offer
  const PAGE = document.body.dataset.page || "index";
  // Переключатель языка RU | EN: выбор запоминается и важнее языка браузера
  $$("[data-setlang]").forEach((b) => {
    b.classList.toggle("is-on", b.dataset.setlang === (window.LANG || "ru"));
    b.setAttribute("aria-pressed", b.dataset.setlang === (window.LANG || "ru"));
    b.addEventListener("click", () => {
      if (b.dataset.setlang === window.LANG) return;
      try { localStorage.setItem("lang", b.dataset.setlang); } catch {}
      track("lang", { to: b.dataset.setlang });
      const u = new URL(location.href);
      u.searchParams.delete("lang");
      // Открыта форма отзыва (#rvForm): переход на тот же адрес с # страницу не перезагружает
      if (u.hash && u.search === location.search) location.reload();
      else location.href = u.pathname + u.search + u.hash;
    });
  });
  const go = (url) => (location.href = url);
  const plural = (n, one, few, many) =>
    `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many}`;
  // Акция 4+1 для нескольких одинаковых карточек: каждая пятая — бесплатно
  // Акция 4+1: за каждые 4 карточки — пятая, мистери-карточка, в подарок (её выбираем мы)
  const promo41 = (unit, qty) => {
    const free = window.CONFIG.promo41 ? Math.floor(qty / 4) : 0;
    return { free, discount: 0, total: unit * qty };
  };
  const mystery = (n) => `+${n}\u00a0${n === 1 ? "мистери-карточка" : n < 5 ? "мистери-карточки" : "мистери-карточек"} в\u00a0подарок`;
  const promoLine = (p) => p.free ? `• Акция 4+1: ${mystery(p.free)}` : null;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------------------------------------------------------------
  //  Стерео-карточка — «камера 360°».
  //  Перетаскивание плавно облетает карточку по горизонтали и вертикали;
  //  отпустил — она мягко дотормаживает и остаётся под этим углом.
  //  Кадр A ↔ B и голографический перелив зависят от угла обзора.
  //  На телефоне вертикальное вращение включено только там, где нет
  //  нужды прокручивать страницу пальцем по карточке (free: true).
  // ---------------------------------------------------------------
  const GIFT_ICON = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3.5-5-1.5S10 7 12 7c2 0 5-.5 5-1.5S13.5 4 12 7"/></svg>`;
  const HEART = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/></svg>`;
  const heartBtn = (k) => `<button type="button" class="heart" data-fav="${k}" aria-pressed="false" aria-label="В избранное">${HEART}</button>`;
  const CART_ICON = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.3 11h10.6l2-7.5H6.4"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/></svg>`;
  // Быстро в корзину прямо с плитки — без окна товара
  const cartBtn = (k) => `<button type="button" class="tocart" data-quick="${k}" aria-label="В корзину">${CART_ICON}</button>`;
  const workKey = (w) => `${w.c.id}:${w.rarity}`;
  const SILHOUETTE = `<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="50" cy="34" r="18"/><path d="M14 98c0-22 16-38 36-38s36 16 36 38z"/></svg>`;
  const REST = -0.3;      // наклон в покое: видно кадр A и немного объёма
  const DEG_PER_W = 140;  // протянуть на ширину карточки — повернуть на 140°
  const EASE = 0.12;      // доля пути до цели за кадр — плавность «камеры»
  const HOVER_EASE = 0.07; // наклон за курсором и возврат в покой — ещё мягче
  const FRICTION = 0.92;  // затухание инерции за кадр
  const rad = (d) => (d * Math.PI) / 180;
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  // mirror — элемент, которому тоже передаётся угол перелива (заголовок первого экрана)
  // rest — наклон в покое; canDrag — можно ли сейчас крутить; springBack — после отпускания вернуться лицом
  // hover — наклоняться за курсором мыши
  function Flip(el, { interactive = true, free = false, mirror = null, rest = REST, canDrag = null, springBack = false, hover = true } = {}) {
    el.innerHTML = `
      <div class="flip__tilt">
        <div class="flip__turn">
          ${free ? Array.from({ length: 9 }, (_, k) => `<i class="flip__layer" style="--k:${(k / 8 - 0.5).toFixed(3)}"></i>`).join("") : ""}
          <div class="face face--front"></div>
          <div class="face face--back"><img alt="Обратная сторона карточки" loading="lazy" width="600" height="824"><div class="face__holo"></div></div>
        </div>
      </div>`;
    if (free) el.dataset.free = "";
    const tilt = $(".flip__tilt", el);
    const front = $(".face--front", el);
    const backImg = $(".face--back img", el);
    let anim = null;
    // Ориентация: цель (куда тянет пользователь) и текущее положение (догоняет плавно)
    const tgt = { x: 0, y: 0 }, cur = { x: 0, y: 0 }, vel = { x: 0, y: 0 };
    let hx = REST, hy = 0;     // текущий наклон от курсора/анимации, [-1, 1]
    let thx = REST, thy = 0;   // к какому наклону плавно стремимся
    let raf = null, dragging = null, moved = false;

    function render() {
      const ay = cur.y + hx * 12;
      const ax = cur.x - hy * 9;
      tilt.style.transform = `rotateX(${ax}deg) rotateY(${ay}deg)`;
      // Кадр: правее нормали — B, левее — A, с плавным переходом ±9°
      const s = Math.sin(rad(ay)), v = Math.sin(rad(ax));
      const side = Math.cos(rad(ax)) * Math.cos(rad(ay)) >= 0 ? "front" : "back";
      if (el.dataset.side !== side) el.dataset.side = side;
      el.style.setProperty("--mix", smooth(-0.15, 0.15, s).toFixed(3));
      // Перелив: чем дальше от «в лоб», тем ярче; полоса бежит по поверхности
      el.style.setProperty("--holo", Math.min(0.75, (Math.abs(s) + Math.abs(v)) * 1.1 + 0.06).toFixed(3));
      el.style.setProperty("--hpx", `${50 + s * 60}%`);
      el.style.setProperty("--hpy", `${50 - v * 60}%`);
      el.style.setProperty("--sheen", `${s * 160}%`);
      if (mirror) mirror.style.setProperty("--foil", `${50 + s * 90}%`);
    }

    function tick() {
      // Инерция после отпускания
      if (!dragging) {
        tgt.x += vel.x; tgt.y += vel.y;
        vel.x *= FRICTION; vel.y *= FRICTION;
        if (Math.abs(vel.x) < 0.01) vel.x = 0;
        if (Math.abs(vel.y) < 0.01) vel.y = 0;
      }
      cur.x += (tgt.x - cur.x) * EASE;
      cur.y += (tgt.y - cur.y) * EASE;
      hx += (thx - hx) * HOVER_EASE;
      hy += (thy - hy) * HOVER_EASE;
      render();
      const still = !dragging && !vel.x && !vel.y
        && Math.abs(tgt.x - cur.x) < 0.02 && Math.abs(tgt.y - cur.y) < 0.02
        && Math.abs(thx - hx) < 0.002 && Math.abs(thy - hy) < 0.002;
      if (still) el.classList.remove("is-live");
      raf = still ? ((cur.x = tgt.x), (cur.y = tgt.y), (hx = thx), (hy = thy), render(), null) : requestAnimationFrame(tick);
    }
    const wake = () => { if (!raf) el.classList.add("is-live"), raf = requestAnimationFrame(tick); };

    // Сразу (для покадровых анимаций) и плавно (для курсора)
    function pose(x, y = 0) { hx = thx = x; hy = thy = y; render(); }
    function lean(x, y = 0) { thx = x; thy = y; wake(); }
    pose(rest);

    function stopAnim() { if (anim) cancelAnimationFrame(anim), (anim = null); }

    if (interactive) {
      el.addEventListener("pointerdown", (e) => {
        if (e.button > 0 || (canDrag && !canDrag())) return;
        stopAnim();
        const r = el.getBoundingClientRect();
        dragging = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), sx: tgt.x, sy: tgt.y, w: r.width, touch: e.pointerType !== "mouse",
          // Вверх ногами горизонталь зеркалится — компенсируем, чтобы «вправо» всегда было вправо
          flipY: Math.cos(rad(cur.x)) < 0 ? -1 : 1 };
        vel.x = vel.y = 0;
        moved = false;
      });
      el.addEventListener("pointermove", (e) => {
        stopAnim();
        el.classList.add("is-dragging");
        if (dragging) {
          const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
          if (!moved && Math.hypot(dx, dy) > 6) {
            // Палец идёт в основном вертикально — это прокрутка страницы, карточку не трогаем
            if (dragging.touch && !free && Math.abs(dy) > Math.abs(dx)) return void (dragging = null);
            moved = true;
            try { el.setPointerCapture(e.pointerId); } catch {}
          }
          if (moved) {
            const vertical = !dragging.touch || free;
            const k = DEG_PER_W / dragging.w;
            tgt.y = dragging.sy + dx * k * dragging.flipY;
            if (vertical) tgt.x = dragging.sx - dy * k;
            // Скорость в градусах за кадр (≈16 мс) — для мягкого дотормаживания
            const dt = Math.max(1, performance.now() - dragging.t);
            const cap = (v) => Math.max(-6, Math.min(6, v));
            vel.y = cap(((e.clientX - dragging.lx) * k * 16 * dragging.flipY) / dt);
            vel.x = vertical ? cap(((dragging.ly - e.clientY) * k * 16) / dt) : 0;
            dragging.lx = e.clientX; dragging.ly = e.clientY; dragging.t = performance.now();
            thx = 0; thy = 0;
            wake();
            return;
          }
        }
        if (hover && e.pointerType === "mouse" && (!canDrag || canDrag())) {
          const r = el.getBoundingClientRect();
          lean(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
        }
      });
      const release = () => {
        // Если палец/мышь замерли перед отпусканием — без инерции
        if (dragging && performance.now() - dragging.t > 80) vel.x = vel.y = 0;
        if (!dragging || !moved) vel.x = vel.y = 0;
        if (springBack && dragging) {
          vel.x = vel.y = 0;
          tgt.y = Math.round(tgt.y / 360) * 360;
          tgt.x = 0;
        }
        dragging = null;
        el.classList.remove("is-dragging");
        lean(rest, 0);
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("pointercancel", release);
      el.addEventListener("pointerleave", () => { if (!dragging) release(); });
      // Если карточку крутили — это не клик
      el.addEventListener("click", (e) => { if (moved) e.stopImmediatePropagation(), e.preventDefault(), (moved = false); }, true);
    }

    return {
      el,
      // lazy=false — для главной карточки: грузится сразу и с высоким приоритетом
      setImages(a, b, lazy = true) {
        const imgA = $(".frame-a", front), imgB = $(".frame-b", front);
        // Меняем только src, чтобы при смене кадров не мигал чёрный фон
        if (imgA?.tagName === "IMG" && imgB?.tagName === "IMG" && !$(".custom", front)) {
          if (imgA.srcset) imgA.srcset = `${sm(a)} 400w, ${a} 780w`, imgB.srcset = `${sm(b)} 400w, ${b} 780w`;
          return void ((imgA.src = a), (imgB.src = b));
        }
        const load = lazy ? 'loading="lazy"' : 'fetchpriority="high"';
        // Полноразмерные кадры отдаём через srcset: телефону хватает копии 400 px
        const set = (src) => (src.includes("/sm/") ? "" : `srcset="${sm(src)} 400w, ${src} 780w" sizes="(max-width: 600px) 66vw, 400px"`);
        front.innerHTML = `<img class="frame-a" src="${a}" ${set(a)} alt="" width="780" height="1051" ${load}><img class="frame-b" src="${b}" ${set(b)} alt="" width="780" height="1051" ${lazy ? load : 'fetchpriority="low"'}><div class="face__lines"></div><div class="face__holo"></div><div class="face__sheen"></div>`;
      },
      // Поставить наклон сразу, без анимации (витрина двигает карточки при прокрутке)
      pose,
      // Повернуть вокруг вертикальной оси сразу (вращение на подиуме)
      spin(deg) { tgt.y = cur.y = deg; vel.y = 0; render(); },
      setCustom(html) { front.innerHTML = html; },
      setBack(src) { backImg.src = src; },
      setBadge(text) {
        $(".flip__badge", el)?.remove();
        if (text) tilt.insertAdjacentHTML("beforeend", `<span class="flip__badge">${GIFT_ICON}${esc(text)}</span>`);
      },
      // Перевернуть: force=true — на задник, false — на лицо, без аргумента — на 180° дальше
      turn(force) {
        const facing = Math.cos(rad(tgt.x)) * Math.cos(rad(tgt.y)) >= 0;
        if (force === undefined || force === facing) {
          // Доворачиваем ровно к ближайшей стороне и ещё на пол-оборота
          tgt.y = Math.round(tgt.y / 180) * 180 + 180;
          tgt.x = Math.round(tgt.x / 360) * 360;
          vel.x = vel.y = 0;
          wake();
        }
      },
      // Сразу (без анимации) поставить лицом
      reset() { tgt.x = tgt.y = cur.x = cur.y = vel.x = vel.y = 0; pose(rest); },
      // Покачать карточку: показать оба кадра
      sweep(duration = 1800) {
        stopAnim();
        const t0 = performance.now();
        const step = (t) => {
          const p = Math.min(1, (t - t0) / duration);
          pose(rest + Math.sin(p * Math.PI * 2) * 0.9 * (1 - p * 0.3));
          anim = p < 1 ? requestAnimationFrame(step) : null;
          if (!anim) pose(rest);
        };
        anim = requestAnimationFrame(step);
      },
      autoplay() {
        const t0 = performance.now();
        const loop = (t) => {
          if (!el.classList.contains("is-dragging")) {
            const s = Math.sin((t - t0) / 1300);
            lean(Math.sign(s) * Math.min(1, Math.abs(s) * 1.6) * 0.75, Math.cos((t - t0) / 2100) * 0.2);
          }
          requestAnimationFrame(loop);
        };
        if (!reduceMotion) requestAnimationFrame(loop);
      },
    };
  }

  // crops: [{x, y, z}] — сдвиг фото в % кадра и масштаб, задаются в конструкторе
  const cropCss = (c) => (c ? `transform: translate(${c.x}%, ${c.y}%) scale(${c.z})` : "");
  function customFace({ photos = [], crops = [], name, text, rarity, accent, num = "01", emptyLabel }) {
    const [a, b] = photos;
    const layerA = a ? `<img class="frame-a" src="${a}" alt="" style="${cropCss(crops[0])}">` : `<div class="custom__empty">${SILHOUETTE}</div>`;
    // Если второго кадра нет — показываем первый в «боевом» цвете, чтобы эффект было видно
    const layerB = b
      ? `<img class="frame-b" src="${b}" alt="" style="${cropCss(crops[1])}">`
      : a ? `<img class="frame-b" src="${a}" alt="" style="filter: contrast(1.25) saturate(1.5) hue-rotate(-12deg) brightness(.9); ${cropCss(crops[0])}">` : "";
    return `
      <div class="custom" style="--c:${accent}">
        <div class="custom__photo">${layerA}${layerB}</div>
        <div class="custom__frame"></div>
        <span class="custom__num">${num}</span>
        <div class="custom__top"><span class="custom__rarity">${RARITY[rarity]}</span></div>
        <div class="custom__bottom">
          <span class="custom__name">${esc(name || emptyLabel || "Твоё имя")}</span>
          <p class="custom__text">${esc(text || "Здесь будет текст о герое")}</p>
        </div>
        <div class="face__lines"></div><div class="face__holo"></div><div class="face__sheen"></div>
      </div>`;
  }

  // ---------------------------------------------------------------
  //  Общий контент из конфига
  // ---------------------------------------------------------------
  // Название в две краски, как на макете: первое слово светлое, последнее — розовое
  $$("[data-brand]").forEach((n) => {
    const words = CONFIG.brand.split(" ");
    const last = words.pop();
    n.innerHTML = `${esc(words.join(" "))} <span class="logo__accent">${esc(last)}</span>`;
  });
  $$("[data-region]").forEach((b) => {
    b.classList.toggle("is-on", b.dataset.region === REGION);
    b.setAttribute("aria-pressed", b.dataset.region === REGION);
    b.addEventListener("click", () => {
      if (b.dataset.region === REGION) return;
      try { localStorage.setItem(EN ? "regionEn" : "region", b.dataset.region); } catch {}
      track("region", { to: b.dataset.region });
      location.reload(); // все цены на странице пересчитаются в выбранной валюте
    });
  });
  $$("[data-tagline]").forEach((n) => (n.textContent = CONFIG.tagline));
  $$("[data-production]").forEach((n) => (n.textContent = CONFIG.production));
  $$("[data-price]").forEach((n) => (n.textContent = money(CONFIG.prices[n.dataset.price])));
  $$("[data-price-min]").forEach((n) => (n.textContent = money(Math.min(...Object.values(CONFIG.prices)))));
  $$("[data-tg-handle]").forEach((n) => (n.textContent = `@${CONFIG.telegramBot || CONFIG.telegram}`));
  if (PAGE === "index") document.title = `${CONFIG.brand} — ${CONFIG.tagline.toLowerCase()}`;
  // Покупатели пишут не лично Владу, а в бота — бот пересылает
  const tgUrl = `https://t.me/${CONFIG.telegramBot || CONFIG.telegram}`;
  $("#tgLink").href = tgUrl;
  $$("[data-tg-link]").forEach((a) => (a.href = tgUrl));

  // ---------------------------------------------------------------
  //  Выезжающие панели: меню, избранное, корзина
  // ---------------------------------------------------------------
  const burger = $("#burger");
  let drawer = null, drawerFrom = null;
  function openDrawer(id, from) {
    if (drawer) closeDrawer(false);
    drawer = $(id);
    drawerFrom = from;
    drawer.hidden = false;
    document.body.style.overflow = "hidden";
    from?.setAttribute("aria-expanded", true);
    $("[data-dclose]", drawer).focus();
  }
  function closeDrawer(restoreFocus = true) {
    if (!drawer) return;
    drawer.hidden = true;
    document.body.style.overflow = "";
    drawerFrom?.setAttribute("aria-expanded", false);
    if (restoreFocus) drawerFrom?.focus();
    drawer = drawerFrom = null;
  }
  $$(".drawer").forEach((d) => {
    d.addEventListener("click", (e) => {
      if (e.target === d || e.target.closest("[data-dclose]")) closeDrawer();
      else if (e.target.closest("a[href^='#']") || (PAGE === "index" && e.target.closest("a[href='./#promo']"))) closeDrawer(false);
    });
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer) closeDrawer(); });
  // Пока открыто окно или панель, Tab ходит по кругу внутри, а не по странице под ними. Порядок — сверху вниз
  const topWindow = () => ["#orderModal", "#leaveModal", "#cardEditor", "#lightbox"].map((s) => $(s)).find((w) => w && !w.hidden) || drawer;
  addEventListener("keydown", (e) => {
    const w = e.key === "Tab" && topWindow();
    if (!w) return;
    const list = $$("a[href], button, input, select, textarea", w).filter((n) => !n.disabled && n.tabIndex >= 0 && n.getClientRects().length);
    const first = list[0], last = list[list.length - 1], now = document.activeElement;
    const inside = w.contains(now);
    if (e.shiftKey ? !inside || now === first || !list.includes(now) : !inside || now === last) e.preventDefault(), (e.shiftKey ? last : first)?.focus();
  });
  burger.addEventListener("click", () => openDrawer("#menuDrawer", burger));
  // В меню видно, где ты сейчас
  $$(".menu a").forEach((a) => a.pathname === location.pathname && !a.hash && a.setAttribute("aria-current", "page"));

  // Соцсети: пока ссылки нет — честно говорим «скоро» вместо пустой страницы
  const SOCIAL = {
    instagram: { name: "Instagram", url: CONFIG.instagram },
    tiktok: { name: "TikTok", url: CONFIG.tiktok },
    telegram: { name: "Telegram", url: CONFIG.telegramChannel || tgUrl },
  };
  $("#menuSocial").innerHTML = $$(".nav__social [data-social]")
    .map((a) => a.outerHTML.replace('class="soc"', 'class="icon-btn icon-btn--label"').replace(/igG/g, "igG2").replace("</svg>", `</svg>${SOCIAL[a.dataset.social].name}`))
    .join("");
  $$("[data-social]").forEach((a) => {
    const s = SOCIAL[a.dataset.social];
    if (s.url) return (a.href = s.url);
    a.href = "#";
    a.addEventListener("click", (e) => {
      e.preventDefault();
      toast(`${s.name} скоро появится — пока пиши нам в Telegram`);
    });
  });

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    // Место — один раз, при показе: закроют окно, и сообщение не перепрыгнет сверху вниз
    t.classList.toggle("is-top", !!$(".lightbox:not([hidden]), .omodal:not([hidden])"));
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (t.hidden = true), 3200);
  }

  // ---------------------------------------------------------------
  //  Звуковые цитаты: одна дорожка за раз, плавное затухание
  // ---------------------------------------------------------------
  const Sound = (() => {
    // Две кнопки: в шапке и в окне карточки (рядом с корзиной) — состояние у них общее
    const btns = [$("#soundToggle"), $("#lbSound")].filter(Boolean);
    if (!btns.length) return { card() {}, stop() {} };
    const audio = new Audio();
    audio.preload = "none";
    // Звук включён сразу (играет, когда карточку открывают нажатием); любая из кнопок выключает его
    let on = true, src = null, fade = null, want = null;
    try { on = localStorage.getItem("sound") !== "off"; } catch {}

    const sync = () => btns.forEach((b) => {
      b.setAttribute("aria-pressed", on);
      b.setAttribute("aria-label", on ? "Выключить звук" : "Включить звук");
      b.classList.toggle("is-playing", on && !audio.paused);
    });
    ["play", "pause", "ended"].forEach((ev) => audio.addEventListener(ev, sync));

    // На iPhone громкость менять нельзя (audio.volume всегда 1), поэтому затухание там
    // не работает — звук останавливаем сразу, а на остальных плавно, но не дольше 300 мс
    let hard = null;
    function stop() {
      clearInterval(fade);
      clearTimeout(hard);
      src = null;
      if (audio.paused) return;
      const v0 = audio.volume;
      audio.volume = Math.max(0, v0 - 0.1);
      if (audio.volume === v0) return void (audio.pause(), (audio.currentTime = 0));
      fade = setInterval(() => {
        audio.volume = Math.max(0, audio.volume - 0.1);
        if (audio.volume === 0) clearInterval(fade), audio.pause();
      }, 30);
      hard = setTimeout(() => { clearInterval(fade); audio.pause(); }, 320);
    }
    // Ушли со страницы, свернули браузер — тишина
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
    addEventListener("pagehide", () => stop());

    function play(next) {
      if (!on || !next) return;
      clearInterval(fade);
      clearTimeout(hard);
      audio.volume = 1;
      if (src === next && !audio.paused) return;
      src = next;
      audio.src = next;
      audio.play().catch(() => {});
    }

    btns.forEach((b) => b.addEventListener("click", () => {
      on = !on;
      try { localStorage.setItem("sound", on ? "on" : "off"); } catch {}
      if (!on) stop();
      else if (want) play(want);  // включили в окне карточки — сразу её цитата
      sync();
    }));
    sync();
    return {
      // Открыта карточка: есть озвучка — кнопка в окне видна, и звук играет, если не выключен
      card(quote) {
        want = quote || null;
        const lbBtn = $("#lbSound");
        if (lbBtn) lbBtn.hidden = !want;
        want ? play(want) : stop();
      },
      // Окно закрыли — тишина
      stop() { want = null; stop(); },
    };
  })();

  // Все готовые карточки (персонаж × версия)
  const WORKS = CHARACTERS.flatMap((c) =>
    rarityOrder(Object.keys(c.variants)).map((rarity) => ({ c, rarity, a: c.variants[rarity][0], b: c.variants[rarity][1] }))
  );
  // Порядок карточек в коллекции, заданный в админке перетаскиванием. Карточки, которых нет в списке
  // (добавлены позже), — в конце, в обычном порядке
  Object.entries(window.CARD_ORDER || {}).forEach(([uid, keys]) => {
    if (!Array.isArray(keys)) return;
    const pos = new Map(keys.map((k, i) => [k, i]));
    const slots = [];
    WORKS.forEach((w, i) => w.c.universe === uid && slots.push(i));
    const sorted = slots.map((i, n) => ({ w: WORKS[i], n }))
      .sort((a, b) => (pos.has(workKey(a.w)) ? pos.get(workKey(a.w)) : 1e6 + a.n) - (pos.has(workKey(b.w)) ? pos.get(workKey(b.w)) : 1e6 + b.n));
    slots.forEach((i, n) => (WORKS[i] = sorted[n].w));
  });

  // Номер карты — как напечатан на ней: по порядку героев в серии, исключения — в CARD_NUMBERS (heroes.js)
  UNIVERSES.forEach((u) => [...new Set(WORKS.filter((w) => w.c.universe === u.id).map((w) => w.c))]
    .forEach((c, i) => (c.num = (window.CARD_NUMBERS || {})[c.id] || i + 1)));
  // Первая карта серии: наименьший номер, при равенстве — обычная версия, затем порядок каталога
  const RANK = Object.keys(RARITY);
  const firstWork = (uid) => WORKS.filter((w) => w.c.universe === uid)
    .sort((x, y) => x.c.num - y.c.num || RANK.indexOf(x.rarity) - RANK.indexOf(y.rarity))[0];
  const inSeries = (uid) => WORKS.filter((w) => w.c.universe === uid).length;

  // ---------------------------------------------------------------
  //  Упаковка серии: одна и та же на главной и в каталоге.
  //  За ней стоит первая карта серии — peek() один раз приподнимает её и возвращает внутрь
  // ---------------------------------------------------------------
  const noPack = (u) => `<span class="bst__pack bst__pack--none"><b>${esc(u.short || u.name)}</b></span>`;
  const BV = "?v=2";  // менять при замене картинок в assets/boosters
  const booster = (u, sizes, lazy = true) => `<span class="bst" data-bst="${u.id}"><span class="bst__in"><img class="bst__card" alt="" width="400" height="539" draggable="false" hidden>${u.booster
    ? `<img class="bst__pack" src="assets/boosters/sm/${u.booster}.webp${BV}" srcset="assets/boosters/sm/${u.booster}.webp${BV} 340w, assets/boosters/${u.booster}.webp${BV} 640w" sizes="${sizes}" alt="" width="678" height="1062" draggable="false"${lazy ? ' loading="lazy"' : ""}>` : noPack(u)}</span></span>`;
  // Картинка упаковки не загрузилась — нейтральная заглушка с названием серии
  document.addEventListener("error", (e) => {
    const x = e.target;
    if (x.classList?.contains("bst__pack")) x.outerHTML = noPack(uni(x.closest(".bst").dataset.bst));
    if (x.classList?.contains("bst__card")) x.remove();  // нет карты — показывать нечего
  }, true);
  const peekStop = (root = document) => $$(".bst.is-peek", root).forEach((b) => b.classList.remove("is-peek"));
  let peekTurn = 0;
  async function peek(el) {
    const card = el && $(".bst__card", el), w = el && firstWork(el.dataset.bst);
    if (reduceMotion || !card || !w || el.classList.contains("is-peek")) return;
    const turn = ++peekTurn;
    if (!card.getAttribute("src")) card.src = sm(w.a), card.hidden = false;
    try { await card.decode(); } catch { return; }
    if (turn !== peekTurn || !el.isConnected) return;  // пока карта грузилась, серию уже сменили
    peekStop();
    el.classList.add("is-peek");
  }
  document.addEventListener("animationend", (e) => { if (e.animationName === "bst-in") e.target.closest(".bst")?.classList.remove("is-peek"); });
  const canHover = matchMedia("(hover: hover)").matches;

  // ---------------------------------------------------------------
  //  Первый экран: упаковки по кругу
  // ---------------------------------------------------------------
  if ($("#hxStage")) (() => {
    const stage = $("#hxStage"), N = UNIVERSES.length;
    let at = Math.max(0, UNIVERSES.findIndex((u) => u.booster === "naruto")), timer = null, drag = null, moved = false;
    if (!N) return;
    stage.innerHTML = UNIVERSES.map((u) => `<a class="hx__slide" href="catalog/${u.id}" draggable="false" aria-label="${esc(`Коллекция ${u.name}`)}">${booster(u, "(max-width: 899px) 52vw, 290px", false)}</a>`).join("");
    $("#hxBg").innerHTML = UNIVERSES.map((u) => `<i data-bg="${u.booster || ""}" style="--c:${u.glow || u.accent}"></i>`).join("");
    $("#hxDots").innerHTML = UNIVERSES.map(() => "<i></i>").join("");
    const slides = $$(".hx__slide", stage), bgs = $$("#hxBg i"), dots = $$("#hxDots i");
    // Кратчайшее расстояние до центра по кругу
    const dist = (i, off = 0) => { let d = (i - at + off) % N; if (d > N / 2) d -= N; if (d < -N / 2) d += N; return d; };
    function place(off = 0) {
      slides.forEach((sl, i) => {
        const d = dist(i, off), a = Math.min(Math.abs(d), 2);
        sl.style.setProperty("--d", d.toFixed(3));
        sl.style.setProperty("--a", Math.min(a, 1).toFixed(3));
        sl.style.zIndex = 5 - Math.round(a * 2);
        sl.classList.toggle("is-off", Math.abs(d) > 1.55);
        sl.classList.toggle("is-far", Math.abs(d) > 2.1);
      });
    }
    const cap = $(".hx__cap");
    function show() {
      if (!reduceMotion && stage.classList.contains("is-ready")) cap.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "ease-out" });
      const u = UNIVERSES[at], n = inSeries(u.id), list = WORKS.filter((w) => w.c.universe === u.id);
      slides.forEach((sl, i) => {
        sl.classList.toggle("is-on", i === at);
        sl.tabIndex = i === at ? 0 : -1;
        i === at ? sl.removeAttribute("aria-hidden") : sl.setAttribute("aria-hidden", "true");
      });
      dots.forEach((d, i) => d.classList.toggle("is-on", i === at));
      [at, (at + 1) % N, (at + N - 1) % N].forEach((i) => { const b = bgs[i]; if (b.dataset.bg && !b.style.backgroundImage) b.style.backgroundImage = `url(assets/boosters/bg/${b.dataset.bg}.webp)`; });
      bgs.forEach((b, i) => b.classList.toggle("is-on", i === at));
      $("#hxName").textContent = u.short || u.name;
      $("#hxMeta").innerHTML = n ? `<span>${plural(n, "карточка", "карточки", "карточек")}</span><i aria-hidden="true"></i><span>от ${money(Math.min(...list.map((w) => CONFIG.prices[w.rarity])))}</span>` : "<span>Карточки под заказ</span>";
      $("#hxOpen").href = `catalog/${u.id}`;
      place();
    }
    // Показ карты: таймер прежней серии отменяем
    const later = (ms) => { clearTimeout(timer); timer = setTimeout(() => drag || document.hidden || peek($(".bst", slides[at])), ms); };
    const quiet = () => { clearTimeout(timer); peekTurn++; peekStop(stage); };
    function go2(k) {
      if (!k) return place();
      quiet();
      at = (at + k + N * 2) % N;
      show();
      if (!canHover) later(900);
    }
    $$("[data-hx]").forEach((b) => b.addEventListener("click", () => go2(+b.dataset.hx)));
    stage.addEventListener("keydown", (e) => {
      const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (k) e.preventDefault(), go2(k), slides[at].focus({ preventScroll: true });
    });
    // Свайп: вертикальный жест остаётся за страницей (touch-action: pan-y), горизонтальный листает
    const step = () => slides[0].offsetWidth * parseFloat(getComputedStyle(stage).getPropertyValue("--gap"));
    stage.addEventListener("pointerdown", (e) => { if (e.button > 0 || !e.isPrimary) return; moved = false; drag = { id: e.pointerId, x: e.clientX, t: e.timeStamp, off: 0 }; });
    addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!moved && Math.abs(dx) < 8) return;
      if (!moved) moved = true, stage.classList.add("is-drag"), quiet();
      if (!drag.w) drag.w = step();  // ширину меряем один раз за жест, а двигаем не чаще кадра
      drag.off = Math.max(-1, Math.min(1, dx / drag.w));
      if (!drag.raf) drag.raf = requestAnimationFrame(() => { if (drag) drag.raf = 0, place(drag.off); });
    });
    const drop = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { off, t } = drag, fast = e.timeStamp - t < 260 && Math.abs(off) > 0.08;
      drag = null;
      stage.classList.remove("is-drag");
      if (moved) go2(e.type === "pointerup" && (Math.abs(off) > 0.22 || fast) ? -Math.sign(off) : 0);
    };
    ["pointerup", "pointercancel"].forEach((t) => addEventListener(t, drop));
    stage.addEventListener("click", (e) => {
      const i = slides.indexOf(e.target.closest(".hx__slide"));
      if (i < 0) return;
      if (moved) return void ((moved = false), e.preventDefault());  // это был свайп, а не нажатие
      if (i !== at) e.preventDefault(), go2(Math.sign(dist(i)));
    });
    if (canHover) stage.addEventListener("pointerover", (e) => {
      const sl = e.target.closest(".hx__slide");
      if (sl && !sl.contains(e.relatedTarget) && sl === slides[at] && !drag) clearTimeout(timer), peek($(".bst", sl));
    });
    stage.addEventListener("focusin", (e) => { if (e.target === slides[at] && e.target.matches(":focus-visible")) later(150); });
    show();
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add("is-ready")));
    later(1100);
  })();

  // ---------------------------------------------------------------
  //  Конструктор
  // ---------------------------------------------------------------
  // Конструктор есть только на странице /builder
  const initBuilder = () => {
  const state = {
    recipient: "self", giftName: "",
    mode: "character",
    universe: "berserk", character: "guts", otherChar: "",
    rarity: "special",
    photos: [null, null], crops: [{ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 1 }], photoName: "", photoText: "", style: "berserk",
    back: "series", backPhoto: null, // задник: "series" — как у серии, id коллекции или "own" — своё фото
    qty: 1,
  };
  // «Берсерк» могли скрыть через бота — тогда начинаем с первой доступной коллекции
  if (!uni(state.universe)) {
    state.universe = state.style = UNIVERSES[0].id;
    state.character = (CHARACTERS.find((c) => c.universe === state.universe) || { id: "other" }).id;
  }
  const preview = Flip($("#previewCard"), { free: true });
  // Готовые фразы для карточки — их можно взять как есть или поправить под себя
  const PHRASES = [
    "Я не сдамся, пока бьётся сердце.",
    "Сильнее всего тот, кто встаёт после падения.",
    "Мечта стоит любой цены.",
    "Защищу тех, кто мне дорог.",
    "Мой путь — мои правила.",
  ];
  const heroAbout = () => (state.mode === "character" && state.character !== "other" ? char(state.character).about || "" : "");
  function renderPhrases() {
    const about = heroAbout();
    const list = [about && ["Фраза героя", about], ...PHRASES.map((p) => [p, p])].filter(Boolean);
    $("#phraseChips").innerHTML = list.map(([label, text]) =>
      `<button type="button" class="phrase__chip ${state.photoText && state.photoText === text.slice(0, 180).trim() ? "is-on" : ""}" data-phrase="${esc(text)}">${esc(label)}</button>`).join("");
    const fixed = state.mode === "character" && state.character !== "other";
    $("#phraseNote").textContent = fixed
      ? "Оставь поле пустым — будет фраза, как на карточке. Своя фраза заменит её при печати."
      : "Фраза встанет внизу карточки — превью меняется сразу.";
  }
  $("#phraseChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-phrase]");
    if (!b) return;
    $("#photoText").value = b.dataset.phrase.slice(0, 180);
    $("#photoText").dispatchEvent(new Event("input"));
    $("#photoText").focus();
  });

  function segSet(group, value) {
    $$(`[data-group="${group}"] button`).forEach((b) => b.classList.toggle("is-on", b.dataset.value === value));
    $$(`[data-show-when^="${group}="]`).forEach((r) => r.classList.toggle("is-open", r.dataset.showWhen === `${group}=${value}`));
  }

  $$(".seg").forEach((seg) =>
    seg.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn || btn.disabled) return;
      state[seg.dataset.group] = btn.dataset.value;
      render();
    })
  );

  function renderUniverseChips() {
    $("#universeChips").innerHTML = UNIVERSES.map((u) =>
      `<button type="button" class="chip ${u.id === state.universe ? "is-on" : ""}" data-u="${u.id}"><img src="${u.icon}" alt="" width="128" height="128" loading="lazy">${esc(u.short || u.name)}</button>`
    ).join("");
    $("#styleChips").innerHTML = UNIVERSES.map((u) =>
      `<button type="button" class="chip ${u.id === state.style ? "is-on" : ""}" data-s="${u.id}"><img src="${u.icon}" alt="" width="128" height="128" loading="lazy">${esc(u.short || u.name)}</button>`
    ).join("");
  }
  $("#universeChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-u]");
    if (!b) return;
    state.universe = b.dataset.u;
    const first = CHARACTERS.find((c) => c.universe === state.universe);
    state.character = first ? first.id : "other";
    render();
  });
  $("#styleChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-s]");
    if (!b) return;
    state.style = b.dataset.s;
    render();
  });

  function renderCharacterGrid() {
    const list = CHARACTERS.filter((c) => c.universe === state.universe);
    $("#characterGrid").innerHTML =
      list.map((c) => {
        const [a] = c.variants[state.rarity] || c.variants.special || c.variants.common; // миниатюра — в выбранной версии
        return `<button type="button" class="pick__item ${c.id === state.character ? "is-on" : ""}" data-c="${c.id}"><span class="pick__img"><img src="${sm(a)}" alt="" width="400" height="539" loading="lazy"></span><span class="pick__name">${esc(c.name)}</span></button>`;
      }).join("") +
      `<button type="button" class="pick__item pick__item--other ${state.character === "other" ? "is-on" : ""}" data-c="other"><span class="pick__img"><b>+</b></span><span class="pick__name">${list.length ? "Другой" : "Любой"}</span></button>`;
    $("#otherCharBox").classList.toggle("is-open", state.character === "other");
  }
  $("#characterGrid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]");
    if (!b) return;
    state.character = b.dataset.c;
    render();
    if (state.character === "other") $("#otherChar").focus();
  });

  // Доступные версии для текущего выбора
  function availableRarities() {
    if (state.mode === "photo") return ["special"]; // у карточки по фото одна цена — выбор версии скрыт
    if (state.character === "other") return ["special"];
    return Object.keys(char(state.character).variants);
  }

  function unitPrice() {
    // Индивидуальная карточка (по фото или свой персонаж под заказ) — по одной цене
    return state.mode === "photo" || state.character === "other" ? CONFIG.prices.custom : CONFIG.prices[state.rarity];
  }

  function describeCard() {
    if (state.mode === "photo") return `По фото: ${state.photoName || "без имени"}, стиль «${uni(state.style).name}»`;
    const u = uni(state.universe).name;
    if (state.character === "other") return `${state.otherChar || "Персонаж не указан"} (под заказ), ${u}`;
    return `${char(state.character).name}, ${u}`;
  }

  // ---- Задник: как у серии, рубашка любой коллекции или свой
  const seriesUni = () => uni(state.mode === "photo" ? state.style : state.universe);
  const backSrc = () => state.back === "own" && state.backPhoto ? state.backPhoto
    : state.back !== "series" && uni(state.back) ? uni(state.back).back : seriesUni().back;
  const backName = () => state.back === "own" && state.backPhoto ? "свой — фото приложено к заказу последним"
    : state.back !== "series" && uni(state.back) ? `рубашка коллекции «${uni(state.back).name}»` : `как у серии «${seriesUni().name}»`;
  function renderBacks() {
    const item = (key, src, label, extra = "") =>
      `<button type="button" role="radio" class="pick__item backs__item ${state.back === key ? "is-on" : ""} ${extra}" data-back="${key}" aria-checked="${state.back === key}">
        <span class="pick__img">${src ? `<img src="${src}" alt="" loading="lazy">` : "<b>+</b>"}</span><span class="pick__name">${label}</span></button>`;
    // «Свой задник» — сразу вторым, чтобы не листать до него через все коллекции
    $("#backPick").innerHTML = item("series", seriesUni().back, "Как у серии")
      + item("own", state.backPhoto, "Свой задник", "pick__item--other")
      + UNIVERSES.map((u) => item(u.id, u.back, esc(u.short || u.name))).join("");
  }
  $("#backPick").addEventListener("click", (e) => {
    const b = e.target.closest("[data-back]");
    if (!b) return;
    if (b.dataset.back === "own" && (!state.backPhoto || state.back === "own")) return $("#backFile").click();
    state.back = b.dataset.back;
    renderBacks();
    renderPreview();
    renderSummary();
    preview.turn(true); // сразу показать обратную сторону
  });
  $("#backFile").addEventListener("change", (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type) || /svg/.test(file.type)) return toast("Это не фото — выбери картинку JPG, PNG или HEIC");
    if (file.size > 25 * 1024 * 1024) return toast("Фото больше 25 МБ — выбери поменьше");
    if (state.backPhoto) URL.revokeObjectURL(state.backPhoto);
    state.backPhoto = URL.createObjectURL(file);
    state.back = "own";
    track("builder", { step: "own_back" });
    renderBacks();
    renderPreview();
    renderSummary();
    preview.turn(true);
  });

  function renderPreview() {
    if (state.mode === "character" && state.character !== "other") {
      const [a, b] = char(state.character).variants[state.rarity];
      preview.setImages(a, b);
      preview.setBack(backSrc());
    } else if (state.mode === "character") {
      const u = uni(state.universe);
      preview.setCustom(customFace({
        name: state.otherChar, emptyLabel: "Твой герой",
        text: state.photoText || "Арт нарисуем специально под заказ", rarity: state.rarity, accent: u.accent,
      }));
      preview.setBack(backSrc());
    } else {
      const u = uni(state.style);
      preview.setCustom(customFace({
        photos: state.photos, crops: state.crops, name: state.photoName, text: state.photoText,
        rarity: state.rarity, accent: u.accent,
      }));
      preview.setBack(backSrc());
    }
    preview.setBadge(state.recipient === "gift" ? state.giftName || "Подарок" : "");
    renderEditor();
  }

  // Индивидуальная карточка — по фото или свой персонаж «под заказ»
  const isCustom = () => state.mode === "photo" || state.character === "other";
  // Акция 2+1: за каждые 2 индивидуальные карточки — любая карточка каталога в подарок (вместо 4+1)
  const gifts21 = () => (CONFIG.promo21 !== false && isCustom() ? Math.floor(state.qty / 2) : 0);
  const p41 = () => (isCustom() ? { free: 0, discount: 0, total: unitPrice() * state.qty } : promo41(unitPrice(), state.qty));
  const giftName = () => {
    const w = WORKS[+$("#gift21Card").value] || WORKS[0];
    return `${w.c.name}, ${uni(w.c.universe).short || uni(w.c.universe).name} (${RARITY[w.rarity].toLowerCase()})`;
  };
  $("#gift21Card").innerHTML = WORKS.map((w, i) => `<option value="${i}">${esc(w.c.name)} — ${esc(uni(w.c.universe).short || uni(w.c.universe).name)}, ${RARITY[w.rarity].toLowerCase()}</option>`).join("");
  $("#gift21Card").addEventListener("change", () => renderSummary());
  const gift21Line = () => {
    const n = gifts21();
    if (!n) return null;
    return n === 1 ? `в подарок: ${giftName()}` : `в подарок ${n} карточки из каталога (первая: ${giftName()}, остальные выберем в чате)`;
  };

  function renderSummary() {
    const g = gifts21();
    $("#gift21").hidden = !g;
    if (g) $("#gift21Text").textContent = g === 1 ? "— выбери карточку из каталога, она будет бесплатно." : `— тебе положено ${g} подарочные карточки: первую выбери здесь, остальные — в чате.`;
    const rows = [
      ["Карточка", describeCard()],
      state.mode === "photo" ? null : ["Версия", RARITY[state.rarity]],
      state.photoText ? ["Фраза", state.photoText] : null,
      state.back !== "series" ? ["Задник", state.back === "own" ? "свой" : uni(state.back)?.short || uni(state.back)?.name] : null,
      ["Количество", `${state.qty} × ${money(unitPrice())}`],
      p41().free ? ["Акция 4+1", mystery(p41().free)] : null,
      g ? ["Акция 2+1", gift21Line()] : null,
    ].filter(Boolean);
    $("#summaryRows").innerHTML = rows.map(([k, v]) => `<div class="${k.startsWith("Акция") ? "is-promo" : ""}"><span>${k}</span><b>${esc(v)}</b></div>`).join("");
    $("#total").textContent = money(p41().total);
  }

  // Миниатюра и сумма в нижней панели (мобильные)
  function renderBar() {
    let thumb = "";
    if (state.mode === "character" && state.character !== "other") thumb = sm(char(state.character).variants[state.rarity][0]);
    else if (state.mode === "photo" && state.photos[0]) thumb = state.photos[0];
    // Нет своей картинки — показываем рубашку серии, а не плоский цветной квадрат
    const back = uni(state.mode === "photo" ? state.style : state.universe).back;
    $("#mbarThumb").style.backgroundImage = `url("${thumb || back}")`;
    $("#mbarThumb").style.backgroundColor = "#000";
    $("#mbarTitle").textContent = describeCard();
    $("#mbarTotal").textContent = money(p41().total);
  }

  function render() {
    const avail = availableRarities();
    if (!avail.includes(state.rarity)) state.rarity = avail[avail.length - 1];
    $$('[data-group="rarity"] button').forEach((b) => (b.disabled = !avail.includes(b.dataset.value)));
    $("#rarityNote").textContent =
      avail.length === 1 ? (state.character === "other" ? "Персонажи под заказ делаются в особой версии." : (avail[0] === "bonus" ? "У этого персонажа есть только бонусная версия." : `У этого персонажа есть только ${RARITY[avail[0]].toLowerCase()} версия.`)) : "";

    ["mode", "rarity"].forEach((g) => segSet(g, state[g]));
    $("#rarityField").hidden = state.mode === "photo";
    renderUniverseChips();
    renderCharacterGrid();
    renderBacks();
    renderPhrases();
    renderPreview();
    renderCropper();
    renderSummary();
    renderBar();
    $("#qty").textContent = state.qty;
  }

  // Текстовые поля
  [["otherChar", "otherChar"], ["photoName", "photoName"], ["photoText", "photoText"]].forEach(([id, key]) =>
    $("#" + id).addEventListener("input", (e) => {
      state[key] = e.target.value.trim();
      renderPreview();
      renderSummary();
      renderBar();
      if (key === "otherChar") renderCharacterGrid();
      if (key === "photoText") renderPhrases();
    })
  );


  // ---- «Собери карточку сам»: плашка или нажатие на превью открывают большую карточку,
  // которую редактируют прямо пальцем: фото добавляется нажатием, двигается и увеличивается,
  // имя и текст печатаются прямо на ней. Всё пишется в поля режима «по фото».
  // var: renderPreview может вызвать renderEditor раньше этой строки
  var ce = $("#cardEditor");
  var ceSlot = 0;
  function renderEditor() {
    if (!ce || ce.hidden) return;
    const src = state.photos[ceSlot], c = state.crops[ceSlot];
    $("#ceImg").hidden = !src;
    if (src) {
      if ($("#ceImg").getAttribute("src") !== src) $("#ceImg").src = src;
      $("#ceImg").style.transform = cropCss(c).replace("transform: ", "");
      $("#ceZoom").value = c.z;
    }
    $("#ceAdd").hidden = !!src;
    $("#ceAddText").textContent = ceSlot ? "Нажми, чтобы добавить второй кадр" : "Нажми, чтобы добавить фото";
    $("#ceTools").hidden = !src;
    $("#ceLive").style.setProperty("--c", uni(state.style).accent);
    $$("[data-ceslot]", ce).forEach((b) => {
      const on = +b.dataset.ceslot === ceSlot;
      b.classList.toggle("is-on", on);
      b.classList.toggle("is-set", !!state.photos[+b.dataset.ceslot]);
      b.setAttribute("aria-selected", on);
    });
  }
  const pickPhoto = () => $(`.upload input[data-slot="${ceSlot}"]`).click();
  function openEditor(focus) {
    if (state.mode !== "photo") { state.mode = "photo"; render(); }
    $("#ceName").value = $("#photoName").value;
    $("#ceText").value = $("#photoText").value;
    ceSlot = 0;
    ce.hidden = false;
    document.body.style.overflow = "hidden";
    $("#editHint").classList.add("is-used");
    track("builder", { step: "card_editor" });
    renderEditor();
    if (focus === "text") setTimeout(() => $("#ceText").focus(), 60);
    else if (focus === "name") setTimeout(() => $("#ceName").focus(), 60);
  }
  function closeEditor() {
    ce.hidden = true;
    document.body.style.overflow = "";
    $(".preview").scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    preview.sweep();
  }
  if (ce) {
    $("#previewCard").addEventListener("click", (e) => {
      const t = e.target;
      openEditor(t.closest(".custom__text") ? "text" : t.closest(".custom__name") ? "name" : null);
    });
    $("#editHint").addEventListener("click", () => openEditor(null));
    [["ceName", "photoName"], ["ceText", "photoText"]].forEach(([from, to]) =>
      $("#" + from).addEventListener("input", (e) => {
        $("#" + to).value = e.target.value;
        $("#" + to).dispatchEvent(new Event("input"));
      }));
    // Enter в имени — к тексту; в тексте переносы строк не нужны
    $("#ceName").addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(), $("#ceText").focus(); });
    $("#ceText").addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(), e.target.blur(); });
    $$("[data-ceslot]", ce).forEach((b) => b.addEventListener("click", () => { ceSlot = +b.dataset.ceslot; cropSlot = ceSlot; renderEditor(); renderCropper(); }));
    $("#ceAdd").addEventListener("click", pickPhoto);
    $("#ceReplace").addEventListener("click", pickPhoto);
    $("#ceZoom").addEventListener("input", () => { const c = state.crops[ceSlot]; c.z = +$("#ceZoom").value; clampCrop(c); applyCrop(); });
    // Двигаем фото пальцем прямо на карточке; двумя пальцами — увеличиваем
    const photo = $("#cePhoto"), pts = new Map();
    let drag = null;
    const begin = () => {
      const [a, b] = [...pts.values()];
      drag = { c: { ...state.crops[ceSlot] }, w: photo.clientWidth, h: photo.clientHeight, a: { ...a }, d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 };
    };
    photo.addEventListener("pointerdown", (e) => {
      if (!state.photos[ceSlot] || e.target.closest(".ce-add")) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      photo.setPointerCapture(e.pointerId);
      begin();
    });
    photo.addEventListener("pointermove", (e) => {
      if (!drag || !pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const c = state.crops[ceSlot], [a, b] = [...pts.values()];
      if (b && drag.d) c.z = Math.max(1, Math.min(3, drag.c.z * (Math.hypot(b.x - a.x, b.y - a.y) / drag.d)));
      const lim = 50 * (c.z - 1) + 3;
      c.x = Math.max(-lim, Math.min(lim, drag.c.x + ((a.x - drag.a.x) / drag.w) * 100));
      c.y = Math.max(-lim, Math.min(lim, drag.c.y + ((a.y - drag.a.y) / drag.h) * 100));
      applyCrop();
    });
    ["pointerup", "pointercancel"].forEach((ev) => photo.addEventListener(ev, (e) => {
      pts.delete(e.pointerId);
      if (pts.size) begin(); else drag = null;
    }));
    photo.addEventListener("wheel", (e) => {
      if (!state.photos[ceSlot]) return;
      e.preventDefault();
      const c = state.crops[ceSlot];
      c.z = Math.max(1, Math.min(3, c.z - e.deltaY * 0.002));
      clampCrop(c);
      applyCrop();
    }, { passive: false });
    $$("[data-ceclose]", ce).forEach((b) => b.addEventListener("click", closeEditor));
    ce.addEventListener("click", (e) => { if (e.target === ce) closeEditor(); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !ce.hidden) closeEditor(); });
    $("#ceOrder").addEventListener("click", () => {
      if (!state.photos[0]) { ceSlot = 0; renderEditor(); return toast("Добавь хотя бы первый кадр — без него карточку не нарисовать"); }
      ce.hidden = true;
      document.body.style.overflow = "";
      $("#orderBtn").click();
    });
  }

  // Загрузка фото (только локально, в браузере)
  $$(".upload input").forEach((input) =>
    input.addEventListener("change", () => {
      const file = input.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type) || /svg/.test(file.type)) {
        input.value = "";
        return toast("Это не фото — выбери картинку JPG, PNG или HEIC");
      }
      if (file.size > 25 * 1024 * 1024) {
        input.value = "";
        return toast("Фото больше 25 МБ — выбери поменьше");
      }
      const slot = +input.dataset.slot;
      if (state.photos[slot]) URL.revokeObjectURL(state.photos[slot]);
      state.photos[slot] = URL.createObjectURL(file);
      state.crops[slot] = { x: 0, y: 0, z: 1 };
      cropSlot = slot;
      const thumb = $(".upload__img", input.closest(".upload"));
      thumb.style.backgroundImage = `url(${state.photos[slot]})`;
      thumb.textContent = " ";
      renderCropper();
      renderPreview();
      renderBar();
      if (slot === 1) preview.sweep();
    })
  );

  // ---- Кадрирование фото: тянешь фото в окошке формата карточки, ползунок — масштаб
  const cropBox = $("#cropper"), cropView = $("#cropView"), cropImg = $("#cropImg"), cropZoom = $("#cropZoom");
  let cropSlot = 0;
  function renderCropper() {
    const has = state.photos.some(Boolean);
    cropBox.hidden = !has;
    if (!has) return;
    if (!state.photos[cropSlot]) cropSlot = state.photos[0] ? 0 : 1;
    $$("#cropSlots [data-cs]").forEach((b) => {
      b.hidden = !state.photos[+b.dataset.cs];
      b.classList.toggle("is-on", +b.dataset.cs === cropSlot);
    });
    const c = state.crops[cropSlot];
    cropImg.src = state.photos[cropSlot];
    cropImg.style.transform = cropCss(c).replace("transform: ", "");
    cropZoom.value = c.z;
  }
  const applyCrop = () => { renderCropper(); renderPreview(); };
  $("#cropSlots").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cs]");
    if (b) cropSlot = +b.dataset.cs, renderCropper();
  });
  const clampCrop = (c) => { const lim = 50 * (c.z - 1) + 3; c.x = Math.max(-lim, Math.min(lim, c.x)); c.y = Math.max(-lim, Math.min(lim, c.y)); };
  cropZoom.addEventListener("input", () => { const c = state.crops[cropSlot]; c.z = +cropZoom.value; clampCrop(c); applyCrop(); });
  $("#cropReset").addEventListener("click", () => { state.crops[cropSlot] = { x: 0, y: 0, z: 1 }; applyCrop(); });
  let cropDrag = null;
  cropView.addEventListener("pointerdown", (e) => {
    cropDrag = { x: e.clientX, y: e.clientY, c: { ...state.crops[cropSlot] }, w: cropView.clientWidth, h: cropView.clientHeight };
    cropView.setPointerCapture(e.pointerId);
  });
  cropView.addEventListener("pointermove", (e) => {
    if (!cropDrag) return;
    // Фото всегда закрывает рамку целиком: сдвиг не больше «запаса» от увеличения
    const c = state.crops[cropSlot], lim = 50 * (cropDrag.c.z - 1) + 3;
    c.x = Math.max(-lim, Math.min(lim, cropDrag.c.x + ((e.clientX - cropDrag.x) / cropDrag.w) * 100));
    c.y = Math.max(-lim, Math.min(lim, cropDrag.c.y + ((e.clientY - cropDrag.y) / cropDrag.h) * 100));
    applyCrop();
  });
  ["pointerup", "pointercancel"].forEach((ev) => cropView.addEventListener(ev, () => (cropDrag = null)));
  // Колёсико мыши — масштаб
  cropView.addEventListener("wheel", (e) => {
    e.preventDefault();
    const c = state.crops[cropSlot];
    c.z = Math.max(1, Math.min(3, c.z - e.deltaY * 0.002));
    clampCrop(c);
    applyCrop();
  }, { passive: false });

  $$("[data-qty]").forEach((b) =>
    b.addEventListener("click", () => {
      state.qty = Math.min(50, Math.max(1, state.qty + +b.dataset.qty));
      render();
    })
  );

  $("#tiltBtn").addEventListener("click", () => { preview.turn(false); preview.sweep(); });
  $("#turnBtn").addEventListener("click", () => preview.turn());

  // Нижняя панель видна, пока пользователь внутри конструктора, но блок с итогом не на экране
  const mbar = $("#mbar");
  const seen = { builder: false, summary: false, preview: false };
  const syncBar = () => {
    const on = seen.builder && !seen.summary && !seen.preview;
    mbar.classList.toggle("is-on", on);
    mbar.inert = !on; // скрытая панель не должна ловить фокус с клавиатуры
  };
  const barIO = new IntersectionObserver((entries) => {
    entries.forEach((en) => (seen[en.target.dataset.bar] = en.isIntersecting));
    syncBar();
  });
  [["#builder", "builder"], [".summary", "summary"], [".preview", "preview"]].forEach(([s, k]) => {
    $(s).dataset.bar = k;
    barIO.observe($(s));
  });
  $("#mbarThumb").addEventListener("click", () => $(".preview").scrollIntoView({ block: "center" }));
  $("#mbarOrder").addEventListener("click", () => $("#orderBtn").click());

  $("#orderBtn").addEventListener("click", () => {
    if (state.mode === "photo" && !state.photos[0]) {
      toast("Загрузи хотя бы одно фото — без него карточку не нарисовать");
      return $("#up1").scrollIntoView({ block: "center" });
    }
    sendOrder([
      `Привет! Хочу заказать карточку:`,
      `• Карточка: ${describeCard()}`,
      state.mode === "photo" ? null : `• Версия: ${RARITY[state.rarity]}`,
      state.mode === "photo" ? `• Имя персонажа: ${state.photoName || "не указано"}` : null,
      state.photoText ? `• ${state.mode === "photo" ? "Описание персонажа" : heroAbout() ? "Своя фраза вместо фразы с карточки" : "Фраза на карточке"}: ${state.photoText}` : null,
      `• Задник: ${backName()}`,
      `• Количество: ${state.qty}`,
      promoLine(p41()),
      gifts21() ? `• Акция 2+1: ${gift21Line()}` : null,
      `• Сумма: ${money(p41().total)}`,
    ], {
      // Свой задник — последним фото, без кадрирования
      photos: [...(state.mode === "photo" ? state.photos : [null, null]), state.back === "own" ? state.backPhoto : null],
      crops: state.mode === "photo" ? [...state.crops, null] : null,
    });
  });

  // С других страниц сюда приходят с готовым выбором в адресе:
  //   ?c=guts&r=special&q=2 — карточка из каталога, ?other=Имя&u=aot — свой персонаж,
  //   ?preset=common|special|photo — кнопка «Выбрать» на странице цен
  const qp = new URLSearchParams(location.search);
  const pc = char(qp.get("c"));
  if (pc) Object.assign(state, { mode: "character", universe: pc.universe, character: pc.id, rarity: pc.variants[qp.get("r")] ? qp.get("r") : state.rarity, qty: Math.min(50, Math.max(1, Math.floor(+qp.get("q")) || 1)) });
  if (qp.has("other")) {
    Object.assign(state, { mode: "character", universe: uni(qp.get("u")) ? qp.get("u") : state.universe, character: "other", otherChar: qp.get("other").slice(0, 60), rarity: "special" });
    $("#otherChar").value = state.otherChar;
  }
  if (qp.get("promo") === "21" && qp.get("preset") !== "photo" && state.character !== "other") state.mode = "photo";
  if (qp.get("promo") === "21") {
    state.qty = Math.max(state.qty, 2);
    $("#builder .sub")?.insertAdjacentHTML("afterend", `<p class="promo-note"><b>Акция 2+1</b><span>Закажи 2 индивидуальные карточки — по фото или своего персонажа — и выбери любую карточку из каталога в подарок.</span></p>`);
  }
  if (qp.get("promo") === "41" && (state.mode === "photo" || state.character === "other")) state.mode = "character", state.character = state.character === "other" ? "guts" : state.character;
  if (qp.get("promo") === "41") {
    state.qty = Math.max(state.qty, 4);
    $("#builder .sub")?.insertAdjacentHTML("afterend", `<p class="promo-note"><b>Акция 4+1</b><span>Выбери 4 карточки — пятую, мистери-карточку, добавим в подарок.</span></p>`);
  }
  const preset = qp.get("preset");
  if (preset === "photo") state.mode = "photo";
  else if (preset === "common" || preset === "special" || preset === "bonus") {
    state.rarity = preset;
    if (preset === "common" && !char(state.character)?.variants.common && char("guts")) Object.assign(state, { universe: "berserk", character: "guts" });
  }
  render();
  };

  // ---------------------------------------------------------------
  //  Оформление заказа: форма → /api/order → бот присылает заказ в Telegram.
  //  Если сервер недоступен — запасной путь: копируем текст и открываем чат.
  // ---------------------------------------------------------------
  const om = $("#orderModal"), omBox = $(".omodal__box", om);
  let omOrder = null, omFrom = null;  // omFrom — кнопка, с которой открыли форму: туда вернётся фокус

  // Сжать фото в браузере перед отправкой (до 1600 px, JPEG)
  function shrinkPhoto(src, crop) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        if (crop) {
          // Кадр карточки: как object-fit: cover + сдвиг и масштаб из конструктора
          const W = 1200, H = Math.round(1200 * 1051 / 780);
          c.width = W; c.height = H;
          const k0 = Math.max(W / img.naturalWidth, H / img.naturalHeight) * crop.z;
          const dw = img.naturalWidth * k0, dh = img.naturalHeight * k0;
          const cx = W / 2 + (crop.x / 100) * W, cy = H / 2 + (crop.y / 100) * H;
          const g = c.getContext("2d");
          g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
          g.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
          return resolve(c.toDataURL("image/jpeg", 0.88));
        }
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // ---- Доставка: варианты из CONFIG.delivery, цена — в валюте сайта, прибавляется к сумме заказа
  const DELIV = CONFIG.delivery || [];
  const curKey = () => (REGION === "RUS" ? "RUB" : REGION);
  const fmtCur = (n) => REGION === "USD" ? `$${n.toLocaleString("en-US")}` : REGION === "EUR" ? `€${n.toLocaleString("en-US")}`
    : REGION === "BYN" ? `${n.toLocaleString("ru-RU")} BYN` : `${n.toLocaleString("ru-RU")} ${CONFIG.currency}`;
  const delivPrice = (d) => (d && d.price && d.price[curKey()] != null ? d.price[curKey()] : null);
  const delivCost = (d) => { const p = delivPrice(d); return p == null ? "по тарифу" : `${d.approx ? "≈" : ""}${fmtCur(p)}`; };
  let delivId = null;
  function pickDefaultDeliv() {
    try { const saved = localStorage.getItem("deliv"); if (DELIV.some((d) => d.id === saved)) return saved; } catch {}
    return (DELIV.find((d) => (d.forRegion || []).includes(REGION)) || DELIV[0] || {}).id || null;
  }
  // Строки заказа вместе с доставкой и итогом. forVlad — ещё и служебные пометки (покупателю в чек не идут)
  function orderLines(forVlad) {
    const lines = omOrder.lines.slice();
    const d = DELIV.find((x) => x.id === delivId);
    if (d) {
      const last = lines[lines.length - 1] || "";
      const cards = +(last.split(/:\s/).pop().replace(/[^\d]/g, "")) || 0;
      const p = delivPrice(d);
      lines.push(`• Доставка: ${d.name} (${d.where}) — ${p == null ? "по тарифу, сумму пришлём" : delivCost(d)}`);
      lines.push(p == null ? `• Итого: ${fmtCur(cards)} + доставка` : `• Итого: ${d.approx ? "≈" : ""}${fmtCur(cards + p)}`);
    }
    // Владу — пометка, что покупатель с английской версии и в какой валюте цены
    if (forVlad && EN) lines.splice(lines.length - 1, 0, `• Сайт: английская версия, цены в ${REGION === "EUR" ? "евро" : "долларах"}`);
    return lines;
  }
  // Строки заказа «• Ключ: значение» показываем как чек; итог — отдельной строкой внизу.
  // В названии серии бывает своё двоеточие («Mushoku Tensei: Jobless Reincarnation»), поэтому строку с ценой делим по последнему
  const rowOf = (l) => { const t = l.replace(/^•\s*/, ""), m = t.match(/^(.+): (\d+ × .+)$/s); return m ? m.slice(1) : t.split(/:\s(.*)/s); };
  function renderReceipt() {
    const rows = orderLines(false).slice(1).map(rowOf)
      .map(([k, v]) => (k === "Доставка" ? [k, v.replace(/ \(.+?\) — /, " — ").replace(", сумму пришлём", "")]
        : k === "Сумма" && delivId ? ["За карточки", v] : [k, v]));
    if (omOrder.photos.length) rows.splice(rows.length - 1, 0, ["Фото", String(omOrder.photos.length)]);
    $("#omLines").innerHTML = rows.map(([k, v], i) =>
      `<div class="${i === rows.length - 1 ? "is-total" : /^\d+ × /.test(v || "") ? "is-item" : ""}"><dt>${esc(k)}</dt><dd>${
        / \+ доставка$/.test(v || "") ? `${esc(v.replace(/ \+ доставка$/, ""))}<small class="omodal__plus">+ доставка</small>` : esc(v ?? "")}</dd></div>`).join("");
    $$("#omDeliv [data-d]").forEach((b) => { b.classList.toggle("is-on", b.dataset.d === delivId); b.setAttribute("aria-checked", b.dataset.d === delivId); });
    const d = DELIV.find((x) => x.id === delivId);
    $("#omDelivNote") && ($("#omDelivNote").hidden = !(d && delivPrice(d) == null));
  }
  if (DELIV.length) {
    $("#omDeliv").innerHTML = DELIV.map((d) => `<button type="button" role="radio" data-d="${esc(d.id)}" aria-checked="false">
      <b>${esc(d.name)}</b><small>${esc(d.where)}</small><em>${esc(delivCost(d))}</em></button>`).join("")
      + `<p class="dpick__note" id="omDelivNote" hidden>Точную сумму доставки посчитаем по тарифу службы и пришлём вместе с реквизитами</p>`;
    $("#omDeliv").addEventListener("click", (e) => {
      const b = e.target.closest("[data-d]");
      if (!b) return;
      delivId = b.dataset.d;
      try { localStorage.setItem("deliv", delivId); } catch {}
      track("delivery", { id: delivId });
      renderReceipt();
    });
  } else $("#omDeliv").closest(".input").hidden = true;

  // Сумма заказа — последняя строка чека («Итого: …»)
  const orderTotal = () => { const l = orderLines(false); return (l[l.length - 1] || "").split(/:\s/).pop().slice(0, 40); };
  function sendOrder(lines, { photos = [], crops = null, onSent = null } = {}) {
    omOrder = { lines: lines.filter(Boolean), photos: photos.filter(Boolean), crops: crops && crops.filter((_, i) => photos[i]), onSent };
    if (DELIV.length) {
      // цены в кнопках — в текущей валюте сайта (её могли переключить)
      $$("#omDeliv [data-d] em").forEach((em) => (em.textContent = delivCost(DELIV.find((d) => d.id === em.parentNode.dataset.d))));
      if (!DELIV.some((d) => d.id === delivId)) delivId = pickDefaultDeliv();
    }
    renderReceipt();
    try {
      const saved = JSON.parse(localStorage.getItem("orderContact") || "{}");
      if (saved.name && !$("#omName").value) $("#omName").value = saved.name;
      if (!$("#omContact").value) {
        if (CONTACT[saved.method] && $(`#omMethod [data-m="${saved.method}"]`)) setMethod(saved.method);
        if (saved.value || saved.contact) $("#omContact").value = saved.value || saved.contact;
      }
    } catch {}
    omError("");
    $("#omForm").hidden = false;
    $("#omDone").hidden = true;
    $("#omSubmit").disabled = false;
    $("#omSubmit").textContent = "Отправить заказ";
    omFrom = document.activeElement;
    om.hidden = false;
    document.body.style.overflow = "hidden";
    track("order_open", { total: orderTotal() });
    // Открываем с начала: сперва состав и сумма. Фокус — на само окно, а не в поле ника:
    // иначе форма прокручивается вниз, а на телефоне выскакивает клавиатура
    omBox.scrollTop = 0;
    omBox.focus({ preventScroll: true });
  }
  // Ошибка встаёт сразу под тем, что надо исправить, а не внизу формы; общая — над кнопкой
  function omError(msg, field) {
    const err = $("#omErr"), box = field && field.closest(".input, .consent");
    err.textContent = msg;
    err.hidden = !msg;
    [$("#omContact"), $("#omConsent")].forEach((f) => {
      f.classList.toggle("is-bad", f === field);
      f.setAttribute("aria-invalid", f === field);
    });
    if (msg) box ? box.after(err) : $("#omSubmit").before(err);
    if (field) field.focus();
    if (msg) err.scrollIntoView({ block: "nearest" }); // Safari показывает только само поле, текст ошибки остаётся под краем
  }
  // Начал исправлять — ошибка уходит
  $("#omContact").addEventListener("input", (e) => e.target.classList.contains("is-bad") && omError(""));
  $("#omConsent").addEventListener("change", (e) => e.target.classList.contains("is-bad") && omError(""));

  // Где написать покупателю: Telegram у него может и не быть
  const CONTACT = {
    tg: { name: "Telegram", label: "Ник в Telegram", ph: "@nickname", mode: "text", ac: "username" },
    wa: { name: "WhatsApp", label: "Номер WhatsApp", ph: "+7 900 000-00-00", mode: "tel", ac: "tel" },
    tt: { name: "TikTok", label: "Ник в TikTok", ph: "@nickname", mode: "text", ac: "off" },
    ig: { name: "Instagram", label: "Ник в Instagram", ph: "@nickname", mode: "text", ac: "off" },
    ph: { name: "Телефон", label: "Номер телефона", ph: "+7 900 000-00-00", mode: "tel", ac: "tel" },
  };
  let contactMethod = "tg";
  function setMethod(m) {
    contactMethod = m;
    const c = CONTACT[m], input = $("#omContact");
    $$("#omMethod [data-m]").forEach((b) => {
      b.classList.toggle("is-on", b.dataset.m === m);
      b.setAttribute("aria-checked", b.dataset.m === m);
    });
    $("#omContactLabel").textContent = `${c.label} *`;
    input.placeholder = c.ph;
    input.inputMode = c.mode;
    input.autocomplete = c.ac;
    input.type = c.mode === "tel" ? "tel" : "text";
  }
  $("#omMethod").addEventListener("click", (e) => {
    const b = e.target.closest("[data-m]");
    if (!b || b.dataset.m === contactMethod) return;
    setMethod(b.dataset.m);
    $("#omContact").value = "";
    $("#omContact").focus();
  });

  function closeOrder() {
    om.hidden = true;
    if (lb.hidden) document.body.style.overflow = "";
    // Кнопка могла исчезнуть вместе с корзиной или редактором — тогда фокус на корзину в шапке
    (omFrom && omFrom !== document.body && omFrom.getClientRects().length ? omFrom : lb.hidden ? $("#cartBtn") : $("#lbOrder")).focus({ preventScroll: true });
  }
  $$("[data-oclose]", om).forEach((b) => b.addEventListener("click", closeOrder));
  om.addEventListener("click", (e) => { if (e.target === om) closeOrder(); });
  // Форма открывается и поверх окна карточки: Esc закрывает только её, остальным обработчикам событие не отдаём
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !om.hidden) e.stopImmediatePropagation(), closeOrder(); });

  $("#orderForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#omName").value.trim(), value = $("#omContact").value.trim(), comment = $("#omComment").value.trim();
    if (!value) return omError(`Укажи, куда тебе написать: ${CONTACT[contactMethod].label.replace(/^./, (ch) => ch.toLowerCase())}.`, $("#omContact"));
    // В заказе сразу видно, куда писать: «Telegram: @nick», «TikTok: @nick»
    const contact = `${CONTACT[contactMethod].name}: ${value}`;
    if (!$("#omConsent").checked) return omError("Отметь согласие — без него мы не можем принять контакт.", $("#omConsent"));
    try { localStorage.setItem("orderContact", JSON.stringify({ name, method: contactMethod, value })); } catch {}

    const btn = $("#omSubmit");
    btn.disabled = true;
    btn.textContent = omOrder.photos.length ? "Отправляем фото…" : "Отправляем…";
    omError("");
    try {
      const photos = (await Promise.all(omOrder.photos.map((p, i) => shrinkPhoto(p, omOrder.crops && omOrder.crops[i])))).filter(Boolean);
      // Фото не прочиталось (не картинка / формат не поддерживается браузером) — не отправляем заказ вслепую
      if (omOrder.photos.length && !photos.length) throw new Error("Не получилось прочитать фото — выбери другое (JPG или PNG)");
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 25000);
      const res = await fetch("api/order", {
        signal: ctl.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: orderLines(true).slice(1), name, contact, comment, photos, total: orderTotal(), sid: window.trackSid || "" }), // без приветствия
      });
      clearTimeout(timer);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "Не удалось отправить заказ");
      track("order_sent", { total: orderTotal(), photos: photos.length });
      offerPush(data.order, data.pt, data.tg);
      $("#omForm").hidden = true;
      $("#omDone").hidden = false;
      omBox.scrollTop = 0;
      $("#omDone h3").focus({ preventScroll: true });
      $("#omComment").value = "";
      omOrder.onSent?.();
    } catch (err) {
      const why = err.name === "AbortError" ? "Сервер долго не отвечает"
        : err instanceof TypeError ? "Нет связи с сервером" : err.message;
      track("order_fail", { why });
      omError(`${why}. Попробуй ещё раз или напиши нам в Telegram — текст заказа скопируем.`);
      btn.disabled = false;
      btn.textContent = "Отправить заказ";
    }
  });

  // ---- Пуш-уведомления о заказе: предлагаем на экране «Заказ отправлен».
  // Во встроенных браузерах Instagram/TikTok и в Safari на iPhone (не с экрана «Домой») их нет — там блок не показываем.
  const pushOk = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && Notification.permission !== "denied";
  let pushOrder = null;
  // Telegram — у всех (ссылка открывает бота, «Старт» привязывает чат к заказу); пуш — где браузер умеет
  function offerPush(order, pt, tg) {
    pushOrder = order && pt ? { order, pt } : null;
    const bot = CONFIG.telegramBot;
    $("#omTgBtn").hidden = !(tg && bot);
    if (tg && bot) $("#omTgBtn").href = `https://t.me/${bot}?start=${encodeURIComponent(tg)}`;
    $("#omPushBtn").hidden = !pushOrder || !pushOk();
    $("#omPushBtn").disabled = false;
    $("#omPushBtn").textContent = "🔔 Включить уведомления";
    $("#omPush").hidden = $("#omTgBtn").hidden && $("#omPushBtn").hidden;
    if (!$("#omPush").hidden) track("push", { act: "offer", tg: !$("#omTgBtn").hidden, web: !$("#omPushBtn").hidden });
  }
  $("#omTgBtn").addEventListener("click", () => track("push", { act: "tg" }));
  $("#omPushBtn").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    if (!pushOrder) return;
    btn.disabled = true;
    try {
      if ((await Notification.requestPermission()) !== "granted") throw new Error("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { key } = await (await fetch("api/push/key")).json();
      const raw = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
      const r = await fetch("api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...pushOrder, sub: sub.toJSON() }) });
      if (!r.ok) throw new Error("server");
      btn.textContent = "Уведомления включены ✓";
      track("push", { act: "on" });
    } catch (err) {
      btn.disabled = false;
      btn.textContent = err.message === "denied" ? "Уведомления запрещены в браузере" : "Не получилось — попробуй ещё раз";
      track("push", { act: err.message === "denied" ? "denied" : "fail" });
    }
  });

  // Запасной путь: копируем текст и открываем чат
  $("#omAlt").addEventListener("click", async () => {
    const extra = [
      $("#omName").value.trim() && `Имя: ${$("#omName").value.trim()}`,
      $("#omContact").value.trim() && `Контакт: ${CONTACT[contactMethod].name}: ${$("#omContact").value.trim()}`,
      $("#omComment").value.trim() && `Комментарий: ${$("#omComment").value.trim()}`,
    ].filter(Boolean);
    const text = [...orderLines(true), ...(extra.length ? ["", ...extra] : [])].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast("Текст заказа скопирован — вставь его в чат");
    } catch {
      toast("Открываю Telegram — опиши заказ в чате");
    }
    window.open(tgUrl, "_blank", "noopener");
  });

  // ---------------------------------------------------------------
  //  Коллекции: плитки вселенных → мини-карточки серии
  // ---------------------------------------------------------------
  const collectionsEl = $("#collections"), collectionEl = $("#collection"), gallery = $("#gallery");
  if (collectionsEl) {
    collectionsEl.innerHTML = UNIVERSES.map((u) => {
      const n = inSeries(u.id);
      return `<a class="ct" href="catalog/${u.id}" data-col="${u.id}" style="--c:${u.glow || u.accent}">${booster(u, "(max-width: 719px) 28vw, 190px")}
        <b>${esc(u.short || u.name)}</b><span>${n ? plural(n, "карточка", "карточки", "карточек") : "Под заказ"}</span></a>`;
    }).join("");
    // Наведение и фокус приподнимают первую карту серии
    const lift = (e) => { const t = e.target.closest(".ct"); if (t && !t.contains(e.relatedTarget)) peek($(".bst", t)); };
    if (canHover) collectionsEl.addEventListener("pointerover", lift);
    collectionsEl.addEventListener("focusin", (e) => e.target.matches(":focus-visible") && lift(e));
  }

  let galleryFlips = [];

  function openCollection(id) {
    const u = uni(id);
    const items = WORKS.filter((w) => w.c.universe === id);
    $("#colTitle").textContent = u.name;
    const ic = $("#colIcon");
    ic.src = u.booster ? `assets/boosters/sm/${u.booster}.webp${BV}` : u.icon;
    ic.classList.toggle("is-pack", !!u.booster);
    const bg = $("#colBg");
    bg.style.setProperty("--c", u.glow || u.accent);
    bg.style.backgroundImage = u.booster ? `url(assets/boosters/fon/${u.booster}.webp${BV})` : "";
    $("#colCount").textContent = items.length
      ? `${plural(items.length, "карточка", "карточки", "карточек")} — нажми, чтобы заказать`
      : "Карточки под заказ";
    $("#colEmpty").hidden = items.length > 0;
    $("#colCustom").href = `builder?u=${id}&other=`;
    if (!document.querySelector('link[rel="canonical"]')) document.title = `${u.name} — ${CONFIG.brand}`;  // заголовок для поисковиков ставит сервер

    gallery.innerHTML = "";
    galleryFlips = items.map((w) => {
      const i = WORKS.indexOf(w);
      const item = document.createElement("div");
      item.className = "work";
      item.innerHTML = `
        <div class="flip"></div>
        <div class="work__meta"><b>${esc(w.c.name)}</b><span>${RARITY[w.rarity]}</span>${heartBtn(workKey(w))}</div>
        <div class="work__buy"><b>${money(CONFIG.prices[w.rarity])}</b><button type="button" class="btn btn--sm btn--ghost">Заказать</button>${cartBtn(workKey(w))}</div>`;
      gallery.append(item);
      const f = Flip($(".flip", item));
      f.setImages(sm(w.a), sm(w.b));
      f.setBack(u.back);
      // Клик по карточке (не вращение) или по кнопке — окно товара
      $(".flip", item).addEventListener("click", () => openProduct(i, f.el));
      $(".work__meta", item).addEventListener("click", (e) => !e.target.closest("[data-fav], [data-quick]") && openProduct(i, f.el));
      $(".tocart", item).addEventListener("click", () => addToCart(workKey(w)));
      $(".btn", item).addEventListener("click", () => openProduct(i, f.el));
      return f;
    });

    syncHearts();
    syncCartBtns();
  }

  // Какая коллекция открыта на странице /catalog/<id>
  const pageCollection = PAGE === "collection" ? location.pathname.split("/").filter(Boolean).pop() : null;
  if (collectionsEl) {
    if (PAGE === "collection") {
      if (!uni(pageCollection)) location.replace("catalog");
      else {
        collectionsEl.hidden = true;
        collectionEl.hidden = false;
      }
    }
    $("#colBack")?.addEventListener("click", () => go("catalog"));
  }

  // ---------------------------------------------------------------
  //  Окно товара: вращаемая карточка, версия, количество, заказ
  // ---------------------------------------------------------------
  const lb = $("#lightbox");
  const lbCard = Flip($("#lightboxCard"), { free: true });
  const lbState = { c: null, rarity: "special", qty: 1 };
  let lbFrom = null;  // откуда открыли окно: туда вернётся фокус
  const lbPreload = new Map();

  // Карточки серии, по которым листается окно товара
  const lbSeries = () => WORKS.filter((w) => w.c.universe === lbState.c.universe);
  const lbIndex = () => lbSeries().findIndex((w) => w.c === lbState.c && w.rarity === lbState.rarity);

  function renderProduct() {
    const { c, rarity } = lbState;
    const [a, b] = c.variants[rarity];
    const u = uni(c.universe), list = lbSeries(), i = Math.max(0, lbIndex());
    $("#lbUni").textContent = u.short || u.name;
    $("#lbNum").textContent = `№ ${String(c.num).padStart(2, "0")}`;
    $("#lbVer").textContent = RARITY[rarity];
    $("#lbBg").style.backgroundImage = u.booster ? `url(assets/boosters/bg/${u.booster}.webp)` : "none";
    $("#lbBg").style.setProperty("--c", u.glow || u.accent);
    $("#lbTurn").setAttribute("aria-pressed", "false");
    $("#lbStock").textContent = CONFIG.stockLabel || "В наличии";
    $("#lbTitle").textContent = c.full || c.name;
    const rs = rarityOrder(Object.keys(c.variants));
    const seg = $("#lbRarity");
    if (seg.dataset.set !== rs.join()) seg.dataset.set = rs.join(), seg.innerHTML = rs.map((r) => `<button type="button" data-r="${r}">${RARITY[r]}</button>`).join("");
    $$("button", seg).forEach((x) => x.classList.toggle("is-on", x.dataset.r === rarity));
    renderQty();
    $("#lbFav").dataset.fav = `${c.id}:${rarity}`;
    // Соседние карточки серии по бокам
    const at = (k) => list[(i + k + list.length) % list.length];
    const many = list.length > 1;
    [["#lbPrevCard", -1], ["#lbNextCard", 1]].forEach(([sel, k]) => {
      $(sel).hidden = !many;
      if (many) $(`${sel} img`).src = sm(at(k).a);
    });
    // Уменьшенная копия обычно уже есть на странице — карточка видна сразу. Потом качаются её большие кадры и только после
    // них соседние: стрелка листает без ожидания, а открытая карточка не стоит с ними в очереди
    const img = (src) => lbPreload.get(src) || lbPreload.set(src, Object.assign(new Image(), { src })).get(src);
    const load = (...list) => Promise.all(list.map((src) => img(src).decode())).catch(() => {});
    const has = (x) => x?.complete && x.naturalWidth, isNow = () => lbState.c === c && lbState.rarity === rarity;
    const sharp = () => isNow() && has(lbPreload.get(a)) && has(lbPreload.get(b)) && lbCard.setImages(a, b);
    lbCard.setImages(sm(a), sm(b), false);
    sharp();
    load(sm(a), sm(b)).then(() => load(a, b)).then(sharp).then(() => many && isNow() && load(at(1).a, at(1).b, at(-1).a, at(-1).b, sm(at(2).a), sm(at(-2).a)));
    $$(".lb-arrow").forEach((x) => (x.hidden = !many));
    // О персонаже: роль и текст; нет ни того, ни другого — блока нет
    $("#lbAbout").hidden = !c.about && !c.role;
    $("#lbRole").textContent = c.role || "";
    $("#lbRole").hidden = !c.role;
    $("#lbAboutText").textContent = c.about || "";
    $("#lbAboutText").hidden = !c.about;
    // Рубашка и «Другие коллекции» меняются только вместе с серией
    if ($("#lbOthers").dataset.uni !== c.universe) {
      $("#lbOthers").dataset.uni = c.universe;
      lbCard.setBack(u.back);
      $("#lbOthers").innerHTML = UNIVERSES.filter((x) => x.id !== c.universe).map((x) => {
        const n = inSeries(x.id);
        return `<a class="ct ct--sm" href="catalog/${x.id}">${booster(x, "80px")}<b>${esc(x.short || x.name)}</b><span>${n ? plural(n, "карточка", "карточки", "карточек") : "Под заказ"}</span></a>`;
      }).join("");
    }
    syncHearts();
  }
  function renderQty() {
    const { rarity, qty } = lbState;
    $("#lbQty").textContent = qty;
    $("#lbUnit").textContent = qty > 1 ? `${money(CONFIG.prices[rarity])} за штуку` : "";
    $("#lbTotal").textContent = money(promo41(CONFIG.prices[rarity], qty).total);
  }

  const trackCard = (w) => track("card_open", { id: w.c.id, name: w.c.full || w.c.name, uni: uni(w.c.universe)?.name || w.c.universe, r: w.rarity });
  // Другая карточка серии: едет в центр с той стороны, куда листают (dir), прежняя уезжает на другой бок.
  // Места берём с экрана до перерисовки: при быстрых нажатиях подряд движение продолжается, а не начинается заново
  function lbShow(next, dir) {
    const card = $("#lightboxCard"), sides = { "-1": $("#lbPrevCard"), 1: $("#lbNextCard") }, turn = (deg) => `perspective(600px) rotateY(${deg}deg)`;
    const came = sides[dir].getBoundingClientRect(), was = card.getBoundingClientRect();
    Object.assign(lbState, next);
    lbCard.reset();
    renderProduct();
    moveFrom(card, came, { transform: turn(-28 * dir) });
    moveFrom(sides[-dir], was, { transform: turn(0), opacity: 1 });
    sides[dir].getAnimations?.().forEach((a) => a.cancel());
    animate(sides[dir], [{ opacity: 0, translate: `${40 * dir}px` }, {}]);
    [$("#lbTitle"), $("#lbAbout")].forEach((x) => animate(x, [{ opacity: 0, translate: `${12 * dir}px` }, {}]));
    if (!reduceMotion) lbCard.sweep(1200);
  }
  function lbGo(k) {
    const list = lbSeries(), w = list[(Math.max(0, lbIndex()) + k + list.length) % list.length];
    if (list.length < 2) return;
    trackCard(w);
    lbShow({ c: w.c, rarity: w.rarity, qty: 1 }, k);
    Sound.card(w.c.quote);
  }
  $$("[data-lbnav]").forEach((x) => x.addEventListener("click", () => lbGo(+x.dataset.lbnav)));
  addEventListener("keydown", (e) => {
    if (lb.hidden || !om.hidden || e.target.closest("input, textarea, select")) return;
    if (e.key === "ArrowLeft") lbGo(-1);
    if (e.key === "ArrowRight") lbGo(1);
  });

  // Карточка вылетает из плитки в окно: летит копия плитки, настоящая ждёт на своём месте
  let lbLand = null;  // закончить полёт сейчас: окно закрыли или открыли другую карточку
  function lbFly(tile, start) {
    const card = $("#lightboxCard"), to = card.getBoundingClientRect(), copy = tile.cloneNode(true), box = document.createElement("div");
    $$("img", copy).forEach((x) => (x.loading = "eager"));
    copy.style.cssText += `;left:${to.x}px;top:${to.y}px;width:${to.width}px`;
    box.className = "lb-stage lb-fly";
    box.append(copy);
    document.body.append(box);
    const fly = moveFrom(copy, start);
    if (!fly) return box.remove();
    // Плитка под курсором наклонена — по дороге выравнивается под карточку в окне
    animate($(".flip__tilt", copy), [{}, { transform: $(".flip__tilt", card).style.transform }]);
    animate($(".frame-b", copy), [{}, { opacity: card.style.getPropertyValue("--mix") }]);
    tile.style.visibility = card.style.visibility = "hidden";
    const land = lbLand = (wait = (f) => f()) => {
      if (lbLand !== land) return;
      lbLand = null;
      tile.style.visibility = card.style.visibility = "";
      wait(() => wait(() => box.remove()));  // долетела сама: копию убираем, когда настоящая уже нарисована
    };
    fly.onfinish = () => land(requestAnimationFrame);
  }
  // tile — плитка, из которой открыли (из поиска, избранного и по ссылке — без неё)
  function openProduct(i, tile) {
    lbLand?.();
    const w = WORKS[i], start = tile?.getBoundingClientRect();
    Object.assign(lbState, { c: w.c, rarity: w.rarity, qty: 1 });
    lbCard.reset();
    renderProduct();
    if (lb.hidden && !(history.state && history.state.lb)) history.pushState({ lb: 1 }, "");
    if (lb.hidden) lbFrom = document.activeElement;
    lb.hidden = false;
    lb.scrollTop = 0;
    document.body.style.overflow = "hidden";
    $(".pd", lb).focus({ preventScroll: true });
    trackCard(w);
    if (tile && tile.dataset.side !== "back") lbFly(tile, start);
    if (!reduceMotion) setTimeout(() => lb.hidden || lbCard.sweep(), 330);
    Sound.card(w.c.quote);
  }
  function closeLightbox(fromHistory) {
    lbLand?.();
    if (lb.hidden) return;
    lb.hidden = true; document.body.style.overflow = ""; Sound.stop(); lbZoom(false);
    lbFrom?.focus?.({ preventScroll: true });
    if (!fromHistory && history.state && history.state.lb) lbClosing = true, history.back();
    if (fromHistory) window.__armLeave?.();  // закрыли окно карточки «Назадом» — корзину могли пополнить
  }
  let lbClosing = false;  // «Назад», который делает сам сайт, закрывая окно карточки, — это не уход с сайта
  // Кнопка «Назад» в браузере/на Android закрывает окно, а не уводит со страницы
  addEventListener("popstate", (e) => {
    if (lb.hidden) return;
    // Поверх карточки открыта форма заказа — закрываем только её, а запись в истории для карточки ставим заново
    const top = om.hidden ? lb : om;
    if (top === om) history.pushState({ lb: 1 }, ""), closeOrder();
    else closeLightbox(true);
    // Жест «Назад» сам смахивает экран: окно под ним убираем сразу, а не гасим вторым разом
    if (e.hasUAVisualTransition !== false) top.getAnimations?.({ subtree: true }).forEach((a) => a.transitionProperty && a.finish());
  });

  $("#lbRarity").addEventListener("click", (e) => {
    const b = e.target.closest("[data-r]");
    if (!b) return;
    const next = lbSeries().findIndex((w) => w.c === lbState.c && w.rarity === b.dataset.r), dir = Math.sign(next - lbIndex());
    if (dir) lbShow({ rarity: b.dataset.r }, dir);
  });
  $$("[data-lbqty]").forEach((b) =>
    b.addEventListener("click", () => {
      lbState.qty = Math.min(50, Math.max(1, lbState.qty + +b.dataset.lbqty));
      renderQty();
    })
  );
  // ищем внутри окна карточки: такой же крестик есть у окна «В корзине остался заказ», и он стоит на странице раньше
  $$("[data-lbclose]", lb).forEach((b) => b.addEventListener("click", () => closeLightbox()));
  // Увеличение: карта почти во весь экран, панель убирается; ещё раз или Escape — обратно
  function lbZoom(on) {
    lb.classList.toggle("is-zoom", on);
    $("#lbZoom").setAttribute("aria-pressed", on);
    $("#lbZoom").setAttribute("aria-label", on ? "Уменьшить карту" : "Увеличить карту");
  }
  $("#lbZoom").addEventListener("click", () => { lb.scrollTop = 0; lbZoom(!lb.classList.contains("is-zoom")); });
  lb.addEventListener("click", (e) => { if (e.target === lb) closeLightbox(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !lb.hidden && om.hidden) lb.classList.contains("is-zoom") ? lbZoom(false) : closeLightbox(); });
  $("#lbTurn").addEventListener("click", (e) => { lbCard.turn(); e.currentTarget.setAttribute("aria-pressed", e.currentTarget.getAttribute("aria-pressed") !== "true"); });
  $("#lbOrder").addEventListener("click", () => {
    const { c, rarity, qty } = lbState;
    sendOrder([
      `Привет! Хочу заказать карточку:`,
      `• Карточка: ${c.name}, ${uni(c.universe).name}`,
      `• Версия: ${RARITY[rarity]}`,
      `• Количество: ${qty}`,
      promoLine(promo41(CONFIG.prices[rarity], qty)),
      `• Сумма: ${money(promo41(CONFIG.prices[rarity], qty).total)}`,
    ]);
  });
  $("#lbWant").addEventListener("click", () => {
    const { c, rarity, qty } = lbState;
    go(`builder?c=${c.id}&r=${rarity}&q=${qty}`);
  });

  $("#lbCart").addEventListener("click", () => {
    const { c, rarity, qty } = lbState;
    addToCart(`${c.id}:${rarity}`, qty);
  });

  // ---------------------------------------------------------------
  //  Избранное и корзина: хранятся в браузере покупателя
  // ---------------------------------------------------------------
  const MAX_CART = 25; // столько позиций помещается в одно сообщение заказа
  const load = (key) => { try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const keep = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
  const workByKey = (k) => WORKS.find((w) => workKey(w) === k);
  const thumbOf = (w) => `style="background-image:url('${sm(w.a)}')"`;
  let favs = [...new Set(load("favs").filter((k) => typeof k === "string" && workByKey(k)))];
  let cart = load("cart")
    .filter((it) => it && typeof it.k === "string" && workByKey(it.k))
    .map((it) => ({ k: it.k, qty: Math.min(50, Math.max(1, Math.floor(Number(it.qty)) || 1)) }))
    .slice(0, MAX_CART);

  function syncHearts() {
    $$("[data-fav]").forEach((b) => {
      const on = favs.includes(b.dataset.fav);
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on);
      b.setAttribute("aria-label", on ? "Убрать из избранного" : "В избранное");
    });
  }
  // Плитка, чья карточка уже в корзине, подсвечивает кнопку и показывает количество
  function syncCartBtns() {
    $$("[data-quick]").forEach((b) => {
      const it = cart.find((x) => x.k === b.dataset.quick);
      b.classList.toggle("is-on", !!it);
      b.dataset.n = it ? it.qty : "";
      b.setAttribute("aria-label", it ? `В корзину ещё одну (сейчас ${it.qty})` : "В корзину");
    });
  }
  function bump(el, n) {
    const btn = el.closest("button"), name = btn.id === "cartBtn" ? "Корзина" : "Избранное";
    btn.setAttribute("aria-label", n ? `${name}, ${plural(n, "карточка", "карточки", "карточек")}` : name);
    [el, $(`[data-mirror="${el.id}"]`)].forEach((x) => x && ((x.textContent = n), (x.hidden = !n)));
    el.classList.remove("is-bump");
    void el.offsetWidth;
    el.classList.add("is-bump");
  }
  function toggleFav(k) {
    if (!favs.includes(k) && workByKey(k)) track("fav", { name: workByKey(k).c.full || workByKey(k).c.name, uni: uni(workByKey(k).c.universe)?.name || "" });
    favs = favs.includes(k) ? favs.filter((x) => x !== k) : [k, ...favs];
    keep("favs", favs);
    bump($("#favCount"), favs.length);
    syncHearts();
    renderFavs();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fav]");
    if (b) e.stopPropagation(), toggleFav(b.dataset.fav);
  });

  function addToCart(k, qty = 1) {
    const it = cart.find((x) => x.k === k);
    if (it && it.qty >= 50) return toast("Больше 50 одинаковых карточек в один заказ не добавить");
    if (it) it.qty = Math.min(50, it.qty + qty);
    else if (cart.length >= MAX_CART) return toast(`В корзине уже ${MAX_CART} позиций — оформи их, потом добавим ещё`);
    else cart.push({ k, qty });
    keep("cart", cart);
    bump($("#cartCount"), cart.reduce((n, x) => n + x.qty, 0));
    renderCart();
    track("cart_add", { name: workByKey(k).c.full || workByKey(k).c.name, uni: uni(workByKey(k).c.universe)?.name || "", r: workByKey(k).rarity, qty });
    toast(`${workByKey(k).c.name} в корзине`);
    window.__armLeave?.();
  }
  function setCart(next) {
    cart = next;
    keep("cart", cart);
    bump($("#cartCount"), cart.reduce((n, x) => n + x.qty, 0));
    renderCart();
  }

  // Пустая панель: место под карточку со значком той кнопки, которой её открыли
  const emptyState = (btn, title, text) => `
    <div class="dempty"><span class="dempty__slot">${$(`${btn} .ico`).outerHTML}</span><b>${title}</b><p>${text}</p><a href="catalog" class="btn">Открыть каталог</a></div>`;
  const itemHead = (w) => `
    <button type="button" class="ditem__img" data-open="${workKey(w)}" ${thumbOf(w)} aria-label="Открыть ${esc(w.c.name)}"></button>
    <div class="ditem__info"><b>${esc(w.c.name)}</b><span>${esc(uni(w.c.universe).name)}, ${RARITY[w.rarity].toLowerCase()}</span>`;

  function renderFavs() {
    $("#favList").innerHTML = favs.length
      ? favs.map((k) => {
          const w = workByKey(k);
          return `<div class="ditem">${itemHead(w)}<em>${money(CONFIG.prices[w.rarity])}</em></div>
            <div class="ditem__act"><button type="button" class="btn btn--sm" data-tocart="${k}">В корзину</button>${heartBtn(k)}</div></div>`;
        }).join("")
      : emptyState("#favBtn", "В избранном пока пусто", "Нажми на сердечко у карточки&nbsp;— она сохранится здесь.");
    syncHearts();
  }

  // Итог корзины с акцией 4+1: на каждые 5 карточек самая дешёвая — бесплатно
  function cartSum() {
    const units = cart.flatMap(({ k, qty }) => Array(qty).fill(CONFIG.prices[workByKey(k).rarity])).sort((a, b) => a - b);
    const full = units.reduce((n, v) => n + v, 0);
    const free = CONFIG.promo41 ? Math.floor(units.length / 4) : 0;
    return { count: units.length, full, free, discount: 0, total: full };
  }

  function renderCart() {
    syncCartBtns();
    $("#cartFoot").hidden = !cart.length;
    $("#cartList").innerHTML = cart.length
      ? cart.map(({ k, qty }) => {
          const w = workByKey(k);
          return `<div class="ditem">${itemHead(w)}<em>${money(CONFIG.prices[w.rarity] * qty)}</em></div>
            <div class="ditem__act">
              <div class="qty qty--sm"><button type="button" data-cq="${k}" data-d="-1" aria-label="Меньше">−</button><output>${qty}</output><button type="button" data-cq="${k}" data-d="1" aria-label="Больше">+</button></div>
              <button type="button" class="icon-btn icon-btn--sm" data-cdel="${k}" aria-label="Убрать ${esc(w.c.name)}"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
            </div></div>`;
        }).join("")
      : emptyState("#cartBtn", "Корзина пуста", "Добавь карточки из каталога&nbsp;— оформим всё одним заказом.");
    const sum = cartSum();
    $("#cartTotal").textContent = money(sum.total);
    $("#cartPromo").hidden = !CONFIG.promo41 || !sum.count;
    $("#cartPromo").innerHTML = sum.free
      ? `Акция 4+1: ${mystery(sum.free)}\u00a0🎁`
      : `Акция 4+1: добавь ещё ${plural(4 - (sum.count % 4), "карточку", "карточки", "карточек")} — и получишь мистери-карточку в подарок`;
    $("#cartPromo").classList.toggle("is-on", sum.free > 0);
  }

  [$("#favList"), $("#cartList")].forEach((list) =>
    list.addEventListener("click", (e) => {
      const open = e.target.closest("[data-open]"), add = e.target.closest("[data-tocart]");
      const q = e.target.closest("[data-cq]"), del = e.target.closest("[data-cdel]");
      if (open) closeDrawer(false), openProduct(WORKS.indexOf(workByKey(open.dataset.open)));
      if (add) addToCart(add.dataset.tocart);
      if (q) setCart(cart.map((it) => it.k === q.dataset.cq ? { ...it, qty: Math.min(50, Math.max(1, it.qty + +q.dataset.d)) } : it));
      if (del) setCart(cart.filter((it) => it.k !== del.dataset.cdel));
    })
  );
  $("#favBtn").addEventListener("click", (e) => openDrawer("#favDrawer", e.currentTarget));
  $("#cartBtn").addEventListener("click", (e) => openDrawer("#cartDrawer", e.currentTarget));
  // Нижняя панель на телефоне
  $$("[data-tabopen]").forEach((b) => b.addEventListener("click", () => openDrawer(b.dataset.tabopen, b)));
  $$("[data-tab]").forEach((a) => (PAGE === a.dataset.tab || (PAGE === "collection" && a.dataset.tab === "catalog")) && a.setAttribute("aria-current", "page"));
  $$(".nav__links a").forEach((a) => a.pathname === location.pathname && !a.hash && a.setAttribute("aria-current", "page"));
  $("#cartOrder").addEventListener("click", () => {
    const items = cart.map(({ k, qty }) => ({ w: workByKey(k), qty }));
    closeDrawer(false);
    sendOrder([
      `Привет! Хочу заказать карточки:`,
      ...items.map(({ w, qty }) => `• ${w.c.name}, ${uni(w.c.universe).name} (${RARITY[w.rarity].toLowerCase()}): ${qty} × ${money(CONFIG.prices[w.rarity])}`),
      `• Всего карточек: ${cartSum().count}`,
      cartSum().free ? `• Акция 4+1: ${mystery(cartSum().free)}` : null,
      `• Сумма: ${money(cartSum().total)}`,
    ], { onSent: () => setCart([]) });
  });

  // ---- Уходит с сайта, а в корзине карточки: окно «Оформить заказ?» (не чаще раза за визит).
  // Закрытие вкладки браузеры перехватывать не дают, поэтому ловим то, что можно:
  // на компьютере — мышь ушла к верху окна (к вкладкам/крестику), на телефоне — кнопку «Назад».
  const leave = $("#leaveModal");
  const leaveAsked = () => { try { return sessionStorage.getItem("leaveAsked") === "1"; } catch { return true; } };
  const busy = () => !lb.hidden || !om.hidden || !!drawer || ($("#cardEditor") && !$("#cardEditor").hidden);
  let leaveBack = false;  // окно открыто по кнопке «Назад»: на «Нет» — уходим, куда человек и шёл
  function askLeave(byBack) {
    if (!leave || !cart.length || leaveAsked() || busy()) return false;
    try { sessionStorage.setItem("leaveAsked", "1"); } catch {}
    const items = cart.map(({ k, qty }) => ({ w: workByKey(k), qty }));
    $("#leaveCards").innerHTML = items.slice(0, 4).map(({ w }) => `<i ${thumbOf(w)}></i>`).join("");
    $("#leaveSum").textContent = `${plural(cartSum().count, "карточка", "карточки", "карточек")} на ${money(cartSum().total)}`;
    leaveBack = byBack;
    leave.hidden = false;
    document.body.style.overflow = "hidden";
    track("leave", { act: "shown", by: byBack ? "back" : "exit", total: money(cartSum().total) });
    setTimeout(() => leave.querySelector(".leave__box").focus(), 50);
    return true;
  }
  leave?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-leave]");
    if (!b && e.target !== leave) return;
    const act = b ? b.dataset.leave : "stay";
    if (leave.hidden) return;  // окно ещё гаснет: второй Enter не должен ответить на вопрос ещё раз
    leave.hidden = true;
    document.body.style.overflow = "";
    track("leave", { act });
    if (act === "yes") $("#cartOrder").click();
    if (act === "no") {
      setCart([]);
      toast("Корзина очищена");
      if (leaveBack) history.back();
    }
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && leave && !leave.hidden) leave.hidden = true, (document.body.style.overflow = ""); });
  // Компьютер: мышь ушла за верх окна
  const leaveArmedAt = Date.now();
  document.addEventListener("mouseout", (e) => {
    if (!e.relatedTarget && e.clientY <= 0 && Date.now() - leaveArmedAt > 4000 && matchMedia("(hover: hover)").matches) askLeave(false);
  });
  // Телефон: лишняя запись в истории — первое «Назад» показывает окно, а не уводит с сайта
  const armBack = () => {
    if (cart.length && !leaveAsked() && !(history.state && (history.state.leave || history.state.lb))) history.pushState({ leave: 1 }, "");
  };
  let lastHash = location.hash;
  addEventListener("popstate", () => {
    const inPage = lastHash !== location.hash;  // ссылка внутри страницы («Оставить отзыв») — это не уход с сайта
    lastHash = location.hash;
    if (lbClosing) return void ((lbClosing = false), armBack());
    if (inPage || (history.state && history.state.leave)) return;
    if (lb.hidden && !leaveAsked() && cart.length) askLeave(true);
  });
  armBack();
  window.__armLeave = armBack;  // корзина пополнилась — снова «взводим» кнопку «Назад»

  bump($("#favCount"), favs.length);
  bump($("#cartCount"), cart.reduce((n, x) => n + x.qty, 0));
  renderFavs();
  renderCart();

  // ---------------------------------------------------------------
  //  Поиск по каталогу: персонажи и вселенные
  // ---------------------------------------------------------------
  const norm = (t) => String(t || "").toLowerCase().replace(/ё/g, "е");
  const searchIndex = [
    ...UNIVERSES.map((u) => ({ u, text: norm(`${u.name} ${u.id}`) })),
    ...CHARACTERS.map((c) => ({ c, text: norm(`${c.name} ${c.nameRu || ""} ${c.full || ""} ${c.subtitle || ""} ${c.id} ${uni(c.universe).name}`) })),
  ];
  const sInput = $("#searchInput"), sRes = $("#searchRes");
  // На телефоне поле узкое — короткая подсказка
  const narrow = matchMedia("(max-width: 860px)"), tiny = matchMedia("(max-width: 400px)");
  const setPh = () => (sInput.placeholder = "Найти героя или коллекцию");
  setPh();
  [narrow, tiny].forEach((m) => m.addEventListener("change", setPh));
  let sHits = [];

  function renderSearch() {
    const q = sInput.value.trim();
    if (!q) return (sRes.hidden = true);
    const words = norm(q).split(/\s+/);
    sHits = searchIndex.filter((it) => words.every((wd) => it.text.includes(wd))).slice(0, 6);
    sRes.innerHTML = sHits.length
      ? sHits.map((it, i) => {
          if (it.u) {
            const n = WORKS.filter((w) => w.c.universe === it.u.id).length;
            return `<button type="button" class="sres" data-hit="${i}"><img src="${it.u.icon}" alt="" width="40" height="40"><span><b>${esc(it.u.name)}</b><span>${n ? `Коллекция, ${plural(n, "карточка", "карточки", "карточек")}` : "Нарисуем под заказ"}</span></span></button>`;
          }
          const w = WORKS.find((x) => x.c === it.c && x.rarity === "special") || WORKS.find((x) => x.c === it.c);
          return `<button type="button" class="sres" data-hit="${i}"><i ${thumbOf(w)}></i><span><b>${esc(it.c.name)}</b><span>${esc(uni(it.c.universe).name)}, от ${money(Math.min(...Object.keys(it.c.variants).map((r) => CONFIG.prices[r])))}</span></span></button>`;
        }).join("")
      : `<div class="sres sres--none"><span>Такого героя пока нет в каталоге — нарисуем под заказ.</span><button type="button" class="btn btn--sm" data-hit="custom">Заказать «${esc(q.length > 24 ? q.slice(0, 24) + "…" : q)}»</button></div>`;
    sRes.hidden = false;
  }
  function pickHit(i) {
    const q = sInput.value.trim(), it = sHits[i];
    if (q) track("search", { q: q.slice(0, 60), pick: it ? (it.u ? it.u.name : it.c.name) : "свой персонаж" });
    sInput.value = "";
    sRes.hidden = true;
    sInput.blur();
    if (i === "custom") return go(`builder?other=${encodeURIComponent(q.slice(0, 60))}`);
    if (it.u) return go(`catalog/${it.u.id}`);
    const w = WORKS.find((x) => x.c === it.c && x.rarity === "special") || WORKS.find((x) => x.c === it.c);
    // Уже на странице этой коллекции — открываем окно здесь, иначе переходим в неё
    if (pageCollection === it.c.universe) openProduct(WORKS.indexOf(w));
    else go(`catalog/${it.c.universe}?card=${workKey(w)}`);
  }
  sInput.addEventListener("input", renderSearch);
  sInput.addEventListener("focus", renderSearch);
  sInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") sInput.value = "", (sRes.hidden = true);
    if (e.key === "Enter" && !sRes.hidden) e.preventDefault(), pickHit(sHits.length ? 0 : "custom");
  });
  sRes.addEventListener("click", (e) => {
    const b = e.target.closest("[data-hit]");
    if (b) pickHit(b.dataset.hit === "custom" ? "custom" : +b.dataset.hit);
  });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".search")) sRes.hidden = true; });

  // ---------------------------------------------------------------
  //  Слайдер видео: по центру одно, соседние выглядывают по бокам.
  //  Играет только активное; досмотрел — листается дальше.
  // ---------------------------------------------------------------
  if ($("#vstage")) (() => {
  const vstage = $("#vstage"), vdots = $("#vdots");
  vstage.innerHTML = VIDEOS.map((v, i) => `
    <div class="vslide" data-i="${i}">
      <video data-src="${v.src}" data-poster="${v.poster}" muted playsinline preload="none"></video>
      <span class="vslide__bar"><i></i></span>
    </div>`).join("");
  vdots.innerHTML = VIDEOS.map((_, i) => `<button type="button" role="tab" aria-label="Видео ${i + 1}" data-i="${i}"></button>`).join("");
  const slides = $$(".vslide", vstage);
  let vIdx = 0, vVisible = false;

  function layoutSlides() {
    const n = slides.length;
    slides.forEach((el, i) => {
      // Кратчайшее смещение с учётом зацикливания: -1, 0, +1 …
      let d = (i - vIdx + n) % n;
      if (d > n / 2) d -= n;
      const side = d !== 0;
      el.style.transform = `translateX(${d * 78}%) scale(${side ? 0.8 : 1}) rotateY(${d * -8}deg)`;
      el.style.opacity = Math.abs(d) > 1 ? 0 : side ? 0.35 : 1;
      el.style.filter = side ? "blur(1px) brightness(.5)" : "none";
      el.style.zIndex = 10 - Math.abs(d);
      el.classList.toggle("is-active", !side);
      const v = $("video", el);
      if (side) v.pause();
    });
    $$("button", vdots).forEach((b, i) => b.classList.toggle("is-on", i === vIdx));
    playActive();
  }

  function playActive() {
    const v = $("video", slides[vIdx]);
    if (!vVisible) return v.pause();
    v.preload = "auto";
    v.play().catch(() => {});
    // Подгружаем следующее заранее
    $("video", slides[(vIdx + 1) % slides.length]).preload = "metadata";
  }

  function goVideo(i) {
    const prev = $("video", slides[vIdx]);
    vIdx = (i + slides.length) % slides.length;
    if (prev !== $("video", slides[vIdx])) prev.currentTime = 0;
    layoutSlides();
  }

  slides.forEach((el, i) => {
    const v = $("video", el);
    v.addEventListener("ended", () => i === vIdx && goVideo(vIdx + 1));
    v.addEventListener("timeupdate", () => el.style.setProperty("--p", (v.currentTime / (v.duration || 1)).toFixed(3)));
    el.addEventListener("click", () => {
      if (i !== vIdx) return goVideo(i);
      v.paused ? v.play().catch(() => {}) : v.pause();
    });
  });
  $$("[data-vstep]").forEach((b) => b.addEventListener("click", () => goVideo(vIdx + +b.dataset.vstep)));
  vdots.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) goVideo(+b.dataset.i); });

  // Свайп
  let vx0 = null;
  vstage.addEventListener("pointerdown", (e) => (vx0 = e.clientX));
  vstage.addEventListener("pointerup", (e) => {
    if (vx0 === null) return;
    const dx = e.clientX - vx0;
    vx0 = null;
    if (Math.abs(dx) > 40) goVideo(vIdx + (dx < 0 ? 1 : -1));
  }, true);
  // Если был свайп — не считать это кликом по слайду
  vstage.addEventListener("click", (e) => { if (e.detail && Math.abs(e.clientX - (vstage._down ?? e.clientX)) > 40) e.stopPropagation(); }, true);
  vstage.addEventListener("pointerdown", (e) => (vstage._down = e.clientX));

  // Постеры и видео начинаем грузить, только когда слайдер близко к экрану
  new IntersectionObserver(([en], obs) => {
    if (!en.isIntersecting) return;
    $$("video", vstage).forEach((v) => { v.poster = v.dataset.poster; v.src = v.dataset.src; });
    obs.disconnect();
  }, { rootMargin: "1200px" }).observe(vstage);
  new IntersectionObserver(([en]) => { vVisible = en.isIntersecting; playActive(); }, { threshold: 0.35 }).observe(vstage);
  layoutSlides();
  })();

  // Главная: новинки — последние добавленные карточки (через бота — самые свежие), по одной на героя
  if ($("#newCards")) {
    const seenChar = new Set();
    const fresh = [...WORKS].reverse().filter((w) => !seenChar.has(w.c.id) && seenChar.add(w.c.id)).slice(0, 8);
    const one = fresh.map((w) => `
      <a class="newc" href="catalog/${w.c.universe}?card=${workKey(w)}">
        <span class="newc__img"><img src="${sm(w.a)}" alt="" width="400" height="539"></span>
        <b>${esc(w.c.name)} <em>Новинка</em></b><span class="newc__sub"><span>${esc(uni(w.c.universe).short || uni(w.c.universe).name)}</span><strong>${money(CONFIG.prices[w.rarity])}</strong></span>
      </a>`).join("");
    // Бегущая строка: список дважды подряд, лента сдвигается на половину и начинается заново
    // картинки ленты грузим сразу — иначе при подгрузке строка «прыгает»
    const copy = one.replace(/<a class="newc"/g, '<a class="newc" tabindex="-1" aria-hidden="true"');
    $("#newCards").innerHTML = `<div class="newcards__track">${one}${copy}${copy}</div>`;
    // Бесконечная лента на родной прокрутке: пальцем листается в обе стороны с инерцией системы,
    // сама медленно едет, когда её не трогают. Три одинаковых набора: уходя за край, незаметно
    // переносимся в средний — лента не кончается.
    const box = $("#newCards"), track = $(".newcards__track", box);
    const SPEED = reduceMotion ? 0 : 0.03; // px за мс
    let setW = 1, pos = 0, last = 0, userUntil = 0, visible = true, mouse = null, moved = false;
    const measure = () => { setW = track.scrollWidth / 3 || 1; };
    const recenter = () => {
      if (box.scrollLeft < setW * 0.5) box.scrollLeft += setW;
      else if (box.scrollLeft > setW * 1.5) box.scrollLeft -= setW;
      pos = box.scrollLeft;
    };
    const frame = (t) => {
      const dt = Math.min(48, t - (last || t)); last = t;
      if (t > userUntil && !mouse) {
        pos += SPEED * dt;
        box.scrollLeft = pos;
        if (pos > setW * 1.5) pos -= setW, (box.scrollLeft = pos);
      }
      if (visible) requestAnimationFrame(frame); else last = 0;
    };
    const touched = () => (userUntil = performance.now() + 1800);
    ["touchstart", "touchmove", "wheel"].forEach((ev) => box.addEventListener(ev, touched, { passive: true }));
    box.addEventListener("scroll", () => { if (performance.now() < userUntil || mouse) recenter(); }, { passive: true });
    // Мышью — тянуть, как пальцем
    box.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button > 0) return;
      mouse = { x: e.clientX, left: box.scrollLeft }; moved = false;
    });
    addEventListener("pointermove", (e) => {
      if (!mouse) return;
      const dx = e.clientX - mouse.x;
      if (Math.abs(dx) > 5) moved = true, box.classList.add("is-drag");
      box.scrollLeft = mouse.left - dx;
    });
    addEventListener("pointerup", () => { if (mouse) mouse = null, box.classList.remove("is-drag"), touched(); });
    box.addEventListener("click", (e) => { if (moved) e.preventDefault(), e.stopPropagation(), (moved = false); }, true);
    box.addEventListener("dragstart", (e) => e.preventDefault());
    const start = () => { measure(); box.scrollLeft = setW; pos = setW; };
    start();
    addEventListener("load", start);
    addEventListener("resize", () => { measure(); recenter(); });
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) requestAnimationFrame(frame); }).observe(box);
  }
  if ($("#promos") && (CONFIG.promos || []).length) {
    // Коллекции, у которых есть карточки: все их карточки — как на странице коллекции
    const colSets = UNIVERSES.map((u) => ({ u, cards: WORKS.filter((w) => w.c.universe === u.id) })).filter((x) => x.cards.length);
    const setSum = (x) => x.cards.reduce((n, w) => n + CONFIG.prices[w.rarity], 0);
    // Серия целиком: каждая пятая карточка самой серии — бесплатно (самые дешёвые)
    const setFree = (x) => {
      if (!CONFIG.promo41) return { n: 0, discount: 0 };
      const units = x.cards.map((w) => CONFIG.prices[w.rarity]).sort((a, b) => a - b);
      const n = Math.floor(units.length / 5);
      return { n, discount: units.slice(0, n).reduce((a, v) => a + v, 0) };
    };
    $("#promos").innerHTML = CONFIG.promos.map((p) => `
      <div class="promo${p.action === "buycollection" ? " promo--sets" : ""}"><span class="promo__tag">${esc(p.tag || "Акция")}</span><h3>${esc(p.title)}</h3><p>${esc(p.text || "")}</p>
        ${p.action === "buycollection" ? `<div class="promo__cols">${colSets.map((x) => `
            <button type="button" class="promo__col" data-buycol="${x.u.id}">
              <img src="${x.u.icon}" alt="" width="40" height="40" loading="lazy">
              <span><b>${esc(x.u.short || x.u.name)}</b><small>${plural(x.cards.length, "карточка", "карточки", "карточек")}${setFree(x).n ? `, ${setFree(x).n}\u00a0бесплатно` : ""}</small></span>
              <em>${setFree(x).n ? `<s>${money(setSum(x))}</s>` : ""}${money(setSum(x) - setFree(x).discount)}</em>
            </button>`).join("")}</div>`
          : p.link ? `<a href="${esc(p.link)}" class="btn btn--sm">${esc(p.linkText || "Подробнее")}</a>` : ""}</div>`).join("");
    // Нажали на коллекцию — сразу форма заказа со всеми её карточками
    $("#promos").addEventListener("click", (e) => {
      const b = e.target.closest("[data-buycol]");
      if (!b) return;
      const x = colSets.find((y) => y.u.id === b.dataset.buycol);
      const f = setFree(x);
      sendOrder([
        `Привет! Хочу коллекцию «${x.u.name}» целиком:`,
        ...x.cards.map((w) => `• ${w.c.name} (${RARITY[w.rarity].toLowerCase()}): 1 × ${money(CONFIG.prices[w.rarity])}`),
        `• Всего карточек: ${x.cards.length}`,
        f.n ? `• Акция «Вся серия»: ${plural(f.n, "карточка", "карточки", "карточек")} из серии бесплатно, −${money(f.discount)}` : null,
        `• Сумма: ${money(setSum(x) - f.discount)}`,
      ]);
    });
    $("#promo").hidden = false;
    if (location.hash === "#promo") (() => {
      // Пришли по ссылке «Акции» с другой страницы: держим блок на месте, пока выше догружаются новинки и отзывы
      const keep = () => $("#promo").scrollIntoView({ behavior: "instant" }), ro = new ResizeObserver(keep);
      const stop = () => ro.disconnect();
      ro.observe(document.body);
      ["wheel", "touchstart", "keydown", "pointerdown"].forEach((t) => addEventListener(t, stop, { once: true, passive: true }));
      setTimeout(stop, 4000);
    })();
  }

  if (PAGE === "builder") initBuilder();

  // ---------------------------------------------------------------
  //  Отзывы: на главной — три последних, на /reviews — все и форма.
  //  Новый отзыв уходит Владу в Telegram; его ответ из бота показывается под отзывом.
  // ---------------------------------------------------------------
  const rvList = $("#rvList");
  if (rvList) {
    const home = PAGE === "index";
    const locale = window.LANG === "en" ? "en-US" : "ru-RU";
    const fmtDate = (iso) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
    const stars = (n) => `<span class="rv-stars" aria-label="${n} из 5">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`;
    const rvItem = (r) => `
      <article class="rv">
        <header class="rv__head"><b class="rv__name">${esc(r.name)}</b>${stars(r.rating)}<time class="rv__date" datetime="${esc(r.date)}">${fmtDate(r.date)}</time></header>
        <p class="rv__text">${esc(r.text)}</p>
        ${(r.media || []).length ? `<div class="rv__media">${r.media.map((m) => m.kind === "video"
          ? `<video class="rv__video" src="${m.src || `/media/r/${m.id}`}#t=0.1" controls playsinline preload="metadata"></video>`
          : `<a class="rv__photo" href="${m.src || `/media/r/${m.id}`}" target="_blank" rel="noopener"><img src="${m.src || `/media/r/${m.id}`}" alt="Фото к отзыву" loading="lazy"></a>`).join("")}</div>` : ""}
        ${r.reply ? `<div class="rv__reply"><b>Ответ ${esc(CONFIG.brand)}</b><p>${esc(r.reply)}</p></div>` : ""}
      </article>`;
    const sum = (d) => {
      $("#rvSum").hidden = !d.total;
      if (d.total) $("#rvSum").innerHTML = `<b class="rv-sum__avg">${Number(d.avg).toFixed(1).replace(".", window.LANG === "en" ? "." : ",")}</b>${stars(Math.round(d.avg))}<span>${plural(d.total, "отзыв", "отзыва", "отзывов")}</span>`;
    };
    // Демо для просмотра вёрстки: ?demo=reviews показывает примеры с пометкой «Демо».
    // Обычные посетители их не видят, в базу они не попадают.
    const DEMO = new URLSearchParams(location.search).get("demo") === "reviews";
    const DEMO_ITEMS = [
      { name: "Пример: Аня", rating: 5, text: "Так будет выглядеть отзыв покупателя: пара строк о карточках, доставке и впечатлениях.", date: "2026-11-05T12:00:00Z",
        reply: "А так — ответ магазина, который Влад пишет из бота.",
        media: [{ kind: "photo", src: "assets/cards/sm/guts-special-a.jpg" }, { kind: "photo", src: "assets/cards/sm/griffith-common-a.jpg" }] },
      { name: "Пример: Дима", rating: 4, text: "Отзыв без ответа магазина. Длинный текст переносится по строкам, а на главной обрезается после шести строк, чтобы карточки отзывов были одной высоты.", date: "2026-11-03T12:00:00Z" },
      { name: "Пример: Kate", rating: 5, text: "Short review example.", date: "2026-10-28T12:00:00Z" },
      { name: "Пример: Лёша", rating: 3, text: "Четвёртый пример — на главной его не видно, только на странице отзывов.", date: "2026-10-20T12:00:00Z" },
    ];
    if (DEMO) $$('a[href^="reviews"]').forEach((l) => l.setAttribute("href", l.getAttribute("href").replace(/^reviews/, "reviews?demo=reviews")));
    if (DEMO) rvList.insertAdjacentHTML("beforebegin", `<p class="rv-demo">Демо: это примеры отзывов для просмотра вёрстки. Посетители сайта их не видят.</p>`);
    let shown = 0;
    async function loadReviews(reset) {
      if (reset) shown = 0;
      try {
        const d = DEMO
          ? { ok: true, items: DEMO_ITEMS.slice(shown, shown + (home ? 3 : 10)), total: DEMO_ITEMS.length, avg: 4.3 }
          : await (await fetch(`api/reviews?limit=${home ? 3 : 10}&offset=${shown}`)).json();
        if (!d.ok) throw new Error();
        sum(d);
        const html = d.items.map(rvItem).join("");
        if (reset) rvList.innerHTML = html;
        else rvList.insertAdjacentHTML("beforeend", html);  // уже показанные не пересоздаём: фото не мигают, видео не сбрасывается
        shown += d.items.length;
        if (!d.total) rvList.innerHTML = `<p class="rv-empty">Отзывов пока нет — будь первым, кто расскажет о своих карточках.</p>`;
        if (!home) $("#rvMore").hidden = shown >= d.total;
      } catch {
        if (reset) $("#rvSum").hidden = true, rvList.innerHTML = `<p class="rv-empty">Не удалось загрузить отзывы. Обнови страницу чуть позже.</p>`;
      }
    }
    loadReviews(true);

    if (!home) {
      $("#rvMore").addEventListener("click", () => loadReviews(false));
      // Файлы к отзыву: до 4 фото (сжимаются в браузере) и одно видео до 30 МБ
      let files = [];
      const renderFiles = () => {
        $("#rvThumbs").hidden = !files.length;
        $("#rvThumbs").innerHTML = files.map((f, i) => `<div class="rv-thumb">${f.kind === "video"
          ? `<video src="${f.url}#t=0.1" muted playsinline preload="metadata"></video><i>▶</i>` : `<img src="${f.url}" alt="">`}
          <button type="button" data-rmf="${i}" aria-label="Убрать файл">×</button></div>`).join("");
        $("#rvUpText").textContent = files.length ? "+ Добавить ещё" : "+ Добавить фото или видео";
      };
      $("#rvFiles").addEventListener("change", (e) => {
        for (const file of e.target.files) {
          const video = /^video\//.test(file.type);
          if (!video && !/^image\//.test(file.type)) { toast("Это не фото и не видео"); continue; }
          if (video && files.some((f) => f.kind === "video")) { toast("Можно приложить одно видео"); continue; }
          if (video && file.size > 30 * 1024 * 1024) { toast("Видео больше 30 МБ — обрежь его или выбери покороче"); continue; }
          if (!video && files.filter((f) => f.kind === "photo").length >= 4) { toast("Можно приложить до 4 фото"); continue; }
          if (!video && file.size > 25 * 1024 * 1024) { toast("Фото больше 25 МБ — выбери поменьше"); continue; }
          files.push({ kind: video ? "video" : "photo", file, url: URL.createObjectURL(file) });
        }
        e.target.value = "";
        renderFiles();
      });
      $("#rvThumbs").addEventListener("click", (e) => {
        const b = e.target.closest("[data-rmf]");
        if (!b) return;
        URL.revokeObjectURL(files[+b.dataset.rmf].url);
        files.splice(+b.dataset.rmf, 1);
        renderFiles();
      });
      // Отправка с файлами — через XHR, чтобы показывать, сколько загрузилось
      const sendForm = (fd, btn) => new Promise((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open("POST", "api/reviews");
        x.upload.onprogress = (ev) => { if (ev.lengthComputable) btn.textContent = `Загружаем… ${Math.round((ev.loaded / ev.total) * 100)}%`; };
        x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} resolve({ ok: x.status >= 200 && x.status < 300, d }); };
        x.onerror = () => reject(new TypeError("network"));
        x.send(fd);
      });
      let rating = 0;
      const paint = (n) => $$("#rvRate [data-r]").forEach((b) => {
        b.classList.toggle("is-on", +b.dataset.r <= n);
        b.setAttribute("aria-checked", +b.dataset.r === rating);
      });
      $("#rvRate").addEventListener("click", (e) => {
        const b = e.target.closest("[data-r]");
        if (b) rating = +b.dataset.r, paint(rating), err("");
      });
      $("#rvRate").addEventListener("mouseover", (e) => { const b = e.target.closest("[data-r]"); if (b) paint(+b.dataset.r); });
      $("#rvRate").addEventListener("mouseleave", () => paint(rating));
      // Ошибка встаёт под своё поле и уходит, как только его начали исправлять
      const err = (msg, el) => {
        const p = $("#rvErr"), box = el && el.closest(".input");
        p.textContent = msg;
        p.hidden = !msg;
        [$("#rvName"), $("#rvText")].forEach((f) => {
          f.classList.toggle("is-bad", f === el);
          f.setAttribute("aria-invalid", f === el);
        });
        if (msg) box ? box.after(p) : $("#rvSubmit").before(p);
        if (el) el.focus();
        // Видны и текст ошибки, и само поле. Сразу, а не плавно: иначе вторая прокрутка отменяет первую
        if (msg) [p, box].forEach((n) => n?.scrollIntoView({ block: "nearest", behavior: "instant" }));
      };
      $("#rvForm").addEventListener("input", (e) => e.target.classList.contains("is-bad") && err(""));
      $("#rvForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = $("#rvName").value.trim(), text = $("#rvText").value.trim();
        if (!rating) return err("Поставь оценку — нажми на звёзды.", $("#rvRate [data-r='5']"));
        if (name.length < 2) return err("Напиши, как тебя зовут.", $("#rvName"));
        if (text.length < 10) return err("Отзыв слишком короткий — напиши хотя бы пару слов.", $("#rvText"));
        err("");
        const btn = $("#rvSubmit");
        btn.disabled = true;
        btn.textContent = "Отправляем…";
        try {
          if (DEMO) throw new Error("В демо-режиме отзыв не отправляется — открой страницу без ?demo=reviews.");
          const payload = { name, rating, text, website: $("#rvSite").value, lang: window.LANG || "ru" };
          let res;
          if (files.length) {
            btn.textContent = "Готовим фото…";
            const fd = new FormData();
            fd.append("json", JSON.stringify(payload));
            let n = 0;
            for (const f of files) {
              if (f.kind === "video") { fd.append("video", f.file, f.file.name || "video.mp4"); continue; }
              const url = await shrinkPhoto(f.url);
              if (!url) throw new Error("Не получилось прочитать фото — выбери другое (JPG или PNG)");
              fd.append(`photo${n++}`, await (await fetch(url)).blob(), `photo${n}.jpg`);
            }
            res = await sendForm(fd, btn);
          } else {
            const r = await fetch("api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
            res = { ok: r.ok, d: await r.json().catch(() => ({})) };
          }
          const d = res.d;
          if (!res.ok || !d.ok) throw new Error(d.error || "Не удалось отправить отзыв");
          files.forEach((f) => URL.revokeObjectURL(f.url));
          files = [];
          renderFiles();
          track("review_sent", { rating });
          $("#rvForm").hidden = true;
          $("#rvDone").hidden = false;
          $("#rvDoneText").textContent = d.status === "pending"
            ? "Он появится на сайте после проверки — обычно в течение дня."
            : "Он уже на сайте — смотри ниже.";
          // «Спасибо» читает и программа для незрячих. Прокрутка сразу, а не плавно: следом перерисуется список и оборвёт её
          $("#rvDone").focus({ preventScroll: true });
          $("#rvDone").scrollIntoView({ block: "nearest", behavior: "instant" });
          loadReviews(true);
        } catch (ex) {
          err(ex instanceof TypeError ? "Нет связи с сервером" : ex.message);
        } finally {
          btn.disabled = false;
          btn.textContent = "Отправить отзыв";
        }
      });
    }
  }
  // Карточки коллекции рисуем в конце: им нужны уже готовые избранное и окно товара
  if (PAGE === "collection" && uni(pageCollection)) openCollection(pageCollection);

  // Пришли из поиска или избранного с другой страницы — сразу открываем карточку
  const openCard = workByKey(new URLSearchParams(location.search).get("card"));
  if (openCard) openProduct(WORKS.indexOf(openCard));
})();
