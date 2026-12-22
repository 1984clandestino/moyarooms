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
  /* ---------- okno zgody: jak na moyatravel.com (pełny ekran, okno na środku) ---------- */
  var css = '#mrCk{position:fixed;inset:0;z-index:2147483000;background:rgba(31,22,16,.66);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}' +
    '#mrCk .ck{position:relative;width:100%;max-width:600px;max-height:calc(100% - 32px);overflow-y:auto;box-sizing:border-box;background:#fff;color:#3b2a20;' +
    'border-radius:24px;box-shadow:0 24px 80px rgba(0,0,0,.4);padding:36px 40px 28px;font:16px/1.55 "DM Sans",system-ui,sans-serif;text-align:left}' +
    '#mrCk h2{font:600 32px/1.15 Outfit,system-ui,sans-serif;color:#8B5A3C;margin:0 48px 14px 0;text-wrap:balance}' +
    '#mrCk p{margin:0 0 14px}' +
    '#mrCk .cats{background:#EFE6D8;border-radius:14px;padding:14px 16px;font-size:14px;color:#3b2a20}#mrCk .cats strong{color:#8B5A3C}' +
    '#mrCk .sm{font-size:13px;color:#6b5444;margin:0 0 18px}#mrCk a{color:#176f89;font-weight:600}' +
    '#mrCk .x{position:absolute;top:14px;right:14px;width:44px;height:44px;border:0;border-radius:50%;cursor:pointer;background:transparent url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%236b5444\' stroke-width=\'2\' stroke-linecap=\'round\'%3E%3Cpath d=\'M6 6l12 12M18 6L6 18\'/%3E%3C/svg%3E") center/20px no-repeat}' +
    '#mrCk .b{display:flex;flex-direction:row-reverse;gap:12px}' +
    '#mrCk .b button{flex:1 1 0;min-height:54px;border-radius:20px;font:700 16px/1.2 "DM Sans",system-ui,sans-serif;cursor:pointer;padding:8px 12px}' +
    '#mrCk .y{background:#187896;color:#fff;border:0}#mrCk .y:hover{background:#12607a}' +
    '#mrCk .n{background:#fff;color:#8B5A3C;border:2px solid #8B5A3C}#mrCk .n:hover{background:#EFE6D8}' +
    '#mrCk .opt{display:flex;gap:14px;align-items:flex-start;justify-content:space-between;border:1.5px solid #e2d8c8;border-radius:14px;padding:14px 16px;margin:0 0 12px}' +
    '#mrCk .opt b{display:block;color:#8B5A3C;font-family:Outfit,system-ui,sans-serif;font-size:17px}#mrCk .opt span{font-size:14px;color:#6b5444}' +
    '#mrCk .sw{position:relative;flex:none;width:52px;height:30px;margin-top:2px}#mrCk .sw input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}' +
    '#mrCk .sw i{position:absolute;inset:0;border-radius:15px;background:#cdbca8;transition:background .2s;pointer-events:none}' +
    '#mrCk .sw i:after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .2s}' +
    '#mrCk .sw input:checked+i{background:#187896}#mrCk .sw input:checked+i:after{transform:translateX(22px)}#mrCk .sw input:disabled+i{opacity:.55}' +
    '#mrCk button:focus-visible,#mrCk .sw input:focus-visible+i{outline:3px solid #187896;outline-offset:2px}' +
    '@media (max-width:560px){#mrCk{padding:10px}#mrCk .ck{padding:26px 22px 20px;border-radius:20px}#mrCk h2{font-size:26px}#mrCk .b{flex-direction:column}#mrCk .b button{flex:none}}' +
    '@media (prefers-color-scheme:dark){#mrCk .ck{background:#2f241b;color:#f1e8db}#mrCk h2,#mrCk .cats strong,#mrCk .opt b{color:#d9a57f}' +
    '#mrCk .cats{background:#3a2c21;color:#f1e8db}#mrCk .sm,#mrCk .opt span{color:#cdbca8}#mrCk a{color:#7cc8de}#mrCk .opt{border-color:#4a3a2d}' +
    '#mrCk .n{background:#2f241b;color:#f1e8db;border-color:#d9a57f}}';

  var TXT = {
    pl: { label: 'Zgoda na pliki cookie', close: 'Zamknij – tylko niezbędne pliki cookie', title: 'Zanim zaczniesz planować pobyt',
      text: 'Używamy plików cookie, żeby strona działała. Za Twoją zgodą włączamy też cookie statystyczne i marketingowe: dzięki nim wiemy, które reklamy Moya Rooms naprawdę pomagają, i możemy pokazywać Ci oferty dopasowane do Twojego wyjazdu.',
      cats: '<strong>Niezbędne</strong> – zawsze włączone: działanie strony, kalkulatora cen i formularza zapytania.<br><strong>Statystyki i marketing</strong> – tylko za Twoją zgodą: Google Analytics, piksel Meta.',
      small: 'Zgodę możesz zmienić w każdej chwili w ustawieniach cookie na dole strony. <a href="/polityka-prywatnosci.html#cookies">Polityka prywatności i cookies</a>',
      all: 'Akceptuj wszystkie', choose: 'Wybierz, na co się zgadzasz', title2: 'Wybierz, na co się zgadzasz',
      nec: 'Niezbędne', necD: 'Zawsze włączone: działanie strony, kalkulatora cen i formularza zapytania.',
      mkt: 'Statystyki i marketing', mktD: 'Google Analytics i piksel Meta: statystyki odwiedzin i mierzenie naszych reklam.', save: 'Zapisz wybór' },
    it: { label: 'Consenso ai cookie', close: 'Chiudi – solo cookie necessari', title: 'Prima di iniziare',
      text: 'Usiamo i cookie per far funzionare il sito. Con il tuo consenso attiviamo anche i cookie statistici e di marketing: così capiamo quali pubblicità di Moya Rooms funzionano davvero.',
      cats: '<strong>Necessari</strong> – sempre attivi: funzionamento del sito e del modulo.<br><strong>Statistiche e marketing</strong> – solo con il tuo consenso: Google Analytics, pixel di Meta.',
      small: 'Puoi cambiare la scelta in qualsiasi momento dalle impostazioni cookie in fondo alla pagina. <a href="/modulo/informativa.html#cookie">Informativa privacy e cookie</a>',
      all: 'Accetta tutti', choose: 'Scegli a cosa acconsenti', title2: 'Scegli a cosa acconsenti',
      nec: 'Necessari', necD: 'Sempre attivi: funzionamento del sito e del modulo.',
      mkt: 'Statistiche e marketing', mktD: 'Google Analytics e pixel di Meta: statistiche delle visite e misurazione delle nostre pubblicità.', save: 'Salva la scelta' }
  };
  var oldOverflow = '';
  function closeBanner(d) { d.remove(); document.documentElement.style.overflow = oldOverflow; }
  function banner() {
    if (document.getElementById('mrCk')) return;
    if (!document.getElementById('mrCkCss')) { var st = document.createElement('style'); st.id = 'mrCkCss'; st.textContent = css; document.head.appendChild(st); }
    var T = TXT[(document.documentElement.lang || '').indexOf('it') === 0 ? 'it' : 'pl'];
    var d = document.createElement('div');
    d.id = 'mrCk'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', T.label);
    var main = '<div class="ck"><button type="button" class="x" data-v="min" aria-label="' + T.close + '"></button>' +
      '<h2>' + T.title + '</h2><p>' + T.text + '</p><p class="cats">' + T.cats + '</p><p class="sm">' + T.small + '</p>' +
      '<div class="b"><button type="button" class="y" data-v="all">' + T.all + '</button><button type="button" class="n" data-act="choose">' + T.choose + '</button></div></div>';
    var pick = '<div class="ck"><button type="button" class="x" data-v="min" aria-label="' + T.close + '"></button>' +
      '<h2>' + T.title2 + '</h2>' +
      '<div class="opt"><div><b>' + T.nec + '</b><span>' + T.necD + '</span></div><label class="sw"><input type="checkbox" checked disabled aria-label="' + T.nec + '"><i></i></label></div>' +
      '<div class="opt"><div><b>' + T.mkt + '</b><span>' + T.mktD + '</span></div><label class="sw"><input type="checkbox" id="mrCkMkt"' + (consent === 'all' ? ' checked' : '') + ' aria-label="' + T.mkt + '"><i></i></label></div>' +
      '<p class="sm">' + T.small + '</p>' +
      '<div class="b"><button type="button" class="y" data-v="all">' + T.all + '</button><button type="button" class="n" data-act="save">' + T.save + '</button></div></div>';
    d.innerHTML = main;
    d.addEventListener('click', function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      if (b.getAttribute('data-act') === 'choose') { d.innerHTML = pick; var f = d.querySelector('#mrCkMkt'); if (f) f.focus(); return; }
      if (b.getAttribute('data-act') === 'save') { var on = d.querySelector('#mrCkMkt').checked; closeBanner(d); save(on ? 'all' : 'min'); return; }
      var v = b.getAttribute('data-v');
      if (v) { closeBanner(d); save(v); }
    });
    document.body.appendChild(d);
    oldOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    var first = d.querySelector('.y'); if (first) first.focus({ preventScroll: true });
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
