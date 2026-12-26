<?php
// Which equipment may be used, and how the equipment register may change. The same rules as the app applies in the browser.
declare(strict_types=1);

final class Equipment
{
    /** Activities in a usage log for which the equipment must be fit for use. */
    private const LOGGED_USE = ['Production (batch)', 'Line clearance', 'Cleaning', 'Qualification'];
    private const REGISTER = ['eqList', 'eqStd', 'bpEqSt'];
    private const REGISTRAR = ['master', 'superadmin'];

    /** The register and the cleaning status as they were before this save, for work done just before they changed. */
    private array $before = [];

    /**
     * @param Closure(string, string): bool $can     whether this person has this permission
     * @param Closure(string): bool         $signed  whether this person is signed in here, or has just signed
     * @param Closure(string): bool         $signs   whether this person has just signed
     * @param string                        $user    who is signed in
     */
    public function __construct(private PDO $db, private Closure $can, private Closure $signed, private Closure $signs, private string $user)
    {
    }

    /** To be called before anything of a save is stored. */
    public function begin(array $docs): void
    {
        foreach (array_intersect(self::REGISTER, array_column($docs, 'k')) as $coll) {
            $this->before[$coll] = $this->rows($coll);
        }
    }

    /** Why this record cannot be saved because of the state of equipment, or null. */
    public function check(string $coll, ?array $old, array $new): ?string
    {
        return match ($coll) {
            'eqList' => $this->register($old, $new),
            'eqStd' => $this->standard($old, $new),
            'bpEqSt' => $this->cleaning($old, $new),
            'bpBatch' => $this->batch($old, $new),
            'lbBook' => $this->logbook($old, $new),
            'lfRecs' => $this->form($old, $new),
            'fdLogs' => $this->designedLog($old, $new),
            'epRecs' => $old === null ? $this->registered($this->text($new['eq'] ?? '')) : null,
            'ooRec' => $old === null ? $this->instrument($this->text($new['instr'] ?? ''), 'A result from it cannot be reported as an OOS. Report a laboratory investigation instead.') : null,
            'liRec' => !empty($old['hold']) && ($new['hold'] ?? '') !== $old['hold'] ? $this->release($old, $new) : null,
            'icReqs' => $old === null && ($new['kind'] ?? '') === 'Logbook' ? $this->issue($this->text($new['eq'] ?? '')) : null,
            default => null,
        };
    }

    // ---- may it be used

    /** Why this piece of equipment cannot be used, or null. */
    private function state(array $e): ?string
    {
        $id = $this->text($e['id'] ?? '') . ' ' . $this->text($e['name'] ?? '');
        if (($e['status'] ?? '') === 'Out of service') {
            return "$id is out of service. Its use is blocked until QA approves the return to service.";
        }
        // The app goes by the date on the person's computer. This is the earliest date it can be anywhere.
        $today = gmdate('Y-m-d', time() - 12 * 3600);
        foreach (['cal' => 'calibration', 'pm' => 'preventive maintenance'] as $key => $work) {
            $last = parseDay($e[$key . 'Last'] ?? null);
            $months = (int) ($e[$key . 'Freq'] ?? 0);
            if ($last && $months && ($due = $last->modify("+$months months"))->format('Y-m-d') < $today) {
                return "$id: $work was due on " . $due->format('d M Y') . '. Its use is blocked until that is done.';
            }
        }
        return null;
    }

    /** Why the equipment with this ID cannot be used, or null. Equipment that is not in the register is not checked. */
    private function use(string $id): ?string
    {
        [$now, $before] = $this->versions('eqList', $id);
        return !$now || ($before && !$this->state($before)) ? null : $this->state($now);
    }

    private function registered(string $id): ?string
    {
        return $this->find($this->rows('eqList'), 'id', $id) ? $this->use($id) : ($id ?: 'The equipment') . ' is not in the equipment register.';
    }

    /** The same for the equipment that has this usage logbook, with holds from the laboratory and its qualification. */
    private function instrument(string $book, string $so, bool $onHold = false): ?string
    {
        $b = $this->find($this->rows('lbBook'), 'id', $book);
        $why = $b ? $this->book($b, $onHold) : null;
        return $why === null ? null : "$why $so";
    }

    private function book(array $b, bool $onHold): ?string
    {
        $id = $this->text($b['id'] ?? '');
        $e = $this->find($this->rows('eqList'), 'lb', $id);
        if ($e && ($why = $this->use($this->text($e['id'] ?? '')))) {
            return $why;
        }
        if (!$onHold && !empty($b['labHold'])) {
            return "$id is out of use under " . $this->text($b['labHold']) . ' (Laboratory investigations).';
        }
        $projects = array_values(array_filter($this->rows('vpProj'), fn($p) => ($p['lb'] ?? null) === $id));
        if (!$projects) {
            return null;
        }
        foreach ($projects as $p) {
            if (empty($p['retired'])) {
                $done = fn(mixed $x) => ($x['status'] ?? '') === 'Approved';
                $ready = $done($p['docs']['urs'] ?? null) && $done($p['docs']['ra'] ?? null) && $done($p['docs']['rpt'] ?? null)
                    && !array_filter($p['prots'] ?? [], fn($x) => !$done($x['post'] ?? null));
                return $ready ? null : "The equipment of $id is not qualified: " . $this->text($p['id'] ?? '') . ' is not released. Its use is blocked until the summary report is approved.';
            }
        }
        return "The equipment of $id was retired under " . $this->text($projects[0]['id'] ?? '') . '. It cannot be used.';
    }

    /** Fit for use, and clean: the clean hold time and the number of batches since the full cleaning. */
    private function ready(string $id, string $batch): ?string
    {
        if ($why = $this->use($id)) {
            return $why;
        }
        $why = null;
        foreach (array_filter($this->versions('bpEqSt', $id)) as $st) {
            $last = (float) ($st['last'] ?? 0);
            $others = array_filter($st['used'] ?? [], fn($x) => $x !== $batch);
            $why = match (true) {
                !$last => "$id has no cleaning record. Record the cleaning first.",
                microtime(true) * 1000 - $last > ((float) $st['hold'] + 0.25) * 3600000 => "The clean hold time of $id, {$st['hold']} hours, is over. Clean it again before use.", // a quarter of an hour for a slow connection
                count($others) >= (int) $st['camp'] && !in_array($batch, $st['used'], true) => "$id has reached its campaign limit of {$st['camp']} batches. Do a full cleaning first.",
                default => null,
            };
            if ($why === null) {
                return null;
            }
        }
        return $why;
    }

    // ---- records that use it

    private function batch(?array $old, array $new): ?string
    {
        $had = array_column($old['steps'] ?? [], null, 'no');
        foreach ($new['steps'] ?? [] as $step) {
            $no = $step['no'] ?? null;
            $was = is_scalar($no) ? $had[$no]['done'] ?? null : null;
            $done = $step['done'] ?? null;
            if (!is_array($done) || !empty($done['na'])) {
                continue;
            }
            if (($step['t'] ?? '') === 'equip' && ($done['v'] ?? '') !== ($was['v'] ?? null)) {
                $id = $this->text($done['v'] ?? '');
                $why = $this->ready($id, $this->text($new['id'] ?? ''));
                $st = $this->find($this->rows('bpEqSt'), 'id', $id);
                if (!$why && $st && !in_array($new['id'] ?? '', $st['used'] ?? [], true) && isset($st['last'])
                    && $st == $this->find($this->before['bpEqSt'] ?? [$st], 'id', $id)) {
                    $why = "The use of $id for this batch was not counted. Record the step again.";
                }
                if ($why) {
                    return $why;
                }
            }
            if (!empty($done['bal']) && $done['bal'] !== ($was['bal'] ?? null) && ($why = $this->use($this->text($done['bal'])))) {
                return $why;
            }
        }
        return null;
    }

    private function logbook(?array $old, array $new): ?string
    {
        $hold = $this->text($old['labHold'] ?? '');
        if ($hold !== '' && $hold !== ($new['labHold'] ?? '')) {
            $li = $this->find($this->rows('liRec'), 'id', $hold);
            if ($li && ($li['status'] ?? '') !== 'Closed') {
                return $this->text($new['id'] ?? '') . " is out of use until QA closes $hold (Laboratory investigations).";
            }
        }
        $had = array_column($old['entries'] ?? [], null, 'id');
        $corrected = [];
        foreach ($new['entries'] ?? [] as $e) {
            if (($e['status'] ?? '') === 'Corrected' && ($had[$e['id'] ?? '']['status'] ?? '') !== 'Corrected') {
                $corrected[] = $e['no'] ?? null;
            }
        }
        $uses = 0;
        foreach ($new['entries'] ?? [] as $e) {
            if (!isset($had[$e['id'] ?? ''])) {
                $i = empty($e['corrects']) ? false : array_search($e['corrects'], $corrected);
                if ($i === false) {
                    $uses++;
                } else {
                    unset($corrected[$i]); // a correction of an earlier line is not a new use
                }
            }
        }
        // An entry made just before the hold came is in the same save as the hold.
        return $uses ? $this->book($old ?? $new, $hold !== ($new['labHold'] ?? '')) : null;
    }

    private function form(?array $old, array $new): ?string
    {
        $eq = $this->text($new['eq'] ?? '');
        if (($new['kind'] ?? '') === 'nvpc') {
            return $old === null || $eq !== ($old['eq'] ?? null) ? $this->registered($eq) : null;
        }
        if (($new['kind'] ?? '') === 'use') {
            if ($old && $eq !== ($old['eq'] ?? null)) {
                return 'The equipment of a usage log cannot be changed.';
            }
            $had = array_column($old['rows'] ?? [], 'act', 'n');
            foreach ($new['rows'] ?? [] as $row) {
                if (in_array($row['act'] ?? '', self::LOGGED_USE, true) && ($had[$row['n'] ?? ''] ?? null) !== $row['act'] && ($why = $this->use($eq))) {
                    return $why;
                }
            }
        }
        return null;
    }

    private function designedLog(?array $old, array $new): ?string
    {
        $entries = fn(?array $log) => ['head' => $log['head'] ?? []] + array_column(array_map(fn($e) => ['no' => 'e' . $this->text($e['no'] ?? ''), 'vals' => $e['vals'] ?? []], $log['entries'] ?? []), 'vals', 'no');
        $had = $entries($old);
        $fields = null;
        foreach ($entries($new) as $no => $vals) {
            if ($vals === ($had[$no] ?? null)) {
                continue;
            }
            if ($fields === null) {
                $fields = [];
                foreach ($this->rows('fdFmts') as $f) {
                    if (($f['id'] ?? null) === ($new['fid'] ?? '') && ($f['ver'] ?? null) === ($new['ver'] ?? '')) {
                        $fields = array_column(array_filter($f['fields'] ?? [], fn($x) => ($x['t'] ?? '') === 'eq'), 'k');
                    }
                }
            }
            foreach ($fields as $k) {
                $v = $this->text($vals[$k] ?? '');
                if ($v !== '' && $v !== ($had[$no][$k] ?? null) && ($why = $this->registered($v))) {
                    return $why;
                }
            }
        }
        return null;
    }

    /** A laboratory investigation gives the instrument back when it is closed, if nothing else stops its use. */
    private function release(array $old, array $new): ?string
    {
        return ($new['status'] ?? '') !== 'Closed' ? $this->text($old['hold']) . ' stays out of use until the investigation is closed.'
            : $this->instrument($this->text($old['hold']), 'The investigation cannot return it to service yet.', true);
    }

    private function issue(string $id): ?string
    {
        $e = $this->find($this->rows('eqList'), 'id', $id);
        return $e && ($e['status'] ?? '') === 'Out of service' ? "$id is out of service. A logbook is not issued for it until QA returns it to service." : null;
    }

    // ---- the register itself

    private function register(?array $old, array $new): ?string
    {
        $id = $this->text($new['id'] ?? '');
        $list = fn(?array $r, string $k) => is_array($r[$k] ?? null) ? array_values($r[$k]) : [];
        if ($old === null) {
            return !$this->may(self::REGISTRAR) ? 'Your role cannot add equipment to the register.'
                : (($new['status'] ?? '') !== 'In use' || !empty($new['oos']) || $list($new, 'cals') || $list($new, 'pms')
                    ? "$id is new. It starts in use, without calibration or maintenance records." : null);
        }
        foreach (['calFreq', 'pmFreq', 'lb'] as $k) {
            if (($new[$k] ?? null) !== ($old[$k] ?? null)) {
                return "The calibration and maintenance plan of $id cannot be edited here.";
            }
        }
        $out = ($new['status'] ?? '') === 'Out of service';
        $wasOut = ($old['status'] ?? '') === 'Out of service';
        $watched = ['status', 'oos', 'cals', 'pms', 'calLast', 'pmLast'];
        if (!array_filter($watched, fn($k) => ($new[$k] ?? null) != ($old[$k] ?? null))) {
            return null;
        }
        if (!$out && ($new['status'] ?? '') !== 'In use') {
            return "$id is either in use or out of service.";
        }

        // calibrations: added one at a time, then verified by another person, which moves the due date
        [$had, $has] = [$list($old, 'cals'), $list($new, 'cals')];
        $calLast = $old['calLast'] ?? null;
        $failed = null;
        foreach ($has as $i => $c) {
            $was = $had[$i] ?? null;
            if ($c === $was) {
                continue;
            }
            $by = $this->text($c['by'] ?? '');
            $ver = is_array($c['ver'] ?? null) ? $c['ver'] : null;
            if ($was !== null && (!empty($was['ver']) || $ver === null || ['ver' => null] + $c != ['ver' => null] + $was)) {
                return "The calibration records of $id cannot be changed.";
            }
            if ($was === null) {
                if (array_filter(array_slice($has, 0, $i), fn($x) => empty($x['ver']))) {
                    return "An earlier calibration of $id is still waiting for verification.";
                }
                if (!($this->signed)($by) || !($this->can)($by, 'execute')) {
                    return "A calibration of $id is recorded by the person who did it, with the Execute permission.";
                }
                $std = $this->find($this->rows('eqStd'), 'id', $this->text($c['std'] ?? ''));
                $valid = parseDay($std['valid'] ?? null);
                if (!$this->recent($c['when'] ?? null)) {
                    return "A calibration of $id is recorded on the day it is done.";
                }
                if (!$valid || $valid < parseDay($c['when'])) {
                    return ($std ? "Reference standard {$std['id']} has expired" : 'The reference standard is not in the register') . '. A calibration needs a standard within its validity.';
                }
                if (!in_array($c['res'] ?? '', ['Pass', 'Out of tolerance'], true) || strlen(trim($this->text($c['cert'] ?? ''))) < 4) {
                    return "A calibration of $id needs a result and a report number.";
                }
                $failed = $c['res'] === 'Pass' ? $failed : $c;
            }
            if ($ver !== null) {
                $who = $this->text($ver['by'] ?? '');
                if ($who === $by || !($this->signed)($who) || !($this->can)($who, 'review')) {
                    return "A calibration of $id is verified by a second person with the Review permission.";
                }
                $calLast = $c['res'] === 'Pass' ? $c['when'] : $calLast;
            }
        }
        if (count($has) < count($had) || ($new['calLast'] ?? null) !== $calLast) {
            return "The calibration date of $id only moves when a second person verifies a calibration that passed.";
        }

        // maintenance
        [$had, $has] = [$list($old, 'pms'), $list($new, 'pms')];
        $pmLast = $old['pmLast'] ?? null;
        $broken = null;
        foreach (array_slice($has, count($had)) as $p) {
            $by = $this->text($p['by'] ?? '');
            if (!($this->signed)($by) || !($this->can)($by, 'execute')) {
                return "Maintenance of $id is recorded by the person who did it, with the Execute permission.";
            }
            if (!$this->recent($p['when'] ?? null) || !in_array($p['kind'] ?? '', ['Preventive maintenance', 'Breakdown repair'], true) || mb_strlen(trim($this->text($p['note'] ?? ''))) < 10) {
                return "Maintenance of $id needs the kind of work and a description, on the day it is done.";
            }
            if ($p['kind'] === 'Preventive maintenance') {
                $pmLast = $p['when'];
            } else {
                $broken = $p;
            }
        }
        if (array_slice($has, 0, count($had)) !== $had || ($new['pmLast'] ?? null) !== $pmLast) {
            return "The maintenance date of $id only moves with a record of preventive maintenance.";
        }

        // in and out of service
        $oos = is_array($new['oos'] ?? null) ? $new['oos'] : [];
        $was = is_array($old['oos'] ?? null) ? $old['oos'] : [];
        $kind = $oos['kind'] ?? '';
        if ($failed && (!$out || $kind !== 'cal')) {
            return "Calibration {$failed['id']} is out of tolerance, so $id is out of service.";
        }
        if ($broken && (!$out || (!$wasOut && !$failed && $kind !== 'repair'))) {
            return "$id is out of service after a breakdown repair, until it is calibrated and QA approves the return to service.";
        }
        if ($out) {
            $event = fn(array $x) => array_diff_key($x, ['dev' => 1, 'impact' => 1]);
            if (!$wasOut || $failed) {
                $who = $this->text($oos['by'] ?? '');
                if (!in_array($kind, ['cal', 'repair', 'manual'], true) || (!$failed && !$broken && $kind !== 'manual') || !parseDay($oos['when'] ?? null) || mb_strlen(trim($this->text($oos['why'] ?? ''))) < 10) {
                    return "Give the reason why $id is out of service.";
                }
                if (!($this->signed)($who) || !($this->may(['execute', 'review'], $who))) {
                    return "$id is taken out of service by a person with the Execute or the Review permission.";
                }
            } elseif ($event($oos) != $event($was)) {
                return "The reason why $id is out of service cannot be changed.";
            }
            $link = [$oos['dev'] ?? '', $oos['impact'] ?? ''];
            if ($link !== ['', ''] && $link !== [$was['dev'] ?? '', $was['impact'] ?? '']) {
                return $this->linked($oos) ? null : "Link a deviation that exists, and an impact assessment of at least twenty characters, to the out of service event of $id.";
            }
            return !$failed && $link !== [$was['dev'] ?? '', $was['impact'] ?? ''] ? "The deviation of $id cannot be taken away." : null;
        }
        if ($oos) {
            return "$id is in use, so it has no open out of service event.";
        }
        return $wasOut ? $this->returns($old, $new, $was, $calLast, $pmLast) : null;
    }

    private function returns(array $old, array $new, array $event, mixed $calLast, mixed $pmLast): ?string
    {
        $id = $this->text($new['id'] ?? '');
        $who = '';
        foreach (array_slice($new['hist'] ?? [], count($old['hist'] ?? [])) as $line) {
            $name = $this->text($line['who'] ?? '');
            $who = ($this->can)($name, 'approveQa') ? $name : $who;
        }
        if ($who === '' || !($this->signs)($who)) {
            return "$id returns to service only when a QA approver signs for it.";
        }
        $kind = $event['kind'] ?? '';
        $last = is_array($new['lastOos'] ?? null) ? $new['lastOos'] : []; // the deviation can have been linked in the same save
        if ($kind === 'cal' && !$this->linked($event) && !(($last['when'] ?? '') === ($event['when'] ?? '') && $this->linked($last))) {
            return "Link the deviation and the impact assessment of $id first.";
        }
        if ($kind !== 'manual') {
            $since = parseDay($event['when'] ?? null);
            $good = array_filter($new['cals'] ?? [], fn($c) => ($c['res'] ?? '') === 'Pass' && !empty($c['ver']) && $since && parseDay($c['when'] ?? null) >= $since);
            if (!$good) {
                return "$id needs a calibration after the event, passed and verified by a second person, before it returns to service.";
            }
        }
        return $this->state(['status' => 'In use'] + $new);
    }

    private function linked(array $oos): bool
    {
        return mb_strlen(trim($this->text($oos['impact'] ?? ''))) >= 20 && $this->find($this->rows('dvRecs'), 'id', $this->text($oos['dev'] ?? '')) !== null;
    }

    private function standard(?array $old, array $new): ?string
    {
        if ($old === null) {
            return $this->may(self::REGISTRAR) ? null : 'Your role cannot add a reference standard.';
        }
        return $old == $new ? null : 'A reference standard cannot be edited. Add the new certificate as a new standard.';
    }

    /** Cleaning status: the rule is set by QA, and the campaign count only starts again after a full cleaning. */
    private function cleaning(?array $old, array $new): ?string
    {
        $id = $this->text($new['id'] ?? '');
        $rule = fn(array $r) => [(float) ($r['hold'] ?? 0), (int) ($r['camp'] ?? 0)];
        if ($rule($new) !== $rule($old ?? ['hold' => 72, 'camp' => 3])) {
            $who = '';
            foreach (array_slice($new['hist'] ?? [], count($old['hist'] ?? [])) as $line) {
                $name = $this->text($line['who'] ?? '');
                $who = ($this->can)($name, 'approveQa') ? $name : $who;
            }
            if ($who === '' || !($this->signs)($who)) {
                return "The cleaning rule of $id is set and signed by a QA approver.";
            }
        }
        $last = (float) ($new['last'] ?? 0);
        $was = (float) ($old['last'] ?? 0);
        if ($last < $was || $last > (microtime(true) + 900) * 1000 || ($last > $was && !($this->signed)($this->text($new['by'] ?? '')))) {
            return "The cleaning time of $id is not possible, or does not say who cleaned it.";
        }
        if (array_diff($old['used'] ?? [], $new['used'] ?? []) && ($last <= $was || ($new['type'] ?? '') !== 'Full cleaning')) {
            return "The batches made on $id are only cleared by a full cleaning.";
        }
        return null;
    }

    // ---- helpers

    private function may(array $permissions, ?string $who = null): bool
    {
        return (bool) array_filter($permissions, fn($p) => ($this->can)($who ?? $this->user, $p));
    }

    /** Today, wherever the person is, or the two days before for work saved after a lost connection. */
    private function recent(mixed $when): bool
    {
        $day = parseDay($when)?->format('Y-m-d');
        return $day !== null && $day >= gmdate('Y-m-d', time() - 60 * 3600) && $day <= gmdate('Y-m-d', time() + 14 * 3600);
    }

    /** A record now and, if this save changed it, before: work done just before the change was right at that moment. */
    private function versions(string $coll, string $id): array
    {
        return [$this->find($this->rows($coll), 'id', $id), $this->find($this->before[$coll] ?? [], 'id', $id)];
    }

    private function rows(string $coll): array
    {
        return array_values(array_filter(savedRecords($this->db, $coll), 'is_array'));
    }

    private function find(array $rows, string $key, string $value): ?array
    {
        foreach ($rows as $r) {
            if ($value !== '' && ($r[$key] ?? null) === $value) {
                return $r;
            }
        }
        return null;
    }

    private function text(mixed $v): string
    {
        return is_scalar($v) ? (string) $v : '';
    }
}
