<?php
// REST API that the eQMS app calls when window.EQMS_API is set, on MySQL or MariaDB.
// Same requests and answers as the Node.js server in eqms-server.zip: one row per record, a version check on every
// write, every earlier version kept, and append-only logs.
//   POST   /api/session        sign in           DELETE /api/session   sign out
//   POST   /api/sign          check a password for an electronic signature
//   POST   /api/password-used is this one of the person's last passwords?
//   GET    /api/docs?since=N   rows changed      PUT    /api/docs      save rows
//   POST   /api/reset-request  forgotten password, no session needed
//   GET    /api/health
declare(strict_types=1);

require __DIR__ . '/rules.php';
require __DIR__ . '/workflow.php';
require __DIR__ . '/equipment.php';
require __DIR__ . '/logbooks.php';

const SESSION_HOURS = 8;
const MAX_FAILS = 5;          // per login ID, then locked for LOCK_MINUTES
const MAX_FAILS_IP = 30;      // per address in the same time
const LOCK_MINUTES = 15;
const MAX_BODY = 26214400;
const SCHEMA_VERSION = 3;
const STOPS = 'V~lbBlk'; // where the lines stopped by a rule were kept until version 3
const PASSWORD_KEPT = 'server'; // stands for the password hash in every answer, and in a save that does not change it

final class ApiError extends Exception
{
    public function __construct(public int $status, string $message)
    {
        parent::__construct($message);
    }
}

function encode(mixed $value): string
{
    return json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
}

function reply(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json');
    echo encode($body);
    exit;
}

// ---- settings and database

function configFile(): string
{
    // Kept outside the web folder, so it is never served and a deployment never removes it.
    return getenv('EQMS_CONFIG') ?: dirname(__DIR__, 2) . '/eqms-config.php';
}

function connect(): PDO
{
    $file = configFile();
    if (!is_file($file)) {
        throw new ApiError(503, 'The database is not set up on this server.');
    }
    $c = require $file;
    date_default_timezone_set($c['timezone'] ?? 'Asia/Kolkata');
    $db = new PDO(
        sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['host'] ?? '127.0.0.1', $c['port'] ?? 3306, $c['database']),
        $c['user'],
        $c['password'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]
    );
    // READ COMMITTED: a write waits for the one before it, then must see what that one saved.
    $db->exec('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
    $db->exec("SET SESSION sql_mode = 'STRICT_ALL_TABLES', time_zone = '+00:00'");
    return $db;
}

function run(PDO $db, string $sql, array $args = []): PDOStatement
{
    $q = $db->prepare($sql);
    $q->execute($args);
    return $q;
}

function install(PDO $db): void
{
    try {
        if ((int) $db->query("SELECT value FROM store_meta WHERE name = 'schema'")->fetchColumn() >= SCHEMA_VERSION) {
            return;
        }
    } catch (PDOException $e) {
        if ($e->getCode() !== '42S02') { // table not found: first run
            throw $e;
        }
    }
    if ((int) $db->query("SELECT GET_LOCK('eqms_install', 20)")->fetchColumn() !== 1) {
        throw new ApiError(503, 'The database is being set up. Try again in a moment.');
    }
    $opts = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin';
    $row = 'coll VARCHAR(100) NOT NULL, kind CHAR(1) NOT NULL, record_id TEXT NULL, version INT UNSIGNED NOT NULL,
        deleted TINYINT(1) NOT NULL DEFAULT 0, body LONGTEXT NOT NULL, sort_key DOUBLE NOT NULL DEFAULT 0,
        changed_at DATETIME(3) NOT NULL, changed_by VARCHAR(200) NOT NULL';
    $db->exec("CREATE TABLE IF NOT EXISTS store_meta (name VARCHAR(40) PRIMARY KEY, value BIGINT NOT NULL) $opts");
    $db->exec("CREATE TABLE IF NOT EXISTS record_store (doc_id VARCHAR(450) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, $row,
        seq BIGINT UNSIGNED NOT NULL, UNIQUE KEY ix_seq (seq), KEY ix_coll (coll, kind, deleted)) $opts");
    $db->exec("CREATE TABLE IF NOT EXISTS record_store_history (hist_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        doc_id VARCHAR(450) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, $row, valid_to DATETIME(3) NOT NULL,
        UNIQUE KEY ix_doc (doc_id, version)) $opts");
    $db->exec("CREATE TABLE IF NOT EXISTS api_write_log (log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, at DATETIME(3) NOT NULL,
        user_login VARCHAR(100) NOT NULL, user_name VARCHAR(200) NOT NULL, doc_id VARCHAR(450) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        version INT UNSIGNED NOT NULL, action VARCHAR(20) NOT NULL, client_ip VARCHAR(64) NULL, KEY ix_doc (doc_id, version)) $opts");
    $db->exec("CREATE TABLE IF NOT EXISTS api_session_log (log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, at DATETIME(3) NOT NULL,
        user_login VARCHAR(100) NOT NULL, event VARCHAR(10) NOT NULL, client_ip VARCHAR(64) NULL, note VARCHAR(400) NULL,
        KEY ix_login (user_login, at), KEY ix_ip (client_ip, at)) $opts");
    $db->exec("CREATE TABLE IF NOT EXISTS api_session (token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        user_login VARCHAR(100) NOT NULL, password_hash CHAR(64) NOT NULL, expires_at DATETIME(3) NOT NULL) $opts");
    $db->exec("CREATE TABLE IF NOT EXISTS api_signature (signature_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, at DATETIME(3) NOT NULL,
        signer_login VARCHAR(100) NOT NULL, signer_name VARCHAR(200) NOT NULL, session_login VARCHAR(100) NOT NULL, client_ip VARCHAR(64) NULL,
        token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, used_at DATETIME(3) NULL,
        doc_id VARCHAR(450) CHARACTER SET ascii COLLATE ascii_bin NULL, KEY ix_token (token_hash, signer_name, used_at)) $opts");
    $db->exec("INSERT IGNORE INTO store_meta (name, value) VALUES ('seq', 0)");
    strengthenPasswords($db);
    splitStops($db);

    if (!hasUsers($db)) {
        createSuperadmin($db);
    }
    $db->exec("REPLACE INTO store_meta (name, value) VALUES ('schema', " . SCHEMA_VERSION . ')');
    $db->query("SELECT RELEASE_LOCK('eqms_install')")->fetchColumn();
}

/** Version 1 kept the app's fast SHA-256 hashes. Wrap them in a slow hash, in the current rows and in the history. */
function strengthenPasswords(PDO $db): void
{
    $db->exec('ALTER TABLE api_session MODIFY password_hash VARCHAR(255) NOT NULL');
    foreach (['record_store' => 'doc_id', 'record_store_history' => 'hist_id'] as $table => $key) {
        foreach ($db->query("SELECT $key AS id, body FROM $table WHERE coll = 'rmUsers' AND kind = 'R'")->fetchAll() as $r) {
            $body = preg_replace_callback('/"[0-9a-f]{64}"/', fn($m) => encode(password_hash(trim($m[0], '"'), PASSWORD_BCRYPT)), $r['body'], -1, $n);
            if ($n) {
                run($db, "UPDATE $table SET body = ? WHERE $key = ?", [$body, $r['id']]);
                $db->exec('DELETE FROM api_session'); // sessions are tied to the hash
            }
        }
    }
}

/** The lines stopped by a rule were kept as one list, in which a note was lost when two people saved at once. Now each has its own row. */
function splitStops(PDO $db): void
{
    $db->beginTransaction();
    $seq = (int) $db->query("SELECT value FROM store_meta WHERE name = 'seq' FOR UPDATE")->fetchColumn();
    $row = findRow($db, STOPS);
    if ($row && !$row['deleted']) {
        $at = new DateTimeImmutable($row['changed_at'], new DateTimeZone('UTC'));
        foreach (stopNotes($row['body'], (int) $at->format('Uv') * 1000) as $d) {
            run($db, "INSERT IGNORE INTO record_store (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq) VALUES (?, ?, 'L', NULL, 1, 0, ?, ?, ?, ?, ?)",
                [$d['id'], $d['k'], $d['j'], $d['n'], $row['changed_at'], $row['changed_by'], ++$seq]);
        }
        run($db, 'INSERT INTO record_store_history (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, valid_to)
            SELECT doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, UTC_TIMESTAMP(3) FROM record_store WHERE doc_id = ?', [STOPS]);
        run($db, "UPDATE record_store SET deleted = 1, version = version + 1, changed_at = UTC_TIMESTAMP(3), changed_by = 'System', seq = ? WHERE doc_id = ?", [++$seq, STOPS]);
        run($db, "INSERT INTO api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (UTC_TIMESTAMP(3), '(system)', 'System', ?, ?, 'split into rows', NULL)", [STOPS, (int) $row['version'] + 1]);
        run($db, "UPDATE store_meta SET value = ? WHERE name = 'seq'", [$seq]);
    }
    $db->commit();
}

/** The notes of such a list as rows, with the IDs that the app gives them. */
function stopNotes(string $json, int $sort): array
{
    $docs = [];
    $seen = [];
    foreach (json_decode($json) ?: [] as $i => $note) {
        $j = json_encode($note, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_LINE_TERMINATORS);
        $id = 'L~lbBlk~' . textHash($j);
        $seen[$id] = ($seen[$id] ?? 0) + 1;
        $docs[] = ['id' => $id . ($seen[$id] > 1 ? '~' . $seen[$id] : ''), 'j' => $j] + doc('L', 'lbBlk', null, $j, 0, $sort + $i);
    }
    return $docs;
}

/** The app's rsHash(). */
function textHash(string $s): string
{
    $times = fn(int $x, int $y) => ((($x >> 16) * $y & 0xffff) << 16) + ($x & 0xffff) * $y & 0xffffffff;
    [$a, $b] = [0x811c9dc5, 0x01000193 ^ 0x5bd1e995];
    foreach (unpack('n*', mb_convert_encoding($s, 'UTF-16BE', 'UTF-8')) as $c) {
        $a = $times($a ^ $c, 16777619);
        $b = $times($b ^ $c, 2246822519);
    }
    return sprintf('%08x%08x', $a, $b);
}

// The app's own starting password is published in its JavaScript, so the first account gets a random one instead.
// It is written next to the settings, where only the owner of the hosting account can read it.
function temporaryPassword(): string
{
    $password = 'Tmp' . chr(random_int(65, 90)) . bin2hex(random_bytes(6)) . '#' . random_int(10, 99);
    $file = dirname(configFile()) . '/eqms-first-password.txt';
    $text = "eQMS first sign-in\n\nLogin ID: superadmin\nTemporary password: $password\n\n"
        . "You set your own password at the first sign-in. Then delete this file.\n";
    if (file_put_contents($file, $text) === false) {
        throw new ApiError(503, 'The first password could not be written to the private folder.');
    }
    chmod($file, 0600);
    return $password;
}

function createSuperadmin(PDO $db): void
{
    $password = temporaryPassword();
    $day = date('d M Y');
    $user = [
        'name' => 'Super administrator', 'dept' => 'IT', 'roles' => ['superadmin'], 'active' => true, 'login' => 'superadmin',
        'pwH' => password_hash(passwordHash('superadmin', $password), PASSWORD_BCRYPT), 'pwHist' => [], 'pwSet' => $day, 'mustChange' => true, 'lastLogin' => '',
        'created' => $day, 'createdBy' => 'System installation', 'kind' => 'System account',
        'hist' => [['when' => $day, 'who' => 'System', 'text' => 'Installed. The only account. The temporary password must be changed at the first sign-in.']],
    ];
    save($db, [
        doc('R', 'rmUsers', 'superadmin', encode($user)),
        doc('O', 'rmUsers', null, '["superadmin"]'),
    ], ['login' => '(system)', 'name' => 'System'], null);
}

/**
 * When nobody knows the superadmin password: the owner of the hosting account puts a file with this name next to the settings.
 * The next request removes it, gives the account a new temporary password in eqms-first-password.txt, and ends its sessions.
 */
function resetSuperadmin(PDO $db): void
{
    $ask = dirname(configFile()) . '/eqms-reset-superadmin.txt';
    if (!is_file($ask)) {
        return;
    }
    run($db, "SELECT GET_LOCK('eqms_install', 20)")->fetchColumn();
    clearstatcache();
    // Removed first: a file that cannot be removed would reset the password again and again.
    if (is_file($ask) && @unlink($ask)) {
        $row = findRow($db, 'R~rmUsers~superadmin');
        if (!$row) {
            throw new ApiError(503, 'There is no superadmin account to reset.');
        }
        $u = json_decode($row['body'], true);
        $day = date('d M Y');
        $text = 'Password reset by the owner of the hosting account, and the account unlocked. The temporary password must be changed at the next sign-in.';
        $old = array_slice(array_merge([$u['pwH'] ?? ''], $u['pwHist'] ?? []), 0, 3);
        $u = array_merge($u, ['pwH' => password_hash(passwordHash('superadmin', temporaryPassword()), PASSWORD_BCRYPT), 'pwHist' => array_values(array_filter($old)),
            'pwSet' => $day, 'mustChange' => true, 'active' => true, 'hist' => array_merge($u['hist'] ?? [], [['when' => $day, 'who' => 'System', 'text' => $text]])]);
        unset($u['tmpUntil']);
        $entry = encode(['when' => date('d M Y H:i'), 'login' => 'superadmin', 'name' => $u['name'], 'event' => 'Password reset by the owner of the hosting account', 'ok' => true]);
        $docs = [doc('R', 'rmUsers', 'superadmin', encode($u), (int) $row['version']),
            doc('L', 'uaLog', substr(hash('sha256', $entry . microtime()), 0, 16), $entry, 0, floor(microtime(true) * 1000) * 1000)];
        foreach (['uaLock', 'alLock'] as $k) {
            $lock = findRow($db, "V~$k");
            $names = $lock && !$lock['deleted'] ? (json_decode($lock['body'], true) ?: []) : [];
            if (isset($names[$u['name']])) {
                unset($names[$u['name']]);
                $docs[] = doc('V', $k, null, $names ? encode($names) : '{}', (int) $lock['version']);
            }
        }
        $done = save($db, $docs, ['login' => '(system)', 'name' => 'System'], null);
        if ($done['conflicts'] || $done['refused']) {
            throw new ApiError(503, 'The superadmin password could not be reset. Put the file there again.');
        }
        logSession($db, 'superadmin', 'unlocked', '', 'Password reset by the owner of the hosting account');
    }
    run($db, "SELECT RELEASE_LOCK('eqms_install')")->fetchColumn();
}

// ---- records

function encodeId(string $s): string
{
    // The app's rsEnc(); every key made here is ASCII.
    return preg_replace_callback('/[^A-Za-z0-9._-]/', fn($m) => '_' . dechex(ord($m[0])) . '_', $s);
}

function doc(string $kind, string $coll, ?string $record, string $json, int $base = 0, int|float $sort = 0): array
{
    return ['id' => "$kind~$coll" . ($record === null ? '' : '~' . encodeId($record)), 'k' => $coll, 't' => $kind,
        'r' => $kind === 'R' ? $record : null, 'j' => $json, 'n' => $sort, 'del' => false, 'base' => $base];
}

function rowToDoc(array $r): array
{
    return ['id' => $r['doc_id'], 'k' => $r['coll'], 't' => $r['kind'], 'r' => $r['record_id'],
        'j' => $r['coll'] === 'rmUsers' ? hidePasswords($r['body']) : $r['body'],
        'n' => (float) $r['sort_key'], 'del' => (bool) $r['deleted'], 'v' => (int) $r['version'],
        'at' => (int) round((float) (new DateTimeImmutable($r['changed_at'], new DateTimeZone('UTC')))->format('U.u') * 1000),
        'by' => $r['changed_by'], 'seq' => (int) $r['seq']];
}

/** Hashes never leave the server. Works on the text, because the app compares records as text. */
function hidePasswords(string $json): string
{
    return preg_replace(['/"pwH":"[^"]*"/', '/"pwHist":\[[^\]]*\]/'], ['"pwH":"' . PASSWORD_KEPT . '"', '"pwHist":[]'], $json);
}

/** Whether a save leaves the password as it is. The tab that set a password goes on sending its hash until it is reloaded. */
function keepsPassword(array $old, array $new): bool
{
    $hash = $new['pwH'] ?? '';
    return !is_string($hash) || !preg_match('/^[0-9a-f]{64}$/D', $hash) || (!empty($old['pwH']) && password_verify($hash, $old['pwH']));
}

/** The account as it is stored: with the password it had, or a new one after checking it. */
function storePassword(PDO $db, array $user, string $json, ?array $cur): string
{
    $account = json_decode($json); // as an object, so {} and [] stay what they are
    $old = $cur ? json_decode($cur['body'], true) : [];
    $past = $old['pwHist'] ?? [];
    if (keepsPassword($old, (array) $account)) {
        $stored = $old['pwH'] ?? ''; // an account without a password cannot sign in until it is reset
    } else {
        foreach (['Super@2026', 'Sign@2026'] as $published) {
            if ($account->pwH === passwordHash((string) $account->login, $published)) {
                throw new Refused('This password is published with the app. Choose another one.');
            }
        }
        if (wasUsed($old, $account->pwH)) {
            throw new Refused('The password cannot be the current password or one of the last three.');
        }
        if (strtolower((string) $account->login) === $user['login'] && !confirmed($db, $user)) {
            throw new Refused('Enter the current password to change it.');
        }
        $stored = password_hash($account->pwH, PASSWORD_BCRYPT);
        $past = array_slice(array_merge(array_filter([$old['pwH'] ?? '']), $past), 0, 3);
    }
    $account->pwH = $stored;
    $account->pwHist = $past;
    return encode($account);
}

function wasUsed(array $account, string $hash): bool
{
    foreach (array_merge([$account['pwH'] ?? ''], $account['pwHist'] ?? []) as $h) {
        if ($h !== '' && password_verify($hash, $h)) {
            return true;
        }
    }
    return false;
}

/** The person entered their password in this session a moment ago: by signing in, or by a check that no signature used. */
function confirmed(PDO $db, array $user): bool
{
    return run($db, 'UPDATE api_signature SET used_at = UTC_TIMESTAMP(3) WHERE token_hash = ? AND signer_login = ? AND used_at IS NULL AND at > UTC_TIMESTAMP(3) - INTERVAL 5 MINUTE ORDER BY signature_id DESC LIMIT 1',
        [$user['token'], $user['login']])->rowCount() === 1
        || (bool) run($db, 'SELECT EXISTS (SELECT 1 FROM api_session WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP(3) + INTERVAL ? MINUTE)',
            [$user['token'], SESSION_HOURS * 60 - 15])->fetchColumn();
}

function findRow(PDO $db, string $id): ?array
{
    return run($db, 'SELECT * FROM record_store WHERE doc_id = ?', [$id])->fetch() ?: null;
}

function readJson(PDO $db, string $id): mixed
{
    $row = findRow($db, $id);
    return $row && !$row['deleted'] ? json_decode($row['body'], true) : null;
}

/** Saves rows in one transaction. A row based on an older version is not saved; its current content is returned as a conflict. */
/** $together: when someone else changed one of these records, none is saved, and the app puts both changes together and sends them again. */
function save(PDO $db, array $docs, array $user, ?string $ip, bool $together = false): array
{
    $saved = [];
    $conflicts = [];
    $refused = [];
    $held = [];
    $old = array_column($docs, null, 'id')[STOPS] ?? null;
    if ($old && !$old['del']) {
        // From a tab opened before the notes had their own rows: add this person's new ones, and leave the others as they are.
        $docs = array_filter($docs, fn($d) => $d['id'] !== STOPS);
        foreach (stopNotes($old['j'], (int) (microtime(true) * 1000) * 1000) as $d) {
            if ((json_decode($d['j'], true)['who'] ?? null) === $user['name'] && !findRow($db, $d['id'])) {
                $docs[] = $d;
            }
        }
        $row = findRow($db, STOPS);
        $saved[] = ['j' => $old['j'], 'del' => false] + ($row ? rowToDoc($row) : $old + ['v' => 0, 'at' => 0, 'by' => '', 'seq' => 0]);
    }
    // Signatures first, then training and equipment: the records saved with them depend on them. Removals last.
    $rank = fn($d) => $d['del'] ? 5 : ['alSigLog' => 0, 'trRecs' => 1, 'eqStd' => 1, 'eqList' => 2, 'bpEqSt' => 2, 'liRec' => 2, 'bpLots' => 4][$d['k']] ?? 3;
    usort($docs, fn($a, $b) => $rank($a) <=> $rank($b));
    $blocked = [];
    $db->beginTransaction();
    try {
        // Locking the counter makes writers take turns, so sequence numbers become visible in order.
        $seq = (int) $db->query("SELECT value FROM store_meta WHERE name = 'seq' FOR UPDATE")->fetchColumn();
        $at = gmdate('Y-m-d H:i:s.') . sprintf('%03d', (int) (microtime(true) * 1000) % 1000);
        $rules = $user['login'][0] === '(' ? null : new Rules($db, $user); // '(' is this server itself
        $rules?->begin($docs);
        $isStale = fn(array $d, ?array $cur) => $cur && ((int) $cur['version'] !== (int) $d['base'] || ($cur['kind'] === 'L' && ($cur['body'] !== $d['j'] || $d['del'])));
        // A step of a batch record, its material, equipment and deviation are one entry: when someone else changed one of
        // them, none is saved, and the app puts both entries together and sends them again.
        $linked = fn(array $d) => !$d['del'] && (in_array($d['k'], ['bpBatch', 'bpLots', 'bpEqSt'], true) && $d['t'] === 'R' || $d['id'] === 'V~dvNext'
            || ($d['k'] === 'dvRecs' && $d['t'] === 'R' && !$d['base'] && !empty((json_decode($d['j'], true) ?: [])['bp'])));
        $entry = array_filter($docs, fn($d) => $d['k'] === 'bpBatch' && $d['t'] === 'R' && !$d['del'] && $d['base']) ? array_filter($docs, $linked) : [];
        $hold = (bool) array_filter($entry, fn($d) => $isStale($d, findRow($db, $d['id'])));
        if ($together && array_filter($docs, fn($d) => ($d['t'] === 'R' || $d['t'] === 'V') && $isStale($d, findRow($db, $d['id'])))) {
            foreach ($docs as $i => $d) {
                if ($d['t'] !== 'L' && !$isStale($d, findRow($db, $d['id']))) {
                    $held[] = $d['id'];
                    unset($docs[$i]);
                }
            }
        }
        foreach ($docs as $d) {
            if ($rules?->converts($d['k']) && !array_key_exists($d['k'], $blocked)) {
                $blocked[$d['k']] = whyNotAll($db, $rules, array_filter($docs, fn($x) => $x['k'] === $d['k']), $isStale);
            }
            $cur = findRow($db, $d['id']);
            $stale = $isStale($d, $cur);
            if ($stale) {
                $conflicts[] = rowToDoc($cur);
                continue;
            }
            if ($entry && $linked($d) && ($hold || $d['k'] === 'bpLots' && array_filter($refused, fn($x) => str_starts_with($x['id'], 'R~bpBatch~')))) {
                $held[] = $d['id'];
                continue;
            }
            $json = $d['j'];
            try {
                if (isset($blocked[$d['k']])) {
                    throw new Refused($blocked[$d['k']]);
                }
                $rules?->check($d, $cur);
                if ($rules && $d['k'] === 'rmUsers' && $d['t'] === 'R') {
                    $json = storePassword($db, $user, $json, $cur);
                }
            } catch (Refused $e) {
                $refused[] = ['id' => $d['id'], 'reason' => $e->getMessage()];
                run($db, 'INSERT INTO api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [$at, $user['login'], $user['name'], $d['id'], $cur ? (int) $cur['version'] : 0, 'refused', $ip]);
                $conflicts[] = $cur ? rowToDoc($cur) : ['id' => $d['id'], 'k' => $d['k'], 't' => $d['t'], 'r' => $d['r'], 'j' => $d['j'],
                    'n' => 0, 'del' => true, 'v' => 0, 'at' => 0, 'by' => '', 'seq' => 0];
                continue;
            }
            $seq++;
            $version = $cur ? (int) $cur['version'] + 1 : 1;
            if ($cur) {
                run($db, 'INSERT INTO record_store_history (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, valid_to)
                    SELECT doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, ? FROM record_store WHERE doc_id = ?', [$at, $d['id']]);
                run($db, 'UPDATE record_store SET record_id = ?, version = ?, deleted = ?, body = ?, sort_key = ?, changed_at = ?, changed_by = ?, seq = ? WHERE doc_id = ?',
                    [$d['r'], $version, (int) $d['del'], $json, $d['n'], $at, $user['name'], $seq, $d['id']]);
            } else {
                run($db, 'INSERT INTO record_store (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [$d['id'], $d['k'], $d['t'], $d['r'], $version, (int) $d['del'], $json, $d['n'], $at, $user['name'], $seq]);
            }
            run($db, 'INSERT INTO api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [$at, $user['login'], $user['name'], $d['id'], $version, $d['del'] ? 'mark deleted' : ($rules?->restored ? 'restore' : ($cur ? 'update' : 'insert')), $ip]);
            // The text comes back as it was sent, which is how the app knows that it was saved.
            $saved[] = ['j' => $d['j']] + rowToDoc(['doc_id' => $d['id'], 'coll' => $d['k'], 'kind' => $d['t'], 'record_id' => $d['r'], 'body' => $d['j'], 'sort_key' => $d['n'],
                'deleted' => $d['del'], 'version' => $version, 'changed_at' => $at, 'changed_by' => $user['name'], 'seq' => $seq]);
        }
        run($db, "UPDATE store_meta SET value = ? WHERE name = 'seq'", [$seq]);
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    return ['seq' => $seq, 'docs' => $saved, 'conflicts' => $conflicts, 'refused' => $refused, 'held' => $held];
}

/** Why the rows of one collection cannot all be saved, or null. */
function whyNotAll(PDO $db, Rules $rules, array $docs, Closure $isStale): ?string
{
    foreach ($docs as $d) {
        if ($isStale($d, findRow($db, $d['id']))) {
            return 'Someone else changed these records at the same time. Do it again.';
        }
    }
    foreach ($docs as $d) {
        try {
            $rules->check($d, findRow($db, $d['id']));
        } catch (Refused $e) {
            return $e->getMessage();
        }
    }
    return null;
}

/** The records of a collection, however they are stored. */
function savedRecords(PDO $db, string $coll): array
{
    $out = [];
    foreach (run($db, "SELECT kind, body FROM record_store WHERE coll = ? AND kind IN ('R', 'V') AND deleted = 0 ORDER BY seq", [$coll]) as $r) {
        $v = json_decode($r['body'], true);
        $out = array_merge($out, $r['kind'] === 'R' ? [$v] : (is_array($v) && array_is_list($v) ? array_values(array_filter($v, 'is_array')) : []));
    }
    return $out;
}

function checkDoc(mixed $d): array
{
    if (!is_array($d) || !is_string($d['id'] ?? null) || strlen($d['id']) > 450
        || !preg_match('/^([RVLO])~([A-Za-z0-9_]{1,100})(~[A-Za-z0-9._~-]+)?$/D', $d['id'], $m)
        || ($d['t'] ?? null) !== $m[1] || ($d['k'] ?? null) !== $m[2]
        || !is_string($d['j'] ?? null) || !(is_string($d['r'] ?? null) || ($d['r'] ?? null) === null)
        || !is_numeric($d['n'] ?? 0) || !is_int($d['base'] ?? 0)) {
        throw new ApiError(400, 'A document is not in the eQMS record format.');
    }
    json_decode($d['j']);
    if (json_last_error() !== JSON_ERROR_NONE) {
        throw new ApiError(400, 'Document ' . $d['id'] . ' is not valid JSON.');
    }
    return ['id' => $d['id'], 'k' => $m[2], 't' => $m[1], 'r' => $d['r'] ?? null, 'j' => $d['j'], 'n' => $d['n'] ?? 0, 'del' => !empty($d['del']), 'base' => $d['base'] ?? 0];
}

function hasUsers(PDO $db): bool
{
    return (bool) $db->query("SELECT EXISTS (SELECT 1 FROM record_store WHERE coll = 'rmUsers' AND kind = 'R' AND deleted = 0)")->fetchColumn();
}

// ---- sign-in

function passwordHash(string $login, string $password): string
{
    return hash('sha256', 'eqms|' . strtolower($login) . '|' . $password); // the app's uaHash()
}

function parseDay(mixed $v): ?DateTimeImmutable
{
    if (!is_string($v) || !preg_match('/^(\d{1,2} [A-Z][a-z]{2} \d{4}|\d{4}-\d{2}-\d{2})/', $v, $m)) {
        return null;
    }
    return new DateTimeImmutable($m[1] . ' 00:00');
}

function logSession(PDO $db, string $login, string $event, string $ip, string $note): void
{
    run($db, 'INSERT INTO api_session_log (at, user_login, event, client_ip, note) VALUES (UTC_TIMESTAMP(3), ?, ?, ?, ?)',
        [mb_substr($login, 0, 100), $event, $ip, $note]);
}

function countEvents(PDO $db, string $column, string $value, string $event, int $minutes): int
{
    return (int) run($db, "SELECT COUNT(*) FROM api_session_log WHERE $column = ? AND event = ? AND at > UTC_TIMESTAMP(3) - INTERVAL $minutes MINUTE", [$value, $event])->fetchColumn();
}

/** Checks a password for signing in or for a signature, counts failures, and returns the account. */
function checkPassword(PDO $db, string $login, string $password, string $ip, bool $signing): array
{
    // One attempt at a time per address, so parallel guesses cannot slip past the count.
    run($db, 'SELECT GET_LOCK(?, 10)', ['eqms_login_' . substr(hash('sha256', $ip), 0, 32)])->fetchColumn();
    // A correct password starts the count again.
    $fails = (int) run($db, "SELECT COUNT(*) FROM api_session_log WHERE user_login = ? AND event = 'failed' AND at > UTC_TIMESTAMP(3) - INTERVAL " . LOCK_MINUTES . " MINUTE
        AND log_id > COALESCE((SELECT MAX(log_id) FROM api_session_log WHERE user_login = ? AND event IN ('in', 'signed', 'unlocked')), 0)", [$login, $login])->fetchColumn();
    if ($fails >= MAX_FAILS || countEvents($db, 'client_ip', $ip, 'failed', LOCK_MINUTES) >= MAX_FAILS_IP) {
        logSession($db, $login, 'refused', $ip, 'Locked after repeated failures');
        throw new ApiError(423, 'Locked');
    }
    $u = readJson($db, 'R~rmUsers~' . encodeId($login));
    // An unknown login ID takes as long as a wrong password.
    $stored = (string) ($u['pwH'] ?? '') ?: '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';
    if (!password_verify(passwordHash($login, $password), $stored) || !is_array($u)) {
        logSession($db, $login, 'failed', $ip, ($signing ? 'Signature: ' : '') . (is_array($u) ? 'Wrong password' : 'Unknown login ID'));
        throw new ApiError(401, 'Not correct');
    }
    if (empty($u['active'])) {
        logSession($db, $login, 'refused', $ip, 'Account deactivated');
        throw new ApiError(401, 'Not correct');
    }
    foreach ($signing ? ['V~uaLock', 'V~alLock'] : ['V~uaLock'] as $locks) {
        if (!empty((readJson($db, $locks) ?: [])[$u['name']])) {
            logSession($db, $login, 'refused', $ip, 'Account locked in eQMS');
            throw new ApiError(423, 'Locked');
        }
    }
    $today = new DateTimeImmutable('today');
    $join = parseDay($u['join'] ?? null);
    if ($join && $join > $today) {
        logSession($db, $login, 'refused', $ip, 'Before the joining date');
        throw new ApiError(403, "The account $login starts on {$u['join']}, the joining date. You can sign in from that day.");
    }
    $until = parseDay($u['tmpUntil'] ?? null);
    if (!empty($u['mustChange']) && $until && $until < $today) {
        logSession($db, $login, 'refused', $ip, 'Temporary password expired');
        throw new ApiError(403, "The temporary password of $login expired on {$u['tmpUntil']}. Select Forgot your password, or ask the super administrator for a new one.");
    }
    return $u;
}

/** An electronic signature by the signed-in user, or by a second person at the same screen. Saving the log entry uses it up. */
function sign(PDO $db, array $user, array $body, string $ip): never
{
    $name = is_string($body['name'] ?? null) ? $body['name'] : '';
    $login = $name === $user['name'] ? $user['login'] : '';
    if ($login === '') {
        foreach ($db->query("SELECT record_id, body FROM record_store WHERE coll = 'rmUsers' AND kind = 'R' AND deleted = 0") as $r) {
            $login = (json_decode($r['body'], true)['name'] ?? null) === $name ? $r['record_id'] : $login;
        }
    }
    $u = checkPassword($db, $login, is_string($body['password'] ?? null) ? $body['password'] : '', $ip, true);
    $set = parseDay($u['pwSet'] ?? null);
    // Whoever set a temporary password knows it too.
    if (!empty($u['mustChange']) || ($set && $set->modify('+90 days') < new DateTimeImmutable('today'))) {
        throw new ApiError(403, 'The password must be changed at the sign-in page first.');
    }
    run($db, 'INSERT INTO api_signature (at, signer_login, signer_name, session_login, client_ip, token_hash) VALUES (UTC_TIMESTAMP(3), ?, ?, ?, ?, ?)',
        [$login, $u['name'], $user['login'], $ip, $user['token']]);
    logSession($db, $login, 'signed', $ip, $login === $user['login'] ? 'Password entered to sign' : 'Password entered to sign, in the session of ' . $user['login']);
    reply(200, ['ok' => true]);
}

function passwordUsed(PDO $db, array $user, array $body, string $ip): never
{
    $login = strtolower(is_string($body['login'] ?? null) ? $body['login'] : '');
    if ($login !== $user['login']) {
        throw new ApiError(403, 'Only for your own password.');
    }
    if (countEvents($db, 'user_login', $login, 'compared', LOCK_MINUTES) >= 20) { // not a way to guess the password
        throw new ApiError(429, 'Too many attempts. Try again later.');
    }
    logSession($db, $login, 'compared', $ip, 'New password compared with the earlier ones');
    reply(200, ['used' => wasUsed(readJson($db, 'R~rmUsers~' . encodeId($login)) ?: [], passwordHash($login, is_string($body['password'] ?? null) ? $body['password'] : ''))]);
}

function signIn(PDO $db, array $body, string $ip): never
{
    $login = strtolower(trim(is_string($body['login'] ?? null) ? $body['login'] : ''));
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';
    if ($login === '' || $password === '' || strlen($login) > 100) {
        throw new ApiError(400, 'Enter the login ID and password.');
    }
    $u = checkPassword($db, $login, $password, $ip, false);
    $token = bin2hex(random_bytes(32));
    $db->exec('DELETE FROM api_session WHERE expires_at < UTC_TIMESTAMP(3)');
    run($db, 'INSERT INTO api_session (token_hash, user_login, password_hash, expires_at) VALUES (?, ?, ?, UTC_TIMESTAMP(3) + INTERVAL ' . SESSION_HOURS . ' HOUR)',
        [hash('sha256', $token), $login, $u['pwH']]);
    logSession($db, $login, 'in', $ip, 'Signed in');
    reply(200, ['token' => $token, 'login' => $login, 'name' => $u['name'], 'mail' => false]);
}

function bearer(): string
{
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    return preg_match('/^Bearer ([0-9a-f]{64})$/D', $h, $m) ? hash('sha256', $m[1]) : '';
}

/** The signed-in user, from the account as it is now: deactivating it or resetting its password ends its sessions. */
function currentUser(PDO $db): array
{
    $s = run($db, 'SELECT * FROM api_session WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP(3)', [bearer()])->fetch();
    $u = $s ? readJson($db, 'R~rmUsers~' . encodeId($s['user_login'])) : null;
    $known = is_array($u) ? array_merge([$u['pwH'] ?? ''], $u['pwHist'] ?? []) : [];
    $reset = is_array($u) && !empty($u['mustChange']) && ($u['pwH'] ?? '') !== $s['password_hash'];
    if (!$known || empty($u['active']) || $reset || !in_array($s['password_hash'], $known, true)) {
        throw new ApiError(401, bearer() === '' ? 'Sign in first' : 'Your session has ended. Sign in again.');
    }
    return ['login' => $s['user_login'], 'name' => (string) $u['name'], 'roles' => $u['roles'] ?? [], 'token' => $s['token_hash']];
}

// ---- forgotten password, from the sign-in page

function resetRequest(PDO $db, array $body, string $ip): never
{
    $login = strtolower(trim(is_string($body['login'] ?? null) ? $body['login'] : ''));
    $note = mb_substr(trim(is_string($body['note'] ?? null) ? $body['note'] : ''), 0, 200);
    if (!preg_match('/^[a-z][a-z0-9._-]{2,19}$/D', $login)) {
        throw new ApiError(400, 'Enter your login ID.');
    }
    if (countEvents($db, 'client_ip', $ip, 'reset', 60) >= 10) {
        throw new ApiError(429, 'Too many requests from this computer. Try again in an hour or contact the super administrator.');
    }
    if (countEvents($db, 'user_login', $login, 'reset', 1440) >= 3) {
        throw new ApiError(429, 'Three requests were already sent today for this login ID. The super administrator has them.');
    }
    logSession($db, $login, 'reset', $ip, 'Password reset requested');
    $next = findRow($db, 'V~uaReqNext');
    $n = max(1, (int) ($next && !$next['deleted'] ? json_decode($next['body']) : 1));
    do {
        $id = sprintf('PRR-%s-%03d', date('y'), $n++);
    } while (findRow($db, 'R~uaReq~' . $id));
    $u = readJson($db, 'R~rmUsers~' . encodeId($login));
    $name = is_array($u) ? (string) $u['name'] : '';
    $when = date('d M Y H:i');
    $entry = encode(['when' => $when, 'login' => $login, 'name' => $name,
        'event' => "Password reset requested on the sign-in page ($id)" . ($name ? '' : ', login ID not found'), 'ok' => $name !== '']);
    $order = findRow($db, 'O~uaReq');
    $ids = $order && !$order['deleted'] ? (json_decode($order['body'], true) ?: []) : [];
    $result = save($db, [
        doc('R', 'uaReq', $id, encode(['id' => $id, 'login' => $login, 'note' => $note, 'when' => $when, 'status' => 'Open'])),
        doc('V', 'uaReqNext', null, (string) $n, $next ? (int) $next['version'] : 0),
        doc('L', 'uaLog', substr(hash('sha256', $entry . $id), 0, 16), $entry, 0, floor(microtime(true) * 1000) * 1000),
        doc('O', 'uaReq', null, encode(array_merge($ids, [$id])), $order ? (int) $order['version'] : 0),
    ], ['login' => '(sign-in page)', 'name' => 'Sign-in page'], $ip);
    if ($result['conflicts'] && $result['conflicts'][0]['id'] === "R~uaReq~$id") {
        throw new ApiError(409, 'Another request was saved at the same moment. Send it again.');
    }
    reply(200, ['ok' => true, 'id' => $id]); // the same answer whether or not the login ID exists
}

// ---- requests

function requestBody(): array
{
    if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > MAX_BODY) {
        throw new ApiError(413, 'The request is too large.');
    }
    $body = json_decode((string) file_get_contents('php://input', false, null, 0, MAX_BODY + 1), true);
    if (!is_array($body)) {
        throw new ApiError(400, 'The request is not valid JSON.');
    }
    return $body;
}

function sendDocs(PDO $db, int $since): never
{
    header('Content-Type: application/json');
    // Row by row, so the size of the database does not matter to PHP's memory limit.
    $db->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
    $q = run($db, 'SELECT * FROM record_store WHERE seq > ? ORDER BY seq', [$since]);
    $first = $q->fetch(); // a failure up to here still becomes an error answer
    $seq = max($since, 0);
    echo '{"docs":[';
    for ($r = $first, $sep = ''; $r; $r = $q->fetch(), $sep = ',') {
        echo $sep, encode(rowToDoc($r));
        $seq = (int) $r['seq'];
    }
    echo '],"seq":', $seq, '}';
    exit;
}

function main(): never
{
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    $path = (string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
    $route = ($_SERVER['REQUEST_METHOD'] ?? 'GET') . ' ' . (preg_replace('~^/api(\.php)?~', '', rtrim($path, '/')) ?: '/');
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    try {
        if (preg_match('~^POST /(mail|agent/\w+|erp/[\w-]+)$~', $route)) {
            throw new ApiError(503, 'This is not set up on this server.');
        }
        $db = connect();
        install($db);
        resetSuperadmin($db);
        switch ($route) {
            case 'GET /health':
                reply(200, ['ok' => true, 'store' => 'mysql', 'time' => gmdate('c')]);
            case 'POST /session':
                signIn($db, requestBody(), $ip);
            case 'DELETE /session':
                $user = currentUser($db);
                run($db, 'DELETE FROM api_session WHERE token_hash = ?', [bearer()]);
                logSession($db, $user['login'], 'out', $ip, 'Signed out');
                reply(200, ['ok' => true]);
            case 'POST /reset-request':
                resetRequest($db, requestBody(), $ip);
            case 'POST /sign':
                sign($db, currentUser($db), requestBody(), $ip);
            case 'POST /password-used':
                passwordUsed($db, currentUser($db), requestBody(), $ip);
            case 'GET /docs':
                currentUser($db);
                sendDocs($db, (int) ($_GET['since'] ?? 0));
            case 'PUT /docs':
                $user = currentUser($db);
                $body = requestBody();
                $docs = $body['docs'] ?? null;
                if (!is_array($docs) || !$docs || count($docs) > 20000) {
                    throw new ApiError(400, 'Send between 1 and 20000 documents.');
                }
                reply(200, save($db, array_map('checkDoc', $docs), $user, $ip, !empty($body['together'])));
        }
        throw new ApiError(404, 'Not found');
    } catch (ApiError $e) {
        reply($e->status, ['error' => $e->getMessage()]);
    } catch (Throwable $e) {
        error_log('eQMS API: ' . $e);
        if (headers_sent()) {
            exit;
        }
        reply(500, ['error' => 'The server could not complete the request.']);
    }
}

main();
