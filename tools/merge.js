// Two people in one record: puts together what each of them added since the version that both started from.
// tools/build_site.py puts these methods into the app. Returns the new text of the record, the steps that both recorded
// (where the saved one stays), and what else the person has to be told. null: this record cannot be put together.
rsMix(coll, baseJ, mineJ, theirsJ) {
  let b; let m; let t; try { b = JSON.parse(baseJ); m = JSON.parse(mineJ); t = JSON.parse(theirsJ); } catch (e) { return null; }
  if (!b || !m || !t || [b, m, t].some((r) => !Array.isArray(r.hist) || r.kind !== m.kind)) return null;
  const kind = coll === 'lfRecs' ? m.kind : coll;
  if (kind === 'cln') return this.rsMixCleaning(b, m, t);
  const part = { lbBook: 'entries', fdLogs: 'entries', use: 'rows', nvpc: 'locs' }[kind];
  if (!part || [b, m, t].some((r) => !r[part])) return null;
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const out = Object.assign({}, t); const clash = []; const notes = [];
  // my new lines of the history that the saved version does not have yet
  const have = {}; t.hist.slice(b.hist.length).forEach((h) => { const j = JSON.stringify(h); have[j] = (have[j] || 0) + 1; });
  let add = m.hist.slice(b.hist.length).filter((h) => { const j = JSON.stringify(h); if (have[j]) { have[j] -= 1; return false; } return true; });
  if (kind === 'nvpc') {
    const L = out.locs = Object.assign({}, t.locs);
    Object.keys(m.locs).forEach((c) => {
      const x = m.locs[c]; const y = t.locs[c]; const z = b.locs[c];
      if (same(x, z) || same(x, y)) return;
      if (y === undefined || same(y, z)) { L[c] = x; return; }
      const r = Object.assign({}, y.r); const zr = (z || {}).r || {};
      const fits = x.s === 'Y' && y.s === 'Y' && Object.keys(x.r).every((p) => { if (same(x.r[p], zr[p]) || same(x.r[p], r[p])) return true; if (r[p] !== undefined && !same(r[p], zr[p])) return false; r[p] = x.r[p]; return true; });
      if (fits) { L[c] = Object.assign({}, y, { r }); return; }
      clash.push(c + ' of ' + m.id); add = add.filter((h) => String(h.text).indexOf(c + ' ') !== 0);
    });
  } else this.rsMixLines(kind, b, m, t, out, clash, notes, (f) => { add = add.map(f).filter((h) => h); });
  // reasons for missed activities: one for each period
  if (Array.isArray(m.miss)) {
    const mine = m.miss.filter((x) => !(t.miss || []).some((y) => same(x, y)) && !(b.miss || []).some((y) => same(x, y)));
    const twice = mine.filter((x) => (t.miss || []).some((y) => y.key === x.key));
    out.miss = (t.miss || []).concat(mine.filter((x) => twice.indexOf(x) < 0));
    if (twice.length) { clash.push('the missed activity of ' + twice.map((x) => x.key).join(', ') + ' in ' + m.id); add = add.filter((h) => !/^Missed activity/.test(h.text)); }
  }
  // A signature for the whole record stands only for what the person saw.
  const whole = ['status', 'closedBy', 'closedOn', 'closeReason', 'closeSig', 'closeWhy', 'sig', 'reviews', 'exc', 'dev', 'end'];
  const mineToo = Object.keys(m).filter((k) => k !== part && k !== 'hist' && k !== 'miss' && !same(m[k], b[k]) && !same(m[k], t[k]));
  if (mineToo.some((k) => whole.indexOf(k) >= 0)) {
    if (same(out[part], m[part]) && whole.every((k) => same(t[k], b[k]) || same(t[k], m[k]))) mineToo.forEach((k) => { if (whole.indexOf(k) >= 0) out[k] = m[k]; });
    else { notes.push(m.id + ' was changed by someone else while you signed for the whole record, so your signature is not saved. Look at the change, then sign again.'); add = add.filter((h) => /^(Line \d|L1\d\d |Missed activity)/.test(h.text)); }
  }
  mineToo.filter((k) => whole.indexOf(k) < 0).forEach((k) => { if (same(t[k], b[k])) out[k] = m[k]; else clash.push(m.id); });
  out.hist = t.hist.concat(add);
  return { j: JSON.stringify(out), clash, notes };
},
// Numbered lines: my new lines come after the lines that the other person added, with the next numbers.
rsMixLines(kind, b, m, t, out, clash, notes, eachHist) {
  const part = kind === 'use' ? 'rows' : 'entries'; const no = kind === 'use' ? 'n' : 'no';
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y); const starts = (x, y) => same(x || [], (y || []).slice(0, (x || []).length));
  const B = b[part]; const M = m[part]; const T = t[part]; const L = out[part] = T.slice();
  const who = { lbBook: (e) => [e.v, e.by, e.when, e.remark, e.corrects], fdLogs: (e) => [e.by, e.when], use: (e) => [e.st, e.stBy] }[kind];
  // lines after the common start that are the same line in both: mine, already saved
  let n0 = B.length; while (n0 < M.length && n0 < T.length && same(who(M[n0]), who(T[n0]))) n0 += 1;
  // whether everything that happened to line x also happened to line y
  const within = {
    lbBook: (x, y) => (x.status !== 'Corrected' || (y.status === 'Corrected' && M.slice(0, n0).some((e) => e.corrects === x.no))) && (!x.verBy || (x.verBy === y.verBy && same(x.verSig, y.verSig))),
    fdLogs: (x, y) => starts(x.corr, y.corr) && (!x.chk || same(x.chk, y.chk) || (y.corr || []).length > (x.corr || []).length) && (!x.rev || same(x.rev, y.rev)),
    use: (x, y) => (!x.en || (x.en === y.en && x.enBy === y.enBy)) && (!x.rev || same(x.rev, y.rev))
  }[kind];
  const gone = {}; const now = {};
  for (let i = 0; i < Math.min(n0, M.length); i++) {
    const x = M[i]; const y = T[i]; const z = B[i];
    if (same(x, z) || (!same(y, z) && within(x, y))) continue;
    if (same(y, z) || within(y, x)) L[i] = x;
    else if (kind === 'lbBook' && x.status === 'Corrected' && y.status !== 'Corrected') L[i] = Object.assign({}, y, { status: 'Corrected' });
    else { gone[i + 1] = 1; clash.push('line ' + (i + 1) + ' of ' + m.id); }
  }
  M.slice(n0).forEach((x, i) => {
    const was = n0 + i + 1; let c = x.corrects;
    if (c && gone[c]) { gone[was] = 1; return; }
    // one activity at a time on one piece of equipment
    if (kind === 'use' && T.slice(n0).some((y) => !y.en || Date.parse(y.en) > Date.parse(x.st))) { gone[was] = 1; notes.push('Someone else recorded an activity in ' + m.id + ' at the same time. Only one activity runs at a time, so yours is not saved. Look at theirs, and repeat yours if it is still needed.'); return; }
    if (c && now[c]) c = now[c];
    const n = now[was] = L.length + 1; const y = Object.assign({}, x, { [no]: n });
    if (kind === 'lbBook') Object.assign(y, { id: 'E' + n, corrects: c });
    L.push(y); if (n !== was) notes.push('Your line ' + was + ' of ' + m.id + ' is now line ' + n + ', because someone else added a line at the same moment.');
  });
  const num = (n) => now[n] || n;
  eachHist((h) => {
    const w = /^Line (\d+(?:, \d+)*)(?: corrected as line (\d+))?/.exec(h.text); if (!w) return h;
    const left = w[1].split(', ').map(Number).filter((n) => !gone[n]); if (!left.length || (w[2] && gone[+w[2]])) return null;
    return Object.assign({}, h, { text: 'Line ' + left.map(num).join(', ') + (w[2] ? ' corrected as line ' + num(+w[2]) : '') + h.text.slice(w[0].length) });
  });
},
// A batch record and what is saved with its steps: the material lots, the use of the equipment and the deviations raised
// automatically. An entry that cannot be kept takes its material, use and deviation back with it.
rsMixLinked(list, dirty, refused) {
  const KS = ['bpBatch', 'bpLots', 'bpEqSt', 'dvRecs']; const res = { docs: {}, clash: [], notes: [], next: 0 };
  const got = {}; list.forEach((d) => { if (d && d.t === 'R' && KS.indexOf(d.k) >= 0 && !d.gone && !d.del) got[d.id] = d; });
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y); const sent = this.rsSent; const mine = {};
  Object.keys(dirty).forEach((id) => { const d = dirty[id]; if (d.t === 'R' && KS.indexOf(d.k) >= 0) mine[id] = JSON.parse(d.j); });
  const of = (k) => Object.keys(mine).filter((id) => dirty[id].k === k && refused.indexOf(id) < 0);
  const lost = {}; refused.forEach((id) => { if (mine[id] && dirty[id].k === 'bpBatch') lost[mine[id].id] = { all: true, gone: {} }; });
  const devs = of('dvRecs').filter((id) => sent[id] === undefined && mine[id].bp);
  if (!Object.keys(lost).length && !Object.keys(got).some((id) => mine[id])) return res;
  // two deviations raised at the same moment got one number: mine takes the next one
  const all = Object.keys(this.rsDocs).concat(Object.keys(got), Object.keys(mine)).filter((id) => id.indexOf('R~dvRecs~') === 0).map((id) => id.slice(9));
  const nextDoc = list.find((d) => d && d.id === 'V~dvNext') || this.rsDocs['V~dvNext']; const renamed = {}; let redo = false;
  devs.forEach((id) => {
    const t = got[id] || this.rsDocs[id]; if (!t || t.del || t.j === dirty[id].j) return;
    const r = mine[id]; const w = /^(.*-)(\d+)$/.exec(r.id); if (!w) return;
    const n = Math.max(Number(nextDoc && nextDoc.j) || 0, 1 + Math.max.apply(null, all.filter((x) => x.indexOf(w[1]) === 0).map((x) => +x.slice(w[1].length) || 0)));
    const to = w[1] + String(n).padStart(w[2].length, '0'); all.push(to); redo = true;
    Object.keys(mine).filter((x) => dirty[x].k === 'bpBatch').forEach((x) => { mine[x] = JSON.parse(JSON.stringify(mine[x]).split(r.id).join(to)); });
    renamed[id] = Object.assign({}, r, { id: to, hist: r.hist.concat([{ when: r.hist[0].when, who: r.hist[0].who, text: 'Numbered ' + to + ', because ' + r.id + ' was given to another deviation at the same moment.' }]) });
  });
  const base = (id) => JSON.parse(sent[id]); const theirs = (id) => (got[id] ? JSON.parse(got[id].j) : base(id));
  const bats = of('bpBatch').filter((id) => sent[id] !== undefined); const lots = of('bpLots').filter((id) => sent[id] !== undefined); const eqs = of('bpEqSt');
  const force = {}; const stop = (bid, no, why) => { const f = force[bid] || (force[bid] = {}); if (f[no]) return false; f[no] = why; return true; };
  let mixed; let extra;
  for (let again = true; again;) {
    again = false; mixed = {}; extra = { clash: [], notes: [] };
    bats.forEach((id) => { const x = this.rsMixBatch(base(id), mine[id], theirs(id), force[mine[id].id] || {}); if (!x) { lost[mine[id].id] = { all: true, gone: {} }; mixed[id] = theirs(id); extra.clash.push(mine[id].id); return; } mixed[id] = x.out; lost[x.out.id] = x; extra.clash = extra.clash.concat(x.clash); extra.notes = extra.notes.concat(x.notes); });
    const isLost = (bid, no) => !!lost[bid] && (lost[bid].all || !!lost[bid].gone[no]);
    lots.forEach((id) => {
      const b = base(id); const m = mine[id]; const t = theirs(id); const out = Object.assign({}, t);
      const add = (m.use || []).slice((b.use || []).length).filter((u) => !(t.use || []).some((y) => same(u, y))); const use = add.filter((u) => !isLost(u.bid, u.step));
      const left = Math.round((t.left - use.reduce((n, u) => n + this.bpConv(u.qty, u.unit, m.uom), 0)) * 100000) / 100000;
      if (use.length && left < 0) { const u = use[use.length - 1]; again = stop(u.bid, u.step, 'lot ' + m.id + ' has only ' + t.left + ' ' + m.uom + ' left') || again; }
      let hist = this.rsAdded(b, m, t).filter((h) => { const w = /dispensed to (\S+) step (\d+)\.$/.exec(h.text); return !w || !isLost(w[1], +w[2]); });
      if (use.length) { out.left = left; out.use = (t.use || []).concat(use); }
      const own = Object.keys(m).filter((k) => ['left', 'use', 'hist'].indexOf(k) < 0 && !same(m[k], b[k]) && !same(m[k], t[k]));
      if (own.length) { if (own.every((k) => same(t[k], b[k]))) own.forEach((k) => { out[k] = m[k]; }); else { extra.clash.push('lot ' + m.id); hist = hist.filter((h) => / dispensed to /.test(h.text)); } }
      out.hist = t.hist.concat(hist); mixed[id] = out;
    });
    eqs.forEach((id) => {
      const m = mine[id]; const isNew = sent[id] === undefined; if (isNew && !got[id] && !Object.keys(lost).some((x) => lost[x].all || Object.keys(lost[x].gone).length)) return;
      const b = isNew ? { id: m.id, hold: 72, camp: 3, last: 0, type: '', by: '', used: [], hist: [] } : base(id); const t = got[id] ? JSON.parse(got[id].j) : b; const out = Object.assign({}, t);
      const uses = (bid) => bats.some((x) => mine[x].id === bid && mine[x].steps.some((y) => y.t === 'equip' && y.done && y.done.v === m.id && !isLost(bid, y.no)));
      let hist = this.rsAdded(b, m, t); const gone = (h) => { const c = / recorded in (\S+) step (\d+)\./.exec(h.text); if (c) return isLost(c[1], +c[2]); const u = /^Used for (\S+), batch /.exec(h.text); return !!u && !!lost[u[1]] && !uses(u[1]); };
      const cleaned = hist.filter((h) => / recorded in (\S+) step (\d+)\./.test(h.text)); hist = hist.filter((h) => !gone(h));
      if (cleaned.length && !cleaned.some(gone) && m.last > t.last) { Object.assign(out, { last: m.last, type: m.type, by: m.by }); if (m.type === 'Full cleaning') out.used = (t.used || []).filter((x) => (b.used || []).indexOf(x) < 0 || (m.used || []).indexOf(x) >= 0); }
      hist.forEach((h) => { const u = /^Used for (\S+), batch /.exec(h.text); if (u && (m.used || []).indexOf(u[1]) >= 0 && (out.used || []).indexOf(u[1]) < 0) { if ((out.used || []).length >= out.camp) bats.filter((x) => mine[x].id === u[1]).forEach((x) => { mine[x].steps.forEach((y, i) => { if (y.t === 'equip' && y.done && y.done.v === m.id && !same(y, base(x).steps[i])) again = stop(u[1], y.no, m.id + ' has reached its campaign limit of ' + out.camp + ' batches') || again; }); }); out.used = (out.used || []).concat([u[1]]); } });
      if (['hold', 'camp'].some((k) => m[k] !== b[k] && m[k] !== t[k])) { if (t.hold === b.hold && t.camp === b.camp) { out.hold = m.hold; out.camp = m.camp; } else { extra.clash.push('the cleaning rule of ' + m.id); hist = hist.filter((h) => !/^Rule set/.test(h.text)); } }
      out.hist = t.hist.concat(hist); if (isNew && !got[id] && !hist.length) mixed[id] = null; else mixed[id] = out;
    });
  }
  devs.forEach((id) => {
    const r = renamed[id] || mine[id]; const w = /: (\S+) (?:step (\d+) |(reconciliation):)/.exec(r.hist[0].text); const x = lost[r.bp];
    if (x && (x.all || (w && (w[2] ? x.gone[+w[2]] : x.recon)))) { mixed[id] = null; redo = true; return; }
    res.next = Math.max(res.next, 1 + Number(/\d+$/.exec(r.id)[0]));
    if (renamed[id]) { mixed[id] = null; mixed['R~dvRecs~' + this.rsEnc(r.id)] = r; extra.notes.push('Your deviation is ' + r.id + ', because someone else raised ' + mine[id].id + ' at the same moment.'); }
  });
  res.next = redo ? Math.max(res.next, Number(nextDoc && nextDoc.j) || 0) : 0;
  Object.keys(mixed).forEach((id) => { const j = mixed[id] ? JSON.stringify(mixed[id]) : null; if (got[id] || !dirty[id] || j !== dirty[id].j) res.docs[id] = j; });
  res.clash = extra.clash; res.notes = extra.notes; return res;
},
// my new lines of the history that the saved version does not have yet
rsAdded(b, m, t) {
  const have = {}; t.hist.slice(b.hist.length).forEach((h) => { const j = JSON.stringify(h); have[j] = (have[j] || 0) + 1; });
  return m.hist.slice(b.hist.length).filter((h) => { const j = JSON.stringify(h); if (have[j]) { have[j] -= 1; return false; } return true; });
},
// The steps of a batch record. force: steps of mine that cannot be kept, with the reason.
rsMixBatch(b, m, t, force) {
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y); const N = t.steps.length;
  if (![b, m].every((r) => r.steps.length === N && r.steps.every((y, i) => y.no === t.steps[i].no)) || !same(m.hist[0], t.hist[0])) return null;
  const out = Object.assign({}, t); const clash = []; const notes = []; const gone = {}; const id = m.id;
  let add = this.rsAdded(b, m, t);
  const nos = (h) => { const w = /^Step (\d+) /.exec(h.text); if (!w) return []; const r = / Recalculated step (\d+(?:, \d+)*)\./.exec(h.text); return [+w[1]].concat(r ? r[1].split(', ').map(Number) : []); };
  const open = {}; add.forEach((h) => nos(h).forEach((n) => { open[n] = 1; }));
  const B = b.steps; const M = m.steps; const T = t.steps; const val = (y) => JSON.stringify(y.done ? [y.done.v, y.done.lot, !!y.done.na] : null);
  const own = M.map((x, i) => !same(x, B[i]) && !same(x, T[i]) && (same(T[i], B[i]) || !!open[x.no])); // changed by me, and not saved yet
  const shut = t.status !== b.status && ['In progress', 'On hold'].indexOf(t.status) < 0; const late = []; const after = [];
  const drop = (i, L) => { if (!own[i] || gone[M[i].no]) return false; gone[M[i].no] = 1; if (L && !(M[i].done || {}).auto) L.push(M[i].no); return true; };
  own.forEach((o, i) => {
    if (!o) return; const n = M[i].no;
    if (shut) drop(i, late);
    else if (!same(T[i], B[i])) { drop(i); if (!(M[i].done || {}).auto) clash.push('step ' + n + ' of ' + id); }
    else if (force[n]) { drop(i); notes.push('Your entry in step ' + n + ' of ' + id + ' is not saved, because ' + force[n] + ' after an entry that someone else made at the same moment.'); }
  });
  // calculated and conditional steps stand only with the values that they were made from; and no step comes before an open one
  const from = M.map((x) => M.map((y, j) => j).filter((j) => M[j].key && new RegExp('\\b' + M[j].key + '\\b').test(String(x.f || '') + ' ' + String(x.cond || ''))));
  for (let more = true; more;) {
    more = false; const mineVal = (i) => own[i] && val(M[i]) !== val(B[i]); const their = (i) => val(T[i]) !== val(B[i]);
    from.forEach((L, i) => L.forEach((j) => {
      if (mineVal(i) && !gone[M[i].no] && (their(j) || gone[M[j].no])) more = drop(i, after) || more;
      if (mineVal(j) && !gone[M[j].no] && (their(i) || gone[M[i].no])) more = drop(j, after) || more;
    }));
    let hole = false; M.forEach((x, i) => { const y = own[i] && !gone[x.no] ? x : T[i]; if (hole && y === x && own[i] && !B[i].done) more = drop(i, after) || more; if (!y.done) hole = true; });
  }
  if (after.length) notes.push('Your entry in step ' + after.sort((x, y) => x - y).join(', ') + ' of ' + id + ' is not saved either, because it depends on a step that is not as you saw it. Look at the record, and repeat yours if it is still needed.');
  out.steps = T.map((y, i) => (own[i] && !gone[y.no] ? M[i] : y));
  const isRec = (h) => /^Reconciliation saved/.test(h.text); let recon = false;
  if (!same(m.recon, b.recon) && !same(m.recon, t.recon) && (same(t.recon, b.recon) || add.some(isRec))) {
    if (shut) { recon = true; late.push('reconciliation'); } else if (same(t.recon, b.recon)) out.recon = m.recon; else { recon = true; clash.push('the reconciliation of ' + id); }
  }
  if (late.length) notes.push(id + ' went to ' + t.status + ' while you worked in it, so your entry is not saved (' + late.map((x) => (typeof x === 'number' ? 'step ' + x : x)).join(', ') + '). Tell QA if it is still needed.');
  add = add.filter((h) => { const n = nos(h)[0]; return n !== undefined ? !gone[n] : !(recon && isRec(h)); });
  const work = (h) => nos(h).length > 0 || isRec(h) || (h.who === 'eQMS (condition)'); const held = (h) => /^(Put on hold|Hold removed)\. /.test(h.text);
  if (t.status === 'On hold' && b.status !== 'On hold' && add.some(work)) notes.push(id + ' was put on hold while you worked in it. Your entry is saved; do not go on until the hold is removed.');
  // A signature for the whole record stands only for what the person saw. A hold needs no look at the steps.
  const signs = ['status', 'disp', 'excRev'].filter((k) => !same(m[k], b[k]) && !same(m[k], t[k])); const rest = (h) => !work(h) && !held(h);
  if (signs.length || add.some(rest)) {
    const unsigned = () => notes.push(id + ' was changed by someone else while you signed for the whole record, so your signature is not saved. Look at the change, then sign again.');
    const seen = same(out.steps, m.steps) && same(out.recon, m.recon) && ['status', 'disp', 'excRev'].every((k) => same(t[k], b[k])); const final = ['Released', 'Rejected'].indexOf(t.status) >= 0;
    if (m.status === 'On hold' && b.status !== 'On hold') { if (!final) { out.status = 'On hold'; if (!seen && add.some(rest)) { add = add.filter((h) => !rest(h)); unsigned(); } } else { add = add.filter(work); notes.push(id + ' was ' + t.status.toLowerCase() + ' at the same moment, so it is not put on hold.'); } }
    else if (b.status === 'On hold' && t.status === 'On hold' && !add.some(rest)) signs.forEach((k) => { out[k] = m[k]; });
    else if (signs.length && seen) signs.forEach((k) => { out[k] = m[k]; });
    else if (add.some(rest)) { add = add.filter(b.status === 'On hold' ? work : (h) => !rest(h)); unsigned(); }
  }
  Object.keys(m).filter((k) => ['steps', 'recon', 'hist', 'status', 'disp', 'excRev'].indexOf(k) < 0 && !same(m[k], b[k]) && !same(m[k], t[k])).forEach((k) => { if (same(t[k], b[k])) out[k] = m[k]; else clash.push(id); });
  out.hist = t.hist.concat(add);
  return { out, clash, notes, gone, recon };
},
rsMixCleaning(base, mine, their) {
if ([base, mine, their].some((r) => !r.bl)) return null;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b); const ticks = (b) => ((b || {}).st || []).reduce((n, y) => n + ((y || {}).n || 0), 0);
const join = (t, m) => {
const ts = t.st || []; const ms = m.st || [];
if (t.na || m.na || (ts.length && ms.length && ['dis', 'dlot'].some((k) => (t[k] || '') !== (m[k] || ''))) || (t.chk && m.chk && !same(t.chk, m.chk)) || ts.some((y, i) => y.end && ms[i] && ms[i].end && (y.end !== ms[i].end || y.by !== ms[i].by))) return null;
const st = (ts.length > ms.length ? ts : ms).map((z, i) => { const a = ts[i]; const b = ms[i]; return a && b ? { n: Math.max(a.n, b.n), start: a.start, end: a.end || b.end, by: a.end ? a.by : b.by } : (a || b); });
return Object.assign({}, m, t, { st }, t.chk || m.chk ? { chk: t.chk || m.chk } : {});
};
// my new lines of the history that the saved version does not have yet
const have = {}; their.hist.slice(base.hist.length).forEach((h) => { const j = JSON.stringify(h); have[j] = (have[j] || 0) + 1; });
let add = mine.hist.slice(base.hist.length).filter((h) => { const j = JSON.stringify(h); if (have[j]) { have[j] -= 1; return false; } return true; });
const bl = Object.assign({}, their.bl); const clash = []; const R = this.lfClnRooms();
Object.keys(mine.bl).forEach((k) => {
const b = base.bl[k]; const m = mine.bl[k]; const t = their.bl[k]; if (same(m, b)) return;
if (t === undefined || same(t, b)) { bl[k] = m; return; }
const p = k.split('.'); const name = R[+p[0]].room + ', ' + R[+p[0]].blocks[+p[1]].title; const x = same(m, t) ? t : join(t, m); const of = (h) => String(h.text).indexOf(name + ': ') === 0;
if (!x) { clash.push(name); add = add.filter((h) => !of(h)); return; }
bl[k] = x; let extra = add.filter((h) => of(h) && String(h.text).indexOf(name + ': ticked ') === 0).length - (ticks(x) - ticks(t));
add = add.filter((h) => { if (extra > 0 && of(h) && String(h.text).indexOf(name + ': ticked ') === 0) { extra -= 1; return false; } return true; });
});
const out = Object.assign({}, their, { bl });
const all = R.every((r0, i) => r0.blocks.every((b0, j) => ['Checked', 'Not applicable'].indexOf(this.lfBlkState(out, i, j)) >= 0));
if (their.status === 'In progress' && all) { out.status = 'Completed'; if (!add.some((h) => / Record completed\.$/.test(h.text))) add.push({ when: this.alStamp(), who: this.uaCur().name, text: 'All blocks are done and checked. Record completed.' }); }
else add = add.map((h) => (/ Record completed\.$/.test(h.text) ? Object.assign({}, h, { text: h.text.replace(/ Record completed\.$/, '') }) : h));
out.hist = their.hist.concat(add); return { j: JSON.stringify(out), clash, notes: [] };
}
