'use strict';
// b74: the document visibility rule, kept by the server as well as by the app (EU GMP Chapter 4, Annex 11 section 12).
// Effective versions are shown to everyone. Other versions (draft, in review, approved and in training, obsolete) go only to
// people who work on documents (Raise, Review, QA approval, Document controller, Edit or administrator permissions) and to the
// trainees of that version. Viewer-only and external accounts never receive them, and never receive other people's password hashes.
const WORK = ['raise', 'review', 'approveQa', 'docControl', 'edit', 'admin', 'superadmin'];
// the app's starting roles, used only when the database has no role records yet
const DEFAULT_ROLES = {
  viewer: ['view', 'export'], initiator: ['view', 'raise', 'edit', 'train'], reviewer: ['view', 'raise', 'edit', 'review', 'execute', 'train'],
  approver: ['view', 'raise', 'edit', 'review', 'execute', 'train', 'approveDept', 'extend'],
  qa: ['view', 'raise', 'edit', 'review', 'execute', 'train', 'approveDept', 'extend', 'classify', 'approveQa', 'retest', 'retro', 'effective', 'supplier', 'close', 'gate', 'ipRelease', 'sae', 'trainMgmt', 'export'],
  admin: ['view', 'train', 'admin', 'config', 'master', 'numbering', 'trainMgmt', 'export'], trcoord: ['view', 'raise', 'edit', 'review', 'train', 'trainMgmt', 'export'],
  smgmt: ['view', 'raise', 'review', 'smReview', 'export'], doccontrol: ['view', 'raise', 'edit', 'review', 'train', 'export', 'docControl'],
  superadmin: ['view', 'admin', 'config', 'master', 'numbering', 'export', 'superadmin']
};
const J = (d) => { try { return d && !d.del ? JSON.parse(d.j) : null; } catch (e) { return null; } };
const term = (n) => /obsolete|superseded/i.test(String(n || ''));
// index of the stage at which a document type is effective: the stage named Effective, else the last stage that is not obsolete or superseded
function effStage(type) {
  const st = (type && Array.isArray(type.stages)) ? type.stages : [];
  if (!st.length) return null;
  const k = st.findIndex((x) => x && x.name === 'Effective'); if (k >= 0) return k;
  let l = st.length - 1; while (l > 0 && term(st[l] && st[l].name)) l--; return l;
}
function released(doc, types) {
  if (!doc || doc.obsolete) return false;
  const t = types.find((x) => x.id === doc.typeId) || types[0]; const k = effStage(t);
  return k !== null && Number(doc.stage) >= k;
}
// who is asking: { full } for people who work on documents, else { full: false, name, login }
async function viewerOf(store, user) {
  if (!user || user.bootstrap) return { full: true };
  const u = J(await store.getDoc('R~rmUsers~' + String(user.login).replace(/[^A-Za-z0-9._-]/g, (c) => '_' + c.charCodeAt(0).toString(16) + '_')));
  if (!u) return { full: false, name: user.name, login: user.login, perms: {} };
  const roleDocs = (await store.coll('rmRoles')).map(J).filter(Boolean);
  const permsOf = (rid) => { const r = roleDocs.find((x) => x.id === rid); if (r && r.perms) return Object.keys(r.perms).filter((k) => r.perms[k]); return roleDocs.length ? [] : (DEFAULT_ROLES[rid] || []); };
  const perms = {}; if (u.active !== false) (u.roles || []).forEach((rid) => permsOf(rid).forEach((p) => { perms[p] = true; }));
  const sa = !!perms.superadmin || (u.roles || []).indexOf('superadmin') >= 0;
  const external = /external/i.test(String(u.kind || '')) || u.dept === 'External';
  const full = sa || (!external && WORK.some((p) => perms[p]));
  return { full, name: u.name, login: u.login, perms, external };
}
// filters a list of record-store documents for the person; keeps the sequence number of the unfiltered list
async function filterDocs(store, user, docs) {
  const V = await viewerOf(store, user); if (V.full) return { docs, hidden: 0, V };
  const types = (await store.coll('lcTypes')).map(J).filter(Boolean);
  const trained = {}; (await store.coll('trRecs')).map(J).filter(Boolean).forEach((r) => { if (r.person === V.name && !r.void && r.mod) trained[r.mod] = true; });
  let hidden = 0; const hiddenKeys = new Set(); const vis = (x) => released(x, types) || !!trained[x.num + ' v' + x.ver];
  if (docs.some((d) => d.k === 'dcDocs' && d.t === 'O')) (await store.coll('dcDocs')).forEach((d) => { const x = J(d); if (x && !vis(x)) hiddenKeys.add(d.r); });
  const out = docs.filter((d) => {
    if (d.k === 'dcDocs' && d.t === 'R' && !d.del) { const x = J(d); if (x && !vis(x)) { hidden++; hiddenKeys.add(d.r); return false; } }
    return true;
  }).map((d) => {
    if (d.k === 'dcDocs' && d.t === 'O' && !d.del) return filterOrder(d, hiddenKeys);
    if (d.k === 'rmUsers' && d.t === 'R' && !d.del) { const x = J(d); if (x && x.login !== V.login && (x.pwH || x.pwHist)) { delete x.pwH; delete x.pwHist; return Object.assign({}, d, { j: JSON.stringify(x) }); } }
    return d;
  });
  return { docs: out, hidden, V };
}
// writes from a person who may not see draft versions: the order of the document register (O~dcDocs) is answered as saved but not
// stored, because that person's copy lacks the hidden versions; documents, other people's accounts and roles are refused
async function planWrite(store, user, docs) {
  const V = await viewerOf(store, user); if (V.full) return { V, keep: docs, echo: [], err: null };
  const bad = docs.find((d) => d && ((d.k === 'dcDocs' && d.t !== 'O') || (d.k === 'rmUsers' && d.t === 'R' && d.r !== V.login) || (d.k === 'rmUsers' && d.t === 'O') || d.k === 'rmRoles'));
  if (bad) return { V, keep: [], echo: [], err: (V.name || user.login) + ' may not change ' + (bad.k === 'dcDocs' ? 'controlled documents' : 'user accounts or roles') + ' (' + String(bad.id).slice(0, 80) + '). Viewer and external accounts read effective documents only.' };
  const echo = []; const keep = [];
  for (const d of docs) {
    if (d && d.k === 'dcDocs' && d.t === 'O') { const cur = await store.getDoc(d.id); echo.push(Object.assign({}, cur || { id: d.id, k: d.k, t: d.t, r: null, v: 0, del: false }, { j: d.j, del: !!d.del && !cur, kept: false })); }
    else keep.push(d);
  }
  return { V, keep, echo, err: null };
}
// the order of the register as the person may see it
function filterOrder(d, hiddenKeys) { if (!hiddenKeys.size) return d; let o = []; try { o = JSON.parse(d.j); } catch (e) { return d; } if (!Array.isArray(o)) return d; return Object.assign({}, d, { j: JSON.stringify(o.filter((k) => !hiddenKeys.has(k))) }); }
module.exports = { filterDocs, planWrite, viewerOf, released, effStage, DEFAULT_ROLES };
