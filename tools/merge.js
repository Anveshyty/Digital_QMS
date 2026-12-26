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
// Every other record, list and setting. Two changes go together when they touch different parts. When both touched the same
// part, or one of them moved the record on or signed for it, the saved one stays, and my whole change to that record, with
// what I changed together with it, is taken back: a signature stands only for what the person saw.
rsMixRest(list, dirty, refused) {
  const OWN = ['bpBatch', 'bpLots', 'bpEqSt', 'lbBook', 'fdLogs']; const QUIET = ['uiPref', 'vlFav', 'vlRecent', 'pvLog', 'alFail', 'uaFail', 'sbLog', 'sbExp', 'agRuns', 'agSess', 'agMem', 'agRem', 'agProp'];
  const res = { docs: {}, set: {}, notes: [] }; const sent = this.rsSent; const J = JSON.stringify; const same = (x, y) => J(x) === J(y);
  const got = {}; list.forEach((d) => { if (d && d.id && (d.t === 'R' || d.t === 'V') && !d.gone && !d.del && refused.indexOf(d.id) < 0) got[d.id] = d; });
  const ids = Object.keys(dirty).filter((id) => (dirty[id].t === 'R' || dirty[id].t === 'V') && refused.indexOf(id) < 0);
  const old = (id) => { const d = got[id] || this.rsDocs[id]; return d && !d.del ? d : null; };
  const fresh = (id) => dirty[id].t === 'R' && sent[id] === undefined; const taken = ids.filter((id) => fresh(id) && old(id) && old(id).j !== dirty[id].j);
  const gate = ['V~pdDone', 'V~pdSign']; const both = gate.some((id) => got[id]) && gate.some((id) => dirty[id]);
  if (!taken.length && !ids.some((id) => got[id]) && !both) return res;
  const mine = {}; ids.forEach((id) => { mine[id] = dirty[id].j; });
  // a counter or setting goes up to at least n, also when mine was saved before
  const bump = (at, n) => {
    const c = at[0]; if (!mine[c]) { const d = old(c); if (!d) return; mine[c] = d.j; dirty[c] = { id: c, k: c.slice(2), t: 'V', j: d.j }; ids.push(c); if (/(Next[A-Z]?|Num)$/.test(c) && c !== 'V~supNum') counters.push(c); }
    const up = (v, i) => (i === at.length ? Math.max(+v || 0, n) : Object.assign({}, v, { [at[i]]: up((v || {})[at[i]], i + 1) })); mine[c] = J(up(JSON.parse(mine[c]), 1));
  };
  const own = (id) => OWN.indexOf(dirty[id].k) >= 0 || (dirty[id].k === 'lfRecs' && ['cln', 'use', 'nvpc'].indexOf(JSON.parse(mine[id]).kind) >= 0);
  const name = (id) => { const r = JSON.parse(mine[id]); const c = (this.sbCatalog ? this.sbCatalog()[dirty[id].k] : null) || []; return dirty[id].t === 'V' ? 'A list or setting in ' + (c[1] || dirty[id].k) : String(r.id || r.num || r.name || r.batch || r.code || r.line || r.key || r.eq || dirty[id].r); };
  // counters: the higher one. A number that both of us took goes to the saved record, and mine takes the next one.
  const counters = Object.keys(dirty).filter((id) => /^V~[A-Za-z]*(Next[A-Z]?|Num)$/.test(id) && mine[id] && /^[-\d]+$|^\{("[^"]*":|[-\d{},])*\}$/.test(mine[id]));
  const higher = (m, t) => (typeof m === 'number' && typeof t === 'number' ? Math.max(m, t) : (m && t && typeof m === 'object' && typeof t === 'object' && !Array.isArray(m) ? Object.keys(Object.assign({}, t, m)).reduce((o, k) => { o[k] = m[k] === undefined ? t[k] : (t[k] === undefined ? m[k] : higher(m[k], t[k])); return o; }, {}) : t));
  const lost = {}; const why = {};
  taken.forEach((id) => {
    const k = dirty[id].k; const r = JSON.parse(mine[id]); if (k === 'dvRecs' && r.bp) return;
    const w = /^(.*?)(\d+)$/.exec(String(r.id || '')); const n0 = w ? +w[2] : 0; let counted = false;
    // my counters that passed this number
    const own1 = this.rsNumOf = this.rsNumOf || {}; const past = (v, b0, at) => { if (typeof v === 'number') { if (v > n0 && !(b0 > n0)) { counted = true; (own1[k] = own1[k] || {})[at.join('.')] = at; } } else Object.keys(v).forEach((x) => past(v[x], (b0 || {})[x], at.concat(x))); };
    counters.forEach((c) => past(JSON.parse(mine[c]), JSON.parse(sent[c] || '0'), [c]));
    if (own1[k] || /^(supMat|supVen)$/.test(k)) counted = true; // these records are numbered by a counter, also when the counter was saved before
    if (!w || id !== 'R~' + k + '~' + this.rsEnc(r.id) || (!counted && !/-\d{2,4}-\d{3,}$/.test(r.id)) || k === 'bpLots') { lost[id] = 1; return; }
    const pre = 'R~' + k + '~'; let n = n0; const used = (x) => this.rsDocs[pre + this.rsEnc(x)] || got[pre + this.rsEnc(x)] || mine[pre + this.rsEnc(x)]; let to; do { n += 1; to = w[1] + String(n).padStart(w[2].length, '0'); } while (used(to));
    // only in what I added: the saved parts can name the other person's record
    const ren = (v, o) => {
      if (v === undefined || J(v).indexOf(r.id) < 0 || same(v, o)) return v; if (typeof v === 'string') return v.split(r.id).join(to);
      if (Array.isArray(v)) { const had = {}; (Array.isArray(o) ? o : []).forEach((y) => { had[J(y)] = (had[J(y)] || 0) + 1; }); return v.map((y) => { if (had[J(y)]) { had[J(y)] -= 1; return y; } return ren(y, y && y.id !== undefined && y.id !== r.id && Array.isArray(o) ? o.find((z) => z && z.id === y.id) : undefined); }); }
      return Object.keys(v).reduce((q, x) => { q[x] = ren(v[x], o && typeof o === 'object' ? o[x] : undefined); return q; }, {});
    };
    Object.keys(mine).forEach((x) => { if (!mine[x] || mine[x].indexOf(r.id) < 0 || (x !== id && taken.indexOf(x) >= 0 && x.indexOf(pre) === 0)) return; mine[x] = J(ren(JSON.parse(mine[x]), x !== id && sent[x] !== undefined ? JSON.parse(sent[x]) : undefined)); });
    // the counter of these records goes past the new number, also when it was saved before (a number lost twice in a row)
    Object.values(own1[k] || {}).forEach((at) => bump(at, n + 1));
    const nid = pre + this.rsEnc(to); mine[nid] = mine[id]; mine[id] = null; dirty[nid] = Object.assign({}, dirty[id], { id: nid, r: to, j: mine[nid] }); ids.push(nid); res.docs[id] = null; res.docs[nid] = mine[nid];
    res.notes.push('Your new record is ' + to + ', because someone else created ' + r.id + ' at the same moment.');
  });
  // a new material or vendor also has a code of its own, and a material an item code
  ids.filter((id) => mine[id] && !lost[id] && /^(supMat|supVen)$/.test(dirty[id].k) && fresh(id)).forEach((id) => {
    const k = dirty[id].k; const pre = 'R~' + k + '~'; const v = JSON.parse(mine[id]); const others = Object.keys(Object.assign({}, this.rsDocs, got)).filter((x) => x.indexOf(pre) === 0 && x !== id).map((x) => JSON.parse((got[x] || this.rsDocs[x]).j)).concat(Object.keys(mine).filter((x) => x !== id && x.indexOf(pre) === 0 && mine[x]).map((x) => JSON.parse(mine[x])));
    let t = mine[id]; const said = []; ['code', 'item'].forEach((f) => { let c = String(v[f] || ''); while (c && others.some((x) => String(x[f]) === c)) c = c.replace(/\d+$/, (q) => String(+q + 1).padStart(q.length, '0')); if (c && c !== String(v[f])) { t = t.split(v[f]).join(c); said.push((f === 'code' ? 'the code ' : 'the item code ') + c); } });
    if (!said.length) return; mine[id] = t; res.docs[id] = t; const E = v.code && (k === 'supMat' ? ['V~supNum', 'mat', v.type, 'next'] : ['V~supNum', 'ven', v.cat, 'next']); if (E) bump(E, +/\d+$/.exec(JSON.parse(t).code)[0] + 1);
    res.notes.push(v.id + ' has ' + said.join(' and ') + ', because someone else took the one before at the same moment.');
  });
  // a list or setting: item by item. Only an item that both changed stays as it was saved, and the person is told which.
  const parts = {}; const soft = {};
  ids.filter((id) => mine[id] && dirty[id].t === 'V' && got[id] && counters.indexOf(id) < 0).forEach((id) => {
    const c = { k: dirty[id].k, lost: [], notes: res.notes, bump }; soft[id] = this.rsMixSoft(sent[id] === undefined ? undefined : JSON.parse(sent[id]), JSON.parse(mine[id]), JSON.parse(got[id].j), [], c);
    if (c.lost.length && QUIET.indexOf(c.k) < 0) parts[id] = c.lost;
  });
  // a gate is signed for the deliverables that the person saw
  const PD = ['V~pdDone', 'V~pdSign']; if (PD.every((id) => mine[id] || old(id)) && PD.some((id) => mine[id])) {
    const V = (o) => PD.map((id) => JSON.parse(o(id) || '{}')); const B = V((id) => sent[id]); const M = V((id) => mine[id] || sent[id]); const T = V((id) => old(id).j); const at = (x) => x.split('.');
    const progs = Object.keys(Object.assign({}, ...B, ...M, ...T)).map((x) => at(x)[0]).filter((x, i, a) => a.indexOf(x) === i);
    const signed = (x, p) => Object.keys(x[1]).filter((g) => at(g)[0] === p && ['mfg', 'qa'].some((w) => x[1][g][w] && !same(x[1][g][w], (B[1][g] || {})[w]))).map((g) => +at(g)[1]);
    const undone = (x, p) => Object.keys(Object.assign({}, B[0], x[0])).filter((i) => at(i)[0] === p && !!x[0][i] !== !!B[0][i]).map((i) => +at(i)[1]).concat(Object.keys(B[1]).filter((g) => at(g)[0] === p && !x[1][g]).map((g) => +at(g)[1]));
    const hit = progs.filter((p) => signed(M, p).some((g) => undone(T, p).some((i) => i <= g)) || signed(T, p).some((g) => undone(M, p).some((i) => i <= g)));
    if (hit.length) { PD.forEach((id, n) => { if (!mine[id]) return; const x = soft[id] || M[n]; const o = {}; Object.keys(x).filter((q) => hit.indexOf(at(q)[0]) < 0).forEach((q) => { o[q] = x[q]; }); Object.keys(T[n]).filter((q) => hit.indexOf(at(q)[0]) >= 0).forEach((q) => { o[q] = T[n][q]; }); soft[id] = o; delete parts[id]; }); parts['V~pdSign'] = ['the gates of this program']; }
  }
  // a job description that is not given to the person: neither are its new training records
  const jd = parts['V~jdAssign']; if (jd) ids.filter((id) => dirty[id].k === 'trRecs' && mine[id] && fresh(id)).forEach((id) => { const v = JSON.parse(mine[id]); if (jd.indexOf(v.person) >= 0 && J(v).indexOf('JD assignment') >= 0) lost[id] = 1; });
  const live = ids.filter((id) => mine[id]); const out = {};
  live.forEach((id) => {
    if (soft[id] !== undefined) { out[id] = soft[id]; return; }
    if (own(id) || !got[id] || lost[id]) return; if (sent[id] === undefined) { if (got[id].j !== mine[id]) lost[id] = 1; return; }
    const m = JSON.parse(mine[id]); const t = JSON.parse(got[id].j); const b = JSON.parse(sent[id]);
    if (counters.indexOf(id) >= 0) { out[id] = higher(m, t); return; }
    const x = this.rsMixVal(b, m, t, true); if (x === undefined || !this.rsStock(x, dirty[id].k, got)) lost[id] = 1; else out[id] = x;
  });
  // what I changed in one go with a change that is taken back: records that name each other
  const count = (j, x) => (j || '').split(x).length; const key = (id) => { const r = JSON.parse(mine[id] || dirty[id].j); return dirty[id].t === 'R' && r.id && String(r.id).length > 4 ? String(r.id) : null; };
  const names = (x, id) => { const a = key(id); return !!a && x !== id && count(mine[x], a) > count(sent[x], a); };
  const direct = Object.keys(lost); const all = live.filter((id) => !own(id) || (dirty[id].k === 'bpBatch' && fresh(id)));
  for (let more = true; more;) { more = false; all.forEach((x) => { if (lost[x] || dirty[x].t === 'V' || (fresh(x) && JSON.parse(mine[x]).f)) return; const y = Object.keys(lost).find((id) => names(x, id) || names(id, x)); if (y) { lost[x] = 1; why[x] = y; more = true; } }); }
  // a hold on a batch goes with the record that set or removed it
  live.filter((id) => dirty[id].k === 'bpBatch' && !fresh(id)).forEach((id) => {
    const b = JSON.parse(sent[id]); const m = JSON.parse(mine[id]); const n0 = b.hist.length; const rid = Object.keys(lost).map(key).filter((x) => x);
    const keep = m.hist.slice(n0).filter((h) => !(/^(Put on hold|Hold removed|Rejected)\. /.test(h.text) && rid.some((x) => h.text.indexOf(x) >= 0))); if (keep.length === m.hist.length - n0) return;
    mine[id] = J(Object.assign({}, m, { status: b.status, disp: b.disp, hist: b.hist.concat(keep) }));
  });
  live.forEach((id) => {
    const V = dirty[id].t === 'V';
    if (lost[id]) { const t = old(id); if (V) res.set[dirty[id].k] = JSON.parse(t.j); res.docs[id] = t && !(fresh(id) && !old(id)) ? t.j : null; return; }
    if (out[id] !== undefined) { if (V) res.set[dirty[id].k] = out[id]; res.docs[id] = J(out[id]); return; }
    if (mine[id] !== dirty[id].j) { if (own(id)) dirty[id] = Object.assign({}, dirty[id], { j: mine[id] }); res.docs[id] = mine[id]; if (V) res.set[dirty[id].k] = JSON.parse(mine[id]); if (own(id) && got[id]) delete res.docs[id]; }
  });
  const told = direct.filter((id) => QUIET.indexOf(dirty[id].k) < 0); const also = Object.keys(why).map(name);
  Object.keys(parts).forEach((id) => { const n = parts[id].filter((x, i, a) => a.indexOf(x) === i); res.notes.push('Someone else changed the same item at the same moment: ' + n.join(', ') + ' (' + this.rsListName(dirty[id] ? dirty[id].k : id.slice(2)) + '). Theirs is kept, and your change to ' + (n.length > 1 ? 'these items' : 'it') + ' is not saved. Look at it, and repeat yours if it is still needed.'); });
  if (told.length) res.notes.push(told.map(name).join(', ') + (told.length > 1 ? ' were' : ' was') + ' changed by someone else at the same moment, so your change is not saved' + (also.length ? ', and neither is what belongs to it (' + also.join(', ') + ')' : '') + '. Look at the change, and repeat yours if it is still needed.');
  return res;
},
// The stock of a sample or a cell bank after two people took from it, and issue numbers that are given once.
rsStock(r, k, got) {
  if (['csSamples', 'cbBank'].indexOf(k) < 0 || !Array.isArray(r.moves)) return true;
  if (r.moves.reduce((n, m) => n + (['Collected', 'Banked', 'Returned'].indexOf(m.type) >= 0 ? +m.qty : -m.qty), 0) < 0) return false;
  if (k !== 'cbBank') return true;
  const mine = r.moves.filter((m) => !/^M\d+$/.test(m.id)).map((m) => m.id); const D = Object.assign({}, this.rsDocs, got);
  return !Object.keys(D).some((id) => D[id].k === k && D[id].t === 'R' && !D[id].del && D[id].r !== r.id && JSON.parse(D[id].j).moves.some((m) => mine.indexOf(m.id) >= 0));
},
// One value: undefined when both changed the same thing.
rsMixVal(b, m, t, top) {
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y); if (same(m, b) || same(m, t)) return t; if (same(t, b)) return m;
  const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v); const NO = undefined;
  if (Array.isArray(m) && Array.isArray(t) && (b === undefined || Array.isArray(b))) return this.rsMixList(b || [], m, t);
  if (![b, m, t].every(plain)) return NO;
  const entry = (v) => (v.when !== undefined || v.who !== undefined) && v.hist === undefined && v.status === undefined; if (!top && [b, m, t].some(entry)) return NO;
  const isHist = (k) => (k === 'hist' || k === 'log') && [b, m, t].every((r) => Array.isArray(r[k])); const keys = Object.keys(Object.assign({}, t, m)).concat(Object.keys(b).filter((k) => !(k in t) && !(k in m)));
  const cm = keys.filter((k) => !isHist(k) && !same(m[k], b[k]) && !same(m[k], t[k])); const ct = keys.filter((k) => !isHist(k) && !same(t[k], b[k]) && !same(t[k], m[k]));
  // a state, a decision or a signature for the whole
  const SIGN = /^(status|pstatus|stage|step|disp|result|void|eff|hold|held|recons|dest|qa|qaBy|smBy|ap|apBy|apOn|rv|rv1|rv2|rev|dh|ver|verBy|rel|decBy|fin|sigs?|.*Approver|(closed|issued|retrieved|released|qualified)(By|On)?)$/;
  const nested = (x, y) => plain(x) && Object.keys(x).some((k) => /^(ver|qa|rv|rev|ap|chk)$/.test(k) && x[k] && !same(x[k], (y || {})[k]));
  const signs = (L, r) => L.some((k) => SIGN.test(k) || nested(r[k], b[k]));
  const moved = (r) => signs(keys.filter((k) => !isHist(k) && !same(r[k], b[k])), r);
  if ((ct.length && moved(m)) || (cm.length && moved(t))) return NO;
  const out = {}; let bad = false;
  keys.forEach((k) => {
    if (isHist(k)) { const w = {}; t[k].slice(b[k].length).forEach((h) => { const j = JSON.stringify(h); w[j] = (w[j] || 0) + 1; }); out[k] = t[k].concat(m[k].slice(b[k].length).filter((h) => { const j = JSON.stringify(h); if (w[j]) { w[j] -= 1; return false; } return true; })); return; }
    if (cm.indexOf(k) < 0) { if (k in t) out[k] = t[k]; return; } if (ct.indexOf(k) < 0) { if (k in m) out[k] = m[k]; return; }
    const v = this.rsMixVal(b[k], m[k], t[k]); if (v === NO) bad = true; else out[k] = v;
  });
  return bad ? NO : out;
},
rsListName(k) {
  return { pdDone: 'development gates', pdSign: 'development gates', ctEnr: 'enrolled subjects', cpTrained: 'trained people at the trial sites', cpEth: 'ethics approvals', cpAct: 'protocol activation at the sites', nmScheme: 'numbering rules', msMasters: 'company masters', dmsLinks: 'document links', dmsNum: 'format numbering',
    jdAssign: 'job descriptions given to people', csCh: 'control sample storage', cbProt: 'cell bank protocols', lbRec: 'logbook formats', mfQual: 'aseptic qualifications', supNum: 'supplier and material codes', schHist: 'trend points', uaLock: 'locked accounts', alLock: 'locked accounts', agTools: 'AI tools', agCfg: 'AI settings', erCfg: 'numbering of electronic records', nmPrefix: 'number prefix', mdNum: 'employee numbering', bpNum: 'batch numbering' }[k] || k;
},
// The items of a list or setting. What cannot go together is named in c.lost, and only there the saved one stays.
rsMixSoft(b, m, t, at, c) {
  const J = JSON.stringify; const same = (x, y) => J(x) === J(y); const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const lose = () => { const g = /^pd(Done|Sign)$/.test(c.k) && /^\w+\.(\d+)/.exec(at[0] || ''); if (g) { c.lost.push('gate ' + (+g[1] + 1)); return t; } const n = at.filter((x) => typeof x === 'string' && x !== 'next').slice(-1)[0] || (at.length && { cpEth: 1, cpAct: 1, cpTrained: 1, ctEnr: 1 }[c.k] ? 'site ' + (at[at.length - 1] + 1) : ''); c.lost.push(n || 'the list'); return t; };
  // a number of people, vials or attempts: both count
  if (['ctEnr', 'cpTrained', 'uaFail', 'alFail'].indexOf(c.k) >= 0 && typeof m === 'number' && typeof t === 'number') {
    const b0 = +b || 0; if (m <= b0 || t <= b0) return same(m, b) ? t : (same(t, b) ? m : Math.min(m, t)); const v = t + m - b0;
    const max = c.k === 'cpTrained' ? (this.cpMax || [])[at[at.length - 1]] : undefined; if (max !== undefined && v > max) return lose();
    if (c.k === 'ctEnr') c.notes.push('Someone else enrolled a subject at the same site at the same moment. Both are counted: ' + v + ' at this site now.'); return v;
  }
  const counts = ['ctEnr', 'cpTrained', 'uaFail', 'alFail'].indexOf(c.k) >= 0;
  if (same(m, b) || (same(m, t) && !counts)) return t; if (same(t, b)) return m;
  if (c.k === 'uiPref' && at.length) return m; if ((c.k === 'uaLock' || c.k === 'alLock') && at.length) return t;
  if (c.k === 'vlRecent' && Array.isArray(m) && Array.isArray(t)) return m.concat(t.filter((x) => m.indexOf(x) < 0)).slice(0, 10);
  if (c.k === 'mfQual' && at.length && Date.parse(m) && Date.parse(t)) return Date.parse(m) > Date.parse(t) ? m : t;
  if (c.k === 'supNum' && at[at.length - 1] === 'next' && typeof m === 'number' && typeof t === 'number') return Math.max(m, t);
  const all = [b, m, t].filter((v) => v !== undefined); const FIELD = /^(active|on|next|l|vals|mat|ven|n|c|v|code|exc|cap|closed|mfg|qa|ver|fid|by|when|cols|sched)$/;
  if (all.every(plain)) {
    if (all.some((v) => v.status !== undefined || v.hist !== undefined || v.sigs !== undefined || ((v.when !== undefined || v.who !== undefined) && c.k !== 'agTools'))) { const x = b === undefined ? undefined : this.rsMixVal(b, m, t); return x === undefined ? lose() : x; }
    const o = {}; const B = b || {};
    Object.keys(Object.assign({}, t, m)).forEach((k) => {
      if (same(m[k], B[k])) { if (k in t) o[k] = t[k]; return; } if (same(t[k], B[k])) { if (k in m) o[k] = m[k]; return; }
      const q = k === 'next' ? at.concat(k) : (at.length && (FIELD.test(k) || typeof t[k] !== 'object') ? at : at.concat(k)); // named by the item, not by its field
      if (!(k in m) || !(k in t)) { if (!(k in m) && !(k in t)) return; this.rsMixSoft(undefined, [], {}, q, { k: c.k, lost: c.lost }); if (k in t) o[k] = t[k]; return; }
      o[k] = this.rsMixSoft(B[k], m[k], t[k], q, c);
    });
    return o;
  }
  if (Array.isArray(m) && Array.isArray(t) && (b === undefined || Array.isArray(b))) {
    const B = b || []; const by = this.rsKeyOf(B, m, t);
    if (by) {
      const f = (x) => by.map((k) => x[k]).join('|'); const map = (x) => new Map(x.map((y) => [f(y), y])); const Bm = map(B); const M = map(m); const T = map(t); const out = []; const drop = {}; const name = (x) => String(x.v || x.name || x.id && x.id + (x.ver ? ' v' + x.ver : '') || x.n || x.label || f(x));
      const lost = (x) => c.lost.push(name(x)); const moved = (x) => { const g = (y) => y.map(f).filter((k) => Bm.has(k) && M.has(k) && T.has(k)).join('\n'); return g(x) !== g(B); };
      // an item with a new name takes the place of the one before it
      const renamed = (X, x) => { const o = {}; if (x.length >= B.length) B.forEach((z, i) => { if (!X.has(f(z)) && x[i] && !Bm.has(f(x[i]))) o[f(z)] = f(x[i]); }); return o; }; const rm = renamed(M, m); const rt = renamed(T, t);
      Bm.forEach((z, k) => { if (M.has(k) || (T.has(k) && J(T.get(k)) === J(z))) return; if (T.has(k) || (rm[k] !== undefined && rm[k] !== rt[k])) { lost(z); if (rm[k] !== undefined) drop[rm[k]] = 1; } });
      T.forEach((y, k) => {
        const x = M.get(k); const z = Bm.get(k); if (x === undefined) { if (z === undefined || J(y) !== J(z)) out.push(y); return; } if (z !== undefined) { out.push(this.rsMixSoft(z, x, y, at.concat(name(z)), c)); return; }
        out.push(y); if (J(x) === J(y)) return; const N = { lbRec: ['V~lbNext', 'rec'], cbProt: ['V~cbNext', 'prot'] }[c.k]; const w = /^(.*?([A-Z]+)-)(\d+)$/.exec(x.id || ''); if (!N || !w || x.ver !== '1.0') { lost(x); return; }
        let n = +w[3]; let to; do { n += 1; to = w[1] + String(n).padStart(w[3].length, '0'); } while (m.concat(t, out).some((q) => q.id === to));
        out.push(JSON.parse(J(x).split(x.id).join(to))); c.bump(N.concat(w[2]), n + 1); c.notes.push('Your new record is ' + to + ', because someone else created ' + x.id + ' at the same moment.');
      });
      M.forEach((x, k) => { if (T.has(k) || drop[k]) return; const z = Bm.get(k); if (z === undefined) out.push(x); else if (J(x) !== J(z)) lost(x); });
      if (moved(m) && !moved(t)) { const pos = new Map(m.map((x, i) => [f(x), i])); const known = out.filter((x) => pos.has(f(x))).sort((x, y) => pos.get(f(x)) - pos.get(f(y))); return known.concat(out.filter((x) => !pos.has(f(x)))); }
      if (moved(m)) c.lost.push('the order' + (at.length ? ' in ' + at[at.length - 1] : '')); return out;
    }
    if (m.length === t.length && (b === undefined || b.length === m.length) && !(c.k === 'vlFav')) return m.map((x, i) => this.rsMixSoft(B[i], x, t[i], at.concat(i), c));
    const x = this.rsMixList(B, m, t); if (x !== undefined) return x;
  }
  return lose();
},
rsKeyOf(b, m, t) {
  const all = b.concat(m, t); if (!all.length || !all.every((v) => !!v && typeof v === 'object' && !Array.isArray(v))) return null; const ok = (v) => (typeof v === 'string' && v !== '') || typeof v === 'number';
  return [['id'], ['id', 'ver'], ['key'], ['code'], ['no'], ['c'], ['n'], ['k'], ['login'], ['v'], ['v', 'parent'], ['name'], ['person']].find((K) => all.every((x) => ok(x[K[0]])) && [b, m, t].every((x) => new Set(x.map((y) => K.map((k) => y[k]).join('|'))).size === x.length)) || null;
},
rsMixList(b, m, t) {
  const J = JSON.stringify; const L = [b, m, t]; const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v); const all = b.concat(m, t); const NO = undefined;
  const grew = (x) => x.length >= b.length && J(x.slice(0, b.length)) === J(b); const uniq = (f) => L.every((x) => new Set(x.map(f)).size === x.length);
  if (all.every(plain)) {
    const ok = (v) => (typeof v === 'string' && v !== '') || typeof v === 'number';
    const by = [['id'], ['id', 'ver'], ['num', 'ver'], ['key'], ['code'], ['no'], ['c'], ['n'], ['k'], ['login'], ['v'], ['v', 'parent'], ['name'], ['batch'], ['person']].find((K) => all.every((x) => ok(x[K[0]])) && uniq((x) => K.map((k) => x[k]).join('|')));
    if (by) {
      const f = (x) => by.map((k) => x[k]).join('|'); const map = (x) => new Map(x.map((y) => [f(y), y])); const B = map(b); const M = map(m); const T = map(t); const out = []; let bad = false;
      const order = (x) => x.map(f).filter((k) => B.has(k) && M.has(k) && T.has(k)).join('\n'); const mo = order(m) !== order(b); const to = order(t) !== order(b); if (mo && order(m) !== order(t)) return NO; if (to && order(m) !== order(b) && order(m) !== order(t)) return NO;
      T.forEach((y, k) => { const x = M.get(k); const z = B.get(k); if (x === undefined) { if (z === undefined) out.push(y); else if (J(y) !== J(z)) bad = true; return; } if (z === undefined) { if (J(x) !== J(y)) bad = true; out.push(y); return; } const v = this.rsMixVal(z, x, y); if (v === NO) bad = true; out.push(v); });
      M.forEach((x, k) => { if (T.has(k)) return; const z = B.get(k); if (z === undefined) out.push(x); else if (J(x) !== J(z)) bad = true; });
      return bad ? NO : out;
    }
  }
  if (grew(m) && grew(t)) return t.concat(m.slice(b.length));
  if (all.every((x) => typeof x === 'string' || typeof x === 'number') && uniq((x) => x) && J(b.filter((x) => m.indexOf(x) >= 0)) === J(m.filter((x) => b.indexOf(x) >= 0))) return t.filter((x) => m.indexOf(x) >= 0 || b.indexOf(x) < 0).concat(m.filter((x) => b.indexOf(x) < 0 && t.indexOf(x) < 0));
  if (m.length === b.length && t.length === b.length) { const out = b.map((x, i) => this.rsMixVal(x, m[i], t[i])); return out.some((x) => x === NO) ? NO : out; }
  return NO;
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
