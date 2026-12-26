<?php
// What a signed-in user may save. The app applies its own, more detailed rules in the browser; these are the ones that
// hold even if someone changes the app or calls the API directly.
declare(strict_types=1);

final class Refused extends Exception
{
}

final class Rules
{
    /** Personal lists, counters of failed passwords and tool history: any signed-in user. */
    private const OPEN = ['uiPref', 'vlFav', 'vlRecent', 'pvLog', 'alFail', 'uaFail', 'sbLog', 'sbExp',
        'agRuns', 'agSess', 'agMem', 'agRem', 'agProp', '_audit', 'alSigLog', 'uaLog'];
    /** Settings, with the permissions of which one is needed. */
    private const SETTINGS = [
        'lcTypes' => ['config', 'approveQa'], 'msMasters' => ['master', 'config', 'numbering'], 'msCustom' => ['master', 'config'],
        'nmScheme' => ['numbering', 'config', 'master'], 'nmPrefix' => ['numbering', 'config', 'master'], 'erCfg' => ['numbering', 'config', 'master'],
        'dmsNum' => ['numbering', 'config', 'master'], 'mdNum' => ['numbering', 'config', 'master'], 'bpNum' => ['numbering', 'config', 'master'],
        'nmCfgLog' => ['numbering', 'config', 'master'],
    ];
    /** A name in one of these fields says that this person did or approved something. */
    private const STAMP = '/^(who|by|qa|rev|ap|dh|(init|qa|sm)Approver|[a-z][A-Za-z0-9]*By)$/D';
    /** Stamps that only one permission may give, by the field or the object it is in. */
    private const NEEDS = ['qa' => 'approveQa', 'qaBy' => 'approveQa', 'qaApprover' => 'approveQa', 'smBy' => 'smReview',
        'smApprover' => 'smReview', 'dh' => 'approveDept'];
    /** Records whose author and reviewer cannot give the QA approval, and those whose author cannot review them either. */
    private const SEPARATE_QA = ['lbRec', 'bpMbr', 'csW', 'cbProt', 'cbLib', 'mfProt', 'mdBom', 'mdTypes', 'vtTpls', 'fdFmts', 'schPlans', 'schRep', 'epRecs', 'jds'];
    private const SEPARATE_REVIEW = ['lbRec', 'bpMbr', 'cbProt', 'mfProt', 'mdBom'];
    /** Stamps and results that need an electronic signature. */
    private const SIGNED_STAMP = '/^(qa|qaBy|smBy|ap|apBy|rv|rev|dh|ver|rel|decBy|closedBy|(init|qa|sm)Approver)$/D';
    private const SIGNED_STATUS = '/\b(approved|effective|closed|released|qualified|disqualified|accepted|rejected|obsolete)\b/i';

    private array $users = []; // name => account
    private array $perms = []; // role => permissions
    private bool $superadmin;
    /** The last document came from a restored backup or a starter pack: other people's names in it were not checked. */
    public bool $restored = false;

    public function __construct(private PDO $db, private array $user)
    {
        foreach ($db->query("SELECT coll, body FROM record_store WHERE coll IN ('rmUsers', 'rmRoles') AND kind = 'R' AND deleted = 0") as $r) {
            $v = json_decode($r['body'], true);
            if ($r['coll'] === 'rmUsers') {
                $this->users[(string) ($v['name'] ?? '')] = $v;
            } else {
                $this->perms[(string) ($v['id'] ?? '')] = array_filter($v['perms'] ?? []);
            }
        }
        $this->superadmin = $this->has($user['roles'], 'superadmin');
    }

    public function has(array $roles, string $permission): bool
    {
        foreach ($roles as $role) {
            if (is_string($role) && ($role === 'superadmin' && $permission === 'superadmin' || !empty($this->perms[$role][$permission]))) {
                return true;
            }
        }
        return false;
    }

    /** @throws Refused */
    public function check(array $d, ?array $cur): void
    {
        $k = $d['k'];
        $this->restored = false;
        if ($d['t'] === 'O' && $k !== 'rmUsers' && $k !== 'rmRoles') {
            return; // display order only
        }
        if (in_array($k, ['rmUsers', 'rmRoles', 'uaRetired', 'uaLock', 'alLock'], true)) {
            $this->account($d, $cur);
            return;
        }
        if ($k === 'alSigLog' || $k === '_audit') {
            $this->log($d, $cur);
            return;
        }
        if (in_array($k, self::OPEN, true) || preg_match('/Next[A-Z]?$/D', $k)) {
            return;
        }
        $roles = $this->user['roles'];
        if (isset(self::SETTINGS[$k])) {
            $this->need(array_filter(self::SETTINGS[$k], fn($p) => $this->has($roles, $p)) || $this->has($roles, 'superadmin'),
                'Your role cannot change this setting.');
        } else {
            $this->need($this->canWork($roles), 'Your role can read records but not change them.');
        }
        if ($k === 'fsBin') {
            return; // file content
        }
        if ($d['del']) {
            $this->need($cur === null || (bool) $cur['deleted'] || $this->signedRecently(null), 'Removing a record needs an electronic signature.');
            return;
        }
        $this->record($k, $cur && !$cur['deleted'] ? json_decode($cur['body'], true) : null, json_decode($d['j'], true));
    }

    private function need(bool $ok, string $why): void
    {
        if (!$ok) {
            throw new Refused($why);
        }
    }

    private function canWork(array $roles): bool
    {
        foreach ($roles as $role) {
            if ($role === 'superadmin' || (is_string($role) && array_diff(array_keys($this->perms[$role] ?? []), ['view', 'export']))) {
                return true;
            }
        }
        return false;
    }

    /** Restoring a backup brings back what other people signed. Only a super administrator may, after signing for it; the write log says so. */
    private function restores(): bool
    {
        return $this->restored = $this->superadmin && $this->signedRecently($this->user['name']);
    }

    private function record(string $coll, mixed $old, mixed $new): void
    {
        [$had, $has] = [[], []];
        $this->collect($old, '', '', $had);
        $this->collect($new, '', '', $has);
        uasort($has, fn($a, $b) => ($a['name'] === null) <=> ($b['name'] === null)); // names first, for the clearest reason
        foreach ($has as $id => $s) {
            if ($s['n'] <= ($had[$id]['n'] ?? 0)) {
                continue;
            }
            if ($s['name'] === null) {
                $this->need($this->signedRecently(null), 'This step needs an electronic signature.');
                continue;
            }
            $byOther = $s['name'] !== $this->user['name'] && !$this->signedRecently($s['name']);
            $noPermission = $s['perm'] !== null && !$this->has($this->users[$s['name']]['roles'] ?? [], $s['perm']);
            if ($byOther && $this->restores()) {
                continue;
            }
            $this->need(!$byOther,
                "This would record an action by {$s['name']}, who has not signed it.");
            $this->need(!$noPermission,
                $s['name'] . ' does not have the permission for this approval.');
            $this->need(!$s['sign'] || $this->signedRecently($s['name']), 'This step needs an electronic signature.');
        }
        if (!$this->restored && is_array($new) && ($new['status'] ?? '') !== 'Rejected') {
            $this->separate($coll, is_array($old) ? $old : [], $new);
        }
    }

    private function separate(string $coll, array $old, array $new): void
    {
        $name = fn(array $r, string $key) => is_array($r[$key] ?? null) ? ($r[$key]['by'] ?? '') : ($r[$key] ?? '');
        $changed = fn(string $key) => $name($new, $key) !== '' && $name($new, $key) !== $name($old, $key);
        $author = $name($new, $coll === 'jds' ? 'prep' : 'by');
        if (in_array($coll, self::SEPARATE_QA, true) && $changed('qa')) {
            $this->need(!in_array($name($new, 'qa'), [$author, $name($new, 'rev'), $name($new, 'rv'), $name($new, 'dh')], true),
                'The author and the reviewer cannot give the QA approval.');
        }
        if (in_array($coll, self::SEPARATE_REVIEW, true) && $changed('rev')) {
            $this->need($name($new, 'rev') !== $author, 'The author cannot review the record.');
        }
    }

    /** Lists who did what, and the states, in a record. What is new is found by comparing counts, so moving entries is not a change. */
    private function collect(mixed $v, string $key, string $parent, array &$out): void
    {
        if (is_array($v)) {
            $list = array_is_list($v);
            foreach ($v as $k => $x) {
                $list ? $this->collect($x, $key, $parent, $out) : $this->collect($x, (string) $k, $key, $out);
            }
            return;
        }
        $isStatus = ($key === 'status' && is_string($v) && preg_match(self::SIGNED_STATUS, $v)) || ($key === 'obsolete' && $v === true);
        $isStamp = is_string($v) && isset($this->users[$v]) && preg_match(self::STAMP, $key);
        if (!$isStatus && !$isStamp) {
            return;
        }
        $id = "$parent.$key=" . (is_string($v) ? $v : '1');
        $out[$id] ??= ['n' => 0, 'name' => $isStamp ? $v : null, 'perm' => self::NEEDS[$key] ?? self::NEEDS[$parent] ?? null,
            'sign' => $isStatus || preg_match(self::SIGNED_STAMP, $key) || preg_match(self::SIGNED_STAMP, $parent)];
        $out[$id]['n']++;
    }

    /**
     * Whether the person, or with null anyone, entered their password to sign in this session in the last two minutes, or
     * the log entry of the signature was saved just now. The app saves within a second; the rest is for a slow connection.
     */
    private function signedRecently(?string $name): bool
    {
        return (bool) run($this->db, 'SELECT EXISTS (SELECT 1 FROM api_signature WHERE token_hash = ? AND signer_name = COALESCE(?, signer_name)
            AND GREATEST(at, COALESCE(used_at, at)) > UTC_TIMESTAMP(3) - INTERVAL 2 MINUTE)', [$this->user['token'], $name])->fetchColumn();
    }

    private function log(array $d, ?array $cur): void
    {
        $e = json_decode($d['j'], true);
        $who = is_array($e) ? (string) ($e['who'] ?? '') : '';
        $this->need($d['t'] === 'L' && !$d['del'] && is_array($e), 'Log entries are only added.');
        if ($d['k'] === '_audit' || ($e['kind'] ?? '') !== 'Signed') {
            $this->need($d['k'] !== '_audit' || $who === $this->user['name'] || !isset($this->users[$who]) || $this->restores(), 'An audit entry names the person who is signed in.');
            return;
        }
        // One password check gives one signature.
        $q = run($this->db, 'UPDATE api_signature SET used_at = UTC_TIMESTAMP(3), doc_id = ? WHERE token_hash = ? AND signer_name = ? AND used_at IS NULL AND at > UTC_TIMESTAMP(3) - INTERVAL 10 MINUTE ORDER BY signature_id DESC LIMIT 1',
            [$d['id'], $this->user['token'], $who]);
        $this->need($q->rowCount() === 1 || $this->restores(), 'The server has no password check for this signature.');
    }

    // ---- who can sign in, and as what

    private function account(array $d, ?array $cur): void
    {
        $no = 'Your role cannot change this account or role.';
        $new = json_decode($d['j'], true) ?: [];
        $old = $cur && !$cur['deleted'] ? (json_decode($cur['body'], true) ?: []) : [];
        $isSuper = $this->has($this->user['roles'], 'superadmin');
        $isAdmin = $isSuper || $this->has($this->user['roles'], 'admin');
        switch ($d['k']) {
            case 'uaRetired':
                $this->need($isSuper, $no);
                return;
            case 'uaLock':
            case 'alLock':
                // Anyone's failed signature can lock an account; an administrator unlocks one.
                $this->need($isSuper || ($d['k'] === 'alLock' && $isAdmin) || (!$d['del'] && !array_diff_key($old, $new)), 'Your role cannot unlock an account.');
                return;
            case 'rmRoles':
                // An administrator edits roles, but not their own or the super administrator's, and cannot give its permission away.
                $this->need($isSuper || ($isAdmin && $d['r'] !== 'superadmin' && empty($new['perms']['superadmin'])
                    && !($d['t'] === 'R' && in_array($d['r'], $this->user['roles'], true))), $no);
                return;
        }
        if ($d['t'] !== 'R') {
            $this->need($isAdmin && $d['t'] === 'O', $no);
            return;
        }
        $this->need(strtolower((string) ($new['login'] ?? '')) === $d['r'] && $d['id'] === 'R~rmUsers~' . encodeId((string) $d['r']), 'The account does not match its login ID.');
        $twin = $this->users[$new['name'] ?? ''] ?? null;
        $this->need(!$twin || strtolower((string) $twin['login']) === $d['r'], 'Another account has this name. Signatures are recorded by name.');
        $samePassword = keepsPassword($old, $new);
        if ($d['r'] === $this->user['login'] && $samePassword && !$d['del']) {
            foreach (['mustChange', 'pwSet', 'tmpUntil'] as $field) {
                $this->need(($new[$field] ?? null) === ($old[$field] ?? null), 'Set a new password first.');
            }
        }
        if ($isSuper) {
            return;
        }
        if ($d['r'] !== $this->user['login']) {
            // An administrator creates accounts and changes their roles, but does not touch a super administrator or anyone's password.
            $this->need($isAdmin && !$d['del'] && !$this->has(array_merge($old['roles'] ?? [], $new['roles'] ?? []), 'superadmin')
                && (!$old || $samePassword), $no);
            return;
        }
        $this->need($old && !$d['del'], $no);
        foreach (['name', 'login', 'roles', 'active', 'dept', 'emp', 'join', 'kind'] as $field) {
            $this->need(($new[$field] ?? null) === ($old[$field] ?? null), 'Nobody can change their own access.');
        }
    }
}
