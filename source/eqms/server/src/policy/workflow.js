'use strict';
// The order of the steps, and the training needed for them (port of server/workflow.php, b80). The tables follow the app:
// a step is in them when a button in the app makes it. A record can only be saved in a state that follows from the saved one.
const P = require('./php');
const { g, text, isArr, count, same, inList, values, parseDay, int, float, empty } = P;

const VERSIONED = { Draft: ['Review'], Review: ['QA approval', 'Draft'], 'QA approval': ['Effective', 'Draft'], Effective: ['Superseded', 'Retired'], Superseded: [], Retired: [] };
const FINDING = { Uploaded: ['Accepted', 'Rejected', 'Superseded'], Accepted: ['Superseded'], Rejected: [], Superseded: [] };
const EFFECT = { Planned: ['Recorded', 'Cancelled'], Returned: ['Recorded', 'Cancelled'], Recorded: ['Returned', 'Verified *'], 'Not required': [], Cancelled: [], 'Verified *': [] };
const PROTOCOL = { Draft: ['In review'], 'In review': ['In QA approval', 'Draft'], 'In QA approval': ['Approved', 'Draft'], Approved: [] };

// collection or collection.part => [states a new one may start in, state => the states that may follow]. '*' stands for any text.
const FLOWS = Object.assign(Object.create(null), {
  dvRecs: [['Draft'], { Draft: ['Initial approval'], 'Initial approval': ['QA review', 'Draft'], 'QA review': ['Senior management', 'Actions', 'Closed', 'Draft', 'Rejected'], 'Senior management': ['Actions', 'Closed', 'QA review'], Actions: ['Verification'], Verification: ['Closed', 'Actions'], Closed: [], Rejected: [] }],
  invRecs: [['Draft'], { Draft: ['Review'], Review: ['QA approval', 'Draft'], 'QA approval': ['Approved', 'Draft'], Approved: ['Draft'] }],
  crRecs: [['Draft'], { Draft: ['Coordinator approval'], 'Coordinator approval': ['QA approval', 'Draft'], 'QA approval': ['Implementation', 'Draft'], Implementation: ['Verification'], Verification: ['Effectiveness check', 'Closed', 'Implementation'], 'Effectiveness check': ['Closed', 'Implementation'], Closed: [] }],
  ncReqs: [['Change owner review'], { 'Change owner review': ['Initial QA review', 'Implementation', 'Withdrawn'], 'Initial QA review': ['Senior management', 'Regulatory approval', 'Implementation', 'Post-implementation review', 'Change owner review', 'Rejected', 'Withdrawn'], 'Senior management': ['Regulatory approval', 'Implementation', 'Change owner review'], 'Regulatory approval': ['Implementation'], Implementation: ['Post-implementation review'], 'Post-implementation review': ['QA closure', 'Implementation'], 'QA closure': ['Closed', 'Implementation'], Closed: [], Rejected: [], Withdrawn: [] }],
  'ncReqs.ev': [['Planned', 'Not required'], EFFECT],
  axAct: [['Proposed'], { Proposed: ['Approved', 'Rejected'], Approved: ['Done'], Done: ['Verified', 'Approved'], Rejected: [], Verified: [] }],
  axEff: [['Planned', 'Not required'], EFFECT],
  mcRecs: [['Logged'], { Logged: ['Investigation'], Investigation: ['QA review'], 'QA review': ['Closed', 'Investigation'], Closed: [] }],
  rcRecs: [['Proposed'], { Proposed: ['Classified'], Classified: ['Approved'], Approved: ['In progress'], 'In progress': ['Closed'], Closed: [] }],
  ooRec: [['Phase 1'], { 'Phase 1': ['Phase 2', 'Final decision'], 'Phase 2': ['Phase 3', 'Final decision'], 'Phase 3': ['Final decision'], 'Final decision': ['Closed', 'Phase 1', 'Phase 2', 'Phase 3'], Closed: [] }],
  otRec: [['Assessment'], { Assessment: ['QA review'], 'QA review': ['Closed', 'Assessment'], Closed: [] }],
  liRec: [['Reported'], { Reported: ['Investigation'], Investigation: ['QA review'], 'QA review': ['Closed', 'Investigation'], Closed: [] }],
  csSamples: [['Sampled, waiting for handover'], { 'Sampled, waiting for handover': ['Handed over, waiting for receipt'], 'Handed over, waiting for receipt': ['Received, waiting for storage'], 'Received, waiting for storage': ['Stored, waiting for verification'], 'Stored, waiting for verification': ['Stored'], Stored: ['Destroyed'], Destroyed: [] }],
  csW: [['Requested'], { Requested: ['Approved', 'Rejected'], Approved: ['Issued', 'Rejected'], Issued: ['Closed'], Rejected: [], Closed: [] }],
  supVen: [['New'], { New: ['Questionnaire', 'Deleted'], Questionnaire: ['Audit', 'Disqualified'], Audit: ['Sampling', 'Disqualified', 'Questionnaire'], Sampling: ['Decision', 'Disqualified', 'Questionnaire'], Decision: ['Qualified', 'Conditionally qualified', 'Disqualified', 'Questionnaire'], Qualified: ['Questionnaire', 'Disqualified'], 'Conditionally qualified': ['Questionnaire', 'Disqualified', 'Qualified'], Disqualified: ['Questionnaire', 'Deleted'], Deleted: [] }],
  'supVen.docs[]': [['Uploaded'], FINDING],
  supMat: [['Draft', 'Active'], { Draft: ['Active', 'Deleted'], Active: ['Blocked', 'Deleted'], Blocked: ['Active', 'Deleted'], Deleted: [] }],
  'supMat.ra': [['Not assessed'], { 'Not assessed': ['Pending QA approval'], 'Pending QA approval': ['Approved', 'Not assessed'], Approved: ['Not assessed'] }],
  sqObs: [['Open'], { Open: ['Response received', 'Closed'], 'Response received': ['Closed'], Closed: [] }],
  sqLots: [['Received, under test', 'Quarantine, temperature excursion'], { 'Received, under test': ['Released', 'Rejected'], 'Quarantine, temperature excursion': [], Released: [], Rejected: [] }],
  sqChg: [['Received'], { Received: ['Assessed'], Assessed: ['Closed'], Closed: [] }],
  sqTasks: [['Sent'], { Sent: ['Submitted by the vendor'], 'Submitted by the vendor': ['Accepted', 'Returned to the vendor'], 'Returned to the vendor': ['Submitted by the vendor'], Accepted: [] }],
  epRecs: [['In review'], { 'In review': ['QA approval', 'Returned', 'Cancelled'], 'QA approval': ['Approved', 'In review', 'Returned'], Returned: ['In review', 'Cancelled'], Approved: [], Cancelled: [] }],
  'epSetup.recipes[]': [['Draft'], { Draft: ['Approved', 'Retired'], Approved: ['Superseded', 'Retired'], Superseded: [], Retired: [] }],
  'epSetup.loads[]': [['Draft'], { Draft: ['Approved', 'Retired'], Approved: ['Retired'], Retired: [] }],
  utEx: [['Open'], { Open: ['Closed'], Closed: [] }],
  drfReqs: [['Requested'], { Requested: ['Reviewed', 'Rejected'], Reviewed: ['Approved', 'Rejected'], Approved: ['Completed', 'Rejected'], Completed: [], Rejected: [] }],
  icReqs: [['Requested'], { Requested: ['Approved', 'Rejected'], Approved: ['Issued', 'Rejected'], Issued: ['Returned'], Returned: [], Rejected: [] }],
  dmsHdrs: [['Draft'], { Draft: ['QA approval'], Returned: ['QA approval'], 'QA approval': ['Effective', 'Returned'], Effective: ['Superseded'], Superseded: [] }],
  trQuals: [['Pending QA approval'], { 'Pending QA approval': ['Qualified', 'Rejected'], Qualified: ['Revoked'], Rejected: [], Revoked: [] }],
  qns: [['Draft'], { Draft: ['In review'], 'In review': ['In approval', 'Draft'], 'In approval': ['Effective', 'Draft'], Effective: ['Retired'], Retired: [] }],
  jds: [['Draft'], { Draft: ['In review'], 'In review': ['Dept approval', 'Draft'], 'Dept approval': ['QA approval', 'Draft'], 'QA approval': ['Effective', 'Draft'], Effective: ['Obsolete'], Obsolete: [] }],
  lbRec: [['Draft'], VERSIONED], bpMbr: [['Draft'], VERSIONED], mdBom: [['Draft'], VERSIONED], cbProt: [['Draft'], VERSIONED], mfProt: [['Draft'], VERSIONED], fdFmts: [['Draft'], VERSIONED],
  fdLogs: [['Active'], { Active: ['Closed'], Closed: [] }],
  lfRecs: [['Active', 'In progress'], { Active: [], 'In progress': ['Data exported', 'Completed'], 'Data exported': ['Witnessed'], Witnessed: ['Reviewed by production'], 'Reviewed by production': ['Approved'], Approved: [], Completed: [] }],
  bpPo: [['Received'], { Received: ['Batch record created', 'Rejected'], 'Batch record created': [], Rejected: [] }],
  bpLots: [['Quarantine'], { Quarantine: ['Released', 'Rejected'], Released: [], Rejected: [] }],
  bpBatch: [['In progress'], { 'In progress': ['QA review', 'On hold'], 'QA review': ['Released', 'Rejected', 'On hold', 'In progress', '*'], 'On hold': ['In progress', 'QA review', 'Rejected'], Released: [], Rejected: [] }],
  cbBank: [['In quarantine'], { 'In quarantine': ['Under test'], 'Under test': ['QA release'], 'QA release': ['Released', 'Rejected', 'On hold', '*'], Released: [], Rejected: [], 'On hold': [] }],
  cbLib: [['Draft'], { Draft: ['Active', 'Retired'], Active: ['Retired'], Retired: [] }],
  mfSched: [['Planned'], { Planned: ['Executed', 'Cancelled'], Executed: [], Cancelled: [] }],
  mfRun: [['Filling'], { Filling: ['Incubation'], Incubation: ['QA review'], 'QA review': ['Released', 'Failed', 'Rejected', 'On hold', '*'], Released: [], Failed: [], Rejected: [], 'On hold': [] }],
  'vpProj.docs{}': [['Draft'], PROTOCOL], 'vpProj.prots[].pre': [['Draft'], PROTOCOL], 'vpProj.prots[].post': [['Draft'], PROTOCOL],
  'vpProj.eres': [['Draft'], { Draft: ['In review'], Returned: ['In review'], 'In review': ['Approved', 'Returned'], Approved: [] }],
  vtTpls: [['Draft'], { Draft: ['In review'], 'In review': ['Reviewed', 'Draft'], Reviewed: ['Effective', 'Draft'], Effective: ['Superseded', 'Obsolete'], Superseded: [], Obsolete: [] }],
  'vtDocs.ex': [['Prepared', 'Approved for execution'], { Prepared: ['Approved for execution'], 'Approved for execution': ['In execution'], 'In execution': ['Executed'], Executed: ['Execution reviewed', 'In execution'], 'Execution reviewed': ['Approved after execution', 'In execution'], 'Approved after execution': [] }],
  schPlans: [['In review'], { 'In review': ['QA approval', 'Returned'], 'QA approval': ['Effective', 'Returned'], Returned: ['In review'], Effective: ['Superseded', 'Retired'], Superseded: [], Retired: [] }],
  schOcc: [['Planned'], { Planned: ['Executed', 'Missed', 'Cancelled', 'Verified'], Executed: ['Verified'], Missed: [], Cancelled: [], Verified: [] }],
  schTpl: [['Draft'], { Draft: ['In review'], Returned: ['In review'], 'In review': ['QA approval', 'Returned'], 'QA approval': ['Effective', 'Returned'], Effective: ['Superseded', 'Retired'], Superseded: [], Retired: [] }],
  schRep: [['In review'], { 'In review': ['QA approval', 'Returned'], 'QA approval': ['Approved', 'Returned'], Returned: ['In review'], Approved: [] }],
  mdTypes: [['Draft'], { Draft: ['Active', 'Retired'], Active: ['Retired'], Retired: [] }],
  mdRecs: [['Draft', 'Active'], { Draft: ['Active', 'Retired'], Active: ['Retired'], Retired: [] }],
  mdEmp: [['Active'], { Active: ['Separated'], Separated: [] }],
  dpProj: [['In development'], { 'In development': ['On hold', 'Ready for launch'], 'Ready for launch': ['On hold'], 'On hold': ['In development'] }],
  fxBat: [['Planned'], { Planned: ['Filling'], Filling: ['Filled', 'Quarantine'], Filled: ['Inspected', 'Inspected, quarantine', 'Rejected'], Quarantine: ['Inspected, quarantine', 'Rejected'], Inspected: ['Released', 'Rejected'], 'Inspected, quarantine': ['Released', 'Rejected'], Released: [], Rejected: [] }],
  cmRecs: [['Draft'], { Draft: ['Submitted'], Submitted: ['Approved', 'Draft'], Approved: [] }],
  tcTrial: [['Not started'], { 'Not started': ['Enrolling'], Enrolling: ['Closed to enrolment'], 'Closed to enrolment': ['Completed', 'Enrolling'], Completed: [] }]
});
const DECIDES = Object.assign(Object.create(null), { 'QA approval': 'approveQa', 'QA review': 'approveQa', 'QA release': 'approveQa', 'Pending QA approval': 'approveQa', 'Initial QA review': 'approveQa', 'QA closure': 'approveQa', 'In approval': 'approveQa', 'Senior management': 'smReview' });
const NOT_A_DECISION = ['Draft', 'Returned', 'In review', 'In progress', 'On hold', 'Change owner review', 'Investigation', 'Assessment', 'Withdrawn', 'Cancelled', 'Superseded', 'QA review', 'Phase 1', 'Phase 2', 'Phase 3'];
const GATE = /approv|review|QA|release|manage|verif|witness|check|decision|quarantine|quality/i;
const OTHER_PERSON = ['lbRec', 'bpMbr', 'cbProt', 'mfProt', 'mdBom', 'fdFmts', 'schPlans', 'schRep', 'epRecs', 'jds'];
const PERFORMED = Object.assign(Object.create(null), {
  bpBatch: /^steps\.done\.(corr\.|ver\.)?by$/, csSamples: /^(by|ho\.by|loadBy|insp\.by)$/, csW: /^(by|issuedBy|closedBy)$/,
  cbBank: /^(by|tests\.r\.by|moves\.by|recons\.by)$/, mfSched: /^resch\.by$/, mfRun: /^(by|(ints|fill|inc|insp)\.by|inc\.p[12]\.by)$/,
  ooRec: /^(by|rv1\.by|results\.who)$/, otRec: /^by$/, otPar: /^man\.who$/, liRec: /^reporter$/,
  vpProj: /^prots\.tests\.runs\.by$/, vtDocs: /^ex\.(rows|na)\..+\.by$/, ncReqs: /^(acts\.done\.who|ev\.recBy)$/,
  axAct: /^done\.who$/, axEff: /^recBy$/, fdLogs: /^entries\.(corr\.)?by$/, lbBook: /^entries\.by$/,
  lfRecs: /^(rows\.(st|en)By|sig\.exp\.by|bl\.[^.]+\.(st|na)\.by|locs\.[^.]+\.(by|r\.[^.]+\.(corr\.)?by))$/,
  epRecs: /^(by|rv\.by)$/, schOcc: /^exec\.by$/, schRep: /^by$/, eqList: /^(cals|pms)\.by$/, utRes: /^by$/,
  mcRecs: /^subBy$/, fxBat: /^startBy$/
});
const PERFORMED_STEP = Object.assign(Object.create(null), { cbBank: ['Under test', 'QA release'], mfRun: ['QA review'], ooRec: ['Phase 3', 'Final decision'] });
const TRAINING = Object.assign(Object.create(null), { 'Document reading': ['trainee'], Induction: ['trainer', 'quiz'], Periodic: ['trainee', 'quiz'], 'Initial on the job': ['trainer', 3, 'quiz', 'trainer', 'qa'], 'On the job': ['trainer', 1, 'trainer'] });
const STAGE_ROLE = Object.assign(Object.create(null), { Author: 'edit', Reviewer: 'review', 'Department head': 'approveDept', 'QA approver': 'approveQa' });

class Workflow {
  // can(name, perm): bool; signed(name): Promise<bool> (signed in here, or has just signed); user: who is signed in
  constructor(db, users, can, signed, user) { Object.assign(this, { db, users, can, signed, user }); }

  async step(coll, old, nw) {
    for (const where of Object.keys(FLOWS)) {
      const [starts, next] = FLOWS[where];
      if (where !== coll && !where.startsWith(coll + '.')) continue;
      const parts = where === coll ? [] : where.slice(coll.length + 1).split('.');
      const before = old === null ? {} : this.states(old, parts);
      const after = this.states(nw, parts);
      for (const key of Object.keys(after)) {
        let to = after[key]; let from = Object.prototype.hasOwnProperty.call(before, key) ? before[key] : null;
        if (coll === 'ncReqs' && !parts.length) { const f = (s) => (s === 'QA review' ? 'Initial QA review' : s); from = from === null ? null : f(from); to = f(to); }
        if (from === to) continue;
        const id = this.label(nw);
        if (from === null) {
          if (starts.indexOf(to) < 0 && !this.twoSteps(starts, next, to, old, nw, !parts.length)) return id + ' is new, so it starts as ' + starts[0] + ', not as ' + to + '.';
          continue;
        }
        const known = this.match(from, Object.keys(next));
        if (known === null) {
          if (Object.values(next).some((l) => l.indexOf('*') >= 0)) return id + ' is ' + from + ', and that is final.';
          continue;
        }
        if (this.match(to, next[known]) !== null) {
          const permission = (parts.length || (coll === 'crRecs' && to === 'Implementation' ? false : (from === 'QA closure' && to === 'Implementation') || NOT_A_DECISION.indexOf(to) >= 0)) ? null : (DECIDES[from] || null);
          if (permission !== null) {
            const who = await this.actor(old, nw);
            if (who === null || !this.can(who, permission)) return (who === null ? 'This person' : who) + ' does not have the permission to take ' + id + ' from ' + from + ' to ' + to + '.';
            if (who === g(nw, coll === 'jds' ? 'prep' : 'by') && OTHER_PERSON.indexOf(coll) >= 0) return 'The author of ' + id + ' cannot give this approval.';
          }
        } else if (!this.twoSteps(next[known], next, to, old, nw, !parts.length)) {
          return !next[known].length ? id + ' is ' + from + ', and that is final.' : (to === '' ? id + ' has lost its status.'
            : id + ' cannot go from ' + from + ' to ' + to + '. Next can be: ' + next[known].filter((x) => x !== '*').join(', ').replace(/ \*/g, '') + '.');
        }
      }
    }
    if (coll === 'trRecs') return this.trainingStep(old, nw);
    if (coll === 'dcDocs') return this.documentStep(old, nw);
    return null;
  }

  history(coll, old, nw) {
    if (!FLOWS[coll] && ['trRecs', 'dcDocs', 'eqList', 'bpEqSt'].indexOf(coll) < 0) return null;
    const key = coll === 'dcDocs' ? 'log' : 'hist';
    const had = g(old, key);
    if (!isArr(had) || !count(had)) return null;
    const hs = isArr(g(nw, key)) ? values(nw[key]) : [];
    const hd = values(had);
    if (hs.length && !same(hs[0], hd[0])) return this.label(nw) + ' was just created by someone else. Do it again to get the next number.';
    return same(hs.slice(0, hd.length), hd) ? null : this.label(nw) + ' was changed by someone else at the same moment, or its history was altered. Do your step again.';
  }

  twoSteps(firsts, next, to, old, nw, whole) {
    if (!whole || !isArr(g(nw, 'hist')) || count(nw.hist) < count(g(old, 'hist', [])) + 2) return false;
    return firsts.some((first) => !GATE.test(first) && next[first] !== undefined && next[first].indexOf(to) >= 0);
  }

  async actor(old, nw) {
    return has(nw, 'hist') && count(nw.hist) > count(g(old, 'hist', [])) ? this.lastActor(g(old, 'hist', []), nw.hist) : this.user;
  }

  isFresh(coll, record) { return !FLOWS[coll] || FLOWS[coll][0].indexOf(g(record, 'status', '')) >= 0; }

  states(v, parts) {
    let found = { '': v };
    for (const part of parts) {
      const deeper = {}; const bare = part.replace(/[[\]{}]+$/, '');
      for (const key of Object.keys(found)) {
        const y = g(found[key], bare);
        if (!isArr(y)) continue;
        if (part === bare) { deeper[key + '/' + part] = y; continue; }
        for (const [name, item] of P.entries(y)) { if (isArr(item)) deeper[key + '/' + (part.endsWith('[]') ? text(g(item, 'id', name)) : name)] = item; }
      }
      found = deeper;
    }
    const out = {};
    for (const key of Object.keys(found)) {
      const x = found[key];
      if (parts.length && !has(x, 'status')) continue;
      out[key + (parts.length ? '|' + text(g(x, 'ver', '')) : '')] = text(g(x, 'status', ''));
    }
    return out;
  }

  match(state, list) {
    for (const one of list) { if (one === state || one === '*' || (one.endsWith(' *') && state.startsWith(one.slice(0, -1)))) return one; }
    return null;
  }

  label(r) {
    const id = text(g(r, 'num', '')) || text(g(r, 'id', '')) || text(g(r, 'code', '')) || 'The record';
    return id + (has(r, 'ver') && text(r.ver) !== '' ? ' v' + text(r.ver) : '');
  }

  // ---- training
  async training(coll, old, nw) {
    const people = {};
    if (PERFORMED[coll]) {
      const had = {}; const hs = {};
      this.names(old || {}, '', PERFORMED[coll], had); this.names(nw, '', PERFORMED[coll], hs);
      for (const key of Object.keys(hs)) { const [name, n] = hs[key]; if (n > (had[key] ? had[key][1] : 0)) people[name] = true; }
    }
    const moved = g(nw, 'status') !== g(old, 'status') && (PERFORMED_STEP[coll] || []).indexOf(g(nw, 'status')) >= 0 && !(coll === 'ooRec' && g(old, 'status', '') === 'Phase 1');
    if (moved || (coll === 'mfSched' && old === null) || (coll === 'schPlans' && old === null && text(g(nw, 'ver', '')) === '1')) {
      const la = await this.lastActor(g(old, 'hist', []), g(nw, 'hist', []));
      people[la === null ? this.user : la] = true;
    }
    for (const name of Object.keys(people)) { const why = await this.overdue(name); if (why) return why; }
    return null;
  }

  async overdue(name) {
    const today = P.gmYmd(-12 * 3600); const late = [];
    for (const t of await this.rows('trRecs')) {
      const due = parseDay(g(t, 'due'));
      if (g(t, 'person', '') === name && empty(g(t, 'done')) && empty(g(t, 'void')) && due && due.ymd < today) late.push(text(g(t, 'id', '')) + ' ' + text(g(t, 'mod', '')));
    }
    return late.length ? name + ' has overdue training (' + late.join(', ') + '). GMP work is blocked until it is completed.' : null;
  }

  names(v, path, pattern, out) {
    if (!isArr(v)) {
      if (typeof v === 'string' && this.users[v] !== undefined && pattern.test(path)) { const k = path + '=' + v; out[k] = [v, (out[k] ? out[k][1] : 0) + 1]; }
      return;
    }
    if (!empty(g(v, 'corrects'))) return;
    const list = P.isList(v);
    for (const [k, x] of P.entries(v)) this.names(x, list ? path : (path + '.' + k).replace(/^\.+/, ''), pattern, out);
  }

  async lastActor(old, nw) {
    if (!isArr(old) || !isArr(nw) || count(nw) <= count(old)) return null;
    const lines = values(nw).slice(count(old)).reverse();
    for (const line of lines) {
      const who = text(g(line, 'who', ''));
      if (this.users[who] !== undefined) return (await this.signed(who)) ? who : null;
    }
    return null;
  }

  async trainingStep(old, nw) {
    const id = this.label(nw);
    const steps = TRAINING[text(g(nw, 'kind', ''))] || null;
    const iv = (r, k) => int(g(r, k, 0));
    if (old === null) {
      return steps === null ? id + ' is not a kind of training that eQMS knows.'
        : (iv(nw, 'step') || iv(nw, 'runs') || !empty(g(nw, 'done')) || !empty(g(nw, 'void')) || !parseDay(g(nw, 'due')) ? id + ' is new, so none of its steps can be done yet.' : null);
    }
    for (const field of ['person', 'kind', 'mod', 'trainer', 'due']) { if (!same(g(nw, field, ''), g(old, field, ''))) return 'The ' + field + ' of training ' + id + ' cannot be changed. Withdraw it and assign it again.'; }
    const sameF = (fields) => !fields.some((f) => !same(g(nw, f), g(old, f)));
    if (sameF(['step', 'runs', 'attempts', 'score', 'done', 'void'])) return null;
    if (!empty(g(old, 'done')) || !empty(g(old, 'void'))) return id + ' is ' + (empty(g(old, 'void')) ? 'completed' : 'withdrawn') + ' and cannot be changed.';
    const who = await this.lastActor(g(old, 'hist', []), g(nw, 'hist', []));
    if (who === null) return 'Training ' + id + ' does not say who took this step.';
    const can = (p) => this.can(who, p);
    if (!empty(g(nw, 'void'))) return !sameF(['step', 'runs', 'attempts', 'score', 'done']) || !can('trainMgmt') ? 'Only the training coordinator withdraws training, and only as a step of its own.' : null;
    const at = iv(old, 'step');
    const step = steps && steps[at] !== undefined ? steps[at] : null;
    const ahead = iv(nw, 'step') - at;
    const tries = iv(nw, 'attempts') - iv(old, 'attempts');
    if (step !== null && ahead === 0 && tries < 0) {
      return iv(nw, 'attempts') !== 0 || !sameF(['runs', 'done']) || !(who === g(old, 'trainer', '') || can('trainMgmt')) ? 'Only the trainer or the training coordinator resets an assessment.' : null;
    }
    const order = 'The steps of training ' + id + ' are done one at a time, in order.';
    if (step === null || ahead < 0 || ahead > 1 || !empty(g(nw, 'done')) !== (ahead === 1 && at + 1 === steps.length)) return order;
    const runs = iv(nw, 'runs') - iv(old, 'runs');
    if (typeof step === 'number' ? (runs !== 1 || tries || ahead !== (iv(nw, 'runs') >= step ? 1 : 0)) : (runs !== 0 || (step === 'quiz' ? tries !== 1 : (tries || !ahead)))) return order;
    if (step === 'trainee' || step === 'quiz') {
      if (who !== old.person) return 'Only ' + text(old.person) + ' can do this step of training ' + id + '.';
      if (step === 'quiz') {
        const quiz = (await this.rows('qns')).filter((q) => same(g(q, 'mod'), old.mod) && g(q, 'status', '') === 'Effective');
        quiz.sort((a, b) => float(b.ver) - float(a.ver));
        if (!quiz.length || iv(old, 'attempts') >= 3) return quiz.length ? 'Three attempts at ' + id + ' have failed. The trainer resets it after retraining.' : 'There is no approved questionnaire for training ' + id + '.';
        if ((iv(nw, 'score') >= int(quiz[0].pass)) !== !!ahead) return 'The score of training ' + id + ' does not match its result.';
      }
      return null;
    }
    if (step === 'qa') return can('approveQa') && who !== old.person && who !== g(old, 'trainer', '') ? null : 'Training ' + id + ' needs approval by a QA approver who is neither the trainee nor the trainer.';
    if (who !== g(old, 'trainer', '')) return 'Only the assigned trainer can do this step of training ' + id + '.';
    for (const q of await this.rows('trQuals')) {
      const from = g(q, 'person', '') === who && g(q, 'status', '') === 'Qualified' && inList(old.mod, g(q, 'mods', [])) ? parseDay(g(q, 'qualified')) : null;
      if (from && from.addMonths(int(q.months)).ymd >= P.gmYmd(-12 * 3600)) return null;
    }
    return who + ' does not hold a current trainer qualification for training ' + id + '.';
  }

  // ---- controlled documents: their stages come from the document type
  async documentStep(old, nw) {
    const id = this.label(nw);
    const from = int(g(old, 'stage', 0)); const to = int(g(nw, 'stage', 0));
    if (old === null) return to !== 0 || !empty(g(nw, 'obsolete')) || !empty(g(nw, 'apv')) || !empty(g(nw, 'held')) || !empty(g(nw, 'eff')) ? id + ' is new, so it starts as a draft.' : null;
    const changed = to !== from;
    const approved = !empty(g(nw, 'apv')) && empty(g(old, 'apv'));
    const held = !empty(g(nw, 'held')) && empty(g(old, 'held'));
    const dated = !same(g(nw, 'eff', ''), g(old, 'eff', ''));
    const unapproved = !empty(g(old, 'apv')) && empty(g(nw, 'apv'));
    if (!empty(g(old, 'obsolete'))) return changed || approved || held || dated || empty(g(nw, 'obsolete')) ? id + ' is obsolete, and that is final.' : null;
    if (!changed && !approved && !held && !dated && !unapproved) return null;
    if (!same(g(nw, 'typeId'), g(old, 'typeId'))) return 'The type of ' + id + ' cannot be changed.';
    const types = await this.rows('lcTypes');
    const type = types.find((t) => same(g(t, 'id'), g(old, 'typeId'))) || types[0] || null;
    const stages = values(g(type, 'stages', []));
    if (!stages.length) return null;
    const release = this.releaseStage(stages);
    if (from >= release) return id + ' is released. Changes start as a new version.';
    if (to < from || (to === 0 && changed)) return to !== 0 || !empty(g(old, 'apv')) || approved || dated ? id + ' cannot go back to this stage.' : null;
    const who = await this.lastActor(g(old, 'log', []), g(nw, 'log', []));
    if (unapproved) {
      let main = old; const withV = text(g(g(old, 'apv'), 'with', ''));
      if (withV) main = (await this.rows('dcDocs')).find((d) => text(g(d, 'num', '')) + '|' + text(g(d, 'ver', '')) === withV) || null;
      if (to !== release || !main || !dated) return id + ' is approved. The next step is to make it effective.';
      const by = text(g(nw, 'effBy', ''));
      if (by !== who || !this.can(by, 'docControl') || g(this.users[by], 'dept', '') !== 'Quality Assurance' || by === g(main, 'author', '')) return 'A Document controller of Quality Assurance who did not write ' + id + ' makes it effective.';
      const name = text(g(main, 'num', '')) + ' v' + text(g(main, 'ver', ''));
      const open = (await this.rows('trRecs')).filter((t) => g(t, 'mod', '') === name && g(t, 'kind', '') === 'Document reading' && empty(g(t, 'void')) && empty(g(t, 'done')));
      return open.length ? id + ' cannot be made effective yet. Read and understood training is not complete: ' + open.map((t) => text(g(t, 'person'))).join(', ') + '.' : null;
    }
    let next = from + 1;
    while (next < release && g(stages[next], 'role', '') === 'System') next++;
    const withA = text(g(g(nw, 'apv'), 'with', ''));
    if (approved && withA !== '' && !empty(g(old, 'held')) && !changed && !dated) return null;
    if (dated || !empty(g(old, 'apv')) || !empty(g(old, 'held')) || (approved || held ? next < release || to >= release || (held && changed) : to !== next || to >= release)) {
      return id + ' is at ' + text(g(stages[from], 'name', 'this stage')) + '. ' + (next < release ? 'The next stage is ' + text(g(stages[next], 'name')) + '.' : 'Its approval comes next, then training, then release.');
    }
    const role = STAGE_ROLE[g(stages[from], 'role', '')] || null;
    if (who === null || (role !== null && !this.can(who, role))) return 'Signing this stage of ' + id + ' needs the role ' + text(g(stages[from], 'role', '')) + '.';
    return who === g(old, 'author', '') && ['Reviewed', 'Approved'].indexOf(g(stages[from], 'sign', '')) >= 0 ? 'The author of ' + id + ' cannot review or approve it.' : null;
  }

  releaseStage(stages) {
    let last = stages.length - 1;
    for (let i = 0; i < stages.length; i++) if (g(stages[i], 'name', '') === 'Effective') return i;
    while (last > 0 && /obsolete|superseded/i.test(text(g(stages[last], 'name', '')))) last--;
    return last;
  }

  async rows(coll) { return (await this.db.saved(coll)).filter(isArr); }
}
const has = P.has;
module.exports = { Workflow, FLOWS };
