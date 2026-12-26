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
