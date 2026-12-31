'use strict';
// Saving rows (port of save() in server/api.php, b80): one transaction, a version check on every row, the rules of
// rules.js on every row, passwords stored as bcrypt hashes, and (new in b80) one row of the server audit trail per change,
// written in the same transaction, hash-chained, with the server's time and the signatures that this save used.
const { Rules, Refused, keepsPassword, bcryptOk, bcryptHash } = require('./rules');
const common = require('../store/common');

const STOPS = 'V~lbBlk';
const PASSWORD_KEPT = 'server';
const PUBLISHED = ['Super@2026', 'Sign@2026'];
const enc = common.encodeId;
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

function pwHash(login, pw) { return common.sha256('eqms|' + String(login || '').toLowerCase() + '|' + String(pw || '')); }
// the app's rsHash()
function textHash(s) { let a = 0x811c9dc5; let b = 0x01000193 ^ 0x5bd1e995; const t = String(s); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822519) >>> 0; } return ('0000000' + a.toString(16)).slice(-8) + ('0000000' + b.toString(16)).slice(-8); }
function doc(kind, coll, record, json, base = 0, sort = 0) { return { id: kind + '~' + coll + (record === null ? '' : '~' + enc(record)), k: coll, t: kind, r: kind === 'R' ? record : null, j: json, n: sort, del: false, base }; }
// Hashes never leave the server. Works on the text, because the app compares records as text.
function hidePasswords(json) { return String(json).replace(/"pwH":"[^"]*"/g, '"pwH":"' + PASSWORD_KEPT + '"').replace(/"pwHist":\[[^\]]*\]/g, '"pwHist":[]'); }
function rowToDoc(r) {
  return { id: r.doc_id, k: r.coll, t: r.kind, r: r.record_id, j: r.coll === 'rmUsers' ? hidePasswords(r.body) : r.body, n: Number(r.sort_key) || 0, del: !!r.deleted, v: Number(r.version),
    at: typeof r.changed_at === 'string' ? Date.parse(r.changed_at) : new Date(r.changed_at).getTime(), by: r.changed_by, seq: Number(r.seq) };
}
function checkDoc(d) {
  const m = d && typeof d.id === 'string' && d.id.length <= 450 ? d.id.match(/^([RVLO])~([A-Za-z0-9_]{1,100})(~[A-Za-z0-9._~-]+)?$/) : null;
  if (!m || d.t !== m[1] || d.k !== m[2] || typeof d.j !== 'string' || !(typeof d.r === 'string' || d.r === null || d.r === undefined) || !(d.n === undefined || typeof d.n === 'number' || (typeof d.n === 'string' && d.n.trim() !== '' && !Number.isNaN(Number(d.n)))) || !(d.base === undefined || Number.isInteger(d.base))) {
    const e = new Error('A document is not in the eQMS record format.'); e.status = 400; throw e;
  }
  try { JSON.parse(d.j); } catch (x) { const e = new Error('Document ' + d.id + ' is not valid JSON.'); e.status = 400; throw e; }
  return { id: d.id, k: m[2], t: m[1], r: d.r === undefined ? null : d.r, j: d.j, n: d.n === undefined ? 0 : Number(d.n), del: !!d.del, base: d.base === undefined ? 0 : d.base };
}
function wasUsed(account, hash) { return [account && account.pwH || ''].concat((account && account.pwHist) || []).some((h) => h !== '' && bcryptOk(hash, h)); }

// The account as it is stored: with the password it had, or a new one after checking it
async function storePassword(t, user, json, cur) {
  const account = JSON.parse(json);
  const old = cur ? (parse(cur.body) || {}) : {};
  let past = Array.isArray(old.pwHist) ? old.pwHist : [];
  let stored;
  if (keepsPassword(old, account)) stored = old.pwH || '';
  else {
    for (const p of PUBLISHED) if (account.pwH === pwHash(account.login, p)) throw new Refused('This password is published with the app. Choose another one.');
    if (wasUsed(old, account.pwH)) throw new Refused('The password cannot be the current password or one of the last three.');
    if (String(account.login).toLowerCase() === user.login && !(await t.confirmed(user))) throw new Refused('Enter the current password to change it.');
    stored = bcryptHash(account.pwH);
    past = [old.pwH || ''].filter(Boolean).concat(past).slice(0, 3);
  }
  account.pwH = stored; account.pwHist = past;
  return JSON.stringify(account);
}

// The notes of the old one-row list of stopped lines, as rows with the ids the app gives them
function stopNotes(json, sort) {
  const out = []; const seen = {}; const list = parse(json);
  (Array.isArray(list) ? list : []).forEach((note, i) => {
    const j = JSON.stringify(note); const id = 'L~lbBlk~' + textHash(j);
    seen[id] = (seen[id] || 0) + 1;
    out.push(Object.assign(doc('L', 'lbBlk', null, j, 0, sort + i), { id: id + (seen[id] > 1 ? '~' + seen[id] : ''), j }));
  });
  return out;
}

// Saves rows in one transaction. A row based on an older version is not saved; its current content is returned as a conflict.
// together: when someone else changed one of these records, none is saved, and the app puts both changes together and sends them again.
async function save(store, docs0, user, ip, together = false) {
  return store.tx(async (t) => {
    let docs = docs0.slice(); const saved = []; const conflicts = []; const refused = []; const held = [];
    const oldStops = docs.find((d) => d.id === STOPS);
    if (oldStops && !oldStops.del) {
      docs = docs.filter((d) => d.id !== STOPS);
      for (const d of stopNotes(oldStops.j, Date.now() * 1000)) { const note = parse(d.j); if (note && note.who === user.name && !(await t.find(d.id))) docs.push(d); }
      const row = await t.find(STOPS);
      saved.push(Object.assign(row ? rowToDoc(row) : Object.assign({}, oldStops, { v: 0, at: 0, by: '', seq: 0 }), { j: oldStops.j, del: false }));
    }
    const rank = (d) => (d.del ? 5 : ({ alSigLog: 0, trRecs: 1, eqStd: 1, eqList: 2, bpEqSt: 2, liRec: 2, bpLots: 4 })[d.k] !== undefined ? ({ alSigLog: 0, trRecs: 1, eqStd: 1, eqList: 2, bpEqSt: 2, liRec: 2, bpLots: 4 })[d.k] : 3);
    docs.sort((a, b) => rank(a) - rank(b));
    const blocked = {};
    const at = new Date(); const atIso = at.toISOString();
    const system = user.login[0] === '(';
    const rules = system ? null : await new Rules(t, user).init();
    if (rules) await rules.begin(docs);
    const isStale = (d, cur) => !!cur && (Number(cur.version) !== Number(d.base) || (cur.kind === 'L' && (cur.body !== d.j || d.del)));
    const linked = (d) => { if (d.del) return false; if (['bpBatch', 'bpLots', 'bpEqSt'].indexOf(d.k) >= 0 && d.t === 'R') return true; if (d.id === 'V~dvNext') return true; if (d.k === 'dvRecs' && d.t === 'R' && !d.base) { const v = parse(d.j) || {}; return !!v.bp; } return false; };
    const entry = docs.some((d) => d.k === 'bpBatch' && d.t === 'R' && !d.del && d.base) ? docs.filter(linked) : [];
    let hold = false; for (const d of entry) if (isStale(d, await t.find(d.id))) { hold = true; break; }
    if (together) {
      let any = false; for (const d of docs) if ((d.t === 'R' || d.t === 'V') && isStale(d, await t.find(d.id))) { any = true; break; }
      if (any) { const keep = []; for (const d of docs) { if (d.t !== 'L' && !isStale(d, await t.find(d.id))) held.push(d.id); else keep.push(d); } docs = keep; }
    }
    const written = []; let prev = null;
    for (const d of docs) {
      if (rules && rules.converts(d.k) && !Object.prototype.hasOwnProperty.call(blocked, d.k)) blocked[d.k] = await whyNotAll(t, rules, docs.filter((x) => x.k === d.k), isStale);
      const cur = await t.find(d.id);
      if (isStale(d, cur)) { conflicts.push(rowToDoc(cur)); continue; }
      if (entry.length && linked(d) && (hold || (d.k === 'bpLots' && refused.some((x) => x.id.indexOf('R~bpBatch~') === 0)))) { held.push(d.id); continue; }
      let json = d.j;
      try {
        if (blocked[d.k]) throw new Refused(blocked[d.k]);
        if (rules) await rules.check(d, cur);
        if (rules && d.k === 'rmUsers' && d.t === 'R') json = await storePassword(t, user, json, cur);
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        refused.push({ id: d.id, reason: e.message });
        await t.writeLog(at, user, d.id, cur ? Number(cur.version) : 0, 'refused', ip);
        conflicts.push(cur ? rowToDoc(cur) : { id: d.id, k: d.k, t: d.t, r: d.r, j: d.j, n: 0, del: true, v: 0, at: 0, by: '', seq: 0 });
        continue;
      }
      const seq = await t.nextSeq();
      const version = cur ? Number(cur.version) + 1 : 1;
      await t.write(d, cur, json, version, seq, at, user.name);
      const action = d.del ? 'mark deleted' : (rules && rules.restored ? 'restore' : (cur ? 'update' : 'insert'));
      await t.writeLog(at, user, d.id, version, action, ip);
      written.push({ d, cur, json, version, action });
      saved.push(Object.assign(rowToDoc({ doc_id: d.id, coll: d.k, kind: d.t, record_id: d.r, body: d.j, sort_key: d.n, deleted: d.del, version, changed_at: atIso, changed_by: user.name, seq }), { j: d.j }));
    }
    // b80: the server audit trail and the binding of each signature to what was saved with it
    const sigs = rules ? rules.signatures : [];
    if (written.length) {
      prev = await t.lastAuditHash();
      for (const w of written) {
        if (w.d.t === 'O' || w.d.t === 'L') continue;
        const ch = w.d.k === 'fsBin' ? [{ f: '(file part)', o: null, n: 'sha256 ' + common.sha256(w.json) }] : common.changes(w.cur && !w.cur.deleted ? w.cur.body : null, w.d.del ? null : w.json);
        const e = { at: atIso, user_login: user.login, user_name: user.name, doc_id: w.d.id, coll: w.d.k, record_id: w.d.r === null || w.d.r === undefined ? null : String(w.d.r), version: w.version, action: w.action, changes: JSON.stringify(ch), signature_ids: sigs.length ? sigs.join(',') : null, client_ip: ip || null };
        e.prev_hash = prev; e.row_hash = common.auditHash(e, prev); prev = e.row_hash;
        await t.audit(e);
      }
      if (sigs.length) await t.bindSignatures(sigs, written.filter((w) => w.d.t !== 'L' && w.d.t !== 'O').map((w) => ({ id: w.d.id, v: w.version, sha256: common.sha256(w.json) })));
    }
    return { seq: await t.maxSeq(), docs: saved, conflicts, refused, held };
  });
}

async function whyNotAll(t, rules, docs, isStale) {
  for (const d of docs) if (isStale(d, await t.find(d.id))) return 'Someone else changed these records at the same time. Do it again.';
  for (const d of docs) { try { await rules.check(d, await t.find(d.id)); } catch (e) { if (e instanceof Refused) return e.message; throw e; } }
  return null;
}

module.exports = { save, checkDoc, rowToDoc, hidePasswords, pwHash, doc, textHash, stopNotes, wasUsed, PASSWORD_KEPT, PUBLISHED, bcryptHash, bcryptOk };
