/* Kalkulator ceny + wolne terminy (Moya Rooms). Dane: #calcData, zajęte noce: /calendario/api.php?action=busy */
(function () {
  var box = document.getElementById('calc');
  var dataEl = document.getElementById('calcData');
  if (!box || !dataEl) return;
  var D = JSON.parse(dataEl.textContent);
  var MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  var MONTHS_G = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  var WD = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
  var MAX_NIGHTS = 60, HORIZON_MONTHS = 18;
  var MIN = Math.max(1, D.minNights || 1);
  var MINH = Math.max(MIN, D.minNightsHigh || MIN); // minimum, gdy choć jedna noc wypada w sezonie wysokim

  var $ = function (id) { return document.getElementById(id); };
  var sel = $('calcP'), days = $('calDays'), title = $('calTitle'), prev = $('calPrev'), next = $('calNext');
  var hint = $('calcHint'), res = $('calcRes'), from = $('calcFrom');
  var form = $('calcForm'), err = $('calcErr'), send = $('calcSend'), okBox = $('calcOk');
  var t0 = Date.now();

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function nightsBetween(a, b) { return Math.round((parse(b) - parse(a)) / 864e5); }
  function pl(d) { var x = parse(d); return x.getDate() + ' ' + MONTHS_G[x.getMonth()] + ' ' + x.getFullYear(); }
  function short(d) { var x = parse(d); return pad(x.getDate()) + '.' + pad(x.getMonth() + 1) + '.' + x.getFullYear(); }
  function eur(n) { return n.toLocaleString('pl-PL') + ' €'; }
  function noce(n) { return n === 1 ? 'noc' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'noce' : 'nocy'); }
  function osoby(n) { return n === 1 ? 'osoba' : (n < 5 ? 'osoby' : 'osób'); }
  // sezony: wysoki, opcjonalnie średni (jeden lub kilka okresów MM-DD), reszta roku – niski
  function inSeason(md, r) {
    if (!r) return false;
    var L = r.length ? r : [r];
    for (var i = 0; i < L.length; i++) {
      var f = L[i].from, t = L[i].to;
      if (f <= t ? (md >= f && md <= t) : (md >= f || md <= t)) return true;
    }
    return false;
  }
  // Wielkanoc (algorytm Meeus/Jones/Butcher) – okres wokół niej jako sezon wysoki, np. D.easter = [-3, 1] (czwartek–poniedziałek)
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(new Date(y, mo - 1, da));
  }
  function inEaster(s) {
    if (!D.easter) return false;
    var e = easter(+s.slice(0, 4));
    return s >= addDays(e, D.easter[0]) && s <= addDays(e, D.easter[1]);
  }
  function season(s) { var md = s.slice(5); return (inSeason(md, D.high) || inEaster(s)) ? 'high' : (D.mid && inSeason(md, D.mid) ? 'mid' : 'low'); }
  function need(a0, d0) { if (MINH > MIN) for (var s = a0; s < d0; s = addDays(s, 1)) if (season(s) === 'high') return MINH; return MIN; }
  function minTxt() { return MINH > MIN ? MIN + ' ' + noce(MIN) + ', w sezonie wysokim ' + MINH : MIN + ' ' + noce(MIN); }
  function minNight(p) { var v = [D.night.low[p - 1], D.night.high[p - 1]]; if (D.night.mid) v.push(D.night.mid[p - 1]); return Math.min.apply(null, v); }

  var today = iso(new Date());
  var busy = {};
  var a = null, d = null;
  var view = parse(today); view.setDate(1);
  var first = new Date(view), last = new Date(view); last.setMonth(last.getMonth() + HORIZON_MONTHS);
  var horizon = iso(last);

  function free(a0, d0) { for (var s = a0; s < d0; s = addDays(s, 1)) if (busy[s]) return false; return true; }

  function quote(a0, d0, p) {
    var total = 0, dep = 0;
    for (var s = a0; s < d0; s = addDays(s, 1)) { var k = season(s); total += D.night[k][p - 1]; dep += D.deposit[k][p - 1]; }
    return { total: total, dep: dep, rest: total - dep };
  }

  function render() {
    title.textContent = MONTHS[view.getMonth()] + ' ' + view.getFullYear();
    prev.disabled = view <= first;
    next.disabled = view >= last;
    var y = view.getFullYear(), m = view.getMonth();
    var lead = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
    var html = '';
    for (var i = 0; i < lead; i++) html += '<span></span>';
    for (var k = 1; k <= n; k++) {
      var s = y + '-' + pad(m + 1) + '-' + pad(k);
      var cls = [], dis = s < today || s > horizon;
      var asDeparture = a && !d && s > a && nightsBetween(a, s) >= need(a, s) && nightsBetween(a, s) <= MAX_NIGHTS && free(a, s);
      if (busy[s]) { cls.push('d-busy'); if (!asDeparture) dis = true; }
      if (a && s === a) cls.push('d-sel', 'd-first');
      if (d && s === d) cls.push('d-sel', 'd-last');
      if (a && d && s > a && s < d) cls.push('d-in');
      if (asDeparture) cls.push('d-can');
      if (s === today) cls.push('d-today');
      var label = pl(s) + (busy[s] ? ', zajęte' : '');
      html += '<button type="button" data-d="' + s + '" class="' + cls.join(' ') + '"' + (dis ? ' disabled' : '') + ' aria-label="' + label + '"' +
        (cls.indexOf('d-sel') >= 0 ? ' aria-pressed="true"' : '') + '>' + k + '</button>';
    }
    days.innerHTML = html;
  }

  function update() {
    var p = +sel.value;
    var lo = minNight(p);
    var nr = D.rooms ? D.rooms[p - 1] : 0;
    var unit = nr === 1 ? 'za pokój z prywatną łazienką' : (nr > 1 ? 'za ' + nr + ' pokoje z łazienkami' : 'za całe mieszkanie');
    from.innerHTML = 'Od <b>' + eur(lo) + '</b> za noc ' + unit + ' (' + p + ' ' + osoby(p) + ')' +
      (MIN > 1 ? ', minimum ' + MIN + ' ' + noce(MIN) + ': od <b>' + eur(lo * MIN) + '</b>' : '');
    if (a && d) {
      var n = nightsBetween(a, d), q = quote(a, d, p);
      res.hidden = false;
      res.innerHTML = '<p class="calc-when"><b>' + n + ' ' + noce(n) + '</b>, ' + short(a) + ' – ' + short(d) + ', ' + p + ' ' + osoby(p) + '</p>' +
        '<dl class="calc-sum">' +
        '<div><dt>Najem' + (D.tax ? ' z podatkiem turystycznym' : '') + ' – płacisz właścicielowi na miejscu, przy przyjeździe</dt><dd>' + eur(q.rest) + '</dd></div>' +
        '<div><dt>Opłata serwisowa Moya Rooms – płacisz przy rezerwacji</dt><dd>' + eur(q.dep) + '</dd></div>' +
        '<div><dt><b>Razem za pobyt</b></dt><dd><b>' + eur(q.total) + '</b></dd></div>' +
        '</dl><p class="calc-tbc">Cena i dostępność do potwierdzenia.</p>';
      hint.textContent = 'Zmień daty, klikając nowy dzień przyjazdu.';
      err.hidden = true;
      var key = a + '|' + d + '|' + p;
      if (key !== lastCalc) { lastCalc = key; track('calc_price', { apt: D.apt, nights: n, persons: p, value: q.total, currency: 'EUR' }); }
    } else {
      res.hidden = true; res.innerHTML = '';
      hint.textContent = a ? 'Przyjazd: ' + short(a) + '. Teraz wybierz dzień wyjazdu' + (MINH > 1 ? ' (minimum ' + minTxt() + ').' : '.') : 'Wybierz dzień przyjazdu, a potem wyjazdu' + (MINH > 1 ? ' (minimum ' + minTxt() + ').' : '.');
    }
  }

  var lastCalc = '';
  function track(name, p) { if (window.mrEvent) window.mrEvent(name, p); }

  function showErr(t, el) { err.textContent = t; err.hidden = false; if (el) el.focus(); }
  var ERR = { dates: 'Te daty nie są już dostępne do wyboru. Wybierz je ponownie w kalendarzu.', persons: 'Sprawdź liczbę osób.',
    name: 'Wpisz imię i nazwisko.', email: 'Sprawdź adres e-mail.', phone: 'Sprawdź numer telefonu.', too_fast: 'Spróbuj ponownie za chwilę.',
    rate: 'Wysłano już kilka zapytań. Spróbuj ponownie za godzinę albo napisz na info@moyarooms.com.' };

  form.addEventListener('input', function () { err.hidden = true; });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    err.hidden = true;
    if (!(a && d)) { showErr('Najpierw wybierz w kalendarzu dzień przyjazdu i wyjazdu.'); days.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    var f = form.elements;
    if (f.name.value.trim().length < 2) return showErr(ERR.name, f.name);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) return showErr(ERR.email, f.email);
    var fd = new FormData(form);
    fd.append('apt', D.apt); fd.append('a', a); fd.append('d', d); fd.append('p', sel.value); fd.append('t0', String(t0));
    try { fd.append('src', JSON.stringify(window.mrSource ? window.mrSource() : {})); } catch (x) {}
    send.disabled = true; send.textContent = 'Wysyłanie…';
    fetch('/zapytanie/api.php', { method: 'POST', body: fd, credentials: 'omit' })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'mail' }; }); })
      .then(function (j) {
        if (j && j.ok) {
          var n = nightsBetween(a, d), p = +sel.value;
          track('generate_lead', { apt: D.apt, nights: n, persons: p, value: j.dep || 0, currency: 'EUR', total: j.total || 0 });
          form.hidden = true;
          okBox.hidden = false;
          okBox.innerHTML = '<h3>Dziękujemy, zapytanie wysłane</h3><p>' + n + ' ' + noce(n) + ', ' + short(a) + ' – ' + short(d) + ', ' + p + ' ' + osoby(p) +
            (j.total ? ', ' + eur(j.total) : '') + '.</p><p>Odpowiemy na adres <b></b>.</p>';
          okBox.querySelector('b').textContent = f.email.value.trim();
          okBox.focus();
          return;
        }
        var e = (j && j.error) || 'mail';
        if (ERR[e]) return showErr(ERR[e], e === 'name' || e === 'email' || e === 'phone' ? f[e] : null);
        var body = 'Przyjazd: ' + short(a) + '\nWyjazd: ' + short(d) + '\nLiczba osób: ' + sel.value + '\nImię i nazwisko: ' + f.name.value +
          '\nTelefon: ' + f.phone.value + '\n\n' + f.msg.value + '\n\n' + location.origin + location.pathname;
        err.innerHTML = 'Nie udało się wysłać. <a>Wyślij zapytanie e-mailem</a> albo napisz na info@moyarooms.com.';
        err.querySelector('a').href = 'mailto:info@moyarooms.com?subject=' + encodeURIComponent('Zapytanie: ' + document.title.split(' | ')[0]) + '&body=' + encodeURIComponent(body);
        err.hidden = false;
      })
      .catch(function () { showErr('Brak połączenia. Spróbuj ponownie albo napisz na info@moyarooms.com.'); })
      .then(function () { send.disabled = false; send.textContent = 'Wyślij zapytanie'; });
  });

  days.addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-d]');
    if (!b || b.disabled) return;
    var s = b.getAttribute('data-d');
    if (a && !d && s > a) {
      if (!free(a, s)) { hint.textContent = 'W tym okresie są zajęte noce. Wybierz inne daty.'; return; }
      if (nightsBetween(a, s) < need(a, s)) { var nn = need(a, s); hint.textContent = 'Minimalny pobyt ' + (nn > MIN ? 'w sezonie wysokim ' : '') + 'to ' + nn + ' ' + noce(nn) + '. Wybierz późniejszy dzień wyjazdu.'; return; }
      if (nightsBetween(a, s) > MAX_NIGHTS) { hint.textContent = 'Na pobyt dłuższy niż ' + MAX_NIGHTS + ' nocy napisz do nas: info@moyarooms.com.'; return; }
      d = s;
    } else {
      if (busy[s]) { hint.textContent = 'Ta noc jest zajęta. Wybierz inny dzień przyjazdu.'; return; }
      a = s; d = null;
    }
    render(); update();
    if (d) res.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  prev.addEventListener('click', function () { view.setMonth(view.getMonth() - 1); render(); });
  next.addEventListener('click', function () { view.setMonth(view.getMonth() + 1); render(); });
  sel.addEventListener('change', update);

  $('calWd').innerHTML = WD.map(function (w) { return '<span>' + w + '</span>'; }).join('');
  render(); update();

  fetch('/calendario/api.php?action=busy&a=' + encodeURIComponent(D.apt), { credentials: 'omit' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j || !j.ok) return;
      if (j.today && j.today > today) { today = j.today; }
      (j.busy || []).forEach(function (r) { for (var s = r[0]; s < r[1]; s = addDays(s, 1)) busy[s] = 1; });
      if (a && (busy[a] || (d && !free(a, d)))) { a = null; d = null; }
      render(); update();
    })
    .catch(function () {});
})();
