<?php
/*
 * Moya Rooms – zapytanie o pobyt z kalkulatora na stronie apartamentu.
 * Sprawdza dane, liczy cenę na serwerze (z data/apartamenty.json), wysyła e-mail na info@moyarooms.com
 * (Reply-To = klient) i zapisuje kopię w _zapytania/ (niedostępne z sieci).
 * POST: apt, a (przyjazd RRRR-MM-DD), d (wyjazd), p (osoby), name, email, phone, kids, crib, eta, msg, t0, src (źródło wizyty, JSON), website (pułapka na boty)
 */
declare(strict_types=1);
date_default_timezone_set('Europe/Rome');

const TO_EMAIL   = 'info@moyarooms.com';
const FROM_EMAIL = 'info@moyarooms.com';
const SITE       = 'https://moyarooms.com';
const MIN_FILL_SECONDS = 4;
const MAX_PER_HOUR_PER_IP = 5;
const MAX_NIGHTS = 60;

$ROOT  = dirname(__DIR__);
$STORE = $ROOT . '/_zapytania';

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');

function out(array $d, int $c = 200): void { http_response_code($c); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
function clean(string $s, int $max): string {
    $s = str_replace("\0", '', $s);
    $s = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '');
    return mb_substr($s, 0, $max);
}
function one_line(string $s, int $max): string { return clean(preg_replace('/\s+/u', ' ', $s) ?? '', $max); }
function okdate(string $s): bool {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $s)) return false;
    [$y, $m, $d] = array_map('intval', explode('-', $s));
    return checkdate($m, $d, $y);
}
function addday(string $d, int $n): string { return date('Y-m-d', strtotime($d . ' ' . ($n >= 0 ? '+' : '') . $n . ' day')); }
function it(string $d): string { return date('d/m/Y', strtotime($d)); }
// sezony: wysoki, opcjonalnie średni ({from,to} albo lista okresów MM-DD, także przez koniec roku)
function in_season(string $md, $r): bool {
    if (!is_array($r) || !$r) return false;
    $L = isset($r['from']) ? [$r] : $r;
    foreach ($L as $x) {
        $f = (string)($x['from'] ?? ''); $t = (string)($x['to'] ?? '');
        if ($f === '' || $t === '') continue;
        if ($f <= $t ? ($md >= $f && $md <= $t) : ($md >= $f || $md <= $t)) return true;
    }
    return false;
}
/* data Wielkanocy (algorytm Meeus/Jones/Butcher, bez rozszerzenia calendar) */
function easter_date_ymd(int $y): string {
    $a = $y % 19; $b = intdiv($y, 100); $c = $y % 100; $d = intdiv($b, 4); $e = $b % 4; $f = intdiv($b + 8, 25); $g = intdiv($b - $f + 1, 3);
    $h = (19 * $a + $b - $d - $g + 15) % 30; $i = intdiv($c, 4); $k = $c % 4; $l = (32 + 2 * $e + 2 * $i - $h - $k) % 7; $m = intdiv($a + 11 * $h + 22 * $l, 451);
    $mo = intdiv($h + $l - 7 * $m + 114, 31); $da = (($h + $l - 7 * $m + 114) % 31) + 1;
    return sprintf('%04d-%02d-%02d', $y, $mo, $da);
}
/* Wielkanoc: okres wokół niej jako sezon wysoki, np. "easter": [-3, 1] (czwartek–poniedziałek) */
function in_easter(string $day, $ez): bool {
    if (!is_array($ez) || count($ez) !== 2) return false;
    $y = (int)substr($day, 0, 4);
    $e = new DateTime(easter_date_ymd($y));
    $f = (clone $e)->modify(((int)$ez[0] >= 0 ? '+' : '') . (int)$ez[0] . ' days')->format('Y-m-d');
    $t = (clone $e)->modify(((int)$ez[1] >= 0 ? '+' : '') . (int)$ez[1] . ' days')->format('Y-m-d');
    return $day >= $f && $day <= $t;
}
function season_of(string $day, array $pr): string {
    $md = substr($day, 5);
    if (in_season($md, $pr['high'] ?? null) || in_easter($day, $pr['easter'] ?? null)) return 'high';
    if (isset($pr['night']['mid']) && in_season($md, $pr['mid'] ?? null)) return 'mid';
    return 'low';
}

/* źródło wizyty (z js/mr.js, sessionStorage) → opis po włosku do e-maila */
function provenienza(array $s): array {
    $g = fn($k, $n = 80) => one_line((string)($s[$k] ?? ''), $n);
    $ref = strtolower($g('ref', 100)); $us = $g('us'); $um = $g('um'); $uc = $g('uc'); $ck = $g('ck', 10); $land = $g('land', 120);
    if ($us !== '') $lab = 'Campagna/link tracciato: ' . $us . ($um !== '' ? ' / ' . $um : '') . ($uc !== '' ? ' / ' . $uc : '');
    elseif ($ck === 'gclid') $lab = 'Google Ads (annuncio)';
    elseif ($ck === 'msclkid') $lab = 'Microsoft Ads / Bing (annuncio)';
    elseif ($ck === 'fbclid') $lab = 'Facebook / Instagram (link da post, gruppo o annuncio)';
    elseif ($ref === '') $lab = 'Diretto o sconosciuto (indirizzo digitato, link salvato, link da WhatsApp/email/app)';
    else {
        $map = ['mail.google.com' => 'Gmail (email)', 'android.gm' => 'Gmail (email)', 'gemini.google.' => 'Gemini (AI)', 'google.' => 'Google (ricerca)', 'bing.com' => 'Bing (ricerca)', 'duckduckgo.com' => 'DuckDuckGo (ricerca)',
                'yahoo.' => 'Yahoo (ricerca)', 'chatgpt.com' => 'ChatGPT (AI)', 'openai.com' => 'ChatGPT (AI)', 'perplexity.ai' => 'Perplexity (AI)',
                'copilot.microsoft.com' => 'Copilot (AI)', 'claude.ai' => 'Claude (AI)', 'instagram.com' => 'Instagram', 'facebook.com' => 'Facebook',
                'fb.com' => 'Facebook', 'messenger.com' => 'Messenger', 'whatsapp.' => 'WhatsApp', 'moyatravel.com' => 'Sito Moya Travel',
                'booking.com' => 'Booking', 'tiktok.com' => 'TikTok', 'youtube.com' => 'YouTube'];
        $lab = 'Sito esterno: ' . $ref;
        foreach ($map as $k => $v) if (str_contains($ref, $k)) { $lab = $v . ' (' . $ref . ')'; break; }
    }
    return ['label' => $lab, 'land' => $land, 'raw' => ['ref' => $ref, 'us' => $us, 'um' => $um, 'uc' => $uc, 'ck' => $ck, 'land' => $land]];
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(['ok' => false, 'error' => 'method'], 405);
if (!is_dir($STORE)) @mkdir($STORE, 0750, true);

// pułapka na boty i zbyt szybkie wysłanie
if (trim((string)($_POST['website'] ?? '')) !== '') out(['ok' => true]);
$t0 = (int)($_POST['t0'] ?? 0);
if ($t0 <= 0 || (time() - intdiv($t0, 1000)) < MIN_FILL_SECONDS) out(['ok' => false, 'error' => 'too_fast'], 400);

// limit na IP (zapisany tylko skrót adresu, usuwany po godzinie)
$iph = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|moyarooms-zapytanie');
$rf = $STORE . '/rate.json';
$rate = json_decode((string)@file_get_contents($rf), true) ?: [];
$now = time();
$rate = array_filter($rate, fn($x) => is_array($x) && ($x[1] ?? 0) > $now - 3600);
if (count(array_filter($rate, fn($x) => $x[0] === $iph)) >= MAX_PER_HOUR_PER_IP) out(['ok' => false, 'error' => 'rate'], 429);

// apartament i ceny
$id = (string)($_POST['apt'] ?? '');
$apts = json_decode((string)@file_get_contents($ROOT . '/data/apartamenty.json'), true) ?: [];
$apt = null;
foreach ($apts as $x) if (($x['id'] ?? '') === $id && !empty($x['pricing'])) $apt = $x;
if (!$apt) out(['ok' => false, 'error' => 'apt'], 400);
$pr = $apt['pricing'];
$cities = json_decode((string)@file_get_contents($ROOT . '/data/miasta.json'), true) ?: [];

$a = (string)($_POST['a'] ?? ''); $d = (string)($_POST['d'] ?? ''); $p = (int)($_POST['p'] ?? 0);
$today = date('Y-m-d');
if (!okdate($a) || !okdate($d) || $a < $today || $d <= $a) out(['ok' => false, 'error' => 'dates'], 400);
$nights = (int)round((strtotime($d) - strtotime($a)) / 86400);
if ($nights < 1 || $nights > MAX_NIGHTS) out(['ok' => false, 'error' => 'dates'], 400);
if ($nights < max(1, (int)($pr['minNights'] ?? 1))) out(['ok' => false, 'error' => 'dates'], 400);
if ($p < 1 || $p > (int)$pr['maxGuests']) out(['ok' => false, 'error' => 'persons'], 400);

$name  = one_line((string)($_POST['name'] ?? ''), 120);
$email = one_line((string)($_POST['email'] ?? ''), 160);
$phone = one_line((string)($_POST['phone'] ?? ''), 40);
$kids  = one_line((string)($_POST['kids'] ?? ''), 120);
$eta   = one_line((string)($_POST['eta'] ?? ''), 60);
$crib  = !empty($_POST['crib']);
$msg   = clean((string)($_POST['msg'] ?? ''), 2000);
$srcIn = json_decode(substr((string)($_POST['src'] ?? ''), 0, 1000), true);
$src   = provenienza(is_array($srcIn) ? $srcIn : []);
if (mb_strlen($name) < 2) out(['ok' => false, 'error' => 'name'], 400);
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) out(['ok' => false, 'error' => 'email'], 400);
if ($phone !== '' && !preg_match('/^[0-9 +()\-\/.]{6,40}$/', $phone)) out(['ok' => false, 'error' => 'phone'], 400);

// cena noc po nocy, każda noc według swojego sezonu
$total = 0; $dep = 0; $hi = 0;
for ($s = $a; $s < $d; $s = addday($s, 1)) {
    $k = season_of($s, $pr);
    if ($k === 'high') $hi++;
    $total += (int)$pr['night'][$k][$p - 1];
    $dep   += (int)$pr['deposit'][$k][$p - 1];
}
if ($hi > 0 && $nights < (int)($pr['minNightsHigh'] ?? 0)) out(['ok' => false, 'error' => 'dates'], 400);
$rest = $total - $dep;

// kalendarz: czy noce są wolne
$cal = json_decode((string)@file_get_contents($ROOT . '/_calendari/a/' . $id . '.json'), true);
$busy = [];
if (is_array($cal)) {
    foreach ($cal['closed'] ?? [] as $x) $busy[$x] = 1;
    foreach (array_merge(array_map(fn($b) => [$b['from'] ?? '', $b['to'] ?? ''], $cal['moya'] ?? []), $cal['ext'] ?? []) as $r) {
        if (!is_array($r) || !okdate((string)($r[0] ?? '')) || !okdate((string)($r[1] ?? ''))) continue;
        for ($s = $r[0]; $s < $r[1]; $s = addday($s, 1)) $busy[$s] = 1;
    }
}
$clash = [];
for ($s = $a; $s < $d; $s = addday($s, 1)) if (isset($busy[$s])) $clash[] = it($s);

$city = $cities[$apt['citySlug']] ?? null;
if (!$city) foreach ($cities as $c) if (is_array($c) && ($c['slug'] ?? '') === $apt['citySlug']) $city = $c;
$url = SITE . '/' . $apt['citySlug'] . '/' . ($apt['slug'] ?? '') . '/';
$gg = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

$L = [];
$L[] = 'Nuova richiesta dal sito moyarooms.com';
$L[] = '';
$L[] = 'Appartamento: ' . ($apt['name'] ?? $id) . ' – ' . ($apt['title'] ?? '') . ($city && !empty($city['loc']) ? ' ' . $city['loc'] : '');
$L[] = 'Pagina: ' . $url;
$L[] = 'Arrivo: ' . it($a) . ' (' . $gg[(int)date('w', strtotime($a))] . ')';
$L[] = 'Partenza: ' . it($d) . ' (' . $gg[(int)date('w', strtotime($d))] . ')';
$L[] = 'Notti: ' . $nights . ($hi > 0 ? " (di cui $hi in alta stagione)" : '');
$L[] = 'Persone: ' . $p;
if ($kids !== '') $L[] = 'Bambini (età): ' . $kids;
if (!empty($pr['crib'])) $L[] = 'Lettino per bambino: ' . ($crib ? 'sì' : 'no');
if ($eta !== '') $L[] = 'Ora di arrivo prevista: ' . $eta;
$L[] = '';
$L[] = 'Totale mostrato al cliente: ' . $total . ' €' . (!empty($pr['taxIncluded']) ? ' (tassa di soggiorno compresa)' : '');
$L[] = 'Affitto da pagare al proprietario all\'arrivo: ' . $rest . ' €';
$L[] = 'Opłata serwisowa Moya Rooms (la tua parte, da fatturare al cliente): ' . $dep . ' €';
$L[] = $clash ? 'ATTENZIONE: nel calendario risultano occupate le notti ' . implode(', ', $clash) : 'Calendario: notti libere';
$L[] = '';
$L[] = 'Cliente';
$L[] = 'Nome: ' . $name;
$L[] = 'E-mail: ' . $email . '  (rispondendo a questa email scrivi direttamente al cliente)';
$L[] = 'Telefono: ' . ($phone !== '' ? $phone : '—');
$L[] = 'Messaggio: ' . ($msg !== '' ? "\n" . $msg : '—');
$L[] = '';
$L[] = 'Provenienza: ' . $src['label'];
if ($src['land'] !== '') $L[] = 'Prima pagina vista: ' . SITE . $src['land'];
$L[] = '';
$L[] = 'Inviata il ' . date('d/m/Y') . ' alle ' . date('H:i');

$subject = 'Richiesta: ' . ($apt['name'] ?? $id) . ' · ' . date('d/m', strtotime($a)) . '–' . it($d) . ' · ' . $p . ' pers. · ' . $name;

$h = ['From: Moya Rooms <' . FROM_EMAIL . '>', 'Reply-To: ' . $email, 'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64'];
$body = chunk_split(base64_encode(implode("\n", $L)));
$subj = '=?UTF-8?B?' . base64_encode($subject) . '?=';
if (getenv('MR_TEST') === '1') { $sent = (bool)@file_put_contents($STORE . '/test-mail.txt', $subject . "\n\n" . implode("\n", $L)); }
else $sent = @mail(TO_EMAIL, $subj, $body, implode("\r\n", $h), '-f' . FROM_EMAIL);
if (!$sent) $sent = @mail(TO_EMAIL, $subj, $body, implode("\r\n", $h));

// kopia (także gdy e-mail się nie wyśle)
$rec = ['at' => date('c'), 'apt' => $id, 'a' => $a, 'd' => $d, 'p' => $p, 'nights' => $nights, 'total' => $total, 'dep' => $dep, 'rest' => $rest,
        'clash' => $clash, 'name' => $name, 'email' => $email, 'phone' => $phone, 'kids' => $kids, 'crib' => $crib, 'eta' => $eta, 'msg' => $msg, 'src' => $src['label'], 'src_raw' => $src['raw'], 'sent' => (bool)$sent];
@file_put_contents($STORE . '/zapytania.jsonl', json_encode($rec, JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
$rate[] = [$iph, $now];
@file_put_contents($rf, json_encode(array_values($rate)), LOCK_EX);

if (!$sent) out(['ok' => false, 'error' => 'mail'], 500);
out(['ok' => true, 'nights' => $nights, 'total' => $total, 'dep' => $dep, 'rest' => $rest]);
