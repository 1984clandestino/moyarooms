(() => {
  const API = '/modulo/api.php';
  const MIN = 8, MAX = 45;
  const VIDEO_MAX = 400 * 1024 * 1024, DOC_MAX = 15 * 1024 * 1024, CHUNK = 8 * 1024 * 1024;
  const t0 = Date.now();
  const $ = s => document.querySelector(s);
  const form = $('#f'), msg = $('#msg'), btn = $('#sendBtn');
  let lang = 'it';
  let step = 1;
  const NSTEP = 5, KEY = 'mr_form_v2';

  // ---------- testi ----------
  const T = {
    it: { min: n => `Servono almeno ${MIN} foto in tutto (ora ${n}).`, max: `Massimo ${MAX} foto in tutto.`, req: n => n === 1 ? 'Manca 1 risposta obbligatoria: è evidenziata in rosso.' : `Mancano ${n} risposte obbligatorie: sono evidenziate in rosso.`,
          sending: 'Invio delle risposte…', up: (i, n) => `Carico la foto ${i} di ${n}…`, vid: p => `Carico il video… ${p}%`, doc: 'Carico il regolamento…',
          fin: 'Ultimo passo…', fail: 'Qualcosa non ha funzionato. Riprova tra poco oppure scrivici a info@moyarooms.com.',
          fast: 'Hai compilato troppo in fretta: attendi qualche secondo e riprova.', count: n => `${n} foto in tutto`, email: 'Controlla l\'indirizzo e-mail.',
          price: 'Scrivi il prezzo della prima riga per ogni stagione.', pin: 'Metti la puntina sulla mappa, sul punto esatto dell\'alloggio.',
          roomPh: r => `Aggiungi almeno una foto: ${r}.`, roomBeds: r => `Indica i letti: ${r}.`, tassa: 'La tassa di soggiorno deve essere compresa nel prezzo.',
          bigV: 'Il video è troppo grande (massimo 400 MB).', bigD: 'Il file è troppo grande (massimo 15 MB).', pinOk: (a, b) => `Puntina messa (${a}, ${b}).`,
          gpsNo: 'Non riusciamo a leggere la posizione: metti la puntina a mano.', choose: 'Scegli', night: n => n === 1 ? '1 notte' : `${n} notti`,
          noMode: 'Scegli prima come cambia il prezzo.', ptHint: 'Compila almeno la prima riga. Lascia vuote le righe che non ti servono.',
          steps: ['I tuoi dati e l\'alloggio', 'Stanze, foto e video', 'Dotazioni e regole', 'Prezzi e calendario', 'Zona e invio'], stepT: (n, t) => `Passo ${n} di ${NSTEP} · ${t}` },
    pl: { min: n => `Potrzebujemy co najmniej ${MIN} zdjęć łącznie (teraz ${n}).`, max: `Maksymalnie ${MAX} zdjęć łącznie.`, req: n => n === 1 ? 'Brakuje 1 obowiązkowej odpowiedzi – zaznaczyliśmy ją na czerwono.' : `Brakuje ${n} obowiązkowych odpowiedzi – zaznaczyliśmy je na czerwono.`,
          sending: 'Wysyłam odpowiedzi…', up: (i, n) => `Przesyłam zdjęcie ${i} z ${n}…`, vid: p => `Przesyłam film… ${p}%`, doc: 'Przesyłam regulamin…',
          fin: 'Ostatni krok…', fail: 'Coś poszło nie tak. Spróbuj ponownie za chwilę albo napisz do nas: info@moyarooms.com.',
          fast: 'Formularz wypełniono zbyt szybko – odczekaj kilka sekund i spróbuj ponownie.', count: n => `Zdjęcia łącznie: ${n}`, email: 'Sprawdź adres e-mail.',
          price: 'Podaj cenę z pierwszego wiersza dla każdego sezonu.', pin: 'Wstaw pinezkę na mapie, w dokładnym miejscu obiektu.',
          roomPh: r => `Dodaj co najmniej jedno zdjęcie: ${r}.`, roomBeds: r => `Podaj łóżka: ${r}.`, tassa: 'Opłata miejscowa musi być wliczona w cenę.',
          bigV: 'Film jest za duży (maksymalnie 400 MB).', bigD: 'Plik jest za duży (maksymalnie 15 MB).', pinOk: (a, b) => `Pinezka wstawiona (${a}, ${b}).`,
          gpsNo: 'Nie udało się odczytać lokalizacji – wstaw pinezkę ręcznie.', choose: 'Wybierz', night: n => n === 1 ? '1 noc' : (n < 5 ? `${n} noce` : `${n} nocy`),
          noMode: 'Najpierw wybierz, od czego zależy cena.', ptHint: 'Uzupełnij co najmniej pierwszy wiersz. Wiersze, które Cię nie dotyczą, zostaw puste.',
          steps: ['Twoje dane i obiekt', 'Pomieszczenia, zdjęcia i film', 'Wyposażenie i zasady', 'Ceny i kalendarz', 'Okolica i wysyłka'], stepT: (n, t) => `Krok ${n} z ${NSTEP} · ${t}` }
  };
  const B = (it, pl) => `<span class="it">${it}</span><span class="pl">${pl}</span>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function applyLang(root) {
    root.querySelectorAll('option[data-it]').forEach(o => o.textContent = o.dataset[lang]);
    root.querySelectorAll('[data-ph-it]').forEach(i => i.placeholder = i.dataset['ph' + (lang === 'pl' ? 'Pl' : 'It')]);
    root.querySelectorAll('[data-al-it]').forEach(i => i.setAttribute('aria-label', i.dataset['al' + (lang === 'pl' ? 'Pl' : 'It')]));
  }
  function setLang(l) {
    lang = l;
    document.documentElement.lang = l;
    $('#lingua').value = l === 'pl' ? 'Polacco' : 'Italiano';
    document.querySelectorAll('.lang button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === l));
    applyLang(document);
    fillMins();
    renderPrices();
    renderCount();
    renderStep();
    pinText();
    try { localStorage.setItem('mr_lang', l); } catch (e) {}
  }

  // ---------- campi che compaiono a seconda delle risposte ----------
  const TOGGLES = [
    ['input[name=affitto_parti]', () => $('#partiSi').checked, '#partiBox', '#affitto_parti_note'],
    ['input[name=regolamento]', () => $('#regSi').checked, '#regBox', null],
    ['input[name=costi_extra]', () => $('#extraSi').checked, '#extraBox', '#costi_extra_note'],
    ['input[name=sconto]', () => $('#scontoFisso').checked || $('#scontoTratta').checked, '#scontoBox', null],
    ['input[name=calendario]', () => $('#calIcal').checked, '#icalBox', '#ical'],
    ['input[name=altri_alloggi]', () => $('#altriSi').checked, '#altriBox', null],
    ['#hasPool', () => $('#hasPool').checked, '#poolBox', '#piscina']
  ];
  function applyToggles() {
    TOGGLES.forEach(([, on, box, req]) => {
      const v = on();
      $(box).hidden = !v;
      if (req) $(req).required = v;
    });
    const mid = $('#hasMid').checked;
    document.querySelectorAll('.midonly').forEach(el => { el.hidden = !mid; });
    $('#media_periodo').required = mid;
    $('#min_media').required = mid;
  }
  TOGGLES.forEach(([sel]) => document.querySelectorAll(sel).forEach(el => el.addEventListener('change', applyToggles)));
  $('#hasMid').addEventListener('change', () => { applyToggles(); renderPrices(); });
  $('#incTassa').addEventListener('change', e => { if (e.target.checked) e.target.setCustomValidity(''); });

  // ---------- notti minime ----------
  function fillMins() {
    ['#min_bassa', '#min_media', '#min_alta'].forEach(id => {
      const s = $(id), v = s.value;
      s.innerHTML = `<option value="">${T[lang].choose}</option>` + Array.from({ length: 14 }, (_, i) => `<option value="${i + 1}">${T[lang].night(i + 1)}</option>`).join('');
      s.value = v;
    });
  }

  // ---------- prezzi ----------
  const ROWS = {
    intero: [["Tutto l'alloggio", 'Cały obiekt']],
    persone: [['1–2 persone', '1–2 osoby'], ['3 persone', '3 osoby'], ['4 persone', '4 osoby'], ['Ogni persona in più', 'Każda dodatkowa osoba']]
  };
  const COLS = [['bassa', 'Bassa stagione', 'Niski sezon'], ['media', 'Media stagione', 'Średni sezon'], ['alta', 'Alta stagione', 'Wysoki sezon']];
  let priceVals = {};
  function priceMode() {
    const r = form.querySelector('input[name=prezzo_tipo]:checked');
    return !r ? '' : (r.value.indexOf('unico') >= 0 ? 'intero' : 'persone');
  }
  function cols() { return COLS.filter(c => c[0] !== 'media' || $('#hasMid').checked); }
  function renderPrices() {
    const box = $('#ptab'), mode = priceMode();
    if (!mode) { box.innerHTML = ''; box.style.removeProperty('--cols'); $('#ptabHint').textContent = T[lang].noMode; return; }
    const cs = cols();
    box.style.setProperty('--cols', cs.length);
    let h = '<span></span>' + cs.map(c => `<span class="pt-h">${B(c[1], c[2])}</span>`).join('');
    ROWS[mode].forEach(([it, pl], ri) => {
      h += `<span class="pt-r">${B(it, pl)}</span>`;
      cs.forEach(c => {
        const k = it + '|' + c[0];
        h += `<input type="number" inputmode="numeric" min="0" step="1" placeholder="€" data-r="${esc(it)}" data-c="${c[0]}" data-first="${ri === 0 ? 1 : 0}"` +
             ` data-al-it="${esc(it + ', ' + c[1].toLowerCase())}" data-al-pl="${esc(pl + ', ' + c[2].toLowerCase())}" value="${esc(priceVals[k] || '')}">`;
      });
    });
    box.innerHTML = h;
    $('#ptabHint').textContent = mode === 'persone' ? T[lang].ptHint : '';
    applyLang(box);
  }
  $('#ptab').addEventListener('input', ev => { const i = ev.target; if (i.dataset.r) { priceVals[i.dataset.r + '|' + i.dataset.c] = i.value; buildPrices(); } });
  form.querySelectorAll('input[name=prezzo_tipo]').forEach(r => r.addEventListener('change', renderPrices));
  // riassunto per l'e-mail + controllo: prima riga compilata per ogni stagione mostrata
  function buildPrices() {
    const mode = priceMode(), cs = cols();
    if (!mode) { $('#prezzi').value = ''; return false; }
    const lines = [];
    ROWS[mode].forEach(([it]) => {
      const parts = cs.map(c => `${c[0]} ${priceVals[it + '|' + c[0]] ? priceVals[it + '|' + c[0]] + ' €' : '–'}`);
      if (cs.some(c => priceVals[it + '|' + c[0]])) lines.push(`${it}: ${parts.join(' · ')}`);
    });
    $('#prezzi').value = lines.join('\n');
    const first = ROWS[mode][0][0];
    let ok = true;
    $('#ptab').querySelectorAll('input[data-first="1"]').forEach(i => {
      const good = !!(priceVals[first + '|' + i.dataset.c] || '').trim();
      i.setCustomValidity(good ? '' : T[lang].price);
      if (!good) ok = false;
    });
    return ok;
  }

  // ---------- mappa con la puntina ----------
  const CENTERS = { Sicilia: [37.6, 14.1, 8], Puglia: [41.0, 16.6, 8], Calabria: [38.9, 16.4, 8], Campania: [40.9, 14.6, 8], Sardegna: [40.1, 9.0, 8],
    Basilicata: [40.5, 16.1, 8], Lazio: [41.9, 12.7, 8], Toscana: [43.4, 11.1, 8], Liguria: [44.3, 8.7, 8], Marche: [43.3, 13.2, 8], Abruzzo: [42.2, 13.9, 8],
    Molise: [41.7, 14.6, 9], Umbria: [42.9, 12.5, 9], 'Emilia-Romagna': [44.5, 11.0, 8], Veneto: [45.6, 11.9, 8], 'Friuli-Venezia Giulia': [46.1, 13.1, 8],
    'Trentino-Alto Adige': [46.4, 11.3, 8], Lombardia: [45.6, 9.8, 8], Piemonte: [45.1, 7.9, 8], "Valle d'Aosta": [45.7, 7.4, 9] };
  let map = null, marker = null;
  function pinText() {
    const v = $('#pin').value;
    if (!v) { $('#pinTxt').textContent = ''; return; }
    const [a, b] = v.split(',');
    $('#pinTxt').textContent = T[lang].pinOk(a, b);
  }
  function setPin(lat, lng, zoom) {
    $('#pin').value = lat.toFixed(6) + ',' + lng.toFixed(6);
    $('#pinMap').classList.remove('bad');
    if (map) {
      if (!marker) {
        const icon = L.divIcon({ className: 'pinico', html: '<span></span>', iconSize: [30, 42], iconAnchor: [15, 40] });
        marker = L.marker([lat, lng], { draggable: true, icon }).addTo(map);
        marker.on('dragend', () => { const p = marker.getLatLng(); setPin(p.lat, p.lng); });
      } else marker.setLatLng([lat, lng]);
      if (zoom) map.setView([lat, lng], zoom);
    }
    pinText();
    save();
  }
  function initMap() {
    if (map || !window.L) return;
    const v = $('#pin').value.split(',').map(Number);
    const c = CENTERS[$('#regione').value] || [41.9, 12.6, 5];
    map = L.map('pinMap', { scrollWheelZoom: false, tap: true }).setView(v.length === 2 && !isNaN(v[0]) ? [v[0], v[1]] : [c[0], c[1]], v.length === 2 && !isNaN(v[0]) ? 16 : c[2]);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    map.on('click', e => setPin(e.latlng.lat, e.latlng.lng, Math.max(map.getZoom(), 15)));
    if (v.length === 2 && !isNaN(v[0])) setPin(v[0], v[1]);
  }
  $('#regione').addEventListener('change', () => { if (map && !marker) { const c = CENTERS[$('#regione').value]; if (c) map.setView([c[0], c[1]], c[2]); } });
  $('#pinGps').addEventListener('click', () => {
    if (!navigator.geolocation) return showMsg(T[lang].gpsNo);
    navigator.geolocation.getCurrentPosition(p => setPin(p.coords.latitude, p.coords.longitude, 17), () => showMsg(T[lang].gpsNo), { enableHighAccuracy: true, timeout: 15000 });
  });

  // ---------- stanze e foto ----------
  const newBed = () => ({ matr: '', sing: '', div: '', cast: '', note: '', ph: [] });
  const newBath = () => ({ tipo: 'Doccia', note: '', ph: [] });
  const R = {
    bed: [newBed()], bath: [newBath()],
    soggiorno: { div: '', ph: [] }, cucina: { tipo: 'Cucina completa', ph: [] },
    esterni: { ph: [] }, piscina: { ph: [] }, edificio: { ph: [] }, dintorni: { ph: [] }, altre: { ph: [] }
  };
  const FIXED = {
    soggiorno: ['Soggiorno', 'Salon', 'Anche con divano letto, se c\'è.', 'Także z rozkładaną sofą, jeśli jest.'],
    cucina: ['Cucina', 'Kuchnia', '', ''],
    esterni: ['Balcone, terrazza o giardino', 'Balkon, taras lub ogród', 'Se ci sono.', 'Jeśli są.'],
    piscina: ['Piscina', 'Basen', 'Se c\'è.', 'Jeśli jest.'],
    edificio: ['Esterno dell\'edificio e ingresso', 'Budynek i wejście', '', ''],
    dintorni: ['Vista e dintorni', 'Widok i okolica', 'Il panorama, la spiaggia o la piazza vicina.', 'Widok, pobliska plaża lub plac.'],
    altre: ['Altre foto', 'Inne zdjęcia', 'Corridoio, lavanderia, dettagli…', 'Korytarz, pralnia, detale…']
  };
  const roomList = () => [
    ...R.bed.map((r, i) => ({ key: 'camera-' + (i + 1), kind: 'bed', i, r, it: 'Camera da letto ' + (i + 1), pl: 'Sypialnia ' + (i + 1) })),
    { key: 'soggiorno', kind: 'soggiorno', r: R.soggiorno, it: FIXED.soggiorno[0], pl: FIXED.soggiorno[1] },
    { key: 'cucina', kind: 'cucina', r: R.cucina, it: FIXED.cucina[0], pl: FIXED.cucina[1] },
    ...R.bath.map((r, i) => ({ key: 'bagno-' + (i + 1), kind: 'bath', i, r, it: 'Bagno ' + (i + 1), pl: 'Łazienka ' + (i + 1) })),
    ...['esterni', 'piscina', 'edificio', 'dintorni', 'altre'].map(k => ({ key: k, kind: k, r: R[k], it: FIXED[k][0], pl: FIXED[k][1] }))
  ];
  const allPhotos = () => roomList().reduce((n, x) => n + x.r.ph.length, 0);
  function num(cls, it, pl, val) {
    return `<label>${B(it, pl)}<input type="number" min="0" max="10" inputmode="numeric" data-f="${cls}" value="${esc(val)}" placeholder="0"></label>`;
  }
  function roomHtml(x) {
    const r = x.r, removable = (x.kind === 'bed' && R.bed.length > 1) || (x.kind === 'bath' && R.bath.length > 1);
    let body = '';
    let need = '';
    if (x.kind === 'bed') {
      need = B('Almeno 1 foto. Indica i letti di questa camera.', 'Co najmniej 1 zdjęcie. Podaj łóżka w tej sypialni.');
      body = '<div class="beds">' + num('matr', 'Letti matrimoniali', 'Łóżka podwójne', r.matr) + num('sing', 'Letti singoli', 'Łóżka pojedyncze', r.sing) +
             num('div', 'Divani letto', 'Rozkładane sofy', r.div) + num('cast', 'Letti a castello', 'Łóżka piętrowe', r.cast) + '</div>' +
             `<input type="text" class="rnote" data-f="note" value="${esc(r.note)}" data-ph-it="Note (es. bagno privato, balcone, vista mare)" data-ph-pl="Uwagi (np. własna łazienka, balkon, widok na morze)">`;
    } else if (x.kind === 'soggiorno') {
      need = B(FIXED.soggiorno[2], FIXED.soggiorno[3]);
      body = '<div class="beds">' + num('div', 'Divani letto', 'Rozkładane sofy', r.div) + '</div>';
    } else if (x.kind === 'cucina') {
      need = B('Almeno 1 foto, se c\'è una cucina.', 'Co najmniej 1 zdjęcie, jeśli jest kuchnia.');
      body = `<div class="beds one"><label>${B('Tipo', 'Rodzaj')}<select data-f="tipo">` +
             [['Cucina completa', 'W pełni wyposażona kuchnia'], ['Angolo cottura', 'Aneks kuchenny'], ['Nessuna cucina', 'Brak kuchni']]
               .map(([a, b]) => `<option value="${a}" data-it="${a}" data-pl="${b}"${r.tipo === a ? ' selected' : ''}></option>`).join('') + '</select></label></div>';
    } else if (x.kind === 'bath') {
      need = B('Almeno 1 foto.', 'Co najmniej 1 zdjęcie.');
      body = `<div class="beds one"><label>${B('Tipo', 'Rodzaj')}<select data-f="tipo">` +
             [['Doccia', 'Prysznic'], ['Vasca', 'Wanna'], ['Doccia e vasca', 'Prysznic i wanna']]
               .map(([a, b]) => `<option value="${a}" data-it="${a}" data-pl="${b}"${r.tipo === a ? ' selected' : ''}></option>`).join('') + '</select></label></div>' +
             `<input type="text" class="rnote" data-f="note" value="${esc(r.note)}" data-ph-it="Note (es. dentro la camera 1, con lavatrice)" data-ph-pl="Uwagi (np. przy sypialni 1, z pralką)">`;
    } else {
      need = FIXED[x.kind][2] ? B(FIXED[x.kind][2], FIXED[x.kind][3]) : '';
    }
    return `<div class="room" data-key="${x.key}">
<div class="room-h"><h3>${B(esc(x.it), esc(x.pl))}</h3>${removable ? `<button type="button" class="rm">${B('Rimuovi', 'Usuń')}</button>` : ''}</div>
${need ? `<p class="sub">${need}</p>` : ''}${body}
<label class="drop small"><strong>${B('＋ Aggiungi foto', '＋ Dodaj zdjęcia')}</strong><input type="file" accept="image/*" multiple hidden></label>
<div class="thumbs2"></div></div>`;
  }
  function findRoom(key) { return roomList().find(x => x.key === key); }
  function renderRooms() {
    const box = $('#rooms');
    box.innerHTML = roomList().map(roomHtml).join('');
    applyLang(box);
    box.querySelectorAll('.room').forEach(el => renderThumbs(el));
    renderCount();
  }
  function renderThumbs(el) {
    const x = findRoom(el.dataset.key), t = el.querySelector('.thumbs2');
    t.innerHTML = '';
    x.r.ph.forEach((p, i) => {
      const d = document.createElement('div');
      d.innerHTML = `<img alt="" src="${p.url}"><button type="button" class="cv" aria-pressed="${!!p.cover}" aria-label="Foto principale / Zdjęcie główne">${p.cover ? '★' : '☆'}</button><button type="button" class="x" aria-label="Rimuovi / Usuń">×</button>`;
      d.querySelector('.x').onclick = () => { URL.revokeObjectURL(p.url); x.r.ph.splice(i, 1); renderThumbs(el); renderCount(); };
      d.querySelector('.cv').onclick = () => {
        const was = p.cover;
        roomList().forEach(y => y.r.ph.forEach(q => { q.cover = false; }));
        p.cover = !was;
        document.querySelectorAll('#rooms .room').forEach(renderThumbs);
      };
      t.appendChild(d);
    });
  }
  $('#rooms').addEventListener('change', ev => {
    const inp = ev.target, el = inp.closest('.room');
    if (!el) return;
    const x = findRoom(el.dataset.key);
    if (inp.type === 'file') {
      for (const f of inp.files) {
        if (allPhotos() >= MAX) { showMsg(T[lang].max); break; }
        if (!f.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) continue;
        x.r.ph.push({ file: f, url: URL.createObjectURL(f), cover: false });
      }
      inp.value = '';
      el.classList.remove('bad');
      renderThumbs(el);
      renderCount();
      return;
    }
    if (inp.dataset.f) { x.r[inp.dataset.f] = inp.value; save(); }
  });
  $('#rooms').addEventListener('input', ev => {
    const inp = ev.target, el = inp.closest('.room');
    if (!el || !inp.dataset.f || inp.type === 'file') return;
    findRoom(el.dataset.key).r[inp.dataset.f] = inp.value;
    el.classList.remove('bad');
    save();
  });
  $('#rooms').addEventListener('click', ev => {
    const b = ev.target.closest('.rm');
    if (!b) return;
    const x = findRoom(b.closest('.room').dataset.key);
    const list = x.kind === 'bed' ? R.bed : R.bath;
    list[x.i].ph.forEach(p => URL.revokeObjectURL(p.url));
    list.splice(x.i, 1);
    renderRooms(); save();
  });
  $('#addBed').addEventListener('click', () => { R.bed.push(newBed()); renderRooms(); save(); $('#rooms').querySelector(`[data-key="camera-${R.bed.length}"]`).scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  $('#addBath').addEventListener('click', () => { R.bath.push(newBath()); renderRooms(); save(); $('#rooms').querySelector(`[data-key="bagno-${R.bath.length}"]`).scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  function renderCount() { const c = $('#count'), n = allPhotos(); c.textContent = n ? T[lang].count(n) : ''; if (n >= MIN) c.classList.remove('bad'); }

  // problemi delle stanze: [elemento, messaggio]
  function roomProblems() {
    const out = [];
    roomList().forEach(x => {
      const el = $('#rooms').querySelector(`[data-key="${x.key}"]`);
      const name = lang === 'pl' ? x.pl : x.it;
      if (x.kind === 'bed') {
        const beds = ['matr', 'sing', 'div', 'cast'].reduce((s, k) => s + (+x.r[k] || 0), 0);
        if (!beds) out.push([el, T[lang].roomBeds(name)]);
        if (!x.r.ph.length) out.push([el, T[lang].roomPh(name)]);
      }
      if (x.kind === 'bath' && !x.r.ph.length) out.push([el, T[lang].roomPh(name)]);
      if (x.kind === 'cucina' && x.r.tipo !== 'Nessuna cucina' && !x.r.ph.length) out.push([el, T[lang].roomPh(name)]);
    });
    return out;
  }

  // riassunti per l'e-mail e il foglio
  function buildRooms() {
    const n = v => +v || 0;
    const beds = r => [[n(r.matr), 'matrimoniale', 'matrimoniali'], [n(r.sing), 'singolo', 'singoli'], [n(r.div), 'divano letto', 'divani letto'], [n(r.cast), 'letto a castello', 'letti a castello']]
      .filter(b => b[0]).map(b => `${b[0]} ${b[0] === 1 ? b[1] : b[2]}`).join(', ');
    const letti = [], stanze = [];
    roomList().forEach(x => {
      const r = x.r, parts = [];
      if (x.kind === 'bed') { const b = beds(r); if (b) { parts.push(b); letti.push(`${x.it}: ${b}`); } if (r.note) parts.push(r.note); }
      if (x.kind === 'soggiorno' && n(r.div)) { const b = `${n(r.div)} ${n(r.div) === 1 ? 'divano letto' : 'divani letto'}`; parts.push(b); letti.push(`Soggiorno: ${b}`); }
      if (x.kind === 'cucina' || x.kind === 'bath') { parts.push(r.tipo); if (r.note) parts.push(r.note); }
      if (!r.ph.length && !parts.length) return;
      stanze.push(`${x.it}: ${parts.length ? parts.join('; ') + '; ' : ''}foto ${r.ph.length}`);
    });
    $('#letti').value = letti.join('\n');
    $('#stanze').value = stanze.join('\n');
    $('#bagni').value = String(R.bath.length);
  }

  // ---------- video e regolamento ----------
  let videoFile = null, docFile = null;
  $('#videoFile').addEventListener('change', e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > VIDEO_MAX) { showMsg(T[lang].bigV); return; }
    videoFile = f; $('#vname').textContent = f.name + ' · ' + (f.size / 1048576).toFixed(1) + ' MB'; $('#vfile').hidden = false; showMsg('', false);
  });
  $('#vdel').addEventListener('click', () => { videoFile = null; $('#vfile').hidden = true; });
  $('#docFile').addEventListener('change', e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > DOC_MAX) { showMsg(T[lang].bigD); return; }
    docFile = f; $('#dname').textContent = f.name + ' · ' + (f.size / 1048576).toFixed(1) + ' MB'; $('#dfile').hidden = false; showMsg('', false);
  });
  $('#ddel').addEventListener('click', () => { docFile = null; $('#dfile').hidden = true; });

  async function shrink(file) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const s = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
      if (blob) return blob;
    } catch (e) {}
    return file; // se il browser non sa ridurla, mandiamo l'originale
  }

  // ---------- invio ----------
  function showMsg(t, scroll = true) { msg.textContent = t; msg.hidden = !t; if (t && scroll) msg.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  function progress(p, t) { $('#prog').hidden = false; $('#barI').style.width = p + '%'; $('#progT').textContent = t; }
  async function post(data) {
    const r = await fetch(API, { method: 'POST', body: data });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) { const err = new Error(j.error || 'http'); err.code = j.error; throw err; }
    return j;
  }
  async function retry(fn) { for (let tries = 0; ; tries++) { try { return await fn(); } catch (e) { if (tries >= 2 || e.code === 'bad_token') throw e; await new Promise(r => setTimeout(r, 1500)); } } }
  async function sendChunks(id, k, kind, file, onp) {
    const total = Math.max(1, Math.ceil(file.size / CHUNK));
    for (let i = 0; i < total; i++) {
      const part = file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK));
      await retry(() => {
        const p = new FormData();
        p.append('action', 'chunk'); p.append('id', id); p.append('k', k); p.append('kind', kind);
        p.append('name', file.name); p.append('idx', String(i)); p.append('total', String(total)); p.append('size', String(file.size));
        p.append('part', part, 'part');
        return post(p);
      });
      onp(Math.round((i + 1) / total * 100));
    }
  }

  // ---------- passaggi ----------
  const FS = [...form.querySelectorAll('fieldset[data-step]')];
  function renderStep() {
    const el = $('#stepT'); if (!el) return;
    el.textContent = T[lang].stepT(step, T[lang].steps[step - 1]);
    $('#stepI').style.width = Math.round(step / NSTEP * 100) + '%';
  }
  function show(n, scroll = true) {
    step = n;
    FS.forEach(f => { f.hidden = +f.dataset.step !== n; });
    $('#prevBtn').hidden = n === 1;
    $('#nextBtn').hidden = n === NSTEP;
    btn.hidden = n !== NSTEP;
    renderStep();
    showMsg('', false);
    if (n === 1) { initMap(); if (map) setTimeout(() => map.invalidateSize(), 50); }
    if (scroll) $('#stepper').scrollIntoView({ behavior: 'smooth', block: 'start' });
    save();
  }
  // controlla un passaggio; se manca qualcosa lo mostra, evidenzia e porta al primo problema
  function stepOk(n) {
    applyToggles();
    const pricesOk = buildPrices();
    $('#incTassa').setCustomValidity($('#incTassa').checked ? '' : T[lang].tassa);
    const sets = FS.filter(f => +f.dataset.step === n);
    // salta i campi dentro riquadri nascosti (non il passaggio stesso, che può essere nascosto)
    const hiddenBox = el => { const h = el.closest('[hidden]'); return h && h.tagName !== 'FIELDSET'; };
    const bads = sets.flatMap(f => [...f.querySelectorAll('input, select, textarea')].filter(el => !hiddenBox(el) && !el.checkValidity()));
    const rp = n === 2 ? roomProblems() : [];
    const fewPhotos = n === 2 && !rp.length && allPhotos() < MIN;
    if (!bads.length && !rp.length && !fewPhotos) return true;
    if (step !== n) show(n, false);
    sets.forEach(f => f.classList.add('tried'));
    if (bads.length) {
      const cnt = new Set(bads.map(el => el.type === 'radio' ? 'r:' + el.name : el)).size;
      const bad = bads[0];
      let t = T[lang].req(cnt);
      if (bad.type === 'email' && bad.value) t = T[lang].email;
      else if (bad.id === 'pin') { t = T[lang].pin; $('#pinMap').classList.add('bad'); }
      else if (bad.id === 'incTassa') t = T[lang].tassa;
      else if (cnt === 1 && !pricesOk && bad.dataset.first) t = T[lang].price;
      showMsg(t, false);
      const target = bad.id === 'pin' ? $('#pinMap') : (bad.closest('.f, .consent, fieldset') || bad);
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (bad.id !== 'pin') setTimeout(() => bad.focus({ preventScroll: true }), 400);
    } else if (rp.length) {
      rp.forEach(([el]) => el && el.classList.add('bad'));
      showMsg(rp[0][1], false);
      rp[0][0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      const c = $('#count');
      c.textContent = T[lang].min(allPhotos()); c.classList.add('bad');
      showMsg(T[lang].min(allPhotos()), false);
      c.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return false;
  }
  $('#nextBtn').addEventListener('click', () => { if (stepOk(step)) show(step + 1); });
  $('#prevBtn').addEventListener('click', () => show(step - 1));

  // ---------- salvataggio automatico (solo su questo dispositivo) ----------
  function save() {
    try {
      const d = { step, v: {}, r: {}, c: {}, prices: priceVals, rooms: {} };
      form.querySelectorAll('input, select, textarea').forEach(el => {
        if (el.dataset.r || el.dataset.f) return;
        if (!el.name || el.type === 'file' || el.name === 'website' || (el.type === 'hidden' && el.name !== 'pin')) return;
        if (el.type === 'radio') { if (el.checked) d.r[el.name] = el.value; return; }
        if (el.type === 'checkbox') { (d.c[el.name] = d.c[el.name] || []); if (el.checked) d.c[el.name].push(el.value); return; }
        d.v[el.name] = el.value;
      });
      const strip = o => { const c = Object.assign({}, o); delete c.ph; return c; };
      d.rooms = { bed: R.bed.map(strip), bath: R.bath.map(strip), soggiorno: strip(R.soggiorno), cucina: strip(R.cucina) };
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch (e) {}
  }
  function restore() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!d) return 1;
    form.querySelectorAll('input, select, textarea').forEach(el => {
      if (el.dataset.r || el.dataset.f) return;
      if (!el.name || el.type === 'file' || el.name === 'website' || el.name === 'lingua') return;
      if (el.type === 'radio') { el.checked = d.r[el.name] === el.value; return; }
      if (el.type === 'checkbox') { el.checked = (d.c[el.name] || []).includes(el.value); return; }
      if (el.name in d.v) el.value = d.v[el.name];
    });
    priceVals = d.prices || {};
    const ro = d.rooms || {};
    if (ro.bed && ro.bed.length) R.bed = ro.bed.map(b => Object.assign(newBed(), b, { ph: [] }));
    if (ro.bath && ro.bath.length) R.bath = ro.bath.map(b => Object.assign(newBath(), b, { ph: [] }));
    if (ro.soggiorno) Object.assign(R.soggiorno, ro.soggiorno, { ph: [] });
    if (ro.cucina) Object.assign(R.cucina, ro.cucina, { ph: [] });
    return Math.min(Math.max(+d.step || 1, 1), NSTEP);
  }
  form.addEventListener('input', save);
  form.addEventListener('change', save);

  // ---------- avvio ----------
  document.querySelectorAll('.lang button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.l)));
  const startStep = restore();
  applyToggles();
  renderRooms();
  const qs = new URLSearchParams(location.search).get('lang');
  let saved = null; try { saved = localStorage.getItem('mr_lang'); } catch (e) {}
  setLang(qs === 'pl' || qs === 'it' ? qs : saved || ((navigator.language || '').toLowerCase().startsWith('pl') ? 'pl' : 'it'));
  show(startStep, false);

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    showMsg('');
    // «Invio» sulla tastiera prima dell'ultimo passaggio = Avanti
    if (step < NSTEP) { if (stepOk(step)) show(step + 1); return; }
    for (let n = 1; n <= NSTEP; n++) if (!stepOk(n)) return;
    buildRooms();
    buildPrices();

    btn.disabled = true;
    try {
      progress(2, T[lang].sending);
      const fd = new FormData(form);
      fd.set('cin', (fd.get('cin') || '').toString().toUpperCase());
      fd.append('action', 'start');
      fd.append('t0', String(t0));
      const { id, k } = await post(fd);
      const list = [];
      roomList().forEach(x => x.r.ph.forEach(p => list.push({ key: x.key, p })));
      const share = videoFile ? 55 : 88;
      for (let i = 0; i < list.length; i++) {
        progress(4 + Math.round(share * i / list.length), T[lang].up(i + 1, list.length));
        const blob = await shrink(list[i].p.file);
        const name = list[i].p.file.name.replace(/\.[^.]+$/, '') + '.jpg';
        await retry(() => {
          const p = new FormData();
          p.append('action', 'photo'); p.append('id', id); p.append('k', k);
          p.append('cat', list[i].key); p.append('cover', list[i].p.cover ? '1' : '0');
          p.append('nome_file', name); p.append('foto', blob, name);
          return post(p);
        });
      }
      if (videoFile) await sendChunks(id, k, 'video', videoFile, pc => progress(4 + share + Math.round(pc * 0.33), T[lang].vid(pc)));
      if (docFile && $('#regSi').checked) { progress(94, T[lang].doc); await sendChunks(id, k, 'doc', docFile, () => {}); }
      progress(97, T[lang].fin);
      const fin = new FormData(); fin.append('action', 'finish'); fin.append('id', id); fin.append('k', k);
      await post(fin);
      progress(100, '');
      try { localStorage.removeItem(KEY); } catch (e) {}
      $('#formView').hidden = true; $('#doneView').hidden = false;
      if (window.mrEvent) window.mrEvent('owner_form', { form_lang: lang });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      $('#prog').hidden = true;
      showMsg(e.code === 'too_fast' ? T[lang].fast : T[lang].fail);
      btn.disabled = false;
    }
  });
})();
