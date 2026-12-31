'use strict';
// What a signed-in user may save (port of server/rules.php, b80). The app applies its own, more detailed rules in the browser;
// these are the ones that hold even if someone changes the app or calls the API directly.
const P = require('./php');
const { g, text, isArr, count, same, inList, values, empty, entries, keys, isList, diff } = P;
const { Workflow } = require('./workflow');
const { Equipment } = require('./equipment');
const { Logbooks } = require('./logbooks');

class Refused extends Error {}

const OPEN = ['uiPref', 'vlFav', 'vlRecent', 'pvLog', 'alFail', 'uaFail', 'sbLog', 'sbExp', 'agRuns', 'agSess', 'agMem', 'agRem', 'agProp', '_audit', 'alSigLog', 'uaLog'];
const SETTINGS = Object.assign(Object.create(null), {
  lcTypes: ['config', 'approveQa'], msMasters: ['master', 'config', 'numbering'], msCustom: ['master', 'config'],
  nmScheme: ['numbering', 'config', 'master'], nmPrefix: ['numbering', 'config', 'master'], erCfg: ['numbering', 'config', 'master'],
  dmsNum: ['numbering', 'config', 'master'], mdNum: ['numbering', 'config', 'master'], bpNum: ['numbering', 'config', 'master'],
  nmCfgLog: ['numbering', 'config', 'master']
});
const STAMP = /^(who|by|qa|rev|ap|dh|(init|qa|sm)Approver|[a-z][A-Za-z0-9]*By)$/;
const NEEDS = Object.assign(Object.create(null), { qa: 'approveQa', qaBy: 'approveQa', qaApprover: 'approveQa', smBy: 'smReview', smApprover: 'smReview', dh: 'approveDept' });
const APPROVALS = ['approveDept', 'extend', 'classify', 'approveQa', 'smReview', 'retest', 'retro', 'effective', 'supplier', 'close', 'gate', 'ipRelease', 'sae'];
const SEPARATE_QA = ['lbRec', 'bpMbr', 'csW', 'cbProt', 'cbLib', 'mfProt', 'mdBom', 'mdTypes', 'vtTpls', 'fdFmts', 'schPlans', 'schRep', 'epRecs', 'jds'];
const SEPARATE_REVIEW = ['lbRec', 'bpMbr', 'cbProt', 'mfProt', 'mdBom'];
const SIGNED_STAMP = /^(qa|qaBy|smBy|ap|apBy|rv|rev|dh|ver|rel|decBy|closedBy|(init|qa|sm)Approver)$/;
const SIGNED_STATUS = /\b(approved|effective|closed|released|qualified|disqualified|accepted|rejected|obsolete)\b/i;
const KEPT = Object.assign(Object.create(null), {
  trRecs: 'Training records are withdrawn, not removed.', eqList: 'Equipment is not removed from the register.',
  eqStd: 'Reference standards are not removed from the register.', bpEqSt: 'The cleaning status of equipment is not removed.',
  lbBook: 'Logbooks are closed, not removed.', fdLogs: 'Logs are closed, not removed.', lfRecs: 'Logbook records are not removed.'
});
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

class Rules {
  // db: the transaction (find, saved, users, roles, signedRecently, useSignature, encodeId); user: { login, name, roles, token }
  constructor(db, user) { this.db = db; this.user = user; this.users = Object.create(null); this.perms = Object.create(null); this.converted = {}; this.rowsKept = {}; this.restored = false; this.signatures = []; }

  async init() {
    for (const r of await this.db.rawColl(['rmUsers', 'rmRoles'])) {
      const v = parse(r.body);
      if (r.coll === 'rmUsers') this.users[text(g(v, 'name', ''))] = v;
      else this.perms[text(g(v, 'id', ''))] = Object.fromEntries(entries(g(v, 'perms', {})).filter(([, x]) => !empty(x)));
    }
    this.superadmin = this.has(this.user.roles, 'superadmin');
    const can = (name, permission) => this.has(g(this.users[name], 'roles', []), permission);
    const here = async (name) => name === this.user.name || this.signedRecently(name);
    this.workflow = new Workflow(this.db, this.users, can, here, this.user.name);
    this.equipment = new Equipment(this.db, can, here, (name) => this.signedRecently(name), this.user.name);
    this.logbooks = new Logbooks(this.db, can, (name) => this.signedRecently(name), (name) => text(g(this.users[name], 'dept', '')));
    return this;
  }

  // A collection that this save turns from one row per record into one row for all, or back: its records before it
  async begin(docs) {
    await this.equipment.begin(docs);
    const kinds = {};
    for (const d of docs) {
      if (!d.del && (d.t === 'R' || d.t === 'V')) {
        kinds[d.k] = kinds[d.k] || {}; kinds[d.k][d.t] = true;
        if (d.t === 'R') { (this.rowsKept[d.k] = this.rowsKept[d.k] || []).push(parse(d.j)); }
      }
    }
    for (const k of Object.keys(kinds)) {
      const other = kinds[k].V ? 'R' : 'V';
      if (await this.db.existsKind(k, other)) this.converted[k] = await this.db.saved(k);
    }
  }

  converts(coll) { return Object.prototype.hasOwnProperty.call(this.converted, coll); }

  has(roles, permission) {
    for (const role of values(roles)) {
      if (typeof role === 'string' && ((role === 'superadmin' && permission === 'superadmin') || !empty(g(this.perms[role], permission)))) return true;
    }
    return false;
  }

  async check(d, cur) {
    const k = d.k;
    this.restored = false;
    if (d.t === 'O' && k !== 'rmUsers' && k !== 'rmRoles') return;
    if (['rmUsers', 'rmRoles', 'uaRetired', 'uaLock', 'alLock'].indexOf(k) >= 0) return this.account(d, cur);
    if (k === 'alSigLog' || k === '_audit') return this.log(d, cur);
    if (OPEN.indexOf(k) >= 0 || /Next[A-Z]?$/.test(k)) return;
    const roles = this.user.roles;
    if (SETTINGS[k]) this.need(SETTINGS[k].some((p) => this.has(roles, p)) || this.has(roles, 'superadmin'), 'Your role cannot change this setting.');
    else this.need(this.canWork(roles), 'Your role can read records but not change them.');
    if (k === 'fsBin') return;
    if (d.del) {
      if (this.converts(k)) { if (d.t === 'V') await this.records(k, this.converted[k], this.rowsKept[k] || [], true); return; }
      this.need(!KEPT[k] || cur === null || !!cur.deleted || (await this.restores()), KEPT[k] || '');
      this.need(cur === null || !!cur.deleted || (await this.signedRecently(null)), 'Removing a record needs an electronic signature.');
      return;
    }
    const old = cur && !cur.deleted ? parse(cur.body) : null;
    const nw = parse(d.j);
    if (k === 'ctEnr' && old !== null && !same(old, nw) && !this.superadmin) { const late = await this.workflow.overdue(this.user.name); this.need(!late, text(late)); }
    if (d.t === 'R' && isArr(nw)) {
      if (old === null && this.converts(k)) await this.records(k, this.converted[k], [nw], false);
      else await this.record(k, old, nw);
    } else if (d.t === 'V' && this.areRecords(nw) && (old === null || this.areRecords(old))) {
      await this.records(k, old !== null ? old : (this.converted[k] || []), nw, true);
    } else await this.record(k, old, nw);
  }

  areRecords(v) { return isArr(v) && isList(v) && !values(v).some((r) => !isArr(r) || !P.isScalar(g(r, 'id', g(r, 'num', g(r, 'code'))))); }

  async records(coll, old, nw, whole) {
    const key = (r) => JSON.stringify([g(r, 'id', g(r, 'num', g(r, 'code'))), g(r, 'ver'), g(r, 'mat'), g(r, 'type')]);
    const before = {};
    for (const r of values(old)) (before[key(r)] = before[key(r)] || []).push(r);
    const changed = [];
    for (const r of values(nw)) {
      const list = before[key(r)] || []; const i = list.findIndex((x) => same(r, x));
      if (i < 0) changed.push(r); else list.splice(i, 1);
    }
    for (const r of changed) {
      const sameKey = (before[key(r)] || []).slice();
      sameKey.sort((x, y) => (same(g(y, 'by'), g(r, 'by')) ? 1 : 0) - (same(g(x, 'by'), g(r, 'by')) ? 1 : 0));
      await this.record(coll, sameKey.length ? sameKey.shift() : null, r);
      before[key(r)] = sameKey;
    }
    if (whole) {
      for (const list of Object.values(before)) for (const r of list) {
        this.need(!KEPT[coll] || (await this.restores()), KEPT[coll] || '');
        this.need(this.workflow.isFresh(coll, r) || (await this.signedRecently(null)), 'Removing a record needs an electronic signature.');
      }
    }
  }

  need(ok, why) { if (!ok) throw new Refused(why); }

  canWork(roles) {
    for (const role of values(roles)) {
      if (role === 'superadmin' || (typeof role === 'string' && diff(keys(this.perms[role] || {}), ['view', 'export']).length)) return true;
    }
    return false;
  }

  async restores() { this.restored = this.superadmin && (await this.signedRecently(this.user.name)); return this.restored; }

  async record(coll, old, nw) {
    const had = {}; const hs = {};
    this.collect(old, '', '', had); this.collect(nw, '', '', hs);
    const ids = Object.keys(hs).sort((a, b) => (hs[a].name === null ? 1 : 0) - (hs[b].name === null ? 1 : 0));
    for (const id of ids) {
      const s = hs[id];
      if (s.n <= (had[id] ? had[id].n : 0)) continue;
      if (s.name === null) { this.need(await this.signedRecently(null), 'This step needs an electronic signature.'); continue; }
      const byOther = s.name !== this.user.name && !(await this.signedRecently(s.name));
      const noPermission = s.perm !== null && !this.has(g(this.users[s.name], 'roles', []), s.perm);
      if (byOther && (await this.restores())) continue;
      this.need(!byOther, 'This would record an action by ' + s.name + ', who has not signed it.');
      this.need(!noPermission, s.name + ' does not have the permission for this approval.');
      this.need(!s.sign || (await this.signedRecently(s.name)), 'This step needs an electronic signature.');
    }
    if (!this.restored && isArr(nw) && g(nw, 'status', '') !== 'Rejected') this.separate(coll, isArr(old) ? old : {}, nw);
    if (isArr(nw) && !isList(nw)) {
      const o = isArr(old) ? old : null;
      let why = this.restored ? null : this.workflow.history(coll, o, nw);
      if (!this.restored && why === null) why = await this.workflow.step(coll, o, nw);
      this.need(why === null || (await this.restores()), text(why));
      const late = this.restored ? null : await this.workflow.training(coll, o, nw);
      this.need(late === null, text(late));
      why = this.restored ? null : await this.equipment.check(coll, o, nw);
      if (!this.restored && why === null) why = await this.logbooks.check(coll, o, nw);
      this.need(why === null || (await this.restores()), text(why));
    }
  }

  separate(coll, old, nw) {
    const name = (r, key) => (isArr(g(r, key)) ? g(r[key], 'by', '') : g(r, key, ''));
    const changed = (key) => name(nw, key) !== '' && !same(name(nw, key), name(old, key));
    const author = name(nw, coll === 'jds' ? 'prep' : 'by');
    if (SEPARATE_QA.indexOf(coll) >= 0 && changed('qa')) this.need(!inList(name(nw, 'qa'), [author, name(nw, 'rev'), name(nw, 'rv'), name(nw, 'dh')]), 'The author and the reviewer cannot give the QA approval.');
    if (SEPARATE_REVIEW.indexOf(coll) >= 0 && changed('rev')) this.need(!same(name(nw, 'rev'), author), 'The author cannot review the record.');
  }

  // who did what, and the states, in a record; what is new is found by comparing counts
  collect(v, key, parent, out) {
    if (isArr(v)) {
      const list = isList(v);
      for (const [k, x] of entries(v)) { if (list) this.collect(x, key, parent, out); else this.collect(x, k, key, out); }
      return;
    }
    const isStatus = (key === 'status' && typeof v === 'string' && SIGNED_STATUS.test(v)) || (key === 'obsolete' && v === true);
    const isStamp = typeof v === 'string' && this.users[v] !== undefined && STAMP.test(key);
    if (!isStatus && !isStamp) return;
    parent = parent === 'lastOos' ? 'oos' : parent;
    const id = parent + '.' + key + '=' + (typeof v === 'string' ? v : '1');
    if (!out[id]) out[id] = { n: 0, name: isStamp ? v : null, perm: NEEDS[key] || NEEDS[parent] || null, sign: isStatus || SIGNED_STAMP.test(key) || SIGNED_STAMP.test(parent) };
    out[id].n++;
  }

  // the person (or, with null, anyone) entered a password to sign in this session in the last two minutes
  async signedRecently(name) { return this.db.signedRecently(this.user.token, name); }

  async log(d, cur) {
    const e = parse(d.j);
    const who = isArr(e) ? text(g(e, 'who', '')) : '';
    this.need(d.t === 'L' && !d.del && isArr(e), 'Log entries are only added.');
    if (d.k === '_audit' || g(e, 'kind', '') !== 'Signed') {
      this.need(d.k !== '_audit' || who === this.user.name || this.users[who] === undefined || (await this.restores()), 'An audit entry names the person who is signed in.');
      return;
    }
    // One password check gives one signature. b80: it is bound to this entry, its meaning and the SHA-256 of what was signed.
    const sig = await this.db.useSignature(d.id, this.user.token, who, { meaning: [text(g(e, 'mod', '')), text(g(e, 'kind', '')), text(g(e, 'text', ''))].filter(Boolean).join(' | ').slice(0, 400), body: d.j });
    this.need(sig !== null || (await this.restores()), 'The server has no password check for this signature.');
    if (sig !== null) this.signatures.push(sig);
  }

  // ---- who can sign in, and as what
  async account(d, cur) {
    const no = 'Your role cannot change this account or role.';
    const nw = parse(d.j) || {};
    const old = cur && !cur.deleted ? (parse(cur.body) || {}) : {};
    const isSuper = this.has(this.user.roles, 'superadmin');
    const isAdmin = isSuper || this.has(this.user.roles, 'admin');
    switch (d.k) {
      case 'uaRetired': this.need(isSuper, no); return;
      case 'uaLock': case 'alLock':
        this.need(isSuper || (d.k === 'alLock' && isAdmin) || (!d.del && !count(P.diffKey(old, nw))), 'Your role cannot unlock an account.'); return;
      case 'rmRoles':
        this.need(isSuper || (isAdmin && d.r !== 'superadmin' && empty(g(g(nw, 'perms'), 'superadmin')) && !(d.t === 'R' && inList(d.r, this.user.roles))), no); return;
      default: break;
    }
    if (d.t !== 'R') { this.need(isAdmin && d.t === 'O', no); return; }
    this.need(text(g(nw, 'login', '')).toLowerCase() === d.r && d.id === 'R~rmUsers~' + this.db.encodeId(text(d.r)), 'The account does not match its login ID.');
    const twin = this.users[g(nw, 'name', '')];
    this.need(!twin || text(twin.login).toLowerCase() === d.r, 'Another account has this name. Signatures are recorded by name.');
    if (!d.del) { const late = await this.accessTraining(old, nw); this.need(!late, text(late)); }
    const samePassword = keepsPassword(old, nw);
    if (d.r === this.user.login && samePassword && !d.del) {
      for (const field of ['mustChange', 'pwSet', 'tmpUntil']) this.need(same(g(nw, field), g(old, field)), 'Set a new password first.');
    }
    if (isSuper) return;
    if (d.r !== this.user.login) {
      this.need(isAdmin && !d.del && !this.has(values(g(old, 'roles', [])).concat(values(g(nw, 'roles', []))), 'superadmin') && (!count(old) || samePassword), no);
      return;
    }
    this.need(count(old) && !d.del, no);
    for (const field of ['name', 'login', 'roles', 'active', 'dept', 'emp', 'join', 'kind']) this.need(same(g(nw, field), g(old, field)), 'Nobody can change their own access.');
  }

  async accessTraining(old, nw) {
    if (!count(old) || empty(g(nw, 'active'))) return null;
    const roles = empty(g(old, 'active')) ? g(nw, 'roles', []) : diff(g(nw, 'roles', []), g(old, 'roles', []));
    for (const permission of APPROVALS.concat(['review', 'execute'])) {
      if (this.has(roles, permission)) { const late = await this.workflow.overdue(text(g(nw, 'name', ''))); if (late) return 'A role that reviews, executes or approves needs current training. ' + late; }
    }
    return null;
  }
}

// Whether a save leaves the password as it is. The tab that set a password goes on sending its hash until it is reloaded.
const bcrypt = require('bcryptjs');
function keepsPassword(old, nw) {
  const hash = g(nw, 'pwH', '');
  return typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash) || (!empty(g(old, 'pwH')) && bcryptOk(hash, old.pwH));
}
function bcryptOk(plain, stored) { try { return typeof stored === 'string' && /^\$2[aby]\$/.test(stored) && bcrypt.compareSync(plain, stored); } catch (e) { return false; } }
function bcryptHash(plain) { return bcrypt.hashSync(plain, Number(process.env.EQMS_BCRYPT_COST || 10)).replace(/^\$2[ab]\$/, '$2y$'); }

module.exports = { Rules, Refused, keepsPassword, bcryptOk, bcryptHash };
