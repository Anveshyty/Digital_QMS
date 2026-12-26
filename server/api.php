<?php
// REST API that the eQMS app calls when window.EQMS_API is set, on MySQL or MariaDB.
// Same requests and answers as the Node.js server in eqms-server.zip: one row per record, a version check on every
// write, every earlier version kept, and append-only logs.
//   POST   /api/session        sign in           DELETE /api/session   sign out
//   GET    /api/docs?since=N   rows changed      PUT    /api/docs      save rows
//   POST   /api/reset-request  forgotten password, no session needed
//   GET    /api/health
declare(strict_types=1);

const SESSION_HOURS = 8;
const MAX_FAILS = 5;          // per login ID, then locked for LOCK_MINUTES
const MAX_FAILS_IP = 30;      // per address in the same time
const LOCK_MINUTES = 15;
const MAX_BODY = 26214400;
const SCHEMA_VERSION = 1;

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
    $db->exec("INSERT IGNORE INTO store_meta (name, value) VALUES ('seq', 0)");

    if (!hasUsers($db)) {
        createSuperadmin($db);
    }
    $db->exec("REPLACE INTO store_meta (name, value) VALUES ('schema', " . SCHEMA_VERSION . ')');
    $db->query("SELECT RELEASE_LOCK('eqms_install')")->fetchColumn();
}

// The app's own starting password is published in its JavaScript, so the first account gets a random one instead.
// It is written next to the settings, where only the owner of the hosting account can read it.
function createSuperadmin(PDO $db): void
{
    $password = 'Tmp' . chr(random_int(65, 90)) . bin2hex(random_bytes(6)) . '#' . random_int(10, 99);
    $file = dirname(configFile()) . '/eqms-first-password.txt';
    $text = "eQMS first sign-in\n\nLogin ID: superadmin\nTemporary password: $password\n\n"
        . "You set your own password at the first sign-in. Then delete this file.\n";
    if (file_put_contents($file, $text) === false) {
        throw new ApiError(503, 'The first password could not be written to the private folder.');
    }
    chmod($file, 0600);
    $day = date('d M Y');
    $user = [
        'name' => 'Super administrator', 'dept' => 'IT', 'roles' => ['superadmin'], 'active' => true, 'login' => 'superadmin',
        'pwH' => passwordHash('superadmin', $password), 'pwHist' => [], 'pwSet' => $day, 'mustChange' => true, 'lastLogin' => '',
        'created' => $day, 'createdBy' => 'System installation', 'kind' => 'System account',
        'hist' => [['when' => $day, 'who' => 'System', 'text' => 'Installed. The only account. The temporary password must be changed at the first sign-in.']],
    ];
    save($db, [
        doc('R', 'rmUsers', 'superadmin', encode($user)),
        doc('O', 'rmUsers', null, '["superadmin"]'),
    ], ['login' => '(system)', 'name' => 'System'], null);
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
    return ['id' => $r['doc_id'], 'k' => $r['coll'], 't' => $r['kind'], 'r' => $r['record_id'], 'j' => $r['body'],
        'n' => (float) $r['sort_key'], 'del' => (bool) $r['deleted'], 'v' => (int) $r['version'],
        'at' => (int) round((float) (new DateTimeImmutable($r['changed_at'], new DateTimeZone('UTC')))->format('U.u') * 1000),
        'by' => $r['changed_by'], 'seq' => (int) $r['seq']];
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
function save(PDO $db, array $docs, array $user, ?string $ip): array
{
    $saved = [];
    $conflicts = [];
    $db->beginTransaction();
    try {
        // Locking the counter makes writers take turns, so sequence numbers become visible in order.
        $seq = (int) $db->query("SELECT value FROM store_meta WHERE name = 'seq' FOR UPDATE")->fetchColumn();
        $at = gmdate('Y-m-d H:i:s.') . sprintf('%03d', (int) (microtime(true) * 1000) % 1000);
        foreach ($docs as $d) {
            $cur = findRow($db, $d['id']);
            $stale = $cur && ((int) $cur['version'] !== (int) $d['base'] || ($cur['kind'] === 'L' && ($cur['body'] !== $d['j'] || $d['del'])));
            if ($stale) {
                $conflicts[] = rowToDoc($cur);
                continue;
            }
            if (!mayWrite($db, $user, $d, $cur)) {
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
                    [$d['r'], $version, (int) $d['del'], $d['j'], $d['n'], $at, $user['name'], $seq, $d['id']]);
            } else {
                run($db, 'INSERT INTO record_store (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [$d['id'], $d['k'], $d['t'], $d['r'], $version, (int) $d['del'], $d['j'], $d['n'], $at, $user['name'], $seq]);
            }
            run($db, 'INSERT INTO api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [$at, $user['login'], $user['name'], $d['id'], $version, $d['del'] ? 'mark deleted' : ($cur ? 'update' : 'insert'), $ip]);
            $saved[] = rowToDoc(['doc_id' => $d['id'], 'coll' => $d['k'], 'kind' => $d['t'], 'record_id' => $d['r'], 'body' => $d['j'], 'sort_key' => $d['n'],
                'deleted' => $d['del'], 'version' => $version, 'changed_at' => $at, 'changed_by' => $user['name'], 'seq' => $seq]);
        }
        run($db, "UPDATE store_meta SET value = ? WHERE name = 'seq'", [$seq]);
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    return ['seq' => $seq, 'docs' => $saved, 'conflicts' => $conflicts];
}

/** The app checks permissions in the browser. The server repeats the checks that decide who can sign in, and as what. */
function mayWrite(PDO $db, array $user, array $d, ?array $cur): bool
{
    if ($user['login'][0] === '(') { // this server itself
        return true;
    }
    if (!in_array($d['k'], ['rmRoles', 'rmUsers', 'uaRetired', 'uaLock', 'alLock'], true)) {
        return true;
    }
    $isSuper = hasPermission($db, $user['roles'], 'superadmin');
    $isAdmin = $isSuper || hasPermission($db, $user['roles'], 'admin');
    if ($d['k'] === 'uaRetired') {
        return $isSuper;
    }
    if ($d['k'] === 'rmRoles') {
        // An administrator edits roles, but not the super administrator's, and cannot give its permission away.
        return $isSuper || ($isAdmin && $d['r'] !== 'superadmin' && empty((json_decode($d['j'], true) ?: [])['perms']['superadmin'])
            && !($d['t'] === 'R' && in_array($d['r'], $user['roles'], true)));
    }
    if (in_array($d['k'], ['uaLock', 'alLock'], true) && !$isSuper) {
        // Anyone's failed signature can lock an account; only the super administrator unlocks one.
        $before = $cur && !$cur['deleted'] ? (json_decode($cur['body'], true) ?: []) : [];
        return !$d['del'] && !array_diff_key($before, json_decode($d['j'], true) ?: []);
    }
    if ($d['k'] !== 'rmUsers') {
        return true;
    }
    if ($d['t'] !== 'R') {
        return $isAdmin && $d['t'] === 'O';
    }
    $new = json_decode($d['j'], true);
    if (!is_array($new) || strtolower((string) ($new['login'] ?? '')) !== $d['r'] || $d['id'] !== 'R~rmUsers~' . encodeId((string) $d['r'])) {
        return false;
    }
    foreach (['Super@2026', 'Sign@2026'] as $published) {
        if (($new['pwH'] ?? '') === passwordHash($new['login'], $published)) {
            return false;
        }
    }
    if ($isSuper) {
        return true;
    }
    $old = $cur ? json_decode($cur['body'], true) : [];
    if ($d['r'] !== $user['login']) {
        // An administrator creates accounts and changes their roles, but does not touch a super administrator or anyone's password.
        return $isAdmin && !$d['del']
            && !hasPermission($db, array_merge($old['roles'] ?? [], $new['roles'] ?? []), 'superadmin')
            && (!$cur || ($old['pwH'] ?? '') === ($new['pwH'] ?? ''));
    }
    if (!$cur || $d['del']) {
        return false;
    }
    foreach (['name', 'login', 'roles', 'active', 'dept', 'emp', 'join', 'kind'] as $field) {
        if (($new[$field] ?? null) !== ($old[$field] ?? null)) {
            return false;
        }
    }
    return true;
}

function hasPermission(PDO $db, array $roles, string $permission): bool
{
    foreach ($roles as $id) {
        if ($id === 'superadmin' || (is_string($id) && !empty((readJson($db, 'R~rmRoles~' . encodeId($id)) ?: [])['perms'][$permission]))) {
            return true;
        }
    }
    return false;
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

function signIn(PDO $db, array $body, string $ip): never
{
    $login = strtolower(trim(is_string($body['login'] ?? null) ? $body['login'] : ''));
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';
    if ($login === '' || $password === '' || strlen($login) > 100) {
        throw new ApiError(400, 'Enter the login ID and password.');
    }
    // One attempt at a time per address, so parallel guesses cannot slip past the count.
    $lock = 'eqms_login_' . substr(hash('sha256', $ip), 0, 32);
    run($db, 'SELECT GET_LOCK(?, 10)', [$lock])->fetchColumn();
    // A correct password starts the count again.
    $fails = (int) run($db, "SELECT COUNT(*) FROM api_session_log WHERE user_login = ? AND event = 'failed' AND at > UTC_TIMESTAMP(3) - INTERVAL " . LOCK_MINUTES . " MINUTE
        AND log_id > COALESCE((SELECT MAX(log_id) FROM api_session_log WHERE user_login = ? AND event = 'in'), 0)", [$login, $login])->fetchColumn();
    if ($fails >= MAX_FAILS || countEvents($db, 'client_ip', $ip, 'failed', LOCK_MINUTES) >= MAX_FAILS_IP) {
        logSession($db, $login, 'refused', $ip, 'Locked after repeated failures');
        throw new ApiError(423, 'Locked');
    }
    $u = readJson($db, 'R~rmUsers~' . encodeId($login));
    if (!is_array($u) || !hash_equals((string) ($u['pwH'] ?? ''), passwordHash($login, $password))) {
        logSession($db, $login, 'failed', $ip, is_array($u) ? 'Wrong password' : 'Unknown login ID');
        throw new ApiError(401, 'Not correct');
    }
    if (empty($u['active'])) {
        logSession($db, $login, 'refused', $ip, 'Account deactivated');
        throw new ApiError(401, 'Not correct');
    }
    if (!empty((readJson($db, 'V~uaLock') ?: [])[$u['name']])) {
        logSession($db, $login, 'refused', $ip, 'Account locked in eQMS');
        throw new ApiError(423, 'Locked');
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
    return ['login' => $s['user_login'], 'name' => (string) $u['name'], 'roles' => $u['roles'] ?? []];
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
            case 'GET /docs':
                currentUser($db);
                sendDocs($db, (int) ($_GET['since'] ?? 0));
            case 'PUT /docs':
                $user = currentUser($db);
                $docs = requestBody()['docs'] ?? null;
                if (!is_array($docs) || !$docs || count($docs) > 20000) {
                    throw new ApiError(400, 'Send between 1 and 20000 documents.');
                }
                reply(200, save($db, array_map('checkDoc', $docs), $user, $ip));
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
