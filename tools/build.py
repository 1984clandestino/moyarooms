#!/usr/bin/env python3
"""Genera le pagine statiche di moyarooms.com a partire da data/*.json.

Uso:  python3 tools/build.py
Crea/aggiorna: index.html, <citta>/index.html, <citta>/<appartamento>/index.html,
404.html, sitemap.xml e i link corti in .htaccess.
"""
import json, os, re, html, urllib.parse, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://moyarooms.com'
WA = '393446501947'
WA_SHOW = '+39 344 650 1947'
MAIL = 'info@moyarooms.com'
TODAY = datetime.date.today().isoformat()
HOME_CAR = {'url': 'https://moyatravel.com/wynajem-samochodu-wlochy/', 'text': 'wynajem samochodu we Włoszech'}

APTS = json.load(open(os.path.join(ROOT, 'data/apartamenty.json'), encoding='utf-8'))
CITIES = json.load(open(os.path.join(ROOT, 'data/miasta.json'), encoding='utf-8'))
CITY = {c['slug']: c for c in CITIES}

e = lambda s: html.escape(str(s), quote=True)

# Testi lunghi (zona, come arrivare, guida città) in data/teksty/*.md
TEKSTY_NOTA = 'Ceny, rozkłady i godziny są orientacyjne – stan na listopad 2026.'


def inline_md(s):
    s = e(s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)
    s = re.sub(r'\[([^\]]+)\]\((https?://[^)\s]+)\)', r'<a href="\2">\1</a>', s)
    return s


def md(text):
    """Markdown minimo: ### titoli, paragrafi, elenchi puntati (anche annidati), **grassetto**, [link](url)."""
    out = []
    for block in re.split(r'\n\s*\n', text.strip()):
        lines = block.split('\n')
        if lines[0].startswith('### '):
            out.append(f'<h3>{inline_md(lines[0][4:].strip())}</h3>')
            lines = lines[1:]
            if not lines:
                continue
        if lines[0].lstrip().startswith('- '):
            html_list, depth = '', -1
            for ln in lines:
                d = (len(ln) - len(ln.lstrip(' '))) // 2
                item = inline_md(ln.strip()[2:])
                if d > depth:
                    html_list += '<ul><li>' + item
                elif d == depth:
                    html_list += '</li><li>' + item
                else:
                    html_list += '</li></ul>' * (depth - d) + '</li><li>' + item
                depth = d
            html_list += '</li></ul>' * (depth + 1)
            out.append(html_list)
        else:
            out.append('<p>' + inline_md(' '.join(l.strip() for l in lines)) + '</p>')
    return '\n'.join(out)


def tekst(kind, name):
    p = os.path.join(ROOT, 'data', 'teksty', kind, name + '.md')
    return open(p, encoding='utf-8').read() if os.path.exists(p) else ''

from PIL import Image
WIDTHS = (480, 960, 1600)
_DIM = {}


def variants(name):
    """Crea (se mancano) le versioni WebP 480/960/1600 px di img/<name>.jpg e restituisce srcset e dimensioni."""
    src = os.path.join(ROOT, 'img', name + '.jpg')
    if name not in _DIM:
        im = Image.open(src)
        _DIM[name] = im.size
        os.makedirs(os.path.join(ROOT, 'img', 'w'), exist_ok=True)
        for w in WIDTHS:
            if w > im.width and w != WIDTHS[0]:
                continue
            out = os.path.join(ROOT, 'img', 'w', f'{name}-{w}.webp')
            if not os.path.exists(out) or os.path.getmtime(out) < os.path.getmtime(src):
                v = im.convert('RGB')
                if v.width > w:
                    v = v.resize((w, round(v.height * w / v.width)), Image.LANCZOS)
                v.save(out, 'WEBP', quality=78, method=6)
    W, H = _DIM[name]
    ws = [w for w in WIDTHS if w <= W] or [WIDTHS[0]]
    srcset = ', '.join(f'/img/w/{name}-{w}.webp {min(w, W)}w' for w in ws)
    return srcset, W, H


def pic(name, alt, sizes, eager=False, extra=''):
    srcset, W, H = variants(name)
    load = ' fetchpriority="high"' if eager else ' loading="lazy" decoding="async"'
    return f'<img src="/img/{name}.jpg" srcset="{srcset}" sizes="{sizes}" alt="{e(alt)}" width="{W}" height="{H}"{load}{extra}>'


_CSS = None


def inline_css():
    global _CSS
    if _CSS is None:
        fonts = open(os.path.join(ROOT, 'fonts/fonts.css'), encoding='utf-8').read().replace('url(./', 'url(/fonts/')
        site = open(os.path.join(ROOT, 'css/site.css'), encoding='utf-8').read()
        css = fonts + '\n' + site
        css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
        css = re.sub(r'\s*\n\s*', '\n', css).strip()
        _CSS = css
    return _CSS
url_of = lambda a: f"/{a['citySlug']}/{a['slug']}/"

# Dane strukturalne (schema.org)
IT_CITY = {'katania': 'Catania'}
IT_REGION = {'Sycylia': 'Sicilia', 'Kalabria': 'Calabria', 'Apulia': 'Puglia'}
ORG = {"@type": "Organization", "@id": SITE + "/#org", "name": "Moya Rooms", "legalName": "MOYA RENT S.R.L.S.",
       "url": SITE + "/", "logo": SITE + "/img/logo-mark.png", "email": MAIL, "vatID": "IT03375650805",
       "address": {"@type": "PostalAddress", "streetAddress": "Via Trapezzoli Sud 73", "postalCode": "89134",
                   "addressLocality": "Reggio Calabria", "addressCountry": "IT"},
       "knowsLanguage": ["pl", "it"]}
WEBSITE = {"@type": "WebSite", "@id": SITE + "/#website", "url": SITE + "/", "name": "Moya Rooms", "inLanguage": "pl",
           "publisher": {"@id": SITE + "/#org"}}


def apt_ld(a):
    """Apartament: tylko ulica bez numeru i współrzędne ulicy (jak na mapie)."""
    c = CITY[a['citySlug']]
    d = {"@type": "Apartment", "@id": SITE + url_of(a) + "#apartament", "name": a['h1'], "description": a.get('desc', ''),
         "url": SITE + url_of(a), "image": [SITE + f"/img/{n}.jpg" for n, _ in a['imgs'][:5]],
         "address": {"@type": "PostalAddress", "streetAddress": a['street'], "addressLocality": IT_CITY.get(c['slug'], c['name']),
                     "addressRegion": IT_REGION.get(a['region'], a['region']), "addressCountry": "IT"}}
    if a.get('geo'):
        d["geo"] = {"@type": "GeoCoordinates", "latitude": a['geo'][0], "longitude": a['geo'][1]}
    if a.get('pricing'):
        d["occupancy"] = {"@type": "QuantitativeValue", "minValue": 1, "maxValue": a['pricing']['maxGuests']}
    if a.get('equip'):
        d["amenityFeature"] = [{"@type": "LocationFeatureSpecification", "name": x, "value": True} for x in a['equip']]
    nb = a.get('bedrooms') or sum(1 for r in a.get('rooms', []) if r['t'] == 'sypialnia')
    nl = a.get('bathrooms') or sum(1 for r in a.get('rooms', []) if r['t'] == 'lazienka')
    if nb:
        d["numberOfBedrooms"] = nb
    if nl:
        d["numberOfBathroomsTotal"] = nl
    if a.get('cin'):
        d["identifier"] = {"@type": "PropertyValue", "propertyID": "CIN", "value": a['cin']}
    return d
img = lambda name: f"/img/{name}.jpg"


def wa(text):
    return f"https://wa.me/{WA}?text={urllib.parse.quote(text)}"


def plural_zdjec(n):
    if n == 1:
        return 'zdjęcie'
    if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14):
        return 'zdjęcia'
    return 'zdjęć'


WA_ICON = ('<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#fff" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.6c-2 0-4-.5-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5 1-1.7.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.1 1.1-1.1 2.7s1.2 3.1 1.3 3.3c.2.2 2.3 3.5 5.6 4.9 2.1.9 2.9 1 4 .8.6-.1 1.9-.8 2.2-1.5.3-.8.3-1.4.2-1.5l-.6-.3z"/></svg>')


def page(*, path, title, description, body, og_image='/img/og-home.jpg', jsonld=None, gal=None, noindex=False, wa_text='Dzień dobry! Piszę ze strony Moya Rooms.', car=None, apt=None):
    canonical = SITE + path
    ld = ''
    if isinstance(jsonld, list):
        jsonld = {'@context': 'https://schema.org', '@graph': [{k: v for k, v in x.items() if k != '@context'} for x in jsonld]}
    if jsonld:
        ld = '<script type="application/ld+json">' + json.dumps(jsonld, ensure_ascii=False).replace('</', '<\\/') + '</script>\n'
    main_attr = ''
    if apt:
        main_attr = f' data-apt="{e(apt["id"])}" data-apt-name="{e(apt["name"])}" data-city="{e(CITY[apt["citySlug"]]["name"])}"'
    galjs = ''
    if gal:
        galjs = '<script>window.GAL=' + json.dumps(gal, ensure_ascii=False) + ';</script>\n'
    robots = '<meta name="robots" content="noindex">\n' if noindex else ''
    if path == '/':
        robots += '<meta name="msvalidate.01" content="40F7A22BC76E47A71779A32458E7E861">\n'  # Bing Webmaster Tools
        robots += '<meta name="ahrefs-site-verification" content="ce244821c7825526c7ce4cfe46c94eb0c7ee6f9cc3631f514cbdc3afacaf38ab">\n'  # Ahrefs
        robots += '<meta name="facebook-domain-verification" content="p6t46vkf4ypbxlns86r8j24473bsty">\n'  # Meta (dominio)
    car = car or HOME_CAR
    carband = f'''<section class="band carband">
<div class="wrap">
<div>
<h2>Szukasz samochodu?</h2>
<p>Auto na wakacje wynajmiesz u nas, w Moya Travel – po polsku i bez stresu. Sprawdź: <a href="{car['url']}">{e(car['text'])}</a>.</p>
</div>
<a class="btn main" href="{car['url']}">Bezpłatna wycena auta →</a>
</div>
</section>
'''
    return f'''<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no">
<script src="https://analytics.ahrefs.com/analytics.js" data-key="PHw/VPaWr9HZqex3dYNvMA" async></script>
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
{robots}<link rel="canonical" href="{canonical}">
<link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="pl_PL">
<meta property="og:site_name" content="Moya Rooms">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{SITE}{og_image}">
<link rel="preload" href="/fonts/dm-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>
{inline_css()}
</style>
{ld}</head>
<body>

<header>
<nav class="nav" aria-label="Menu główne">
<a class="logo" href="/"><img src="/img/logo-mark.png" alt="" width="40" height="40">Moya Rooms</a>
<div class="links">
<a href="/#apartamenty">Apartamenty</a>
<a href="/#rezerwacja" class="hide-s">Jak zarezerwować</a>
<a href="#kontakt">Kontakt</a>
<a class="own" href="/proprietari/?lang=pl">Dodaj obiekt</a>
</div>
</nav>
</header>

<main id="top"{main_attr}>
{body}
{carband}<section id="kontakt" class="contact band">
<div class="wrap">
<div>
<h2>Kontakt</h2>
<p>Napisz do nas po polsku – pomożemy wybrać apartament i termin.</p>
</div>
<div class="cbox">
<a class="btn main" href="mailto:{MAIL}?subject={urllib.parse.quote('Zapytanie ze strony Moya Rooms')}">Napisz e-mail</a>
<div>E-mail: <a class="big" href="mailto:{MAIL}">{MAIL}</a></div>
</div>
</div>
</section>
</main>

<footer class="band" style="padding-block:28px">
<div class="wrap">
<div><strong style="color:var(--brown)">Moya Rooms</strong> · MOYA RENT S.R.L.S. · P.IVA 03375650805 · Via Trapezzoli Sud 73, 89134 Reggio Calabria · tel. {WA_SHOW}</div>
<div><a href="/proprietari/?lang=pl">Dla właścicieli: dodaj obiekt</a> · <a href="/polityka-prywatnosci.html">Polityka prywatności i cookies</a> · <a href="#" data-cookies>Ustawienia cookies</a> · © <span id="y">2026</span></div>
</div>
</footer>

{lightbox() if gal else ''}{galjs}<script src="/js/mr.js?v=2" defer></script>
<script src="/js/site.js?v=2" defer></script>
</body>
</html>
'''


def lightbox():
    return '''<div class="lb" id="lb" role="dialog" aria-modal="true" aria-label="Galeria zdjęć">
<img id="lbImg" alt="">
<button class="x" id="lbX" aria-label="Zamknij">×</button>
<button class="pv" id="lbP" aria-label="Poprzednie zdjęcie">‹</button>
<button class="nx" id="lbN" aria-label="Następne zdjęcie">›</button>
<div class="cap" id="lbC"></div>
</div>
'''


def crumbs(items):
    """items: [(name, path or None)]"""
    parts = []
    for i, (name, path) in enumerate(items):
        if i:
            parts.append('<span aria-hidden="true">›</span>')
        parts.append(f'<a href="{path}">{e(name)}</a>' if path else f'<span aria-current="page">{e(name)}</span>')
    ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, **({"item": SITE + p} if p else {})}
        for i, (n, p) in enumerate(items)]}
    return '<nav class="crumbs" aria-label="Jesteś tutaj">' + ''.join(parts) + '</nav>', ld


def price_badge(a):
    """Cena na zdjęciu: przy minimum kilku nocy – cały pobyt dla największej grupy, inaczej najniższa cena za noc."""
    pr = a.get('pricing')
    if not pr:
        return ''
    mn, mg = pr.get('minNights', 1), pr.get('badgeGuests', pr['maxGuests'])
    seasons = [pr['night'][k] for k in ('low', 'mid', 'high') if k in pr['night']]
    if pr.get('badgeMode') == 'night':
        amount = min(v for x in seasons for v in x)
        small = pr.get('badgeSmall') or f"za noc, do {pr['maxGuests']} osób"
    elif mn > 1:
        amount = min(x[mg - 1] for x in seasons) * mn
        small = f"{mn} nocy dla {mg} osób"
    else:
        amount = min(v for x in seasons for v in x)
        small = 'za noc, całe mieszkanie'
    return f'<span class="pbadge"><b>od {amount} €</b>{small}</span>'


def card(a, heading='h3', cover=False):
    u = url_of(a)
    n = len(a['imgs'])
    first = a['imgs'][0]
    if cover and a.get('cover'):
        first = next((im for im in a['imgs'] if im[0] == a['cover']), first)
    # w karcie krótko: najwyżej 4 tagi; opcje pobytu ze szczegółami są na stronie apartamentu
    tags = ''.join(f'<span>{e(t)}</span>' for t in a.get('tags', [])[:4])
    units = ''
    city = CITY[a['citySlug']]
    wa_t = f"Dzień dobry! Interesuje mnie {a['title']} {city['loc']} ({a['name']}). {SITE}{u}"
    return f'''<article class="apt" data-city="{e(a['citySlug'])}">
<a class="ph" href="{u}">{pic(first[0], a['title'] + ' ' + city['loc'] + ' – ' + first[1], '(max-width: 700px) 92vw, 380px')}<span class="n">{n} {plural_zdjec(n)}</span>{price_badge(a)}</a>
<div class="in"><{heading}><a href="{u}">{e(a['title'])}</a></{heading}><div class="sub">{e(a['name'])}</div><div class="where">{e(a['where'])}</div>
<p>{e(a.get('desc', ''))}</p>{units}{'<div class="tags">' + tags + '</div>' if tags else ''}
<div class="foot"><span class="cin">{'CIN: ' + e(a['cin']) if a.get('cin') else ''}</span><span class="bts"><a class="btn sm" href="{u}">Szczegóły</a><a class="btn sm main" href="{u}#{'calc' if a.get('pricing') else 'zapytaj'}">{'Sprawdź cenę' if a.get('pricing') else 'Zapytaj o termin'}</a></span></div></div>
</article>'''


# ---------- home ----------
def build_home():
    regions = []
    for a in APTS:
        if a['region'] not in regions:
            regions.append(a['region'])
    chips = ''.join(f'<a href="/{c["slug"]}/">{e(c["name"])}</a>' for c in CITIES)
    filters = ''
    if len(regions) > 1:
        filters = '<div class="filters" id="filters" role="group" aria-label="Region">' + \
            '<button aria-pressed="true" data-r="all">Wszystkie</button>' + \
            ''.join(f'<button aria-pressed="false" data-r="{e(r)}">{e(r)}</button>' for r in regions) + '</div>'
    blocks = []
    for r in regions:
        lst = [a for a in APTS if a['region'] == r]
        cs = []
        for a in lst:
            if a['citySlug'] not in cs:
                cs.append(a['citySlug'])
        links = ', '.join(f'<a href="/{c}/">{e(CITY[c]["name"])}</a>' for c in cs)
        blocks.append(f'<div class="region" data-region="{e(r)}"><h3>{e(r)} <small>{links}</small></h3><div class="grid">' +
                      '\n'.join(card(a) for a in lst) + '</div></div>')
    body = f'''<section class="hero band">
<div class="wrap">
<div>
<h1>Apartamenty na południu Włoch</h1>
<p class="lead">Wybierz apartament, napisz do nas po polsku i zarezerwuj bezpośrednio.</p>
<div class="chips">{chips}</div>
<div class="acts">
<a class="btn main" href="#apartamenty">Zobacz apartamenty</a>
</div>
</div>
<figure style="margin:0">
<div class="arch">{pic('hero', 'Zachód słońca nad zatoczką San Giovanni Li Cuti w Katanii', '(max-width: 820px) 92vw, 540px', eager=True)}</div>
<figcaption>San Giovanni Li Cuti, Katania – kilka kroków od <a href="/katania/apartament-przy-morzu/">Apartamentu przy morzu</a></figcaption>
</figure>
</div>
</section>

<section id="apartamenty" class="band">
<div class="wrap">
<h2>Nasze apartamenty</h2>
<p style="color:var(--soft);max-width:42em">Napisz, kiedy przyjeżdżasz i ile was jest – pomożemy wybrać najlepszą opcję.</p>
{filters}
<div id="list">
{chr(10).join(blocks)}
</div>
</div>
</section>

<section id="rezerwacja" class="band" style="background:var(--sand)">
<div class="wrap">
<h2>Jak zarezerwować</h2>
<div class="steps">
<div class="step"><h3>Napisz do nas</h3><p>Przez formularz na stronie apartamentu lub e-mailem: termin, liczba osób i apartament, który Cię interesuje.</p></div>
<div class="step"><h3>Sprawdzamy dostępność</h3><p>Odpowiadamy po polsku i wysyłamy cenę za Twój termin.</p></div>
<div class="step"><h3>Potwierdzamy rezerwację</h3><p>Dostajesz potwierdzenie i wszystkie informacje o przyjeździe.</p></div>
</div>
</div>
</section>

<section id="dla-wlascicieli" class="band owners">
<div class="wrap">
<div>
<p class="kick">Dla właścicieli</p>
<h2>Masz mieszkanie lub dom we Włoszech?</h2>
<p>Dodaj swój obiekt do Moya Rooms. Pokażemy go turystom z Polski – po polsku, ze zdjęciami, opisem i informacjami o dojeździe.</p>
<ul class="ticks">
<li>Wypełniasz formularz i dodajesz zdjęcia – stronę obiektu przygotujemy my.</li>
<li>Wyślemy Ci link do strony – jeśli zechcesz coś zmienić, poprawimy ją.</li>
</ul>
</div>
<div class="obox">
<a class="btn main" href="/modulo/?lang=pl">Dodaj obiekt</a>
<a class="btn" href="mailto:{MAIL}?subject={urllib.parse.quote('Mam obiekt we Włoszech – Moya Rooms')}">Napisz e-mail</a>
<p lang="it" class="itline">Sei proprietario? <a href="/modulo/?lang=it">Compila il modulo in italiano →</a></p>
</div>
</div>
</section>

<section id="wycieczki" class="band" hidden>
<div class="wrap"><h2>Wycieczki</h2><p>Sekcja w przygotowaniu.</p></div>
</section>
'''
    return page(path='/', title='Moya Rooms – Apartamenty we Włoszech',
                description=home_desc(),
                body=body)


REGION_LOC = {'Sycylia': 'na Sycylii', 'Kalabria': 'w Kalabrii', 'Apulia': 'w Apulii'}


def regions_cities():
    """[(regione, [città…])] nell'ordine in cui compaiono gli appartamenti."""
    out = []
    for a in APTS:
        r = next((x for x in out if x[0] == a['region']), None)
        if not r:
            r = (a['region'], [])
            out.append(r)
        name = CITY[a['citySlug']]['name']
        if name not in r[1]:
            r[1].append(name)
    return out


def home_desc():
    parts = [f"{REGION_LOC.get(r, r)} ({', '.join(c)})" for r, c in regions_cities()]
    return 'Apartamenty na południu Włoch – ' + ' i '.join(parts) + '. Obsługa i rezerwacja po polsku.'


# ---------- home nuova (anteprima in /anteprima/) ----------
# Regioni in arrivo: le scrive Michał, si tolgono quando arrivano i primi appartamenti
SOON_REGIONS = ['Kalabria', 'Apulia']
# Foto del mosaico in alto: (foto, città, slug appartamento)
HOME_MOSAIC = [('iwona-02', 'Palermo', 'palermo/apartament-przy-katedrze'),
               ('seba2-01', 'Avola', 'avola/apartament-z-basenem'),
               ('adriana-09', 'Katania', 'katania/apartament-przy-morzu')]


def plural_apt(n):
    if n == 1:
        return 'apartament'
    if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14):
        return 'apartamenty'
    return 'apartamentów'


def build_home_v2(path='/', noindex=False):
    regions = []
    for a in APTS:
        if a['region'] not in regions:
            regions.append(a['region'])
    reg = ''.join(f'<li class="on"><a href="#apartamenty"><strong>{e(r)}</strong> {sum(a["region"] == r for a in APTS)} {plural_apt(sum(a["region"] == r for a in APTS))}</a></li>' for r in regions)
    reg += ''.join(f'<li>{e(r)} – wkrótce</li>' for r in SOON_REGIONS if r not in regions)
    mosaic = ''
    for i, (f, c, u) in enumerate(HOME_MOSAIC):
        apt = next(a for a in APTS if url_of(a) == f'/{u}/')
        alt = f"{apt['title']} – {c}"
        mosaic += f'<a href="/{u}/">{pic(f, alt, "(max-width: 700px) 48vw, 320px", eager=(i == 0))}<span>{e(c)}</span></a>'
    cities = []
    for a in APTS:
        if a['citySlug'] not in cities:
            cities.append(a['citySlug'])
    tabs = f'<button type="button" aria-pressed="true" data-c="all">Wszystkie <b>{len(APTS)}</b></button>' + ''.join(
        f'<button type="button" aria-pressed="false" data-c="{c}">{e(CITY[c]["name"])} <b>{sum(a["citySlug"] == c for a in APTS)}</b></button>' for c in cities)
    pts = []
    for a in APTS:
        if a.get('geo'):
            pts.append({'lat': a['geo'][0], 'lng': a['geo'][1], 'url': url_of(a), 'title': a['title'],
                        'where': f"{CITY[a['citySlug']]['name']} · {a['street']}",
                        'img': f"/img/w/{(a.get('cover') or a['imgs'][0][0])}-480.webp"})
    body = f'''<section class="hm-hero band">
<div class="wrap">
<div>
<h1>Apartamenty na południu Włoch</h1>
<p class="lead">Wybierz apartament i wyślij nam zapytanie. Odpowiadamy po polsku, a rezerwujesz bezpośrednio.</p>
<ul class="hm-regions">{reg}</ul>
<div class="acts">
<a class="btn main" href="#apartamenty">Zobacz apartamenty</a>
<a class="btn" href="mailto:{MAIL}?subject={urllib.parse.quote('Zapytanie ze strony Moya Rooms')}">Napisz e-mail</a>
</div>
</div>
<div class="hm-mosaic">{mosaic}</div>
</div>
</section>

<section class="hm-why band">
<div class="wrap">
<div><h2>Po polsku</h2><p>Piszesz do nas po polsku i po polsku dostajesz odpowiedź – przed przyjazdem i w czasie pobytu.</p></div>
<div><h2>Dojazd i parking</h2><p>Przy każdym apartamencie opisujemy, jak dojechać z lotniska i gdzie zaparkować.</p></div>
<div><h2>Auto na miejscu</h2><p>Samochód na wakacje wynajmiesz u nas, w <a href="{HOME_CAR['url']}">Moya Travel</a>.</p></div>
</div>
</section>

<section id="apartamenty" class="band">
<div class="wrap">
<h2>Nasze apartamenty</h2>
<div class="hm-tabs" id="hmTabs" role="group" aria-label="Miasto">{tabs}</div>
<div class="grid" id="hmList">
{chr(10).join(card(a, cover=True) for a in APTS)}
</div>
</div>
</section>

<section id="mapa" class="band" style="background:var(--sand)">
<div class="wrap">
<h2>Gdzie są nasze apartamenty</h2>
<p class="hm-maptxt">Dotknij punktu, żeby zobaczyć apartament. Zaznaczamy ulicę, nie dokładny adres.</p>
<div class="hm-map" id="hmMap" data-pts="{e(json.dumps(pts, ensure_ascii=False))}" role="region" aria-label="Mapa apartamentów"></div>
</div>
</section>

<section id="rezerwacja" class="band">
<div class="wrap">
<h2>Jak zarezerwować</h2>
<div class="steps">
<div class="step"><h3>Napisz do nas</h3><p>Przez formularz na stronie apartamentu lub e-mailem: termin, liczba osób i apartament, który Cię interesuje.</p></div>
<div class="step"><h3>Sprawdzamy dostępność</h3><p>Odpowiadamy po polsku i wysyłamy cenę za Twój termin.</p></div>
<div class="step"><h3>Potwierdzamy rezerwację</h3><p>Dostajesz potwierdzenie i wszystkie informacje o przyjeździe.</p></div>
</div>
</div>
</section>
'''
    home = build_home()
    owners = home[home.index('<section id="dla-wlascicieli"'):home.index('<section id="wycieczki"')]
    body += owners + '<script src="/js/home2.js" defer></script>\n'
    return page(path=path, title='Moya Rooms – Apartamenty we Włoszech',
                description=home_desc(),
                body=body, noindex=noindex, jsonld=[ORG, WEBSITE])


# ---------- città ----------
def build_city(c):
    lst = [a for a in APTS if a['citySlug'] == c['slug']]
    cr, ld = crumbs([('Moya Rooms', '/'), (c['name'], None)])
    others = ' · '.join(f'<a href="/{o["slug"]}/">{e(o["h1"])}</a>' for o in CITIES if o['slug'] != c['slug'])
    body = f'''<section class="band phead">
<div class="wrap">
{cr}
<h1>{e(c['h1'])}</h1>
<p class="cityintro">{e(c['intro'])}</p>
</div>
</section>

<section class="band">
<div class="wrap">
<h2>{len(lst)} {'apartament' if len(lst) == 1 else 'apartamenty'} {e(c['loc'])}</h2>
<div class="grid">
{chr(10).join(card(a) for a in lst)}
</div>
<p style="margin-top:28px;color:var(--soft)">Zobacz też: {others}</p>
</div>
</section>
'''
    guide = tekst('miasta', c['slug'])
    if guide:
        body += f'''
<section class="band" style="background:var(--sand)" id="przewodnik">
<div class="wrap"><div class="prose">
<h2>{e(c['name'])}: dojazd, zwiedzanie i parkowanie</h2>
{md(guide)}
<p class="nota">{TEKSTY_NOTA}</p>
</div></div>
</section>
'''
    return page(path=f"/{c['slug']}/", title=c['title'], description=c['description'], body=body,
                og_image=img(lst[0].get('cover') or lst[0]['imgs'][0][0]),
                jsonld=[ld, {"@type": "ItemList", "name": c['h1'], "itemListElement": [
                    {"@type": "ListItem", "position": i + 1, "url": SITE + url_of(x), "name": x['h1']} for i, x in enumerate(lst)]}],
                wa_text=f"Dzień dobry! Interesują mnie apartamenty {c['loc']}.", car=c.get('car'))


# ---------- appartamento ----------
def calc_box(a, wa_t):
    """Kalkulator ceny + wolne terminy (z kalendarza) + formularz zapytania wysyłany e-mailem."""
    pr = a['pricing']
    data = {'apt': a['id'], 'high': pr['high'], 'mid': pr.get('mid'), 'night': pr['night'], 'deposit': pr['deposit'],
            'maxGuests': pr['maxGuests'], 'minNights': pr.get('minNights', 1), 'tax': bool(pr.get('taxIncluded'))}
    if pr.get('minNightsHigh'):
        data['minNightsHigh'] = pr['minNightsHigh']
    if pr.get('easter'):
        data['easter'] = pr['easter']
    if pr.get('roomsByGuests'):
        data['rooms'] = pr['roomsByGuests']
    js = json.dumps(data, ensure_ascii=False).replace('</', '<\\/')
    opts = ''.join(f'<option value="{i}"{" selected" if i == min(2, pr["maxGuests"]) else ""}>{i} {"osoba" if i == 1 else ("osoby" if i < 5 else "osób")}</option>'
                   for i in range(1, pr['maxGuests'] + 1))
    crib = ('<label class="calc-check"><input type="checkbox" name="crib" value="1"> Potrzebne łóżeczko dla dziecka (bezpłatne)</label>'
            if pr.get('crib') else '')
    return f'''<aside class="box calc" id="calc" aria-label="Cena i dostępność">
<h2>Cena i dostępność</h2>
<p class="calc-plan">{e(pr['summary'])}</p>
<label class="calc-row">Liczba osób <select id="calcP">{opts}</select></label>
<p class="calc-from" id="calcFrom"></p>
<div class="cal-head"><button type="button" id="calPrev" aria-label="Poprzedni miesiąc">‹</button><b id="calTitle" aria-live="polite"></b><button type="button" id="calNext" aria-label="Następny miesiąc">›</button></div>
<div class="cal-grid" id="calWd"></div>
<div class="cal-grid" id="calDays"></div>
<p class="calc-legend"><i class="lg-busy"></i> zajęte <i class="lg-sel"></i> Twój pobyt</p>
<p class="calc-hint" id="calcHint" aria-live="polite">Wybierz dzień przyjazdu, a potem wyjazdu.</p>
<div id="calcRes" hidden></div>
<form class="calc-form" id="calcForm" novalidate>
<h3>Wyślij zapytanie</h3>
<label><span>Imię i nazwisko</span><input name="name" autocomplete="name" required maxlength="120"></label>
<label><span>E-mail</span><input name="email" type="email" autocomplete="email" inputmode="email" required maxlength="160"></label>
<label><span>Telefon <span class="opt">(nieobowiązkowo)</span></span><input name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="40" placeholder="+48 …"></label>
<label><span>Wiek dzieci, jeśli jadą z Tobą <span class="opt">(nieobowiązkowo)</span></span><input name="kids" maxlength="120" placeholder="np. 3 i 8 lat"></label>
{crib}
<label><span>Przybliżona godzina przyjazdu <span class="opt">(nieobowiązkowo)</span></span><input name="eta" maxlength="60" placeholder="np. około 15:00"></label>
<label><span>Wiadomość <span class="opt">(nieobowiązkowo)</span></span><textarea name="msg" rows="3" maxlength="2000" placeholder="Pytania o dojazd, parking, okolicę…"></textarea></label>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="calc-err" id="calcErr" role="alert" hidden></p>
<button class="btn main" type="submit" id="calcSend">Wyślij zapytanie</button>
<p class="calc-priv">Odpowiemy na podany adres e-mail. Dane wykorzystamy tylko do obsługi zapytania (<a href="/polityka-prywatnosci.html">polityka prywatności</a>).</p>
</form>
<div class="calc-ok" id="calcOk" hidden tabindex="-1"></div>
<p class="calc-note">Opłata serwisowa Moya Rooms to nasza usługa: obsługa rezerwacji i kontakt z właścicielem po polsku. Płacisz ją dopiero po potwierdzeniu rezerwacji (Revolut lub przelew). Opłata serwisowa nie podlega zwrotowi, ale nie przepada: jeśli zrezygnujesz, przez 12 miesięcy możesz ją wykorzystać na dowolny nasz apartament albo na wynajem auta z Moya Travel na lotniskach, na których działamy.</p>
{'<p class="cin">CIN: ' + e(a['cin']) + '</p>' if a.get('cin') else ''}
<script type="application/json" id="calcData">{js}</script>
<script src="/js/calc.js?v=12" defer></script>
</aside>
'''


# Tipi di stanza standard (stessi del modulo proprietari)
ROOM_ORDER = ['sypialnia', 'salon', 'kuchnia', 'lazienka', 'zewnatrz', 'basen', 'budynek', 'okolica', 'inne']


def apt_photos(a):
    """Foto nell'ordine delle stanze: [(nome, didascalia, stanza)], più l'indice per nome."""
    alt = dict((n, c) for n, c in a['imgs'])
    seq = []
    for r in a.get('rooms', []):
        for n in r['img']:
            seq.append((n, alt[n], r['n']))
    done = {n for n, _, _ in seq}
    seq += [(n, c, '') for n, c in a['imgs'] if n not in done]
    return seq, {n: i for i, (n, _, _) in enumerate(seq)}


def rooms_html(a, idx):
    rooms = a.get('rooms') or []
    if not rooms:
        return ''
    out = []
    for r in rooms:
        n0 = r['img'][0]
        cnt = len(r['img'])
        badge = f'<span class="rc-n">{cnt} {plural_zdjec(cnt)}</span>' if cnt > 1 else ''
        d = f'<span class="rc-d">{e(r["d"])}</span>' if r.get('d') else ''
        out.append(f'<button class="rc" data-i="{idx[n0]}" aria-label="Zdjęcia: {e(r["n"])}">'
                   f'<span class="rc-img">{pic(n0, r["n"], "(max-width: 700px) 45vw, 220px")}{badge}</span>'
                   f'<span class="rc-t">{e(r["n"])}</span>{d}</button>')
    return '<h2 id="pomieszczenia">Pomieszczenia i zdjęcia</h2><div class="rooms">' + ''.join(out) + '</div>'


def build_apt(a):
    c = CITY[a['citySlug']]
    u = url_of(a)
    cr, ld = crumbs([('Moya Rooms', '/'), (c['name'], f"/{c['slug']}/"), (a['title'], None)])
    n = len(a['imgs'])
    seq, idx = apt_photos(a)
    gal_btns = []
    for i, (name, cap) in enumerate(a['imgs'][:5]):
        extra = (f'<span class="all">Wszystkie zdjęcia ({n})</span>' + price_badge(a)) if i == 0 else ''
        sizes = '(max-width: 700px) 92vw, 620px' if i == 0 else '(max-width: 700px) 1px, 300px'
        gal_btns.append(f'<button data-i="{idx[name]}" aria-label="Otwórz zdjęcie: {e(cap)}">' + pic(name, a['title'] + ' ' + c['loc'] + ' – ' + cap, sizes, eager=(i == 0)) + f'{extra}</button>')
    thumbs = rooms_html(a, idx) or ('<h2>Wszystkie zdjęcia</h2><div class="thumbs">' + ''.join(
        f'<button data-i="{idx[name]}" aria-label="Otwórz zdjęcie: {e(cap)}">' + pic(name, cap, '(max-width: 700px) 45vw, 200px') + '</button>'
        for name, cap in a['imgs']) + '</div>')
    tags = ''.join(f'<span>{e(t)}</span>' for t in a.get('tags', []))
    units = ''
    if a.get('units'):
        units = '<h2>Opcje pobytu</h2><ul class="units">' + ''.join(f'<li><b>{e(x[0])}</b> – {e(x[1])}</li>' for x in a['units']) + '</ul>'
    equip = ''
    if a.get('equip'):
        equip = '<h2>Wyposażenie</h2><ul class="eq">' + ''.join(f'<li>{e(x)}</li>' for x in a['equip']) + '</ul>'
    info = ''
    if a.get('info'):
        info = '<h2>Dobrze wiedzieć</h2><dl class="facts">' + ''.join(f'<div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>' for k, v in a['info']) + '</dl>'
    okolica = tekst('apartamenty', a['id'])
    if okolica:
        info += f'<h2 id="okolica">Okolica i dojazd</h2><div class="prose">{md(okolica)}<p class="nota">{TEKSTY_NOTA}</p></div>'
    wa_t = f"Dzień dobry! Interesuje mnie {a['title']} {c['loc']} ({a['name']}). {SITE}{u}"
    others = [o for o in APTS if o['id'] != a['id'] and o['citySlug'] == a['citySlug']]
    others += [o for o in APTS if o['citySlug'] != a['citySlug']]
    others = others[:3]
    mail_body = f"Dzień dobry!\nInteresuje mnie {a['title']} {c['loc']} ({a['name']}).\n\nPrzyjazd:\nWyjazd:\nLiczba osób:\nWiek dzieci (jeśli są):\n\n{SITE}{u}"
    side = calc_box(a, wa_t) if a.get('pricing') else f'''<aside class="box" id="zapytaj" aria-label="Rezerwacja">
<h2>Zapytaj o termin</h2>
<p>Napisz, kiedy przyjeżdżasz i ile was jest. Odpowiadamy po polsku e-mailem i wysyłamy cenę za Twój termin.</p>
<a class="btn main" href="mailto:{MAIL}?subject={urllib.parse.quote('Zapytanie: ' + a['title'] + ' ' + c['loc'])}&amp;body={urllib.parse.quote(mail_body)}">Napisz e-mail</a>
<p class="cin">{MAIL}</p>
{'<p class="cin">CIN: ' + e(a['cin']) + '</p>' if a.get('cin') else ''}
</aside>'''
    body = f'''<section class="band phead">
<div class="wrap">
{cr}
<h1>{e(a['h1'])}</h1>
<p class="sub">{e(a['name'])} · {e(a['where'])}</p>{'<p class="calc-jump"><a href="#calc">Sprawdź cenę i wolne terminy</a></p>' if a.get('pricing') else ''}
<div class="gal">{''.join(gal_btns)}</div>
</div>
</section>

<section class="band">
<div class="wrap pbody">
<div>
<h2>Opis</h2>
<p class="desc">{e(a.get('desc', ''))}</p>
{'<div class="tags" style="margin-top:16px">' + tags + '</div>' if tags else ''}
{thumbs}
{units}
{equip}
{info}
</div>
{side}
</div>
</section>

<section class="band" style="background:var(--sand)">
<div class="wrap">
<h2>Zobacz też</h2>
<div class="grid">
{chr(10).join(card(o) for o in others)}
</div>
</div>
</section>
'''
    desc = a.get('desc', '')
    meta = f"{a['h1']}: {desc}"
    if len(meta) > 158:
        meta = meta[:155].rsplit(' ', 1)[0].rstrip(',.–- ') + '…'
    gal = [[img(nm), cap, room] for nm, cap, room in seq]
    return page(path=u, title=f"{a['h1']} | Moya Rooms", description=meta, body=body,
                og_image=img(a.get('cover') or a['imgs'][0][0]), jsonld=[apt_ld(a), ld], gal={'name': a['title'], 'imgs': gal}, wa_text=wa_t,
                car=c.get('car'), apt=a)


def build_404():
    body = '''<section class="band err">
<div class="wrap">
<h1>Nie znaleźliśmy tej strony</h1>
<p class="lead" style="margin-inline:auto">Możliwe, że adres się zmienił. Zobacz nasze apartamenty:</p>
<div class="chips" style="justify-content:center">''' + ''.join(f'<a href="/{c["slug"]}/">{e(c["name"])}</a>' for c in CITIES) + '''</div>
<p><a class="btn main" href="/">Strona główna</a></p>
</div>
</section>
'''
    return page(path='/404.html', title='Nie znaleziono strony | Moya Rooms', description='Strona nie istnieje.', body=body, noindex=True)


def build_llms():
    """llms.txt – krótki opis strony dla asystentów AI (ChatGPT, Perplexity, Gemini…)."""
    L = ['# Moya Rooms', '',
         '> Apartamenty na wynajem na południu Włoch (' + '; '.join(f"{r}: {', '.join(c)}" for r, c in regions_cities()) + ') dla gości z Polski. '
         'Obsługa i rezerwacja po polsku, zapytania przez formularz na stronie apartamentu lub e-mailem (' + MAIL + '). '
         'Marka firmy MOYA RENT S.R.L.S. (Włochy), która prowadzi też wynajem samochodów Moya Travel (https://moyatravel.com).', '',
         'Strona jest po polsku. Ceny pokazuje kalkulator na stronie każdego apartamentu; cena i dostępność są zawsze do potwierdzenia.', '']
    for c in CITIES:
        lst = [a for a in APTS if a['citySlug'] == c['slug']]
        if not lst:
            continue
        L.append(f"## {c['name']}")
        L.append('')
        L.append(f"- [{c['h1']}]({SITE}/{c['slug']}/): przewodnik po mieście i lista apartamentów")
        for a in lst:
            L.append(f"- [{a['h1']}]({SITE}{url_of(a)}): {a.get('desc', '')}")
        L.append('')
    L += ['## Informacje', '',
          f'- [Polityka prywatności i cookies]({SITE}/polityka-prywatnosci.html)',
          f'- Kontakt: {MAIL}', '']
    return '\n'.join(L)


def write(rel, content):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8').write(content)


def main():
    write('index.html', build_home_v2())
    urls = ['/']
    for c in CITIES:
        write(f"{c['slug']}/index.html", build_city(c))
        urls.append(f"/{c['slug']}/")
    for a in APTS:
        write(f"{a['citySlug']}/{a['slug']}/index.html", build_apt(a))
        urls.append(url_of(a))
    write('404.html', build_404())
    urls.append('/polityka-prywatnosci.html')
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + \
        ''.join(f'<url><loc>{SITE}{u}</loc><lastmod>{TODAY}</lastmod></url>\n' for u in urls) + '</urlset>\n'
    write('sitemap.xml', sm)
    write('llms.txt', build_llms())
    # link corti in .htaccess, tra i due marcatori
    ht_path = os.path.join(ROOT, '.htaccess')
    ht = open(ht_path, encoding='utf-8').read()
    short = '# BEGIN link corti (generato da tools/build.py)\n' + \
        ''.join(f"RewriteRule ^{re.escape(a['short'])}/?$ {url_of(a)} [R=301,L]\n" for a in APTS) + \
        '# END link corti\n'
    ht = re.sub(r'# BEGIN link corti.*?# END link corti\n', '', ht, flags=re.S)
    ht = ht.replace('RewriteRule ^(.*)$ https://moyarooms.com/$1 [R=301,L]\n',
                    'RewriteRule ^(.*)$ https://moyarooms.com/$1 [R=301,L]\n\n' + short, 1)
    ht = re.sub(r'\n{3,}', '\n\n', ht)
    if 'ErrorDocument 404' not in ht:
        ht += '\nErrorDocument 404 /404.html\n'
    open(ht_path, 'w', encoding='utf-8').write(ht)
    print('Pagine generate:', len(urls) - 1, '+ 404')


if __name__ == '__main__':
    main()
