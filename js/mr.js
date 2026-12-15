/* Moya Rooms – zgoda na cookies, Google Analytics 4 + piksel Meta (tylko po zgodzie),
   zdarzenia (zapytanie, cena, e-mail) i źródło wizyty dołączane do zapytania. */
(function () {
  var GA_ID = 'G-7XL9V57YJR', FB_ID = '2405316476880233';
  var KEY = 'mr_consent', SRC = 'mr_src', DAYS = 180;
  var ls = null, ss = null;
  try { ls = window.localStorage; ss = window.sessionStorage; } catch (e) {}

  /* ---------- źródło wizyty (pierwsza strona w tej karcie) ---------- */
  try {
    if (ss && !ss.getItem(SRC)) {
      var q = new URLSearchParams(location.search), ref = '';
      try { var r = new URL(document.referrer); if (r.hostname !== location.hostname) ref = r.hostname.replace(/^www\./, ''); } catch (e) {}
      var cut = function (s) { return (s || '').slice(0, 80); };
      ss.setItem(SRC, JSON.stringify({
        ref: ref,
        us: cut(q.get('utm_source')), um: cut(q.get('utm_medium')), uc: cut(q.get('utm_campaign')),
        ck: q.get('gclid') || q.get('gbraid') || q.get('wbraid') ? 'gclid' : q.get('fbclid') ? 'fbclid' : q.get('msclkid') ? 'msclkid' : '',
        land: location.pathname.slice(0, 120)
      }));
    }
  } catch (e) {}
  window.mrSource = function () { try { return JSON.parse((ss && ss.getItem(SRC)) || '{}'); } catch (e) { return {}; } };

  /* ---------- zgoda ---------- */
  function readConsent() {
    try {
      var c = JSON.parse((ls && ls.getItem(KEY)) || 'null');
      if (c && c.v && Date.now() - c.t < DAYS * 864e5) return c.v;
    } catch (e) {}
    return null;
  }
  var consent = readConsent(), loaded = false;

  function load() {
    if (loaded) return; loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    gtag('consent', 'default', { ad_storage: 'granted', analytics_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
    gtag('js', new Date());
    gtag('config', GA_ID, { cookie_expires: 33696000 });
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    /* piksel Meta – standardowy kod */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0;
      t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', FB_ID);
    fbq('track', 'PageView');
    var apt = document.querySelector('[data-apt]');
    if (apt) {
      var id = apt.getAttribute('data-apt'), nm = apt.getAttribute('data-apt-name') || id, city = apt.getAttribute('data-city') || '';
      gtag('event', 'view_item', { items: [{ item_id: id, item_name: nm, item_category: city }] });
      fbq('track', 'ViewContent', { content_ids: [id], content_name: nm, content_category: city, content_type: 'product' });
    }
  }

  /* zdarzenia: wysyłane tylko po zgodzie */
  var FB = { generate_lead: 'Lead', click_email: 'Contact', owner_form: 'CompleteRegistration' };
  window.mrEvent = function (name, p) {
    if (!loaded) return;
    p = p || {};
    try { gtag('event', name, p); } catch (e) {}
    try {
      var fp = {};
      if (p.value != null) { fp.value = p.value; fp.currency = p.currency || 'EUR'; }
      if (p.apt) { fp.content_ids = [p.apt]; fp.content_name = p.apt; }
      if (FB[name]) fbq('track', FB[name], fp); else fbq('trackCustom', name, fp);
    } catch (e) {}
  };

  /* usuwa cookies Google Analytics i Meta (przy odmowie lub wycofaniu zgody) */
  function wipe() {
    var host = location.hostname, doms = ['', host, '.' + host, '.' + host.split('.').slice(-2).join('.')];
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (!/^(_ga|_gid|_gat|_gcl|_fbp|_fbc)/.test(n)) return;
      doms.forEach(function (d) { document.cookie = n + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : ''); });
    });
  }

  function save(v) {
    consent = v;
    try { ls && ls.setItem(KEY, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {}
    if (v === 'all') load();
    else { wipe(); if (loaded) location.reload(); }
  }

  /* ---------- baner ---------- */
  var css = '#mrCk{position:fixed;z-index:9999;left:12px;right:12px;bottom:12px;max-width:640px;margin:0 auto;' +
    'background:#fff;color:#3b2a20;border:1px solid #e2d8c8;border-radius:14px;box-shadow:0 8px 30px rgba(59,42,32,.18);' +
    'padding:16px 18px;font:15px/1.5 "DM Sans",system-ui,sans-serif}' +
    '#mrCk p{margin:0 0 12px}#mrCk a{color:#176f89}' +
    '#mrCk .b{display:flex;gap:10px;flex-wrap:wrap}' +
    '#mrCk button{flex:1 1 120px;min-height:44px;border-radius:10px;font:600 15px/1.2 "DM Sans",system-ui,sans-serif;cursor:pointer;padding:10px 14px}' +
    '#mrCk .y{background:#8B5A3C;color:#fff;border:2px solid #8B5A3C}' +
    '#mrCk .n{background:#fff;color:#8B5A3C;border:2px solid #8B5A3C}' +
    '#mrCk button:focus-visible{outline:3px solid #187896;outline-offset:2px}' +
    '@media (max-width:520px){#mrCk{font-size:14px;padding:14px;left:8px;right:8px;bottom:8px}#mrCk p{margin-bottom:10px}}' +
    '@media (prefers-color-scheme:dark){#mrCk{background:#2f241b;color:#f1e8db;border-color:#4a3a2d}#mrCk a{color:#7cc8de}' +
    '#mrCk .n{background:#2f241b;color:#f1e8db;border-color:#d9a57f}#mrCk .y{background:#d9a57f;border-color:#d9a57f;color:#1f1610}}';

  function banner() {
    if (document.getElementById('mrCk')) return;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var d = document.createElement('div');
    d.id = 'mrCk'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Zgoda na pliki cookie');
    var it = (document.documentElement.lang || '').indexOf('it') === 0;
    if (it) d.setAttribute('aria-label', 'Consenso ai cookie');
    d.innerHTML = it
      ? '<p>Con il tuo consenso useremo i cookie di Google Analytics e Meta (Facebook) per le statistiche delle visite e per misurare le nostre pubblicità. Dettagli: <a href="/modulo/informativa.html#cookie">informativa privacy e cookie</a>.</p>' +
        '<div class="b"><button type="button" class="n" data-v="min">Solo necessari</button><button type="button" class="y" data-v="all">Accetto</button></div>'
      : '<p>Za Twoją zgodą użyjemy plików cookie Google Analytics i Meta (Facebook) do statystyk odwiedzin i mierzenia naszych reklam. Szczegóły: <a href="/polityka-prywatnosci.html#cookies">polityka prywatności i cookies</a>.</p>' +
        '<div class="b"><button type="button" class="n" data-v="min">Tylko niezbędne</button><button type="button" class="y" data-v="all">Akceptuję</button></div>';
    d.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-v]');
      if (!b) return;
      save(b.getAttribute('data-v'));
      d.remove();
    });
    document.body.appendChild(d);
  }

  function init() {
    if (consent === 'all') load();
    else if (!consent) banner();
    else wipe();

    /* link „Ustawienia cookies” w stopce */
    document.addEventListener('click', function (ev) {
      var t = ev.target.closest('a,button');
      if (!t) return;
      if (t.hasAttribute('data-cookies')) { ev.preventDefault(); banner(); return; }
      var href = t.getAttribute('href') || '';
      if (href.indexOf('mailto:') === 0) window.mrEvent('click_email', { link_url: href.split('?')[0] });
      else if (/#calc$/.test(href)) {
        var m = href.match(/^\/[^/]+\/([^/]+)\/#calc$/);
        window.mrEvent('check_price_click', { link_url: href, apt_page: m ? m[1] : location.pathname });
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
