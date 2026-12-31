"""Поисковая оптимизация: карта сайта, главный адрес страниц (canonical), превью для ссылок
и у каждой коллекции — свой заголовок, описание, текст и разметка товаров прямо в HTML
(раньше это появлялось только после загрузки скриптов, и поисковики видели «Коллекция — Aniverse Flip»).

Готовые коллекции и персонажи берём из site/data.js, добавленные через бота — из базы (serve.py передаёт их сюда).
"""
import html
import json
import os
import re

# Главный адрес сайта: тот же сайт открывается и по адресу хостинга — поисковикам говорим, какой из них настоящий
CANON = os.environ.get("CANONICAL_URL", "https://aniverseflip.net").rstrip("/")
BRAND = "Aniverse Flip"
RARITY = {"common": "обычная", "special": "особая", "bonus": "бонусная"}
STATIC_PAGES = ["/", "/catalog", "/builder", "/how", "/reviews", "/about", "/contacts", "/offer", "/privacy"]

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site", "data.js")
_cache = {"mtime": None}


def _block(src, name):
    start = src.index(f"window.{name} = [")
    return src[start:src.index("\n];", start)]


def _load():
    """Коллекции, персонажи и цена из data.js (перечитываем, если файл поменялся)."""
    mtime = os.path.getmtime(_DATA)
    if _cache["mtime"] == mtime:
        return _cache
    src = open(_DATA, encoding="utf-8").read()
    unis = []
    for chunk in re.split(r"\n  \{", _block(src, "UNIVERSES"))[1:]:
        uid, name = re.search(r'id: "([\w-]+)"', chunk), re.search(r'\bname: "([^"]+)"', chunk)
        banner = re.search(r'banner: "([^"?]+)', chunk)
        if uid and name:
            unis.append({"id": uid[1], "name": name[1], "banner": banner and banner[1]})
    chars = []
    for chunk in re.split(r"\n  \{", _block(src, "CHARACTERS"))[1:]:
        m = re.search(r'id: "([\w-]+)", universe: "([\w-]+)", name: "([^"]+)"', chunk)
        if not m:
            continue
        about = re.search(r'about: "([^"]*)"', chunk)
        full = re.search(r'full: "([^"]*)"', chunk)
        for rarity, img in re.findall(r'(\w+): \["(assets/cards/[^"]+)"', chunk):
            chars.append({"key": f"{m[1]}:{rarity}", "universe": m[2], "name": m[3], "full": full[1] if full else m[3],
                          "about": about[1] if about else "", "rarity": rarity, "img": img})
    price = re.search(r"prices: \{\s*common: (\d+)", src)
    rate = re.search(r"bynPerRub: ([\d.]+)", src)
    # Доставка в рублях (как цена товара): {"evro": 200, "belpost": 700}; СДЭК — по тарифу, цены нет
    ship = {k: int(v) for k, v in re.findall(r'\{ id: "(\w+)"[^\n]*?price: \{[^}]*?RUB: (\d+)', src)}
    days = re.search(r'production: "(\d+)\D+(\d+)', src)
    _cache.update(ship=ship, days=(int(days[1]), int(days[2])) if days else (3, 7))
    _cache.update(mtime=mtime, unis=unis, chars=chars, rub=int(price[1]) if price else 700,
                  rate=float(rate[1]) if rate else 0.035)
    return _cache


def collections(extra_unis, hidden):
    """Все коллекции: [(id, название)], скрытые — без них."""
    d = _load()
    return [(u["id"], u["name"]) for u in d["unis"] + list(extra_unis) if u["id"] not in hidden]


def sitemap(extra_unis, hidden):
    urls = [CANON + p if p != "/" else CANON + "/" for p in STATIC_PAGES]
    urls += [f"{CANON}/catalog/{uid}" for uid, _ in collections(extra_unis, hidden)]
    body = "".join(f"  <url><loc>{html.escape(u)}</loc></url>\n" for u in urls)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + "</urlset>\n")


def robots():
    return (f"User-agent: *\nDisallow: /admin\nDisallow: /api/\n"
            f"Clean-param: card&lang&u&other&preset&promo\n\nSitemap: {CANON}/sitemap.xml\n# Описание сайта для нейросетей: {CANON}/llms.txt\n")


def _cards(uid, extra_cards):
    d = _load()
    out = [c for c in d["chars"] if c["universe"] == uid]
    for c in extra_cards:
        if c.get("universe") == uid:
            about = c.get("about") or ""
            out.append({"key": f"db{c['id']}:{c['rarity']}", "universe": uid, "name": c["name"], "full": c["name"],
                        "about": about if re.search(r"\w", about) else "", "rarity": c["rarity"], "img": f"assets/cards/db/{c['id']}-a.jpg"})
    return out


# Куда считаем доставку для Google. Россия и СНГ — СДЭК «по тарифу»: точной цены нет, поэтому не указываем
SHIP_TO = {"evro": ["BY"], "belpost": ["PL", "LT", "LV", "DE", "US"]}


def _shipping():
    """Доставка для разметки товаров (OfferShippingDetails). Срок — только изготовление, срок в пути не обещаем."""
    d = _load()
    lo, hi = d["days"]
    return [{
        "@type": "OfferShippingDetails",
        "shippingRate": {"@type": "MonetaryAmount", "value": d["ship"][way], "currency": "RUB"},
        "shippingDestination": [{"@type": "DefinedRegion", "addressCountry": c} for c in countries],
        "deliveryTime": {"@type": "ShippingDeliveryTime",
                         "handlingTime": {"@type": "QuantitativeValue", "minValue": lo, "maxValue": hi, "unitCode": "DAY"}},
    } for way, countries in SHIP_TO.items() if way in d["ship"]]


def _head(title, desc, path, image, extra=""):
    e = html.escape
    url = CANON + path
    return (f'  <link rel="canonical" href="{e(url)}">\n'
            f'  <meta property="og:type" content="website">\n'
            f'  <meta property="og:site_name" content="{BRAND}">\n'
            f'  <meta property="og:locale" content="ru_RU">\n'
            f'  <meta property="og:url" content="{e(url)}">\n'
            f'  <meta property="og:title" content="{e(title)}">\n'
            f'  <meta property="og:description" content="{e(desc)}">\n'
            f'  <meta property="og:image" content="{e(CANON + "/" + image)}">\n'
            f'  <meta name="twitter:card" content="summary_large_image">\n' + extra)


_TITLE = re.compile(r"<title>([^<]*)</title>")
_DESC = re.compile(r'<meta name="description" content="([^"]*)">')


def page(html_text, path):
    """Обычная страница: главный адрес и превью для ссылок (заголовок и описание — те, что в файле)."""
    t, dsc = _TITLE.search(html_text), _DESC.search(html_text)
    title = html.unescape(t[1]) if t else BRAND
    desc = html.unescape(dsc[1]) if dsc else ""
    return html_text.replace("</head>", _head(title, desc, path, "assets/brand/banner-berserk.jpg") + "</head>", 1)


def collection(html_text, uid, extra_unis, extra_cards):
    """Страница коллекции: свой заголовок, описание, текст о коллекции и разметка товаров. None — такой коллекции нет."""
    d = _load()
    uni = next((u for u in d["unis"] + list(extra_unis) if u["id"] == uid), None)
    if not uni:
        return None
    e = html.escape
    name, cards = uni["name"], _cards(uid, extra_cards)
    heroes = list(dict.fromkeys(c["name"] for c in cards))
    rub, byn = d["rub"], round(d["rub"] * d["rate"])
    who = ", ".join(heroes[:4]) + (" и другие" if len(heroes) > 4 else "")
    title = f"Стерео-карточки «{name}»" + (f" — {', '.join(heroes[:2])}" if heroes else "") + f" | {BRAND}"
    desc = (f"Стерео-карточки по аниме «{name}»" + (f": {who}" if heroes else "") +
            f". Наклони — и картинка оживает. {rub} ₽ / {byn} BYN, доставка по Беларуси, России и СНГ.")
    image = uni.get("banner") or (cards[0]["img"] if cards else "assets/brand/banner-berserk.jpg")
    path = f"/catalog/{uid}"

    shipping = _shipping()
    products = [{
        "@type": "Product",
        "name": f"Стерео-карточка {c['full']} («{name}»), {RARITY.get(c['rarity'], c['rarity'])} версия",
        "image": f"{CANON}/{c['img']}",
        "description": c["about"] or f"Лентикулярная стерео-карточка с героем «{name}»: при наклоне картинка меняется.",
        "brand": {"@type": "Brand", "name": BRAND},
        "offers": {"@type": "Offer", "price": rub, "priceCurrency": "RUB", "availability": "https://schema.org/InStock",
                   "shippingDetails": shipping,
                   "url": f"{CANON}{path}?card={c['key']}"},
    } for c in cards]
    graph = [{"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Каталог", "item": f"{CANON}/catalog"},
        {"@type": "ListItem", "position": 2, "name": name, "item": CANON + path}]}] + products
    ld = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False).replace("</", "<\\/")

    head = _head(title, desc, path, image, f'  <script type="application/ld+json">{ld}</script>\n')
    html_text = _TITLE.sub(lambda m: f"<title>{e(title)}</title>", html_text, 1)
    html_text = _DESC.sub(lambda m: f'<meta name="description" content="{e(desc)}">', html_text, 1)
    html_text = html_text.replace("</head>", head + "</head>", 1)
    html_text = html_text.replace('<h1 id="colTitle"></h1>', f'<h1 id="colTitle">{e(name)}</h1>', 1)

    # Текст о коллекции внизу страницы — его читают и люди, и поисковики
    seen, lines = set(), []
    for c in cards:
        if c["about"] and c["name"] not in seen:
            seen.add(c["name"])
            lines.append(f"<li><b>{e(c['full'])}</b> — {e(c['about'])}</li>")
    about = (f'  <section class="section seo-about">\n    <div class="wrap">\n'
             f'      <h2 class="seo-about__h">Стерео-карточки «{e(name)}»</h2>\n'
             f'      <p>Лентикулярные карточки с героями «{e(name)}»' + (f": {e(who)}" if heroes else "") +
             ". Наклони карточку — и картинка меняется, будто оживает. "
             f"Цена карточки — {rub} ₽ ({byn} BYN). Делаем за 3–7 дней и отправляем Европочтой по Беларуси, "
             "Белпочтой за границу и СДЭК по России и странам СНГ. Любого другого героя этой вселенной "
             'можно <a href="builder">заказать отдельно</a>.</p>\n'
             + (f'      <ul class="seo-about__list">\n        ' + "\n        ".join(lines) + "\n      </ul>\n" if lines else "")
             + "    </div>\n  </section>\n\n</main>")
    return html_text.replace("</main>", about, 1)


def llms(extra_unis, hidden, extra_cards):
    """/llms.txt — описание сайта для нейросетей (ChatGPT, Gemini, Perplexity): что это, цены, как заказать."""
    d = _load()
    rub, rate = d["rub"], d["rate"]
    byn = round(rub * rate)
    cols = []
    for uid, name in collections(extra_unis, hidden):
        heroes = list(dict.fromkeys(c["name"] for c in _cards(uid, extra_cards)))
        cols.append(f"- [{name}]({CANON}/catalog/{uid}): " + (", ".join(heroes) if heroes else "карточки под заказ"))
    return f"""# {BRAND}

> {BRAND} — мастерская лентикулярных (стерео) карточек по аниме из Беларуси. При наклоне картинка на карточке
> меняется и «оживает». Готовые коллекции по популярным аниме и индивидуальные карточки по фото — с собой,
> друзьями, парой или любым персонажем. Доставка по Беларуси, России, странам СНГ и за границу.

## Что можно заказать
- Готовые стерео-карточки из коллекций: {rub} ₽ / {byn} BYN / $10 / €10 за карточку. У многих героев есть обычная и особая версия.
- Индивидуальная карточка по фото или с любым персонажем на выбор: 1800 ₽ / {round(1800 * rate)} BYN / $50 / €50.
- Подарок анимешнику, другу или второй половинке: карточку можно собрать в конструкторе и добавить свою фразу.
- Акции: 2 индивидуальные карточки — третья из каталога в подарок; 4 карточки — пятая (мистери-карточка) в подарок; при покупке коллекции целиком каждая пятая карточка бесплатно.

## Коллекции
{chr(10).join(cols)}

## Как заказать
1. Выбрать карточку в [каталоге]({CANON}/catalog) или собрать свою в [конструкторе]({CANON}/builder).
2. Оформить заказ на сайте (оставить Telegram, Instagram или TikTok) или написать в Telegram-бота [@aniverse_agent](https://t.me/aniverse_agent).
3. Мы согласуем детали и оплату, изготовим карточку за 3–7 дней и отправим.

## Доставка
- Европочта по Беларуси — 7 BYN.
- Белпочта за границу — около 25 BYN / 700 ₽ / $8 / €7.
- СДЭК по России и странам СНГ — по тарифу СДЭК.

## Страницы
- [Главная]({CANON}/)
- [Каталог коллекций]({CANON}/catalog)
- [Собрать свою карточку]({CANON}/builder)
- [Как это работает]({CANON}/how)
- [Отзывы покупателей]({CANON}/reviews)
- [О нас]({CANON}/about)
- [Контакты]({CANON}/contacts)

## Контакты
- Telegram-бот для заказов и вопросов: https://t.me/aniverse_agent
- Telegram-канал: https://t.me/Aniverse_3Dcards
- Instagram: https://www.instagram.com/aniverse_3dcards
- TikTok: https://www.tiktok.com/@aniverse_3dcards
"""
