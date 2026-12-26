<?php
// The order of the steps, and the training needed for them. The tables follow the app (assets/eqms-app.js): a step is in
// them when a button in the app makes it. A record can only be saved in a state that follows from the saved one.
declare(strict_types=1);

final class Workflow
{
    private const VERSIONED = ['Draft' => ['Review'], 'Review' => ['QA approval', 'Draft'], 'QA approval' => ['Effective', 'Draft'],
        'Effective' => ['Superseded', 'Retired'], 'Superseded' => [], 'Retired' => []];
    private const FINDING = ['Uploaded' => ['Accepted', 'Rejected', 'Superseded'], 'Accepted' => ['Superseded'], 'Rejected' => [], 'Superseded' => []];
    private const EFFECT = ['Planned' => ['Recorded', 'Cancelled'], 'Returned' => ['Recorded', 'Cancelled'],
        'Recorded' => ['Returned', 'Verified *'], 'Not required' => [], 'Cancelled' => [], 'Verified *' => []];
    private const PROTOCOL = ['Draft' => ['In review'], 'In review' => ['In QA approval', 'Draft'], 'In QA approval' => ['Approved', 'Draft'], 'Approved' => []];

    /**
     * collection or collection.part => [states a new one may start in, state => the states that may follow].
     * '*' stands for any text; a disposition list can be edited in Masters. part[] is a list, part{} a map.
     */
    private const FLOWS = [
        'dvRecs' => [['Draft'], ['Draft' => ['Initial approval'], 'Initial approval' => ['QA review', 'Draft'],
            'QA review' => ['Senior management', 'Actions', 'Closed', 'Draft', 'Rejected'], 'Senior management' => ['Actions', 'Closed', 'QA review'],
            'Actions' => ['Verification'], 'Verification' => ['Closed', 'Actions'], 'Closed' => [], 'Rejected' => []]],
        'invRecs' => [['Draft'], ['Draft' => ['Review'], 'Review' => ['QA approval', 'Draft'], 'QA approval' => ['Approved', 'Draft'],
            'Approved' => ['Draft']]], // an approved interim report is reopened as the final one
        'crRecs' => [['Draft'], ['Draft' => ['Coordinator approval'], 'Coordinator approval' => ['QA approval', 'Draft'], 'QA approval' => ['Implementation', 'Draft'],
            'Implementation' => ['Verification'], 'Verification' => ['Effectiveness check', 'Closed', 'Implementation'],
            'Effectiveness check' => ['Closed', 'Implementation'], 'Closed' => []]],
        'ncReqs' => [['Change owner review'], ['Change owner review' => ['Initial QA review', 'Implementation', 'Withdrawn'],
            'Initial QA review' => ['Senior management', 'Regulatory approval', 'Implementation', 'Post-implementation review', 'Change owner review', 'Rejected', 'Withdrawn'],
            'Senior management' => ['Regulatory approval', 'Implementation', 'Change owner review'], 'Regulatory approval' => ['Implementation'],
            'Implementation' => ['Post-implementation review'], 'Post-implementation review' => ['QA closure', 'Implementation'],
            'QA closure' => ['Closed', 'Implementation'], 'Closed' => [], 'Rejected' => [], 'Withdrawn' => []]],
        'ncReqs.ev' => [['Planned', 'Not required'], self::EFFECT],
        'axAct' => [['Proposed'], ['Proposed' => ['Approved', 'Rejected'], 'Approved' => ['Done'], 'Done' => ['Verified', 'Approved'], 'Rejected' => [], 'Verified' => []]],
        'axEff' => [['Planned', 'Not required'], self::EFFECT],
        'mcRecs' => [['Logged'], ['Logged' => ['Investigation'], 'Investigation' => ['QA review'], 'QA review' => ['Closed', 'Investigation'], 'Closed' => []]],
        'rcRecs' => [['Proposed'], ['Proposed' => ['Classified'], 'Classified' => ['Approved'], 'Approved' => ['In progress'], 'In progress' => ['Closed'], 'Closed' => []]],
        'ooRec' => [['Phase 1'], ['Phase 1' => ['Phase 2', 'Final decision'], 'Phase 2' => ['Phase 3', 'Final decision'], 'Phase 3' => ['Final decision'],
            'Final decision' => ['Closed', 'Phase 1', 'Phase 2', 'Phase 3'], 'Closed' => []]],
        'otRec' => [['Assessment'], ['Assessment' => ['QA review'], 'QA review' => ['Closed', 'Assessment'], 'Closed' => []]],
        'liRec' => [['Reported'], ['Reported' => ['Investigation'], 'Investigation' => ['QA review'], 'QA review' => ['Closed', 'Investigation'], 'Closed' => []]],
        'csSamples' => [['Sampled, waiting for handover'], ['Sampled, waiting for handover' => ['Handed over, waiting for receipt'],
            'Handed over, waiting for receipt' => ['Received, waiting for storage'], 'Received, waiting for storage' => ['Stored, waiting for verification'],
            'Stored, waiting for verification' => ['Stored'], 'Stored' => ['Destroyed'], 'Destroyed' => []]],
        'csW' => [['Requested'], ['Requested' => ['Approved', 'Rejected'], 'Approved' => ['Issued', 'Rejected'], 'Issued' => ['Closed'], 'Rejected' => [], 'Closed' => []]],
        'supVen' => [['New'], ['New' => ['Questionnaire', 'Deleted'], 'Questionnaire' => ['Audit', 'Disqualified'], 'Audit' => ['Sampling', 'Disqualified', 'Questionnaire'],
            'Sampling' => ['Decision', 'Disqualified', 'Questionnaire'], 'Decision' => ['Qualified', 'Conditionally qualified', 'Disqualified', 'Questionnaire'],
            'Qualified' => ['Questionnaire', 'Disqualified'], 'Conditionally qualified' => ['Questionnaire', 'Disqualified', 'Qualified'],
            'Disqualified' => ['Questionnaire', 'Deleted'], 'Deleted' => []]],
        'supVen.docs[]' => [['Uploaded'], self::FINDING],
        'supMat' => [['Draft', 'Active'], ['Draft' => ['Active', 'Deleted'], 'Active' => ['Blocked', 'Deleted'], 'Blocked' => ['Active', 'Deleted'], 'Deleted' => []]],
        'supMat.ra' => [['Not assessed'], ['Not assessed' => ['Pending QA approval'], 'Pending QA approval' => ['Approved', 'Not assessed'], 'Approved' => ['Not assessed']]],
        'sqObs' => [['Open'], ['Open' => ['Response received', 'Closed'], 'Response received' => ['Closed'], 'Closed' => []]],
        'sqLots' => [['Received, under test', 'Quarantine, temperature excursion'], ['Received, under test' => ['Released', 'Rejected'],
            'Quarantine, temperature excursion' => [], 'Released' => [], 'Rejected' => []]],
        'sqChg' => [['Received'], ['Received' => ['Assessed'], 'Assessed' => ['Closed'], 'Closed' => []]],
        'sqTasks' => [['Sent'], ['Sent' => ['Submitted by the vendor'], 'Submitted by the vendor' => ['Accepted', 'Returned to the vendor'],
            'Returned to the vendor' => ['Submitted by the vendor'], 'Accepted' => []]],
        'epRecs' => [['In review'], ['In review' => ['QA approval', 'Returned', 'Cancelled'], 'QA approval' => ['Approved', 'In review', 'Returned'],
            'Returned' => ['In review', 'Cancelled'], 'Approved' => [], 'Cancelled' => []]],
        'epSetup.recipes[]' => [['Draft'], ['Draft' => ['Approved', 'Retired'], 'Approved' => ['Superseded', 'Retired'], 'Superseded' => [], 'Retired' => []]],
        'epSetup.loads[]' => [['Draft'], ['Draft' => ['Approved', 'Retired'], 'Approved' => ['Retired'], 'Retired' => []]],
        'utEx' => [['Open'], ['Open' => ['Closed'], 'Closed' => []]],
        'drfReqs' => [['Requested'], ['Requested' => ['Reviewed', 'Rejected'], 'Reviewed' => ['Approved', 'Rejected'], 'Approved' => ['Completed', 'Rejected'],
            'Completed' => [], 'Rejected' => []]],
        'icReqs' => [['Requested'], ['Requested' => ['Approved', 'Rejected'], 'Approved' => ['Issued', 'Rejected'], 'Issued' => ['Returned'], 'Returned' => [], 'Rejected' => []]],
        'dmsHdrs' => [['Draft'], ['Draft' => ['QA approval'], 'Returned' => ['QA approval'], 'QA approval' => ['Effective', 'Returned'],
            'Effective' => ['Superseded'], 'Superseded' => []]],
        'trQuals' => [['Pending QA approval'], ['Pending QA approval' => ['Qualified', 'Rejected'], 'Qualified' => ['Revoked'], 'Rejected' => [], 'Revoked' => []]],
        'qns' => [['Draft'], ['Draft' => ['In review'], 'In review' => ['In approval', 'Draft'], 'In approval' => ['Effective', 'Draft'], 'Effective' => ['Retired'], 'Retired' => []]],
        'jds' => [['Draft'], ['Draft' => ['In review'], 'In review' => ['Dept approval', 'Draft'], 'Dept approval' => ['QA approval', 'Draft'],
            'QA approval' => ['Effective', 'Draft'], 'Effective' => ['Obsolete'], 'Obsolete' => []]],
        'lbRec' => [['Draft'], self::VERSIONED],
        'bpMbr' => [['Draft'], self::VERSIONED],
        'mdBom' => [['Draft'], self::VERSIONED],
        'cbProt' => [['Draft'], self::VERSIONED],
        'mfProt' => [['Draft'], self::VERSIONED],
        'fdFmts' => [['Draft'], self::VERSIONED],
        'fdLogs' => [['Active'], ['Active' => ['Closed'], 'Closed' => []]],
        'lfRecs' => [['Active', 'In progress'], ['Active' => [], 'In progress' => ['Data exported', 'Completed'], 'Data exported' => ['Witnessed'],
            'Witnessed' => ['Reviewed by production'], 'Reviewed by production' => ['Approved'], 'Approved' => [], 'Completed' => []]],
        'bpPo' => [['Received'], ['Received' => ['Batch record created', 'Rejected'], 'Batch record created' => [], 'Rejected' => []]],
        'bpLots' => [['Quarantine'], ['Quarantine' => ['Released', 'Rejected'], 'Released' => [], 'Rejected' => []]],
        // A deviation, OOS, OOT or laboratory investigation puts a batch on hold, and gives it back in its earlier state.
        'bpBatch' => [['In progress'], ['In progress' => ['QA review', 'On hold'], 'QA review' => ['Released', 'Rejected', 'On hold', 'In progress', '*'],
            'On hold' => ['In progress', 'QA review', 'Rejected'], 'Released' => [], 'Rejected' => []]],
        'cbBank' => [['In quarantine'], ['In quarantine' => ['Under test'], 'Under test' => ['QA release'], 'QA release' => ['Released', 'Rejected', 'On hold', '*'],
            'Released' => [], 'Rejected' => [], 'On hold' => []]],
        'cbLib' => [['Draft'], ['Draft' => ['Active', 'Retired'], 'Active' => ['Retired'], 'Retired' => []]],
        'mfSched' => [['Planned'], ['Planned' => ['Executed', 'Cancelled'], 'Executed' => [], 'Cancelled' => []]],
        'mfRun' => [['Filling'], ['Filling' => ['Incubation'], 'Incubation' => ['QA review'], 'QA review' => ['Released', 'Failed', 'Rejected', 'On hold', '*'],
            'Released' => [], 'Failed' => [], 'Rejected' => [], 'On hold' => []]],
        'vpProj.docs{}' => [['Draft'], self::PROTOCOL],
        'vpProj.prots[].pre' => [['Draft'], self::PROTOCOL],
        'vpProj.prots[].post' => [['Draft'], self::PROTOCOL],
        'vpProj.eres' => [['Draft'], ['Draft' => ['In review'], 'Returned' => ['In review'], 'In review' => ['Approved', 'Returned'], 'Approved' => []]],
        'vtTpls' => [['Draft'], ['Draft' => ['In review'], 'In review' => ['Reviewed', 'Draft'], 'Reviewed' => ['Effective', 'Draft'],
            'Effective' => ['Superseded', 'Obsolete'], 'Superseded' => [], 'Obsolete' => []]],
        'vtDocs.ex' => [['Prepared', 'Approved for execution'], ['Prepared' => ['Approved for execution'], 'Approved for execution' => ['In execution'],
            'In execution' => ['Executed'], 'Executed' => ['Execution reviewed', 'In execution'],
            'Execution reviewed' => ['Approved after execution', 'In execution'], 'Approved after execution' => []]],
        'schPlans' => [['In review'], ['In review' => ['QA approval', 'Returned'], 'QA approval' => ['Effective', 'Returned'], 'Returned' => ['In review'],
            'Effective' => ['Superseded', 'Retired'], 'Superseded' => [], 'Retired' => []]],
        'schOcc' => [['Planned'], ['Planned' => ['Executed', 'Missed', 'Cancelled', 'Verified'], 'Executed' => ['Verified'], 'Missed' => [], 'Cancelled' => [], 'Verified' => []]],
        'schTpl' => [['Draft'], ['Draft' => ['In review'], 'Returned' => ['In review'], 'In review' => ['QA approval', 'Returned'], 'QA approval' => ['Effective', 'Returned'],
            'Effective' => ['Superseded', 'Retired'], 'Superseded' => [], 'Retired' => []]],
        'schRep' => [['In review'], ['In review' => ['QA approval', 'Returned'], 'QA approval' => ['Approved', 'Returned'], 'Returned' => ['In review'], 'Approved' => []]],
        'mdTypes' => [['Draft'], ['Draft' => ['Active', 'Retired'], 'Active' => ['Retired'], 'Retired' => []]],
        'mdRecs' => [['Draft', 'Active'], ['Draft' => ['Active', 'Retired'], 'Active' => ['Retired'], 'Retired' => []]],
        'mdEmp' => [['Active'], ['Active' => ['Separated'], 'Separated' => []]],
        'dpProj' => [['In development'], ['In development' => ['On hold', 'Ready for launch'], 'Ready for launch' => ['On hold'], 'On hold' => ['In development']]],
        'fxBat' => [['Planned'], ['Planned' => ['Filling'], 'Filling' => ['Filled', 'Quarantine'], 'Filled' => ['Inspected', 'Inspected, quarantine', 'Rejected'],
            'Quarantine' => ['Inspected, quarantine', 'Rejected'], 'Inspected' => ['Released', 'Rejected'], 'Inspected, quarantine' => ['Released', 'Rejected'],
            'Released' => [], 'Rejected' => []]],
        'cmRecs' => [['Draft'], ['Draft' => ['Submitted'], 'Submitted' => ['Approved', 'Draft'], 'Approved' => []]],
        'tcTrial' => [['Not started'], ['Not started' => ['Enrolling'], 'Enrolling' => ['Closed to enrolment'], 'Closed to enrolment' => ['Completed', 'Enrolling'], 'Completed' => []]],
    ];

    /** Leaving one of these states takes this permission, unless the record is returned, held, withdrawn or replaced. */
    private const DECIDES = ['QA approval' => 'approveQa', 'QA review' => 'approveQa', 'QA release' => 'approveQa', 'Pending QA approval' => 'approveQa',
        'Initial QA review' => 'approveQa', 'QA closure' => 'approveQa', 'In approval' => 'approveQa', 'Senior management' => 'smReview'];
    private const NOT_A_DECISION = ['Draft', 'Returned', 'In review', 'In progress', 'On hold', 'Change owner review', 'Investigation', 'Assessment',
        'Withdrawn', 'Cancelled', 'Superseded', 'QA review', 'Phase 1', 'Phase 2', 'Phase 3'];
    /** A state with something to approve, check or decide. It is always saved by itself, and never passed in one go. */
    private const GATE = '/approv|review|QA|release|manage|verif|witness|check|decision|quarantine|quality/i';

    private const OTHER_PERSON = ['lbRec', 'bpMbr', 'cbProt', 'mfProt', 'mdBom', 'fdFmts', 'schPlans', 'schRep', 'epRecs', 'jds'];

    /** Where a record says who carried out the work, as the path of the name in it. These people need current training. */
    private const PERFORMED = [
        'bpBatch' => '/^steps\.done\.(corr\.|ver\.)?by$/', 'csSamples' => '/^(by|ho\.by|loadBy|insp\.by)$/', 'csW' => '/^(by|issuedBy|closedBy)$/',
        'cbBank' => '/^(by|tests\.r\.by|moves\.by|recons\.by)$/', 'mfSched' => '/^resch\.by$/', 'mfRun' => '/^(by|(ints|fill|inc|insp)\.by|inc\.p[12]\.by)$/',
        'ooRec' => '/^(by|rv1\.by|results\.who)$/', 'otRec' => '/^by$/', 'otPar' => '/^man\.who$/', 'liRec' => '/^reporter$/',
        'vpProj' => '/^prots\.tests\.runs\.by$/', 'vtDocs' => '/^ex\.(rows|na)\..+\.by$/', 'ncReqs' => '/^(acts\.done\.who|ev\.recBy)$/',
        'axAct' => '/^done\.who$/', 'axEff' => '/^recBy$/', 'fdLogs' => '/^entries\.(corr\.)?by$/', 'lbBook' => '/^entries\.by$/',
        'lfRecs' => '/^(rows\.(st|en)By|sig\.exp\.by|bl\.[^.]+\.(st|na)\.by|locs\.[^.]+\.(by|r\.[^.]+\.(corr\.)?by))$/',
        'epRecs' => '/^(by|rv\.by)$/', 'schOcc' => '/^exec\.by$/', 'schRep' => '/^by$/', 'eqList' => '/^(cals|pms)\.by$/', 'utRes' => '/^by$/',
        'mcRecs' => '/^subBy$/', 'fxBat' => '/^startBy$/',
    ];
    /** Work that shows only in the history of the record when it moves on to this state. */
    private const PERFORMED_STEP = ['cbBank' => ['Under test', 'QA release'], 'mfRun' => ['QA review'], 'ooRec' => ['Phase 3', 'Final decision']];

    /** kind of training => its steps, by who takes them; a number is the supervised runs that a trainer logs. */
    private const TRAINING = ['Document reading' => ['trainee'], 'Induction' => ['trainer', 'quiz'], 'Periodic' => ['trainee', 'quiz'],
        'Initial on the job' => ['trainer', 3, 'quiz', 'trainer', 'qa'], 'On the job' => ['trainer', 1, 'trainer']];
    private const STAGE_ROLE = ['Author' => 'edit', 'Reviewer' => 'review', 'Department head' => 'approveDept', 'QA approver' => 'approveQa'];

    /**
     * @param Closure(string, string): bool $can     whether this person has this permission
     * @param Closure(string): bool         $signed  whether this person is signed in here, or has just signed
     * @param string                        $user    who is signed in
     */
    public function __construct(private PDO $db, private array $users, private Closure $can, private Closure $signed, private string $user)
    {
    }

    /** Why this state of a record cannot follow the saved one, or null. */
    public function step(string $coll, ?array $old, array $new): ?string
    {
        foreach (self::FLOWS as $where => [$starts, $next]) {
            if ($where !== $coll && !str_starts_with($where, "$coll.")) {
                continue;
            }
            $parts = $where === $coll ? [] : explode('.', substr($where, strlen($coll) + 1));
            $before = $old === null ? [] : $this->states($old, $parts);
            foreach ($this->states($new, $parts) as $key => $to) {
                $from = $before[$key] ?? null;
                if ($coll === 'ncReqs' && !$parts) { // the name of this state in records from before version b60
                    [$from, $to] = array_map(fn($s) => $s === 'QA review' ? 'Initial QA review' : $s, [$from, $to]);
                }
                if ($from === $to) {
                    continue;
                }
                $id = $this->label($new);
                if ($from === null) {
                    if (!in_array($to, $starts, true) && !$this->twoSteps($starts, $next, $to, $old, $new, !$parts)) {
                        return "$id is new, so it starts as {$starts[0]}, not as $to.";
                    }
                    continue;
                }
                $known = $this->match($from, array_keys($next));
                if ($known === null) {
                    // A state from a disposition list that somebody edited: it is final. Anything else predates these rules.
                    if (array_filter($next, fn($list) => in_array('*', $list, true))) {
                        return "$id is $from, and that is final.";
                    }
                    continue;
                }
                if ($this->match($to, $next[$known]) !== null) {
                    $permission = $parts || ($coll === 'crRecs' && $to === 'Implementation' ? false : ($from === 'QA closure' && $to === 'Implementation') || in_array($to, self::NOT_A_DECISION, true))
                        ? null : self::DECIDES[$from] ?? null;
                    if ($permission !== null) {
                        $who = $this->actor($old, $new);
                        if ($who === null || !($this->can)($who, $permission)) {
                            return ($who ?? 'This person') . " does not have the permission to take $id from $from to $to.";
                        }
                        if ($who === ($new[$coll === 'jds' ? 'prep' : 'by'] ?? null) && in_array($coll, self::OTHER_PERSON, true)) {
                            return "The author of $id cannot give this approval.";
                        }
                    }
                } elseif (!$this->twoSteps($next[$known], $next, $to, $old, $new, !$parts)) {
                    return !$next[$known] ? "$id is $from, and that is final." : ($to === '' ? "$id has lost its status."
                        : "$id cannot go from $from to $to. Next can be: " . str_replace(' *', '', implode(', ', array_diff($next[$known], ['*']))) . '.');
                }
            }
        }
        return match ($coll) {
            'trRecs' => $this->trainingStep($old, $new),
            'dcDocs' => $this->documentStep($old, $new),
            default => null,
        };
    }

    /**
     * The history of a record only grows. Another beginning is another record: two people got the same number at the same moment.
     * A missing line means that this copy was made before somebody else's step, and would undo it.
     */
    public function history(string $coll, ?array $old, array $new): ?string
    {
        if (!isset(self::FLOWS[$coll]) && !in_array($coll, ['trRecs', 'dcDocs', 'eqList', 'bpEqSt'], true)) {
            return null;
        }
        $key = $coll === 'dcDocs' ? 'log' : 'hist';
        $had = $old[$key] ?? null;
        if (!is_array($had) || !$had) {
            return null;
        }
        $has = is_array($new[$key] ?? null) ? $new[$key] : [];
        if ($has && $has[0] !== $had[0]) {
            return $this->label($new) . ' was just created by someone else. Do it again to get the next number.';
        }
        return array_slice($has, 0, count($had)) === $had ? null
            : $this->label($new) . ' was changed by someone else at the same moment, or its history was altered. Do your step again.';
    }

    /**
     * The app saves about a second after a change. Somebody quick can take two steps in that time, and then only the second
     * state arrives. That is fine if nothing had to be decided in between, and the history of the record shows both.
     */
    private function twoSteps(array $firsts, array $next, string $to, ?array $old, array $new, bool $whole): bool
    {
        if (!$whole || !is_array($new['hist'] ?? null) || count($new['hist']) < count($old['hist'] ?? []) + 2) {
            return false;
        }
        foreach ($firsts as $first) {
            if (!preg_match(self::GATE, $first) && isset($next[$first]) && in_array($to, $next[$first], true)) {
                return true;
            }
        }
        return false;
    }

    /** Who made this change: the newest line of the history, or in records without one the person who is signed in. */
    private function actor(?array $old, array $new): ?string
    {
        return isset($new['hist']) && count($new['hist']) > count($old['hist'] ?? []) ? $this->lastActor($old['hist'] ?? [], $new['hist']) : $this->user;
    }

    /** Whether a record is still in the state in which it was made, so that it can be dropped without a signature. */
    public function isFresh(string $coll, array $record): bool
    {
        return !isset(self::FLOWS[$coll]) || in_array($record['status'] ?? '', self::FLOWS[$coll][0], true);
    }

    /** @return array<string, string> the state of each part, by its name, version and place */
    private function states(array $v, array $parts): array
    {
        $found = ['' => $v];
        foreach ($parts as $part) {
            $deeper = [];
            foreach ($found as $key => $x) {
                $y = $x[rtrim($part, '[]{}')] ?? null;
                if (!is_array($y)) {
                    continue;
                }
                if ($part === rtrim($part, '[]{}')) {
                    $deeper["$key/$part"] = $y;
                    continue;
                }
                foreach ($y as $name => $item) {
                    if (is_array($item)) {
                        $deeper["$key/" . (str_ends_with($part, '[]') ? $this->text($item['id'] ?? $name) : $name)] = $item;
                    }
                }
            }
            $found = $deeper;
        }
        $out = [];
        foreach ($found as $key => $x) {
            if ($parts && !isset($x['status'])) {
                continue;
            }
            $out[$key . ($parts ? '|' . $this->text($x['ver'] ?? '') : '')] = $this->text($x['status'] ?? '');
        }
        return $out;
    }

    private function match(string $state, array $list): ?string
    {
        foreach ($list as $one) {
            if ($one === $state || $one === '*' || (str_ends_with($one, ' *') && str_starts_with($state, substr($one, 0, -1)))) {
                return $one;
            }
        }
        return null;
    }

    private function text(mixed $v): string
    {
        return is_scalar($v) ? (string) $v : '';
    }

    private function label(array $r): string
    {
        $id = $this->text($r['num'] ?? '') ?: ($this->text($r['id'] ?? '') ?: ($this->text($r['code'] ?? '') ?: 'The record'));
        return $id . (isset($r['ver']) && $this->text($r['ver']) !== '' ? ' v' . $this->text($r['ver']) : '');
    }

    // ---- training

    /** Why a person may not carry out this work, or null. */
    public function training(string $coll, ?array $old, array $new): ?string
    {
        $people = [];
        if (isset(self::PERFORMED[$coll])) {
            [$had, $has] = [[], []];
            $this->names($old ?? [], '', self::PERFORMED[$coll], $had);
            $this->names($new, '', self::PERFORMED[$coll], $has);
            foreach ($has as $key => [$name, $n]) {
                if ($n > ($had[$key][1] ?? 0)) {
                    $people[$name] = true;
                }
            }
        }
        $moved = ($new['status'] ?? null) !== ($old['status'] ?? null) && in_array($new['status'] ?? null, self::PERFORMED_STEP[$coll] ?? [], true)
            && !($coll === 'ooRec' && ($old['status'] ?? '') === 'Phase 1'); // that one is a review
        if ($moved || ($coll === 'mfSched' && $old === null) || ($coll === 'schPlans' && $old === null && (string) ($new['ver'] ?? '') === '1')) {
            $people[$this->lastActor($old['hist'] ?? [], $new['hist'] ?? []) ?? $this->user] = true;
        }
        foreach (array_keys($people) as $name) {
            if ($why = $this->overdue((string) $name)) {
                return $why;
            }
        }
        return null;
    }

    /** Why this person's training stops them, or null. The same rule as the app: something assigned is past its due date. */
    public function overdue(string $name): ?string
    {
        // The app goes by the date on the person's computer. This is the earliest date it can be anywhere.
        $today = gmdate('Y-m-d', time() - 12 * 3600);
        $late = [];
        foreach ($this->rows('trRecs') as $t) {
            $due = parseDay($t['due'] ?? null);
            if (($t['person'] ?? '') === $name && empty($t['done']) && empty($t['void']) && $due && $due->format('Y-m-d') < $today) {
                $late[] = $this->text($t['id'] ?? '') . ' ' . $this->text($t['mod'] ?? '');
            }
        }
        return $late ? "$name has overdue training (" . implode(', ', $late) . '). GMP work is blocked until it is completed.' : null;
    }

    private function names(mixed $v, string $path, string $pattern, array &$out): void
    {
        if (!is_array($v)) {
            if (is_string($v) && isset($this->users[$v]) && preg_match($pattern, $path)) {
                $out["$path=$v"] = [$v, ($out["$path=$v"][1] ?? 0) + 1];
            }
            return;
        }
        if (!empty($v['corrects'])) {
            return; // correcting a logbook entry does not need current training
        }
        $list = array_is_list($v);
        foreach ($v as $k => $x) {
            $this->names($x, $list ? $path : ltrim("$path.$k", '.'), $pattern, $out);
        }
    }

    /** Who wrote the newest history line, leaving out what the app adds by itself. */
    private function lastActor(mixed $old, mixed $new): ?string
    {
        if (!is_array($old) || !is_array($new) || count($new) <= count($old)) {
            return null;
        }
        foreach (array_reverse(array_slice(array_values($new), count($old))) as $line) {
            $who = $this->text($line['who'] ?? '');
            if (isset($this->users[$who])) {
                return ($this->signed)($who) ? $who : null;
            }
        }
        return null;
    }

    /** A training assignment: its steps in order, each by the person it belongs to. */
    private function trainingStep(?array $old, array $new): ?string
    {
        $id = $this->label($new);
        $steps = self::TRAINING[$this->text($new['kind'] ?? '')] ?? null;
        $int = fn(?array $r, string $k) => (int) ($r[$k] ?? 0);
        if ($old === null) {
            return $steps === null ? "$id is not a kind of training that eQMS knows."
                : ($int($new, 'step') || $int($new, 'runs') || !empty($new['done']) || !empty($new['void']) || !parseDay($new['due'] ?? null)
                    ? "$id is new, so none of its steps can be done yet." : null);
        }
        foreach (['person', 'kind', 'mod', 'trainer', 'due'] as $field) {
            if (($new[$field] ?? '') !== ($old[$field] ?? '')) {
                return "The $field of training $id cannot be changed. Withdraw it and assign it again.";
            }
        }
        $same = fn(array $fields) => !array_filter($fields, fn($f) => ($new[$f] ?? null) !== ($old[$f] ?? null));
        if ($same(['step', 'runs', 'attempts', 'score', 'done', 'void'])) {
            return null;
        }
        if (!empty($old['done']) || !empty($old['void'])) {
            return "$id is " . (empty($old['void']) ? 'completed' : 'withdrawn') . ' and cannot be changed.';
        }
        $who = $this->lastActor($old['hist'] ?? [], $new['hist'] ?? []);
        if ($who === null) {
            return "Training $id does not say who took this step.";
        }
        $can = fn(string $permission) => ($this->can)($who, $permission);
        if (!empty($new['void'])) {
            return !$same(['step', 'runs', 'attempts', 'score', 'done']) || !$can('trainMgmt') ? 'Only the training coordinator withdraws training, and only as a step of its own.' : null;
        }
        $at = $int($old, 'step');
        $step = $steps[$at] ?? null;
        $ahead = $int($new, 'step') - $at;
        $tries = $int($new, 'attempts') - $int($old, 'attempts');
        if ($step !== null && $ahead === 0 && $tries < 0) { // reset after three failed attempts
            return $int($new, 'attempts') !== 0 || !$same(['runs', 'done']) || !($who === ($old['trainer'] ?? '') || $can('trainMgmt'))
                ? 'Only the trainer or the training coordinator resets an assessment.' : null;
        }
        $order = "The steps of training $id are done one at a time, in order.";
        if ($step === null || $ahead < 0 || $ahead > 1 || !empty($new['done']) !== ($ahead === 1 && $at + 1 === count($steps))) {
            return $order;
        }
        $runs = $int($new, 'runs') - $int($old, 'runs');
        if (is_int($step) ? ($runs !== 1 || $tries || $ahead !== (int) ($int($new, 'runs') >= $step)) : ($runs !== 0 || ($step === 'quiz' ? $tries !== 1 : ($tries || !$ahead)))) {
            return $order;
        }
        if ($step === 'trainee' || $step === 'quiz') {
            if ($who !== $old['person']) {
                return "Only {$old['person']} can do this step of training $id.";
            }
            if ($step === 'quiz') {
                $quiz = array_filter($this->rows('qns'), fn($q) => ($q['mod'] ?? null) === $old['mod'] && ($q['status'] ?? '') === 'Effective');
                usort($quiz, fn($a, $b) => (float) $b['ver'] <=> (float) $a['ver']);
                if (!$quiz || $int($old, 'attempts') >= 3) {
                    return $quiz ? "Three attempts at $id have failed. The trainer resets it after retraining." : "There is no approved questionnaire for training $id.";
                }
                if (($int($new, 'score') >= (int) $quiz[0]['pass']) !== (bool) $ahead) {
                    return "The score of training $id does not match its result.";
                }
            }
            return null;
        }
        if ($step === 'qa') {
            return $can('approveQa') && $who !== $old['person'] && $who !== ($old['trainer'] ?? '') ? null
                : "Training $id needs approval by a QA approver who is neither the trainee nor the trainer.";
        }
        if ($who !== ($old['trainer'] ?? '')) {
            return "Only the assigned trainer can do this step of training $id.";
        }
        foreach ($this->rows('trQuals') as $q) {
            $from = ($q['person'] ?? '') === $who && ($q['status'] ?? '') === 'Qualified' && in_array($old['mod'], $q['mods'] ?? [], true) ? parseDay($q['qualified'] ?? null) : null;
            if ($from && $from->modify('+' . (int) $q['months'] . ' months')->format('Y-m-d') >= gmdate('Y-m-d', time() - 12 * 3600)) {
                return null;
            }
        }
        return "$who does not hold a current trainer qualification for training $id.";
    }

    // ---- controlled documents: their stages come from the document type

    private function documentStep(?array $old, array $new): ?string
    {
        $id = $this->label($new);
        [$from, $to] = [(int) ($old['stage'] ?? 0), (int) ($new['stage'] ?? 0)];
        if ($old === null) {
            return $to !== 0 || !empty($new['obsolete']) || !empty($new['apv']) || !empty($new['held']) || !empty($new['eff']) ? "$id is new, so it starts as a draft." : null;
        }
        $changed = $to !== $from;
        $approved = !empty($new['apv']) && empty($old['apv']);
        $held = !empty($new['held']) && empty($old['held']);
        $dated = ($new['eff'] ?? '') !== ($old['eff'] ?? '');
        $unapproved = !empty($old['apv']) && empty($new['apv']);
        if (!empty($old['obsolete'])) {
            return $changed || $approved || $held || $dated || empty($new['obsolete']) ? "$id is obsolete, and that is final." : null;
        }
        if (!$changed && !$approved && !$held && !$dated && !$unapproved) {
            return null;
        }
        if (($new['typeId'] ?? null) !== ($old['typeId'] ?? null)) {
            return "The type of $id cannot be changed.";
        }
        $types = $this->rows('lcTypes');
        $type = array_values(array_filter($types, fn($t) => ($t['id'] ?? null) === ($old['typeId'] ?? null)))[0] ?? $types[0] ?? null;
        $stages = $type['stages'] ?? [];
        if (!$stages) {
            return null;
        }
        $release = $this->releaseStage($stages);
        if ($from >= $release) {
            return "$id is released. Changes start as a new version.";
        }
        if ($to < $from || ($to === 0 && $changed)) {
            return $to !== 0 || !empty($old['apv']) || $approved || $dated ? "$id cannot go back to this stage." : null;
        }
        $who = $this->lastActor($old['log'] ?? [], $new['log'] ?? []);
        if ($unapproved) { // made effective
            $main = $old;
            if ($with = $this->text($old['apv']['with'] ?? '')) {
                $main = array_values(array_filter($this->rows('dcDocs'), fn($d) => ($d['num'] ?? '') . '|' . ($d['ver'] ?? '') === $with))[0] ?? null;
            }
            if ($to !== $release || !$main || !$dated) {
                return "$id is approved. The next step is to make it effective.";
            }
            $by = $this->text($new['effBy'] ?? '');
            if ($by !== $who || !($this->can)($by, 'docControl') || ($this->users[$by]['dept'] ?? '') !== 'Quality Assurance' || $by === ($main['author'] ?? '')) {
                return "A Document controller of Quality Assurance who did not write $id makes it effective.";
            }
            $name = ($main['num'] ?? '') . ' v' . ($main['ver'] ?? '');
            $open = array_filter($this->rows('trRecs'), fn($t) => ($t['mod'] ?? '') === $name && ($t['kind'] ?? '') === 'Document reading' && empty($t['void']) && empty($t['done']));
            return $open ? "$id cannot be made effective yet. Read and understood training is not complete: " . implode(', ', array_column($open, 'person')) . '.' : null;
        }
        // The next stage that a person signs; the last signature approves the version, and training comes before release.
        $next = $from + 1;
        while ($next < $release && ($stages[$next]['role'] ?? '') === 'System') {
            $next++;
        }
        $with = $this->text($new['apv']['with'] ?? '');
        if ($approved && $with !== '' && !empty($old['held']) && !$changed && !$dated) {
            return null; // approved earlier and held for this moment
        }
        if ($dated || !empty($old['apv']) || !empty($old['held'])
            || ($approved || $held ? $next < $release || $to >= $release || ($held && $changed) : $to !== $next || $to >= $release)) {
            return "$id is at " . ($stages[$from]['name'] ?? 'this stage') . '. ' . ($next < $release ? 'The next stage is ' . $stages[$next]['name'] . '.' : 'Its approval comes next, then training, then release.');
        }
        $role = self::STAGE_ROLE[$stages[$from]['role'] ?? ''] ?? null;
        if ($who === null || ($role !== null && !($this->can)($who, $role))) {
            return 'Signing this stage of ' . $id . ' needs the role ' . ($stages[$from]['role'] ?? '') . '.';
        }
        return $who === ($old['author'] ?? '') && in_array($stages[$from]['sign'] ?? '', ['Reviewed', 'Approved'], true) ? "The author of $id cannot review or approve it." : null;
    }

    private function releaseStage(array $stages): int
    {
        $last = count($stages) - 1;
        foreach ($stages as $i => $s) {
            if (($s['name'] ?? '') === 'Effective') {
                return $i;
            }
        }
        while ($last > 0 && preg_match('/obsolete|superseded/i', $stages[$last]['name'] ?? '')) {
            $last--;
        }
        return $last;
    }

    /** The records of a collection as they are now, with what this save has already written. */
    private function rows(string $coll): array
    {
        return array_values(array_filter(savedRecords($this->db, $coll), 'is_array'));
    }
}
