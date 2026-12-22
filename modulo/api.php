<?php
/*
 * Moya Rooms – modulo proprietari.
 * Riceve le risposte e le foto, le salva in _zgloszenia/ (non accessibile dal web)
 * e invia un'email a info@moyarooms.com con risposte, foto in allegato e link allo ZIP.
 *
 * Azioni (POST): start, photo (foto per stanza), chunk (video o regolamento a pezzi), finish.
 * Azioni (GET): zip, file (video/regolamento), ping, csv.
 * csv = elenco di tutti i moduli per il foglio Google «Proprietari case vacanze» (IMPORTDATA).
 * La chiave dell'elenco sta solo nella formula del foglio: qui c'è soltanto la sua impronta SHA-256.
 */
declare(strict_types=1);
date_default_timezone_set('Europe/Rome');

const TO_EMAIL   = 'info@moyarooms.com';
const FROM_EMAIL = 'info@moyarooms.com';
const SITE       = 'https://moyarooms.com';
const MAX_PHOTOS = 50;
const MAX_VIDEO_BYTES = 400 * 1024 * 1024;
const MAX_DOC_BYTES = 15 * 1024 * 1024;
const MAX_CHUNK_BYTES = 9 * 1024 * 1024;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;   // 12 MB per foto (il browser le riduce prima)
const MAX_ATTACH_BYTES = 15 * 1024 * 1024;  // oltre questo, nell'email solo il link allo ZIP
const MIN_FILL_SECONDS = 20;
const MAX_STARTS_PER_HOUR_PER_IP = 6;
const LIST_KEY_HASH = '676f50bafee716dc5d8f4e53b68a8e003e67c0a26b027cdffe48573598af498b';

$STORE = dirname(__DIR__) . '/_zgloszenia';

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');

function out(array $data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function clean(string $s, int $max = 4000): string {
    $s = str_replace("\0", '', $s);
    $s = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '');
    return mb_substr($s, 0, $max);
}

function sub_dir(string $store, string $id): string {
    if (!preg_match('/^\d{8}-\d{6}-[a-f0-9]{6}$/', $id)) out(['ok' => false, 'error' => 'bad_id'], 400);
    $d = $store . '/' . $id;
    if (!is_dir($d)) out(['ok' => false, 'error' => 'not_found'], 404);
    return $d;
}

function check_token(string $dir, string $k): array {
    $meta = json_decode((string)@file_get_contents($dir . '/meta.json'), true) ?: [];
    if (!isset($meta['khash']) || !hash_equals($meta['khash'], hash('sha256', $k))) out(['ok' => false, 'error' => 'bad_token'], 403);
    return $meta;
}

// Etichette in italiano per l'email (le risposte arrivano con valori in italiano)
const LABELS = [
    'lingua' => 'Lingua del modulo', 'nome' => 'Nome e cognome', 'telefono' => 'Telefono', 'email' => 'E-mail',
    'ruolo' => 'Ruolo', 'tipo' => 'Tipo di alloggio', 'localita' => 'Comune e provincia', 'regione' => 'Regione',
    'indirizzo' => 'Indirizzo (non pubblico)', 'pin' => 'Posizione sulla mappa (non pubblica)', 'cin' => 'CIN', 'mq' => 'Metri quadrati',
    'ospiti' => 'Persone al massimo', 'letti_extra' => 'Letti aggiuntivi / culla', 'piano' => 'Piano, ascensore, scale',
    'affitto_parti' => 'Affitto intero o a parti', 'affitto_parti_note' => 'Parti affittabili',
    'descrizione' => 'Descrizione del proprietario',
    'stanze' => 'Stanze (letti, note, numero di foto)', 'letti' => 'Letti', 'bagni' => 'Bagni',
    'dotazioni' => 'Dotazioni', 'dotazioni_altro' => 'Altre dotazioni', 'piscina' => 'Piscina (mesi, privata/comune)',
    'checkin' => 'Check-in', 'checkout' => 'Check-out', 'minimo' => 'Soggiorno minimo', 'apertura' => 'Mesi di apertura',
    'animali' => 'Animali', 'fumo_feste' => 'Fumo e feste', 'regolamento' => 'Regolamento della struttura', 'regolamento_testo' => 'Testo del regolamento',
    'lingue' => 'Lingue parlate',
    'prezzo_tipo' => 'Tipo di prezzo', 'media' => 'Media stagione', 'alta_periodo' => 'Periodo di alta stagione', 'media_periodo' => 'Periodo di media stagione',
    'prezzi' => 'Prezzi a notte (prezzo finale)', 'min_bassa' => 'Notti minime – bassa stagione', 'min_media' => 'Notti minime – media stagione',
    'min_alta' => 'Notti minime – alta stagione', 'compreso' => 'Compreso nel prezzo', 'costi_extra' => 'Altri costi obbligatori',
    'costi_extra_note' => 'Quali costi obbligatori e quanto', 'sconto' => 'Sconto o trattativa per soggiorni lunghi', 'sconto_note' => 'Dettagli dello sconto',
    'prezzi_note' => 'Altre informazioni sui prezzi', 'tassa' => 'Tassa di soggiorno', 'prezzo' => 'Prezzo indicativo (non pubblico)',
    'calendario' => 'Calendario delle date occupate', 'ical' => 'Link iCal', 'link_annunci' => 'Link ad altri annunci (Booking, Airbnb…)',
    'parcheggio' => 'Parcheggio', 'vicino' => 'Cosa c\'è vicino', 'consiglio' => 'Consiglio da locale',
    'altri_alloggi' => 'Altri alloggi da affittare', 'altri_alloggi_note' => 'Altri alloggi: quanti e dove',
    'copertina' => 'Foto di copertina', 'video' => 'Link a video / tour',
    'contatto_pref' => 'Contatto preferito per le richieste', 'consensi' => 'Consensi',
];

// Nomi delle stanze per le foto
function cat_label(string $c): string {
    if (preg_match('/^camera-(\d+)$/', $c, $m)) return 'Camera da letto ' . $m[1];
    if (preg_match('/^bagno-(\d+)$/', $c, $m)) return 'Bagno ' . $m[1];
    return ['soggiorno' => 'Soggiorno', 'cucina' => 'Cucina', 'esterni' => 'Balcone, terrazza o giardino', 'piscina' => 'Piscina',
            'edificio' => 'Esterno dell\'edificio e ingresso', 'dintorni' => 'Vista e dintorni', 'altre' => 'Altre foto'][$c] ?? 'Altre foto';
}
function cat_ok(string $c): string {
    return preg_match('/^(camera-\d{1,2}|bagno-\d{1,2}|soggiorno|cucina|esterni|piscina|edificio|dintorni|altre)$/', $c) ? $c : 'altre';
}

$action = $_GET['action'] ?? $_POST['action'] ?? '';

if ($action === 'ping') {
    out(['ok' => true, 'php' => PHP_VERSION, 'upload_max_filesize' => ini_get('upload_max_filesize'),
         'post_max_size' => ini_get('post_max_size'), 'max_file_uploads' => ini_get('max_file_uploads'),
         'mail' => function_exists('mail'), 'zip' => class_exists('ZipArchive'), 'gd' => function_exists('getimagesize')]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST' && $action !== 'zip' && $action !== 'csv' && $action !== 'file') out(['ok' => false, 'error' => 'method'], 405);
if (!is_dir($STORE) && !@mkdir($STORE, 0750, true)) out(['ok' => false, 'error' => 'storage'], 500);

// ---------- 1. start: salva le risposte ----------
if ($action === 'start') {
    if (!empty($_POST['website'])) out(['ok' => true, 'id' => '00000000-000000-000000', 'k' => 'x']); // trappola per bot
    $t0 = (int)($_POST['t0'] ?? 0);
    if ($t0 <= 0 || (time() - intdiv($t0, 1000)) < MIN_FILL_SECONDS) out(['ok' => false, 'error' => 'too_fast'], 400);

    // limite per IP (salvato solo come hash)
    $iph = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|moyarooms');
    $recent = 0;
    foreach (glob($STORE . '/*/meta.json') ?: [] as $m) {
        if (filemtime($m) < time() - 3600) continue;
        $mm = json_decode((string)file_get_contents($m), true) ?: [];
        if (($mm['iph'] ?? '') === $iph) $recent++;
    }
    if ($recent >= MAX_STARTS_PER_HOUR_PER_IP) out(['ok' => false, 'error' => 'rate'], 429);

    $a = [];
    foreach (array_keys(LABELS) as $key) {
        if (!isset($_POST[$key])) continue;
        $v = $_POST[$key];
        $a[$key] = is_array($v) ? implode(', ', array_map(fn($x) => clean((string)$x, 200), $v)) : clean((string)$v);
    }
    foreach (['nome', 'telefono', 'email', 'localita', 'indirizzo', 'cin'] as $req) {
        if (($a[$req] ?? '') === '') out(['ok' => false, 'error' => 'missing', 'field' => $req], 400);
    }
    if (!filter_var($a['email'], FILTER_VALIDATE_EMAIL)) out(['ok' => false, 'error' => 'email'], 400);

    $id = date('Ymd-His') . '-' . bin2hex(random_bytes(3));
    $k = bin2hex(random_bytes(16));
    $dir = $STORE . '/' . $id;
    mkdir($dir . '/foto', 0750, true);
    file_put_contents($dir . '/risposte.json', json_encode($a, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    file_put_contents($dir . '/meta.json', json_encode(['khash' => hash('sha256', $k), 'iph' => $iph, 'created' => date('c'), 'photos' => 0, 'done' => false]));
    out(['ok' => true, 'id' => $id, 'k' => $k]);
}

// ---------- 2. photo: una foto per volta ----------
if ($action === 'photo') {
    $dir = sub_dir($STORE, (string)($_POST['id'] ?? ''));
    $meta = check_token($dir, (string)($_POST['k'] ?? ''));
    if (!empty($meta['done'])) out(['ok' => false, 'error' => 'closed'], 400);
    if (($meta['photos'] ?? 0) >= MAX_PHOTOS) out(['ok' => false, 'error' => 'too_many'], 400);
    $f = $_FILES['foto'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK) out(['ok' => false, 'error' => 'upload', 'code' => $f['error'] ?? -1], 400);
    if ($f['size'] > MAX_PHOTO_BYTES) out(['ok' => false, 'error' => 'too_big'], 400);
    $info = @getimagesize($f['tmp_name']);
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$info['mime'] ?? ''] ?? null;
    if (!$ext) out(['ok' => false, 'error' => 'not_image'], 400);
    $n = ($meta['photos'] ?? 0) + 1;
    $cat = cat_ok((string)($_POST['cat'] ?? 'altre'));
    $orig = preg_replace('/[^A-Za-z0-9._-]+/', '_', basename((string)($_POST['nome_file'] ?? $f['name'])));
    $name = sprintf('%02d', $n) . '-' . $cat . '-' . substr(pathinfo($orig, PATHINFO_FILENAME), 0, 30) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], $dir . '/foto/' . $name)) out(['ok' => false, 'error' => 'save'], 500);
    $meta['photos'] = $n;
    $meta['list'][] = [$name, $cat];
    if (($_POST['cover'] ?? '') === '1') $meta['cover'] = $name;
    file_put_contents($dir . '/meta.json', json_encode($meta));
    out(['ok' => true, 'n' => $n]);
}

// ---------- 2b. chunk: video o regolamento, a pezzi da 8 MB ----------
if ($action === 'chunk') {
    $dir = sub_dir($STORE, (string)($_POST['id'] ?? ''));
    $meta = check_token($dir, (string)($_POST['k'] ?? ''));
    if (!empty($meta['done'])) out(['ok' => false, 'error' => 'closed'], 400);
    $kind = ($_POST['kind'] ?? '') === 'doc' ? 'doc' : 'video';
    $idx = (int)($_POST['idx'] ?? -1); $total = (int)($_POST['total'] ?? 0); $size = (int)($_POST['size'] ?? 0);
    $max = $kind === 'video' ? MAX_VIDEO_BYTES : MAX_DOC_BYTES;
    if ($size <= 0 || $size > $max || $total < 1 || $total > 60 || $idx < 0 || $idx >= $total) out(['ok' => false, 'error' => 'too_big'], 400);
    $f = $_FILES['part'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK || $f['size'] > MAX_CHUNK_BYTES) out(['ok' => false, 'error' => 'upload'], 400);
    $ext = strtolower(pathinfo((string)($_POST['name'] ?? ''), PATHINFO_EXTENSION));
    $allowed = $kind === 'video' ? ['mp4', 'mov', 'm4v', '3gp', 'webm', 'avi', 'mkv'] : ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic'];
    if (!in_array($ext, $allowed, true)) $ext = $kind === 'video' ? 'mp4' : 'pdf';
    $name = $kind . '.' . $ext;
    $path = $dir . '/' . $name;
    $done = (int)($meta[$kind . '_parts'] ?? 0);
    if ($idx === 0) { @unlink($path); $done = 0; }
    if ($idx !== $done) {
        if ($idx < $done) out(['ok' => true, 'dup' => true]);   // pezzo già ricevuto (nuovo tentativo)
        out(['ok' => false, 'error' => 'order'], 400);
    }
    $in = fopen($f['tmp_name'], 'rb'); $o = fopen($path, 'ab');
    if (!$in || !$o) out(['ok' => false, 'error' => 'save'], 500);
    stream_copy_to_stream($in, $o); fclose($in); fclose($o);
    clearstatcache(true, $path);
    if (filesize($path) > $max) { @unlink($path); out(['ok' => false, 'error' => 'too_big'], 400); }
    $meta[$kind . '_parts'] = $idx + 1;
    if ($idx + 1 === $total) $meta[$kind] = $name;
    file_put_contents($dir . '/meta.json', json_encode($meta));
    out(['ok' => true, 'part' => $idx + 1]);
}

// ---------- 3. finish: invia l'email ----------
if ($action === 'finish') {
    $id = (string)($_POST['id'] ?? '');
    $k = (string)($_POST['k'] ?? '');
    $dir = sub_dir($STORE, $id);
    $meta = check_token($dir, $k);
    if (!empty($meta['done'])) out(['ok' => true, 'already' => true]);
    $a = json_decode((string)file_get_contents($dir . '/risposte.json'), true) ?: [];
    $photos = glob($dir . '/foto/*') ?: [];
    sort($photos);

    $zipLink = SITE . '/modulo/api.php?action=zip&id=' . rawurlencode($id) . '&k=' . rawurlencode($k);
    $lines = ["Nuovo modulo proprietario su moyarooms.com", "Codice: $id", ''];
    foreach (LABELS as $key => $label) {
        if (($a[$key] ?? '') === '') continue;
        $v = $a[$key];
        if ($key === 'pin' && preg_match('/^-?\d+\.\d+,-?\d+\.\d+$/', $v)) $v .= "\nhttps://www.google.com/maps?q=" . $v;
        $lines[] = $label . ":\n" . $v . "\n";
    }
    // foto divise per stanza
    $byCat = [];
    foreach ($meta['list'] ?? [] as [$fn, $c]) $byCat[cat_label($c)][] = $fn;
    $lines[] = 'Foto ricevute: ' . count($photos);
    foreach ($byCat as $lab => $fns) $lines[] = '  ' . $lab . ': ' . count($fns) . ' (' . implode(', ', $fns) . ')';
    if (!empty($meta['cover'])) $lines[] = 'Foto principale scelta: ' . $meta['cover'];
    $lines[] = "Tutte le foto in un file ZIP (divise per stanza): $zipLink";
    if (!empty($meta['video'])) $lines[] = 'Video (' . round(filesize($dir . '/' . $meta['video']) / 1048576, 1) . ' MB): ' . SITE . '/modulo/api.php?action=file&kind=video&id=' . rawurlencode($id) . '&k=' . rawurlencode($k);
    if (!empty($meta['doc'])) $lines[] = 'Regolamento (file): ' . SITE . '/modulo/api.php?action=file&kind=doc&id=' . rawurlencode($id) . '&k=' . rawurlencode($k);

    $total = array_sum(array_map('filesize', $photos));
    $attach = $total <= MAX_ATTACH_BYTES ? $photos : [];
    if (!empty($meta['doc']) && filesize($dir . '/' . $meta['doc']) <= 5 * 1024 * 1024 && $total + filesize($dir . '/' . $meta['doc']) <= MAX_ATTACH_BYTES) $attach[] = $dir . '/' . $meta['doc'];
    if (!$attach && $photos) $lines[] = '(Foto troppo pesanti per l\'allegato: scaricale dal link ZIP.)';

    $subject = 'Modulo proprietario: ' . ($a['localita'] ?? '') . ' – ' . ($a['nome'] ?? '');
    $sent = send_mail(TO_EMAIL, $subject, implode("\n", $lines), $attach, $a['email'] ?? '');

    $meta['done'] = true;
    $meta['mail_sent'] = $sent;
    file_put_contents($dir . '/meta.json', json_encode($meta));
    out(['ok' => true, 'mail' => $sent]);
}

// ---------- 4. zip: scarica tutto (link segreto nell'email) ----------
if ($action === 'zip') {
    $id = (string)($_GET['id'] ?? '');
    $dir = sub_dir($STORE, $id);
    if (!is_master((string)($_GET['mk'] ?? ''))) check_token($dir, (string)($_GET['k'] ?? ''));
    if (!class_exists('ZipArchive')) out(['ok' => false, 'error' => 'no_zip'], 500);
    $tmp = tempnam(sys_get_temp_dir(), 'mr');
    $z = new ZipArchive();
    $z->open($tmp, ZipArchive::OVERWRITE);
    $z->addFile($dir . '/risposte.json', 'risposte.json');
    $meta = json_decode((string)@file_get_contents($dir . '/meta.json'), true) ?: [];
    $cats = [];
    foreach ($meta['list'] ?? [] as [$fn, $c]) $cats[$fn] = cat_label($c);
    foreach (glob($dir . '/foto/*') ?: [] as $p) $z->addFile($p, 'foto/' . (isset($cats[basename($p)]) ? $cats[basename($p)] . '/' : '') . basename($p));
    if (!empty($meta['doc']) && is_file($dir . '/' . $meta['doc'])) $z->addFile($dir . '/' . $meta['doc'], 'regolamento.' . pathinfo($meta['doc'], PATHINFO_EXTENSION));
    $z->close();
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="moyarooms-' . $id . '.zip"');
    header('Content-Length: ' . filesize($tmp));
    readfile($tmp);
    @unlink($tmp);
    exit;
}

// ---------- 4b. file: video o regolamento (link segreto nell'email) ----------
if ($action === 'file') {
    $id = (string)($_GET['id'] ?? '');
    $dir = sub_dir($STORE, $id);
    if (!is_master((string)($_GET['mk'] ?? ''))) check_token($dir, (string)($_GET['k'] ?? ''));
    $meta = json_decode((string)@file_get_contents($dir . '/meta.json'), true) ?: [];
    $kind = ($_GET['kind'] ?? '') === 'doc' ? 'doc' : 'video';
    $name = (string)($meta[$kind] ?? '');
    if ($name === '' || !is_file($dir . '/' . $name)) out(['ok' => false, 'error' => 'not_found'], 404);
    $p = $dir . '/' . $name;
    header('Content-Type: ' . (mime_content_type($p) ?: 'application/octet-stream'));
    header('Content-Disposition: attachment; filename="moyarooms-' . $id . '-' . $name . '"');
    header('Content-Length: ' . filesize($p));
    readfile($p);
    exit;
}

// ---------- 5. csv: elenco per il foglio Google (chiave dell'elenco) ----------
if ($action === 'csv') {
    if (!is_master((string)($_GET['mk'] ?? ''))) out(['ok' => false, 'error' => 'bad_token'], 403);
    $cols = [
        'Data' => null, 'Codice' => null, 'Lingua modulo' => 'lingua', 'Nome e cognome' => 'nome', 'Telefono' => 'telefono',
        'E-mail' => 'email', 'Ruolo' => 'ruolo', 'Contatto preferito' => 'contatto_pref', 'Tipo di alloggio' => 'tipo',
        'Regione' => 'regione', 'Località' => 'localita', 'Indirizzo (non pubblico)' => 'indirizzo', 'CIN' => 'cin',
        'Ospiti' => 'ospiti', 'Camere e letti' => 'letti', 'Bagni' => 'bagni', 'Notti min. bassa stagione' => 'min_bassa',
        'Notti min. alta stagione' => 'min_alta', 'Alta stagione' => 'alta_periodo',
        'Prezzi a notte (tassa di soggiorno inclusa)' => 'prezzi', 'Altre informazioni sui prezzi' => 'prezzi_note',
        'Altri annunci' => 'link_annunci', 'Foto ricevute' => null, 'Foto (ZIP)' => null, 'Modulo completo' => null,
        // colonne aggiunte a dicembre 2026 (in fondo, per non spostare le altre)
        'Posizione (mappa)' => 'pin', 'Persone max' => 'ospiti', 'Stanze' => 'stanze', 'Tipo di prezzo' => 'prezzo_tipo',
        'Media stagione' => 'media_periodo', 'Notti min. media stagione' => 'min_media', 'Compreso nel prezzo' => 'compreso',
        'Costi obbligatori extra' => 'costi_extra_note', 'Sconti soggiorni lunghi' => 'sconto', 'Dettagli sconto' => 'sconto_note',
        'Calendario' => 'calendario', 'Link iCal' => 'ical', 'Regolamento' => 'regolamento', 'Altri alloggi' => 'altri_alloggi_note',
        'Video' => null,
    ];
    header('Content-Type: text/csv; charset=utf-8');
    header('Cache-Control: no-store');
    $f = fopen('php://output', 'w');
    fputcsv($f, array_keys($cols), ',', '"', '');
    $dirs = glob($STORE . '/*', GLOB_ONLYDIR) ?: [];
    sort($dirs);
    foreach ($dirs as $d) {
        $id = basename($d);
        $a = json_decode((string)@file_get_contents($d . '/risposte.json'), true);
        $m = json_decode((string)@file_get_contents($d . '/meta.json'), true);
        if (!is_array($a) || !is_array($m)) continue;
        $row = [];
        foreach ($cols as $label => $key) {
            if ($label === 'Data') { $t = strtotime((string)($m['created'] ?? '')); $row[] = $t ? date('d/m/Y H:i', $t) : ''; continue; }
            if ($label === 'Codice') { $row[] = $id; continue; }
            if ($label === 'Foto ricevute') { $row[] = (string)count(glob($d . '/foto/*') ?: []); continue; }
            if ($label === 'Foto (ZIP)') { $row[] = SITE . '/modulo/api.php?action=zip&id=' . rawurlencode($id) . '&mk=' . rawurlencode((string)$_GET['mk']); continue; }
            if ($label === 'Modulo completo') { $row[] = !empty($m['done']) ? 'sì' : 'no'; continue; }
            if ($label === 'Video') { $row[] = !empty($m['video']) ? SITE . '/modulo/api.php?action=file&kind=video&id=' . rawurlencode($id) . '&mk=' . rawurlencode((string)$_GET['mk']) : ''; continue; }
            if ($label === 'Posizione (mappa)') { $v = (string)($a['pin'] ?? ''); $row[] = $v !== '' ? 'https://www.google.com/maps?q=' . $v : ''; continue; }
            $v = str_replace(["\r\n", "\n", "\r"], ' | ', (string)($a[$key] ?? ''));
            if ($key === 'telefono' && preg_match('/^\d{6,}$/', $v)) $v = substr($v, 0, 3) . ' ' . substr($v, 3); // resta testo nel foglio
            $row[] = $v;
        }
        fputcsv($f, $row, ',', '"', '');
    }
    fclose($f);
    exit;
}

out(['ok' => false, 'error' => 'action'], 400);

function is_master(string $mk): bool {
    return $mk !== '' && hash_equals(LIST_KEY_HASH, hash('sha256', $mk));
}

function send_mail(string $to, string $subject, string $text, array $files, string $replyTo): bool {
    if (getenv('MR_TEST')) { // prove in locale: niente e-mail, solo un file
        file_put_contents(dirname(__DIR__) . '/_zgloszenia/test-mail.txt', "To: $to\nSubject: $subject\nReply-To: $replyTo\nAllegati: " . implode(', ', array_map('basename', $files)) . "\n\n" . $text);
        return true;
    }
    $b = 'mr' . bin2hex(random_bytes(8));
    $h = [];
    $h[] = 'From: Moya Rooms <' . FROM_EMAIL . '>';
    if (filter_var($replyTo, FILTER_VALIDATE_EMAIL)) $h[] = 'Reply-To: ' . $replyTo;
    $h[] = 'MIME-Version: 1.0';
    $h[] = 'Content-Type: multipart/mixed; boundary="' . $b . '"';
    $body = "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
          . chunk_split(base64_encode($text)) . "\r\n";
    foreach ($files as $p) {
        $mime = mime_content_type($p) ?: 'application/octet-stream';
        $name = basename($p);
        $body .= "--$b\r\nContent-Type: $mime; name=\"$name\"\r\nContent-Transfer-Encoding: base64\r\n"
               . "Content-Disposition: attachment; filename=\"$name\"\r\n\r\n" . chunk_split(base64_encode((string)file_get_contents($p))) . "\r\n";
    }
    $body .= "--$b--\r\n";
    $subj = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $ok = @mail($to, $subj, $body, implode("\r\n", $h), '-f' . FROM_EMAIL);
    if (!$ok) $ok = @mail($to, $subj, $body, implode("\r\n", $h));
    return (bool)$ok;
}
