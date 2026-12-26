<?php
// What may be entered in a logbook, a designed log, a particle monitoring record or a cleaning record: the fields, limits,
// rules and order of the approved format. The same rules as the app applies in the browser.
declare(strict_types=1);

final class Logbooks
{
    private const NUMBER = '/^-?\d+(\.\d+)?$/D';
    private const TIME = '/^([01]\d|2[0-3]):[0-5]\d$/D';
    /** What an issued logbook keeps from the day it was issued. */
    private const BOOK = ['rid', 'ver', 'type', 'title', 'area', 'dept', 'custodian', 'ops', 'issued', 'cap', 'sched', 'prev'];
    /** What a format keeps once it has left the draft stage. */
    private const FORMAT = ['type', 'title', 'dept', 'line', 'cap', 'cols', 'rules', 'inter', 'sched', 'sign', 'instr', 'fields'];
    /** Particles per cubic metre (0.5 µm, 5.0 µm): alert and action level, at rest and in the grade A location, and in operation. */
    private const REST = [[2816, 3520], [23, 29]];
    private const OPERATION = [[281600, 352000], [2344, 2930]];
    private const GRADE_A = 'L155';
    private const LOCATIONS = '/^L1(4[1-9]|5[0-8]|6[0-4])$/D';

    /**
     * @param Closure(string, string): bool $can   whether this person has this permission
     * @param Closure(string): bool         $signs whether this person has just signed
     * @param Closure(string): string       $dept  the department of this person
     */
    public function __construct(private PDO $db, private Closure $can, private Closure $signs, private Closure $dept)
    {
    }

    /** Why this record cannot be saved because of what was entered, or null. */
    public function check(string $coll, ?array $old, array $new): ?string
    {
        return match ($coll) {
            'lbRec', 'fdFmts' => $this->format($old, $new),
            'lbBook' => $this->book($old, $new),
            'fdLogs' => $this->log($old, $new),
            'lfRecs' => $this->lineRecord($old, $new),
            default => null,
        };
    }

    /** The limits come from the format, so an approved format is only changed by a new version. */
    private function format(?array $old, array $new): ?string
    {
        if ($old === null || in_array('Draft', [$old['status'] ?? '', $new['status'] ?? ''], true) || !$this->changed(self::FORMAT, $old, $new)) {
            return null;
        }
        return $this->text($new['id'] ?? '') . ' version ' . $this->text($new['ver'] ?? '') . ' is no longer a draft. Its fields, limits and rules are only changed in a new version.';
    }

    // ---- logbooks

    private function book(?array $old, array $new): ?string
    {
        $id = $this->text($new['id'] ?? '');
        $format = $this->formatOf('lbRec', $new['rid'] ?? null, $new['ver'] ?? null);
        if ($old === null) {
            if (!$format || ($format['status'] ?? '') !== 'Effective' || (int) ($new['cap'] ?? 0) !== (int) ($format['cap'] ?? 0)) {
                return "$id can only be issued on an effective format, with its number of lines.";
            }
            // A book is closed and replaced in one save. If the closing was not saved, the new book is not either.
            $row = findRow($this->db, 'R~lbBook~' . encodeId($this->text($new['prev'] ?? '')));
            if ($row && !$row['deleted'] && (json_decode($row['body'], true)['status'] ?? '') !== 'Closed') {
                return $this->text($new['prev']) . " is not closed, so $id cannot replace it.";
            }
        } elseif ($this->changed(self::BOOK, $old, $new)) {
            return "The format, size, operators and schedule of $id cannot be changed after it was issued.";
        } elseif (($old['status'] ?? '') !== 'Active') {
            return $this->changed(['status', 'entries', 'miss', 'reviews'], $old, $new) ? "$id is closed. It takes no more entries." : null;
        }

        $had = $this->items($old, 'entries');
        $has = $this->items($new, 'entries');
        if (count($has) < count($had)) {
            return "Lines of $id are not removed. Correct a line instead.";
        }
        $corrects = []; // line => the later line of this save that corrects it
        foreach (array_slice($has, count($had), null, true) as $i => $e) {
            if (!empty($e['corrects'])) {
                $corrects[(int) $e['corrects'] - 1] = $i;
            }
        }
        foreach ($has as $i => $e) {
            $was = $had[$i] ?? null;
            if ($e === $was) {
                if (isset($corrects[$i]) && ($e['status'] ?? '') !== 'Corrected') {
                    return 'The corrected line ' . ($i + 1) . " of $id is marked as corrected.";
                }
                continue;
            }
            $why = $was === null ? $this->line($new, $format, $has, $i, $corrects)
                : ($this->rest($was) !== $this->rest($e) ? 'Line ' . ($i + 1) . " of $id cannot be changed. Correct it with a new line." : null);
            if ($why ??= $this->verified($id, $was ?? ['status' => 'Entered'], $e, $i + 1, isset($corrects[$i]))) {
                return $why;
            }
        }
        return $this->missed($id, $old, $new) ?? $this->reviewed($id, $old, $new) ?? (($new['status'] ?? '') === 'Closed' ? $this->closes($id, $new) : null);
    }

    /** What was written in a line, without what happened to it later. */
    private function rest(array $line): array
    {
        return array_diff_key($line, ['status' => 1, 'verBy' => 1, 'verSig' => 1]);
    }

    /** A new line, checked against the lines that counted when it was made. */
    private function line(array $book, ?array $format, array $lines, int $i, array $corrects): ?string
    {
        $id = $this->text($book['id'] ?? '');
        $e = $lines[$i];
        $no = $i + 1;
        $by = $this->text($e['by'] ?? '');
        if (($e['no'] ?? null) !== $no || ($e['id'] ?? null) !== "E$no") {
            return "The next line of $id is number $no.";
        }
        if (!$this->operates($book, $by)) {
            return ($by ?: 'This person') . " is not an operator or the custodian of $id.";
        }
        if (!$this->recent($e['when'] ?? null)) {
            return "A line of $id is entered on the day of the work.";
        }
        if ($this->newer($book)) {
            return "The format of $id was revised. Close this book and open the new one.";
        }
        $valid = array_filter(array_slice($lines, 0, $i, true), fn($x, $n) => isset($corrects[$n]) ? $corrects[$n] > $i : ($x['status'] ?? '') !== 'Corrected', ARRAY_FILTER_USE_BOTH);
        if (!empty($e['corrects'])) {
            $target = (int) $e['corrects'] - 1;
            $free = ($corrects[$target] ?? null) === $i && (isset($valid[$target]) || (($lines[$target]['status'] ?? '') === 'Corrected' && $target < $i && !$this->correctedBefore($lines, $target, $i)));
            if (!$free || $this->blank($e['corrReason'] ?? '')) {
                return "A correction in $id needs a line that is not corrected yet, and the reason.";
            }
        } elseif ($why = $this->interlocked($book, $format, $valid, $corrects, $e)) {
            return $why;
        }
        return $this->values($book, $format, $e);
    }

    private function correctedBefore(array $lines, int $target, int $i): bool
    {
        return (bool) array_filter(array_slice($lines, 0, $i), fn($x) => (int) ($x['corrects'] ?? 0) === $target + 1);
    }

    /** What must be true of the lines before a new line. */
    private function interlocked(array $book, ?array $format, array $valid, array $corrects, array $e): ?string
    {
        $id = $this->text($book['id'] ?? '');
        if (count($valid) >= (int) ($book['cap'] ?? 0)) {
            return "$id is full. Close it and open a new one.";
        }
        $last = $valid ? $valid[array_key_last($valid)] : null;
        if (($book['type'] ?? '') === 'Equipment usage' && ($last['v']['cl'] ?? '') === 'No' && ($e['v']['act'] ?? '') !== 'Cleaning') {
            return 'The last use of ' . $this->text($book['area'] ?? '') . " (line {$last['no']} of $id) was not followed by cleaning. Record a Cleaning activity first.";
        }
        $waits = fn(array $x) => ($x['status'] ?? '') === 'Entered';
        foreach ($format['inter'] ?? [] as $lock) {
            if ($lock === 'prev' && $last && $waits($last)) {
                return "Line {$last['no']} of $id must be verified before a new line.";
            }
            if ($lock === 'oolv' && array_filter($valid, fn($x) => $waits($x) && !empty($x['flags']))) {
                return "A flagged line of $id is waiting for verification. No new line before that.";
            }
            if ($lock === 'miss' && ($day = $this->unexplained($book, $valid))) {
                return "The scheduled activity of $day is missing in $id. Record the reason first.";
            }
        }
        return null;
    }

    /** The values of a line: every field of the format, its limits and its rules. */
    private function values(array $book, ?array $format, array $e): ?string
    {
        $cols = array_column($this->items($format, 'cols'), null, 'k');
        $rules = $this->items($format, 'rules');
        $v = is_array($e['v'] ?? null) ? $e['v'] : [];
        $line = 'Line ' . $e['no'] . ' of ' . $this->text($book['id'] ?? '');
        if (array_diff_key($v, $cols) || array_filter($v, fn($x) => !is_string($x))) {
            return "$line has a value that is not in the format of this book.";
        }
        $flags = [];
        foreach ($cols as $k => $c) {
            $k = (string) $k;
            $label = $this->text($c['label'] ?? $k);
            $val = $v[$k] ?? '';
            $shows = array_filter($rules, fn($r) => ($r['act'] ?? '') === 'show' && ($r['tgt'] ?? null) === $k);
            if ($shows && !array_filter($shows, fn($r) => $this->hit($r, $v, $cols))) {
                // The app keeps a field shown while the field it depends on was only hidden, so that is not held against it.
                if ($val !== '' && !array_filter($shows, fn($r) => ($v[$r['f'] ?? ''] ?? '') === '')) {
                    return "$line: $label does not apply here.";
                }
                if ($val === '') {
                    continue;
                }
            }
            $type = $c['t'] ?? '';
            if ($type === 'autod') {
                if ($val !== ($e['when'] ?? null)) {
                    return "$line: $label is the day of the entry.";
                }
                continue;
            }
            if ($this->blank($val)) {
                if (!empty($c['req']) || array_filter($rules, fn($r) => ($r['act'] ?? '') === 'require' && ($r['tgt'] ?? null) === $k && $this->hit($r, $v, $cols))) {
                    return "$line: complete $label.";
                }
                continue;
            }
            if ($type === 'number') {
                if (!preg_match(self::NUMBER, $val)) {
                    return "$line: $label must be a number.";
                }
                if ($this->outside((float) $val, $c)) {
                    $flags[] = ["$label $val is outside ", false];
                }
            } elseif ($type === 'time' && !preg_match(self::TIME, $val)) {
                return "$line: $label must be a time such as 14:30.";
            } elseif (($type === 'sel' && !in_array($val, $c['opts'] ?? [], true)) || ($type === 'yn' && !in_array($val, ['Yes', 'No'], true))) {
                return "$line: $val is not one of the values of $label.";
            }
        }
        foreach ($rules as $r) {
            if (in_array($r['act'] ?? '', ['block', 'flag'], true) && $this->hit($r, $v, $cols)) {
                $text = $this->text($r['msg'] ?? '') ?: $this->ruleText($r, $cols);
                if ($r['act'] === 'block') {
                    return rtrim($text, '.') . '.';
                }
                $flags[] = [$text, true];
            }
        }
        foreach ($this->rows('otPar') as $p) {
            $col = $this->text($p['col'] ?? '');
            if (!empty($p['cur']) && ($p['src'] ?? '') === 'eLogbook' && ($p['rid'] ?? null) === ($book['rid'] ?? '') && (empty($p['point']) || $p['point'] === ($book['area'] ?? null))
                && preg_match('/^-?\d+(\.\d+)?/', $v[$col] ?? '', $m) && ($level = $this->trend($p['cur'], (float) $m[0]))) {
                $flags[] = ['Trend limit of ' . $this->text($p['id'] ?? '') . ' ' . $this->text($p['name'] ?? '') . ': ', false, " beyond the $level limit"];
            }
        }
        return $this->flagged($line, $flags, $e, 1);
    }

    /** Values out of limits are flagged on the line, and explained. A flag is [its text, whether that is all of it, its end]. */
    private function flagged(string $line, array $flags, array $e, int $remark): ?string
    {
        $has = array_filter(is_array($e['flags'] ?? null) ? $e['flags'] : [], 'is_string');
        foreach ($flags as $f) {
            if (!array_filter($has, fn($x) => $f[1] ? $x === $f[0] : str_starts_with($x, $f[0]) && str_ends_with($x, $f[2] ?? ''))) {
                return "$line: " . rtrim($f[0], ': ') . ($f[1] ? '' : ($f[2] ?? '') . (isset($f[2]) ? '' : ' the limit')) . '. The line must be flagged.';
            }
        }
        return $flags && mb_strlen(trim($this->text($e['remark'] ?? ''))) < $remark
            ? "$line is flagged. Enter a remark that explains it" . ($remark > 1 ? ", at least $remark characters." : '.') : null;
    }

    private function hit(array $r, array $v, array $cols): bool
    {
        $f = $this->text($r['f'] ?? '');
        $val = trim($v[$f] ?? '');
        if (!isset($cols[$f]) || $val === '') {
            return false;
        }
        $with = $this->text($r['val'] ?? '');
        $op = $r['op'] ?? '';
        if (($cols[$f]['t'] ?? '') !== 'number') {
            return $op === 'is not' ? $val !== $with : $val === $with;
        }
        if (!is_numeric($val) || !is_numeric($with)) {
            return false;
        }
        return match ($op) {
            'is' => (float) $val === (float) $with,
            'is not' => (float) $val !== (float) $with,
            'is above' => (float) $val > (float) $with,
            default => (float) $val < (float) $with,
        };
    }

    /** A rule in words, as the app writes it on a line when the rule has no message of its own. */
    private function ruleText(array $r, array $cols): string
    {
        $f = $this->text($r['f'] ?? '');
        return 'When ' . $this->text($cols[$f]['label'] ?? $f) . ' ' . $this->text($r['op'] ?? '') . ' ' . $this->text($r['val'] ?? '') . ', ' . ($r['act'] === 'flag' ? 'flag' : 'stop') . ' the line.';
    }

    private function outside(float $n, array $c): bool
    {
        return (is_numeric($c['min'] ?? '') && $n < (float) $c['min']) || (is_numeric($c['max'] ?? '') && $n > (float) $c['max']);
    }

    /** Alert or action level. A result out of specification is already flagged by the limits of the field. */
    private function trend(array $limits, float $n): ?string
    {
        $beyond = fn(string $k) => $this->outside($n, ['min' => $limits[$k . 'Lo'] ?? '', 'max' => $limits[$k . 'Hi'] ?? '']);
        return $beyond('spec') ? null : ($beyond('act') ? 'action' : ($beyond('alt') ? 'alert' : null));
    }

    /** Verification by a second person, and whether the state of the line fits what happened to it. */
    private function verified(string $id, array $was, array $e, int $no, bool $corrected): ?string
    {
        $by = $this->text($e['verBy'] ?? '');
        if ($by !== $this->text($was['verBy'] ?? '') || ($e['verSig'] ?? null) !== ($was['verSig'] ?? null)) {
            if ($by === '' || !empty($was['verBy']) || ($was['status'] ?? '') !== 'Entered') {
                return "The verification of line $no of $id cannot be changed.";
            }
            if ($by === ($e['by'] ?? '')) {
                return "The person who made line $no of $id cannot verify it.";
            }
            if (!($this->can)($by, 'review') || !($this->signs)($by) || ($e['verSig']['who'] ?? null) !== $by) {
                return "Line $no of $id is verified by a second person with the Review permission, who signs for it.";
            }
        }
        $state = $corrected || ($was['status'] ?? '') === 'Corrected' ? 'Corrected' : ($by === '' ? 'Entered' : 'Verified');
        return ($e['status'] ?? '') === $state ? null : "Line $no of $id is marked as $state.";
    }

    /** The first scheduled period without its entries and without a reason, or null. */
    private function unexplained(array $book, array $valid): ?string
    {
        $freq = $book['sched']['freq'] ?? '';
        $start = parseDay($book['sched']['from'] ?? null);
        if (!$freq || !$start) {
            return null;
        }
        // The app goes by the date on the person's computer: these are the earliest and the latest date anywhere.
        $over = gmdate('Y-m-d', time() - 12 * 3600);
        $latest = gmdate('Y-m-d', time() + 14 * 3600);
        $need = max(1, (int) ($book['sched']['per'] ?? 1));
        $periods = [];
        for ($i = 0; $i < 400 && $start->format('Y-m-d') <= $latest; $i++) {
            $end = $start->modify(match ($freq) { 'Daily' => '+0 days', 'Weekly' => '+6 days', default => '+1 month -1 day' });
            $periods[] = [$start, $end];
            $start = $end->modify('+1 day');
        }
        $days = array_map(fn($e) => parseDay($e['when'] ?? null), $valid);
        $explained = array_column($this->items($book, 'miss'), 'key');
        foreach (array_slice($periods, -31) as [$from, $to]) {
            if ($to->format('Y-m-d') < $over && !in_array($from->format('d M Y'), $explained, true) && count(array_filter($days, fn($d) => $d && $d >= $from && $d <= $to)) < $need) {
                return $from->format('d M Y');
            }
        }
        return null;
    }

    private function missed(string $id, ?array $old, array $new): ?string
    {
        [$had, $has] = [$this->items($old, 'miss'), $this->items($new, 'miss')];
        if (array_slice($has, 0, count($had)) !== $had) {
            return "The reasons for missed activities of $id cannot be changed.";
        }
        foreach (array_slice($has, count($had)) as $m) {
            if (!$this->operates($new, $this->text($m['by'] ?? '')) || $this->blank($m['reason'] ?? '') || $this->blank($m['note'] ?? '')) {
                return "A missed activity of $id needs a reason and a note from an operator or the custodian.";
            }
        }
        return null;
    }

    private function reviewed(string $id, ?array $old, array $new): ?string
    {
        [$had, $has] = [$this->items($old, 'reviews'), $this->items($new, 'reviews')];
        if (array_slice($has, 0, count($had)) !== $had) {
            return "The periodic reviews of $id cannot be changed.";
        }
        foreach (array_slice($has, count($had)) as $r) {
            $by = $this->text($r['by'] ?? '');
            if (!($this->can)($by, 'review') || !($this->signs)($by) || in_array($by, $new['ops'] ?? [], true)) {
                return "The periodic review of $id is signed by a person with the Review permission who is not an operator of the book.";
            }
            if ($this->unverified($new)) {
                return "All lines of $id are verified before the periodic review.";
            }
        }
        return null;
    }

    private function closes(string $id, array $new): ?string
    {
        $by = $this->text($new['closedBy'] ?? '');
        $why = $new['closeReason'] ?? '';
        $lines = count(array_filter($this->items($new, 'entries'), fn($e) => ($e['status'] ?? '') !== 'Corrected'));
        return match (true) {
            !($this->can)($by, 'approveQa') || !($this->signs)($by) => "$id is closed and signed by a QA approver.",
            $this->unverified($new) => "All lines of $id must be verified before it is closed.",
            $this->blank($why) => "Closing $id needs a reason.",
            $why === 'Book full' && $lines < (int) ($new['cap'] ?? 0) => "$id still has lines left.",
            $why === 'Format revised' && !$this->newer($new) => "The format of $id has not been revised.",
            default => null,
        };
    }

    private function unverified(array $book): bool
    {
        return (bool) array_filter($this->items($book, 'entries'), fn($e) => ($e['status'] ?? '') === 'Entered');
    }

    private function operates(array $book, string $who): bool
    {
        return $who !== '' && ($this->can)($who, 'raise') && (in_array($who, $book['ops'] ?? [], true) || ($book['custodian'] ?? null) === $who);
    }

    /** Whether a later version of the format of this book is effective. */
    private function newer(array $book): bool
    {
        return (bool) array_filter($this->rows('lbRec'), fn($r) => ($r['id'] ?? null) === ($book['rid'] ?? '') && ($r['status'] ?? '') === 'Effective' && (float) $r['ver'] > (float) ($book['ver'] ?? 0));
    }

    // ---- designed logs

    private function log(?array $old, array $new): ?string
    {
        $id = $this->text($new['id'] ?? '');
        $f = $this->formatOf('fdFmts', $new['fid'] ?? null, $new['ver'] ?? null);
        if (!$f) {
            return "The format of $id does not exist.";
        }
        $fields = fn(string $sec) => array_column(array_filter($this->items($f, 'fields'), fn($x) => ($x['sec'] ?? '') === $sec && ($x['t'] ?? '') !== 'inst'), null, 'k');
        if ($old === null) {
            if (($f['status'] ?? '') !== 'Effective' || !$this->uses($f, $this->text($new['by'] ?? ''))) {
                return "$id is issued on an effective format, by its department or by Quality Assurance.";
            }
            [$why, $flags] = $this->designed($fields('h'), is_array($new['head'] ?? null) ? $new['head'] : []);
            if ($why || $flags) {
                return "$id: " . ($why ?? 'a value in the header must be within its limit.');
            }
        } elseif ($this->changed(['fid', 'ver', 'by', 'issued', 'head'], $old, $new)) {
            return "The format and the header of $id cannot be changed after it was issued.";
        } elseif (($old['status'] ?? '') !== 'Active') {
            return $this->changed(['status', 'entries', 'closeWhy'], $old, $new) ? "$id is closed. It takes no more entries." : null;
        }

        [$had, $has] = [$this->items($old, 'entries'), $this->items($new, 'entries')];
        if (count($has) < count($had)) {
            return "Lines of $id are not removed.";
        }
        if (count($has) > max(count($had), (int) ($f['cap'] ?? 0))) {
            return "$id is full. Close it and issue the next log.";
        }
        foreach ($has as $i => $e) {
            $was = $had[$i] ?? null;
            if ($e !== $was && ($why = $this->entry($id, $f, $fields('c'), $was, $e, $i + 1))) {
                return $why;
            }
        }
        if (($new['status'] ?? '') === 'Closed') {
            $who = array_column(array_slice($this->items($new, 'hist'), count($this->items($old, 'hist'))), 'who');
            if (!array_filter($who, fn($w) => is_string($w) && ($this->can)($w, 'review') && ($this->signs)($w)) || $this->blank($new['closeWhy'] ?? '')) {
                return "$id is closed, with a reason, by a person with the Review permission who signs for it.";
            }
            if (array_filter($has, fn($e) => empty($e['rev']) || (($f['sign'] ?? '') === 'check' && empty($e['chk'])))) {
                return "All lines of $id are reviewed before it is closed.";
            }
        }
        return null;
    }

    private function entry(string $id, array $f, array $fields, ?array $was, array $e, int $no): ?string
    {
        $line = "Line $no of $id";
        $by = $this->text($e['by'] ?? '');
        $corr = $this->items($e, 'corr');
        $had = $was === null ? [] : $this->items($was, 'corr');
        $vals = is_array($e['vals'] ?? null) ? $e['vals'] : [];
        if ($was === null) {
            if (($e['no'] ?? null) !== $no) {
                return "The next line of $id is number $no.";
            }
            if (!$this->uses($f, $by) || !($this->signs)($by)) {
                return "$line is recorded and signed by a person of " . $this->text($f['dept'] ?? '') . ' or Quality Assurance.';
            }
            if (($f['status'] ?? '') !== 'Effective') {
                return $this->text($f['id'] ?? '') . ' version ' . $this->text($f['ver'] ?? '') . " is no longer effective. Close $id and issue a new log.";
            }
            if (!$this->recent($e['when'] ?? null) || array_filter($fields, fn($x) => ($x['t'] ?? '') === 'auto' && ($vals[$x['k']] ?? null) !== $e['when'])) {
                return "$line has the date and time of its signature.";
            }
        } else {
            $kept = ['vals' => 1, 'flags' => 1, 'remark' => 1, 'corr' => 1, 'chk' => 1, 'rev' => 1];
            if (array_diff_key($was, $kept) !== array_diff_key($e, $kept) || array_slice($corr, 0, count($had)) !== $had) {
                return "$line cannot be changed. Correct a field of it instead.";
            }
        }

        // corrections: one field at a time, with the reason, until the line is reviewed
        $added = array_slice($corr, count($had));
        $before = $was === null ? $vals : ($was['vals'] ?? []);
        $changed = array_filter($vals, fn($x, $k) => $x !== ($before[$k] ?? ''), ARRAY_FILTER_USE_BOTH) + array_diff_key($before, $vals);
        if ($added) {
            foreach ($added as $c) {
                $who = $this->text($c['by'] ?? '');
                if (!empty($was['rev']) || !$this->uses($f, $who) || !($this->signs)($who) || mb_strlen(trim($this->text($c['why'] ?? ''))) < 10) {
                    return "$line is corrected before its review, with a reason of at least ten characters, and signed.";
                }
            }
        }
        foreach (array_keys($changed) as $k) {
            $steps = array_values(array_filter($added, fn($c) => ($c['label'] ?? null) === ($fields[$k]['label'] ?? $k)));
            if (!$steps || ($fields[$k]['t'] ?? 'auto') === 'auto' || ($steps[0]['old'] ?? null) !== (($before[$k] ?? '') ?: 'blank') || ($steps[count($steps) - 1]['nv'] ?? null) !== ($vals[$k] ?? '')) {
                return "$line: the correction does not say what was recorded before.";
            }
        }
        if ($was === null || $added) {
            [$why, $flags] = $this->designed($fields, $vals, $was === null ? null : $changed);
            if ($why ??= $this->flagged($line, $flags, $e, $was === null ? 10 : 1)) {
                return str_starts_with($why, $line) ? $why : "$line: $why";
            }
        } elseif ($this->changed(['flags', 'remark'], $was, $e)) {
            return "$line cannot be changed. Correct a field of it instead.";
        }

        // check by a second person, then the review
        $chk = is_array($e['chk'] ?? null) ? $e['chk'] : null;
        $rev = is_array($e['rev'] ?? null) ? $e['rev'] : null;
        $checker = $this->text($chk['by'] ?? '');
        if ($chk !== ($was['chk'] ?? null)) {
            if ($chk === null ? !$added : (!empty($was['chk']) && !$added)) {
                return "The check of line $no of $id cannot be changed.";
            }
            if ($chk !== null && ($checker === $by || !$this->in($f, $checker) || !($this->signs)($checker) || !array_filter(['review', 'execute', 'raise'], fn($p) => ($this->can)($checker, $p)))) {
                return "$line is checked and signed by a second person of " . $this->text($f['dept'] ?? '') . ' or Quality Assurance.';
            }
        } elseif ($added && $chk !== null) {
            return "$line needs a new check after the correction.";
        }
        if ($rev !== ($was['rev'] ?? null)) {
            $who = $this->text($rev['by'] ?? '');
            if (!empty($was['rev']) || in_array($who, ['', $by, $checker], true) || !($this->can)($who, 'review') || !($this->signs)($who)) {
                return "$line is reviewed and signed by a person with the Review permission who did not record or check it.";
            }
            if (($f['sign'] ?? '') === 'check' && !$chk) {
                return "$line is checked before it is reviewed.";
            }
        }
        return null;
    }

    /** Checks values of a designed format. Lists can have changed since, so after a correction only the corrected values are looked up. */
    private function designed(array $fields, array $vals, ?array $changed = null): array
    {
        if (array_diff_key($vals, $fields) || array_filter($vals, fn($x) => !is_string($x))) {
            return ['it has a value that is not in the format.', []];
        }
        $flags = [];
        foreach ($fields as $k => $f) {
            $type = $f['t'] ?? '';
            $label = $this->text($f['label'] ?? $k);
            $v = $vals[$k] ?? '';
            if ($type === 'auto') {
                continue;
            }
            if ($type === 'num' && preg_match(self::NUMBER, $v) && $this->outside((float) $v, $f)) {
                $flags[] = ["$label $v" . (empty($f['unit']) ? '' : ' ' . $f['unit']) . ' is outside ', false];
            } elseif ($type === 'yn' && in_array($v, ['Yes', 'No'], true) && !empty($f['exp']) && $v !== $f['exp']) {
                $flags[] = ["$label answered $v (expected {$f['exp']})", true];
            }
            if ($changed !== null && !isset($changed[$k])) {
                continue;
            }
            if ($this->blank($v)) {
                if (!empty($f['req'])) {
                    return ["complete $label.", []];
                }
                continue;
            }
            $why = match ($type) {
                'num' => !preg_match(self::NUMBER, $v) ? "$label must be a number."
                    : (is_numeric($f['dec'] ?? '') && strlen(explode('.', $v)[1] ?? '') > (int) $f['dec'] ? "$label is recorded with at most {$f['dec']} decimal places." : null),
                'date' => !preg_match('/^\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}$/D', $v) ? "$label must be a date such as 05 Mar 2026."
                    : (parseDay($v)->format('Y-m-d') > gmdate('Y-m-d', time() + 14 * 3600) ? "$label cannot be a future date." : null),
                'time' => preg_match(self::TIME, $v) ? null : "$label must be a time such as 14:05.",
                'tick' => $v === 'Ticked' ? null : "$label must be ticked.",
                'text' => mb_strlen($v) > 300 ? "$label is longer than 300 characters." : null,
                default => $this->offered($f, $v) ? null : "$v is not an active value of $label.",
            };
            if ($why) {
                return [$why, []];
            }
        }
        return [null, $flags];
    }

    /** Whether a list offers this value. A list that was never saved is not known here; equipment is checked with the register. */
    private function offered(array $f, string $v): bool
    {
        $src = $this->text($f['src'] ?? '');
        $active = fn(string $coll, string $state) => array_filter($this->rows($coll), fn($r) => ($r['status'] ?? '') === $state);
        $list = match ($f['t'] ?? '') {
            'dd' => $f['opts'] ?? [],
            'yn' => ['Yes', 'No', 'NA'],
            'mst' => is_array($m = $this->master($src)) ? array_column(array_filter($m, fn($x) => !empty($x['active'])), 'v') : null,
            'mdt' => $this->rows('mdRecs') ? array_map(fn($r) => $r['id'] . ' ' . $r['name'], array_filter($active('mdRecs', 'Active'), fn($r) => ($r['type'] ?? null) === $src)) : null,
            'emp' => $this->rows('mdEmp') ? array_column($active('mdEmp', 'Active'), 'name') : null,
            'batch' => array_column($active('bpBatch', 'In progress'), 'batchNo'),
            default => null,
        };
        return $list === null || in_array($v, $list, true);
    }

    private function master(string $list): mixed
    {
        $body = run($this->db, "SELECT body FROM record_store WHERE doc_id = 'V~msMasters' AND deleted = 0")->fetchColumn();
        return $body ? json_decode($body, true)[$list] ?? null : null;
    }

    private function in(array $format, string $who): bool
    {
        return in_array(($this->dept)($who), [$format['dept'] ?? '', 'Quality Assurance'], true);
    }

    private function uses(array $format, string $who): bool
    {
        return $who !== '' && $this->in($format, $who) && (($this->can)($who, 'raise') || ($this->can)($who, 'execute'));
    }

    // ---- particle monitoring

    private function lineRecord(?array $old, array $new): ?string
    {
        if ($old && ($old['kind'] ?? null) !== ($new['kind'] ?? null)) {
            return $this->text($new['id'] ?? '') . ' cannot become another kind of record.';
        }
        return match ($new['kind'] ?? '') {
            'nvpc' => $this->particles($old, $new),
            'cln' => $this->cleaning($old, $new),
            default => null,
        };
    }

    private function particles(?array $old, array $new): ?string
    {
        $id = $this->text($new['id'] ?? '');
        $rest = ($new['cond'] ?? '') === 'At rest';
        $points = $rest ? ['rest'] : ['ini', 'end'];
        $had = is_array($old['locs'] ?? null) ? $old['locs'] : [];
        $has = is_array($new['locs'] ?? null) ? $new['locs'] : [];
        if ($old && ($this->changed(['cond', 'bid', 'start'], $old, $new) || array_diff_key($had, $has))) {
            return "The condition, the batch and the readings of $id cannot be taken back.";
        }
        if ($old && ($old['status'] ?? '') !== 'In progress') {
            return $this->changed(['locs', 'exc', 'dev', 'end'], $old, $new) ? "The readings of $id are closed." : null;
        }
        $worst = ['Within' => 0, 'Alert' => 0, 'Action' => 0];
        $open = 0;
        $records = fn(string $who) => (($this->can)($who, 'raise') || ($this->can)($who, 'execute')) && ($this->signs)($who);
        foreach ($has as $code => $loc) {
            $was = $had[$code] ?? null;
            $r = is_array($loc['r'] ?? null) ? $loc['r'] : [];
            if (!preg_match(self::LOCATIONS, (string) $code)) {
                return "$code is not a monitoring location.";
            }
            if (($loc['s'] ?? '') === 'N') {
                if ($loc !== $was && (!empty($was['r']) || mb_strlen(trim($this->text($loc['why'] ?? ''))) < 10 || !$records($this->text($loc['by'] ?? '')))) {
                    return "$code of $id has readings already, or needs a reason of at least ten characters why it was not sampled.";
                }
                continue;
            }
            if (array_diff_key($was['r'] ?? [], $r) || array_diff(array_keys($r), $points) || (isset($r['end']) && !isset($r['ini']))) {
                return "The readings of $code in $id do not fit the condition, or one is missing.";
            }
            foreach ($r as $point => $x) {
                $before = $was['r'][$point] ?? null;
                if ($x !== $before) {
                    [$small, $large] = [$x['v05'] ?? null, $x['v50'] ?? null];
                    if (!is_int($small) || !is_int($large) || $small < 0 || $large < 0) {
                        return "Both counts of $code in $id are whole numbers of particles.";
                    }
                    $limits = $rest || $code === self::GRADE_A ? self::REST : self::OPERATION;
                    $result = $small > $limits[0][1] || $large > $limits[1][1] ? 'Action' : ($small > $limits[0][0] || $large > $limits[1][0] ? 'Alert' : 'Within');
                    if (($x['e'] ?? '') !== $result) {
                        return "$code of $id: $small and $large particles are " . ($result === 'Within' ? 'within the limits.' : 'above the ' . strtolower($result) . ' level.');
                    }
                    if (!$records($this->text($x['by'] ?? ''))) {
                        return "The reading of $code in $id is signed by a person with the Raise or Execute permission.";
                    }
                    [$then, $now] = [$this->items($before, 'corr'), $this->items($x, 'corr')];
                    $added = array_slice($now, count($then));
                    if (array_slice($now, 0, count($then)) !== $then || ($before && (!$added || ($added[0]['was'] ?? null) !== $before['v05'] . ' / ' . $before['v50']))
                        || array_filter($added, fn($c) => mb_strlen(trim($this->text($c['why'] ?? ''))) < 10)) {
                        return "A correction of $code in $id keeps the first reading and gives a reason of at least ten characters.";
                    }
                }
                $worst[$x['e'] ?? 'Within'] = ($worst[$x['e'] ?? 'Within'] ?? 0) + 1;
            }
            $open += count($r) < count($points) ? 1 : 0;
        }
        if (($new['status'] ?? '') === 'In progress') {
            return null;
        }
        if ($open || count($has) < 23) {
            return "Every location of $id needs its readings, or the reason why it was not sampled, before the data is exported.";
        }
        if ($worst['Alert'] + $worst['Action'] && mb_strlen(trim($this->text($new['exc'] ?? ''))) < 10) {
            return "$id has readings above the alert level. Write the excursion details, at least ten characters.";
        }
        if ($worst['Action'] && !array_filter($this->rows('dvRecs'), fn($d) => ($d['id'] ?? null) === ($new['dev'] ?? '') && ($d['status'] ?? '') !== 'Rejected')) {
            return "$id has readings above the action level. Enter the deviation raised for it.";
        }
        return null;
    }

    // ---- cleaning and sanitization

    /** Each room has blocks (area with WFI, disinfection, equipment, floor last), each block has stages, and each stage has items ticked in order. */
    private function cleaning(?array $old, array $new): ?string
    {
        $id = $this->text($new['id'] ?? '');
        $format = json_decode((string) file_get_contents(__DIR__ . '/cleaning.json'), true, 512, JSON_THROW_ON_ERROR);
        $had = is_array($old['bl'] ?? null) ? $old['bl'] : [];
        $has = is_array($new['bl'] ?? null) ? $new['bl'] : [];
        if ($old === null) {
            foreach ($this->rows('lfRecs') as $r) {
                if (($r['kind'] ?? '') === 'cln' && ($r['date'] ?? null) === ($new['date'] ?? null) && ($r['id'] ?? null) !== $id) {
                    return $this->text($r['id'] ?? '') . ' is already the cleaning record for ' . $this->text($r['date'] ?? '') . '.';
                }
            }
            if (!$this->recent($new['date'] ?? null)) {
                return "$id can only be started for today.";
            }
            if (!$this->cleans($this->text($new['by'] ?? ''))) {
                return "$id is started by a person with the Raise or Execute permission.";
            }
        } elseif ($this->changed(['fmt', 'date', 'area', 'by'], $old, $new) || array_diff_key($had, $has)) {
            return "The date, the area and the blocks of $id cannot be taken back.";
        }

        $closed = 0;
        $blocks = [];
        foreach ($format['rooms'] as $ri => $room) {
            foreach ($room['blocks'] as $bi => $b) {
                $blocks["$ri.$bi"] = $b + ['room' => $room['room'], 'ri' => $ri];
                $closed += $this->closed($has["$ri.$bi"] ?? null) ? 1 : 0;
            }
        }
        foreach ($has as $key => $x) {
            if ($x === ($had[$key] ?? null)) {
                continue;
            }
            if (!isset($blocks[$key]) || !is_array($x)) {
                return "$id has no block $key.";
            }
            if ($why = $this->block($format, $blocks, (string) $key, $old, $new, $had, $has)) {
                return "$id, {$blocks[$key]['room']}, {$blocks[$key]['title']}: $why";
            }
        }
        if (($new['status'] ?? '') === 'Completed' && ($old['status'] ?? '') !== 'Completed' && $closed < count($blocks)) {
            return "$id is completed when every block is checked or not applicable: $closed of " . count($blocks) . ' are.';
        }
        return null;
    }

    private function block(array $format, array $blocks, string $key, ?array $old, array $new, array $had, array $has): ?string
    {
        $b = $blocks[$key];
        $was = $had[$key] ?? [];
        $x = $has[$key];
        if ($this->closed($was)) {
            return 'this block is already ' . (empty($was['chk']) ? 'not applicable' : 'checked') . '.';
        }
        [$then, $now] = [$this->items($was, 'st'), $this->items($x, 'st')];
        if (!empty($x['na'])) {
            if ($b['t'] !== 'eq' || $now || $then || !empty($x['chk'])) {
                return 'only equipment that was not started can be not applicable. Area cleaning is always done.';
            }
            if (mb_strlen(trim($this->text($x['na']['why'] ?? ''))) < 10) {
                return 'give the reason why it is not applicable, at least ten characters.';
            }
            $by = $this->text($x['na']['by'] ?? '');
            return $this->cleans($by) && ($this->signs)($by) ? null : 'not applicable is signed by a person with the Raise or Execute permission.';
        }

        if (count($now) < count($then) || count($now) > $b['stages']) {
            return "this block has {$b['stages']} stages, and none is taken back.";
        }
        $ticked = 0;
        foreach ($now as $i => $s) {
            $before = $then[$i] ?? null;
            if ($s === $before) {
                continue;
            }
            [$n, $m] = [$s['n'] ?? null, $before['n'] ?? 0];
            if (!empty($before['end']) || !is_int($n) || $n < max(1, $m) || $n > $b['items'] || ($before && ($s['start'] ?? null) !== ($before['start'] ?? null))) {
                return 'a signed stage, a ticked item or a start time cannot be changed.';
            }
            if (!$before && parseDay($s['start'] ?? null) != parseDay($new['date'] ?? null)) {
                return 'entries are made on the day of cleaning.';
            }
            if ($i > 0 && (empty($now[$i - 1]['end']) || (empty($then[$i - 1]['end']) && !$this->before($now[$i - 1]['end'], $s['start'] ?? null)))) {
                return "finish stage $i first.";
            }
            $ticked += $n - $m;
            if (!empty($s['end'])) {
                $by = $this->text($s['by'] ?? '');
                if ($n < $b['items']) {
                    return "tick every item in order first: $n of {$b['items']} done.";
                }
                if (!$this->cleans($by) || !($this->signs)($by)) {
                    return 'the cleaning is signed as done by a person with the Raise or Execute permission.';
                }
            }
        }
        if ($ticked) {
            // The app writes a line in the history for each item, at the moment it is ticked.
            $lines = array_filter(array_slice($this->items($new, 'hist'), count($this->items($old, 'hist'))), fn($h) => $this->cleans($this->text($h['who'] ?? ''))
                && parseDay($h['when'] ?? null) == parseDay($new['date'] ?? null) && str_starts_with($this->text($h['text'] ?? ''), "{$b['room']}, {$b['title']}: ticked "));
            if (!$this->recent($new['date'] ?? null) || count($lines) < $ticked) {
                return 'items are ticked one by one on the day of cleaning, by a person with the Raise or Execute permission.';
            }
        }
        if ($then ? $this->changed(['pre', 'dis', 'dlot', 'disWhy'], $was, $x) : ($now && ($why = $this->start($format, $blocks, $key, $new, $had, $has)))) {
            return $why ?? 'what was entered at the start cannot be changed.';
        }

        if (!empty($x['chk'])) {
            $by = $this->text($x['chk']['by'] ?? '');
            if (!$this->done($b, $x)) {
                return 'this block is not waiting for a check.';
            }
            if (in_array($by, array_column($now, 'by'), true)) {
                return "$by did this cleaning and cannot check it.";
            }
            if (!($this->can)($by, 'review') || !($this->signs)($by)) {
                return 'the cleaning is checked by a second person with the Review permission, who signs for it.';
            }
        }
        return null;
    }

    /** Why the first item of a block cannot be ticked yet, or null. */
    private function start(array $format, array $blocks, string $key, array $new, array $had, array $has): ?string
    {
        $b = $blocks[$key];
        $x = $has[$key];
        $start = $x['st'][0]['start'] ?? null;
        if ($b['confirm'] !== '' && ($x['pre'] ?? '') !== 'Yes') {
            return "confirm first: {$b['confirm']}.";
        }
        $others = array_filter($blocks, fn($o, $k) => $o['ri'] === $b['ri'] && $k !== $key, ARRAY_FILTER_USE_BOTH);
        if ($b['t'] === 'dis') {
            foreach ($others as $k => $o) {
                $end = $has[$k]['st'][$o['stages'] - 1]['end'] ?? null;
                if ($o['t'] === 'wfi' && (!$this->done($o, $has[$k] ?? null) || (!$this->done($o, $had[$k] ?? null) && !$this->before($end, $start)))) {
                    return 'clean the area with WFI before the disinfection.';
                }
            }
            $agent = $this->text($x['dis'] ?? '');
            if (!in_array($agent, $format['disinfectants'], true) || mb_strlen(trim($this->text($x['dlot'] ?? ''))) < 3) {
                return 'enter the disinfectant used and the batch number of its solution.';
            }
            [$last, $day] = $this->lastDisinfectant($new, $b['ri']);
            if ($last === $agent && mb_strlen(trim($this->text($x['disWhy'] ?? ''))) < 10) {
                return "$agent was used in this room on $day. Rotate the disinfectant, or give the reason for using it again (at least ten characters).";
            }
        }
        if ($b['t'] === 'fin') {
            $open = array_filter($others, fn($o, $k) => !$this->closed($has[$k] ?? null) || (!$this->closed($had[$k] ?? null)
                && !$this->before(($has[$k]['chk'] ?? null ?: $has[$k]['na'] ?? null)['when'] ?? null, $start)), ARRAY_FILTER_USE_BOTH);
            if ($open) {
                return 'finish and check the other cleaning of the room before the SS accessories and floor: ' . implode('; ', array_column($open, 'title')) . '.';
            }
        }
        return null;
    }

    /** The disinfectant used in this room in the cleaning record before this one, and its date. */
    private function lastDisinfectant(array $new, int $room): array
    {
        $earlier = array_filter($this->rows('lfRecs'), fn($r) => ($r['kind'] ?? '') === 'cln' && ($r['id'] ?? null) !== ($new['id'] ?? null) && ($r['date'] ?? null) !== ($new['date'] ?? null));
        usort($earlier, fn($p, $q) => parseDay($q['date'] ?? null) <=> parseDay($p['date'] ?? null));
        foreach (is_array($earlier[0]['bl'] ?? null) ? $earlier[0]['bl'] : [] as $key => $x) {
            if ((int) $key === $room && !empty($x['dis'])) {
                return [$x['dis'], $this->text($earlier[0]['date'] ?? '')];
            }
        }
        return [null, ''];
    }

    private function closed(mixed $block): bool
    {
        return !empty($block['chk']) || !empty($block['na']);
    }

    /** Every stage of the block is signed as done. */
    private function done(array $b, mixed $block): bool
    {
        $stages = $this->items(is_array($block) ? $block : null, 'st');
        return count($stages) === $b['stages'] && !array_filter($stages, fn($s) => empty($s['end']));
    }

    /** Two times in one save come from one device, so they can be compared. */
    private function before(mixed $first, mixed $then): bool
    {
        [$first, $then] = [strtotime($this->text($first)), strtotime($this->text($then))];
        return $first !== false && $then !== false && $first <= $then;
    }

    private function cleans(string $who): bool
    {
        return ($this->can)($who, 'raise') || ($this->can)($who, 'execute');
    }

    // ---- helpers

    private function changed(array $keys, array $old, array $new): bool
    {
        foreach ($keys as $k) {
            if (($old[$k] ?? null) !== ($new[$k] ?? null)) {
                return true;
            }
        }
        return false;
    }

    /** Today, wherever the person is, or the two days before for work saved after a lost connection. */
    private function recent(mixed $when): bool
    {
        $day = parseDay($when)?->format('Y-m-d');
        return $day !== null && $day >= gmdate('Y-m-d', time() - 60 * 3600) && $day <= gmdate('Y-m-d', time() + 14 * 3600);
    }

    private function formatOf(string $coll, mixed $id, mixed $ver): ?array
    {
        foreach ($this->rows($coll) as $r) {
            if ($id !== null && ($r['id'] ?? null) === $id && ($r['ver'] ?? null) === $ver) {
                return $r;
            }
        }
        return null;
    }

    private function items(?array $record, string $key): array
    {
        return is_array($record[$key] ?? null) ? array_values(array_filter($record[$key], 'is_array')) : [];
    }

    private function rows(string $coll): array
    {
        return array_values(array_filter(savedRecords($this->db, $coll), 'is_array'));
    }

    private function blank(mixed $v): bool
    {
        return trim($this->text($v)) === '';
    }

    private function text(mixed $v): string
    {
        return is_scalar($v) ? (string) $v : '';
    }
}
