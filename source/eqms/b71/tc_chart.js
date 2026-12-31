// ---- b71: chart types and data selection for the trend report (one model, drawn as SVG, PDF and native Excel charts)
tzPal() { return ['1F64B0', '0E6B5B', 'D9822B', '6D4AE0', 'A3361F', '2B8C9E', '8A6D1F', 'C2185B', '5B6965', '7CB342', '00838F', 'B26A00']; }
tzChartTypes() { return [{ v: 'combo', l: 'Columns with a line (combination)' }, { v: 'col', l: 'Clustered columns' }, { v: 'stack', l: 'Stacked columns' }, { v: 'bar', l: 'Horizontal bars' }, { v: 'line', l: 'Line' }, { v: 'area', l: 'Stacked area' }, { v: 'pie', l: 'Pie' }, { v: 'donut', l: 'Doughnut' }, { v: 'pareto', l: 'Pareto (largest first, with cumulative %)' }]; }
tzChartData(T) {
const u = String(T.unit || 'Month').toLowerCase();
const o = [{ v: 'flow', l: 'Raised, closed, cancelled and open at end, by ' + u }, { v: 'qi', l: 'Raised and quality impacting raised, by ' + u }, { v: 'od', l: 'Open at end and overdue at end, by ' + u }, { v: 'ot', l: 'Closed on time (%), by ' + u }, { v: 'avg', l: 'Average days to close, by ' + u }, { v: 'cmp', l: 'This period, previous period and same period last year (key figures)' }];
if (T.modBuckets) o.push({ v: 'modt', l: 'Raised by module, by ' + u });
(T.breakdown || []).forEach((bd, i) => o.push({ v: 'bd' + i, l: 'Breakdown by ' + String(bd.dim).toLowerCase() }));
return o;
}
tzChartDef() { return { type: 'combo', data: 'flow', lbl: true }; }
tzSpec(T, c) {
c = Object.assign(this.tzChartDef(), c || {}); const P = this.tzPal(); const B = T.buckets || []; const u = String(T.unit || 'Month').toLowerCase();
const nm = T.k === 'all' ? 'All quality modules' : T.name; const D = this.tzChartData(T); const dl = D.find((d) => d.v === c.data) || D[0]; const dv = dl.v;
const types = this.tzChartTypes(); const ty = types.find((t) => t.v === c.type) || types[0];
const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? 0 : Number(v));
const S = (name, vals, color) => ({ name, vals: vals.map(num), color });
let cats = B.map((b) => b.label); let catName = T.unit || 'Month'; let series = []; let unit = ''; let line = -1; let slices = 'cats'; let sliceOk = true;
if (dv === 'flow') { series = [S('Raised', B.map((b) => b.opened), P[0]), S('Closed', B.map((b) => b.closed), P[1]), S('Cancelled', B.map((b) => b.canc), P[2]), S('Open at end', B.map((b) => b.openEnd), P[3])]; line = 3; }
else if (dv === 'qi') { series = [S('Raised', B.map((b) => b.opened), P[0]), S('Quality impacting raised', B.map((b) => b.qi), P[4])]; line = 1; }
else if (dv === 'od') { series = [S('Open at end', B.map((b) => b.openEnd), P[3]), S('Overdue at end', B.map((b) => b.overdue), P[4])]; line = 1; }
else if (dv === 'ot') { series = [S('Closed on time (%)', B.map((b) => b.onTime), P[1])]; unit = '%'; sliceOk = false; }
else if (dv === 'avg') { series = [S('Average days to close', B.map((b) => b.avg), P[2])]; unit = 'days'; sliceOk = false; }
else if (dv === 'cmp') { const ms = (T.metrics || []).filter((m) => !/%|average/i.test(m.label)).slice(0, 8); cats = ms.map((m) => m.label.replace(' (all modules)', '').replace(', raised in the period', ' raised').replace(' in the period', '').replace(' at the end of the period', ' at end').replace(' at the start of the period', ' at start')); catName = 'Measure'; series = [S('This period', ms.map((m) => m.cur), P[0]), S('Previous period', ms.map((m) => m.prev), '9AA5A1'), S('Same period last year', ms.map((m) => m.ly), P[2])]; sliceOk = false; }
else if (dv === 'modt') { series = (T.modBuckets || []).map((m, i) => S(m.mod, m.b.map((b) => b.opened), P[i % P.length])); slices = 'totals'; }
else if (/^bd\d+$/.test(dv)) { const bd = (T.breakdown || [])[Number(dv.slice(2))] || { dim: '', rows: [] }; let rows = bd.rows.slice(); catName = bd.dim;
if (rows.length > 15) { const keep = rows.slice().sort((a, b) => num(b[1]) - num(a[1])).slice(0, 14); const rest = rows.filter((r) => keep.indexOf(r) < 0); const oth = ['Other (' + rest.length + ')', 0, 0, 0, 0, 0]; rest.forEach((r) => { for (let i = 1; i < 6; i++) oth[i] += num(r[i]); }); rows = keep.concat([oth]); }
cats = rows.map((r) => String(r[0])); series = [S('Raised this period', rows.map((r) => r[1]), P[0]), S('Raised previous period', rows.map((r) => r[2]), '9AA5A1'), S('Raised same period last year', rows.map((r) => r[3]), P[2]), S('Closed this period', rows.map((r) => r[4]), P[1]), S('Open at end', rows.map((r) => r[5]), P[3])]; }
const sp = { type: ty.v, typeL: ty.l, data: dv, dataL: dl.l, lbl: c.lbl !== false, cats, catName, series, unit, line: -1, note: '', err: '', title: nm + ': ' + dl.l.charAt(0).toLowerCase() + dl.l.slice(1), period: T.period };
if (ty.v === 'combo') sp.line = line >= 0 ? line : (series.length > 1 ? series.length - 1 : -1);
if (['pie', 'donut', 'pareto'].indexOf(ty.v) >= 0) {
if (!sliceOk) { sp.err = 'A ' + ty.l.split(' (')[0].toLowerCase() + ' chart shows the parts of one total. Percentages, averages and the period comparison cannot be shown this way: choose a breakdown, the modules or a count by ' + u + '.'; return sp; }
let items;
if (slices === 'totals') { items = series.map((s) => ({ label: s.name, v: s.vals.reduce((a, b) => a + b, 0), color: s.color })); sp.title = nm + ': raised by module, ' + T.period; sp.catName = 'Module'; sp.valName = 'Raised'; }
else { items = cats.map((l, i) => ({ label: l, v: series[0].vals[i], color: P[i % P.length] })); sp.title = nm + ': ' + series[0].name.toLowerCase() + ' by ' + String(catName).toLowerCase() + ', ' + T.period; sp.valName = series[0].name; if (series.length > 1) sp.note = 'This chart shows "' + series[0].name + '" only; the other measures are in the tables.'; }
if (ty.v === 'pareto') { items = items.filter((x) => x.v > 0).sort((a, b) => b.v - a.v); const tot = items.reduce((a, b) => a + b.v, 0); let run = 0; items.forEach((x) => { run += x.v; x.cum = tot ? Math.round(run * 1000 / tot) / 10 : 0; x.color = P[0]; }); }
else items = items.filter((x) => x.v > 0);
sp.slices = items; sp.total = items.reduce((a, b) => a + b.v, 0);
if (!sp.total) sp.note = 'No records in the period for this chart.';
return sp;
}
if (!series.length || series.every((s) => s.vals.every((v) => !v))) sp.note = 'No records in the period for this chart.';
return sp;
}
tzNice(mx) { if (!(mx > 0)) return { top: 5, step: 1 }; const raw = mx / 5; const p = Math.pow(10, Math.floor(Math.log10(raw))); const f = raw / p; const st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; const step = st < 1 ? 1 : st; return { top: Math.ceil(mx / step) * step, step }; }
tzFmtN(v) { const r = Math.round(v * 10) / 10; return String(r); }
// scene in a top-left coordinate system; drawn by tzSvg and in the PDF
tzScene(sp, W, H) {
const el = []; const tw = (s, sz) => String(s).length * sz * 0.52; const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
const T = (x, y, s, sz, o) => el.push(Object.assign({ t: 'text', x, y, s: String(s), sz, a: 'start', fill: '1F2A27', b: false }, o || {}));
T(0, 14, cut(sp.title, Math.floor(W / 6.2)), 12.5, { b: true });
T(0, 30, sp.typeL + (sp.period ? ' · ' + sp.period : '') + (sp.unit === '%' ? ' · per cent' : (sp.unit === 'days' ? ' · days' : ' · number of records')), 9, { fill: '5B6965' });
let top = 44;
if (sp.err || sp.note) { T(0, top + 4, cut(sp.err || sp.note, Math.floor(W / 4.9)), 9, { fill: sp.err ? 'A3361F' : '7A3A06' }); top += 16; }
if (sp.err) return el;
const legend = (items, y) => { let x = 0; let yy = y; items.forEach((it) => { const w = 16 + tw(it.name, 9) + 18; if (x + w > W) { x = 0; yy += 15; } if (it.line) el.push({ t: 'line', pts: [[x, yy - 3], [x + 12, yy - 3]], st: it.color, w: 2 }); else el.push({ t: 'rect', x, y: yy - 8, w: 10, h: 10, fill: it.color }); T(x + 15, yy, it.name, 9); x += w; }); return yy; };
// pie and doughnut
if (sp.type === 'pie' || sp.type === 'donut') {
const its = sp.slices || []; const r = Math.min((H - top - 10) / 2, W * 0.22); const cx = r + 10; const cy = top + 4 + r;
if (!sp.total) { el.push({ t: 'circle', x: cx, y: cy, r, fill: 'EEF3F1' }); T(cx, cy + 4, 'No data', 10, { a: 'middle', fill: '5B6965' }); return el; }
let a0 = -Math.PI / 2; const hole = sp.type === 'donut' ? r * 0.55 : 0;
its.forEach((it) => { const a1 = a0 + 2 * Math.PI * it.v / sp.total; const n = Math.max(2, Math.ceil((a1 - a0) / 0.06)); const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
if (hole) { for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + hole * Math.cos(a), cy + hole * Math.sin(a)]); } } else pts.push([cx, cy]);
el.push({ t: 'poly', pts, fill: it.color, st: 'FFFFFF', w: 0.8 });
const pc = it.v * 100 / sp.total; if (sp.lbl && pc >= 6) { const am = (a0 + a1) / 2; const rr = hole ? (r + hole) / 2 : r * 0.62; T(cx + rr * Math.cos(am), cy + rr * Math.sin(am) + 3, Math.round(pc) + '%', 9, { a: 'middle', fill: 'FFFFFF', b: true }); }
a0 = a1; });
if (hole) { T(cx, cy - 2, String(sp.total), 16, { a: 'middle', b: true }); T(cx, cy + 12, 'total', 8.5, { a: 'middle', fill: '5B6965' }); }
const lx = cx + r + 28; let ly = top + 12; const vx = Math.min(W - 2, lx + 330); const maxL = Math.floor((vx - lx - 80) / 5.2);
its.slice(0, Math.floor((H - top) / 15)).forEach((it) => { el.push({ t: 'rect', x: lx, y: ly - 8, w: 10, h: 10, fill: it.color }); T(lx + 15, ly, cut(it.label, maxL), 9); T(vx, ly, it.v + ' (' + Math.round(it.v * 1000 / sp.total) / 10 + '%)', 9, { a: 'end' }); ly += 15; });
return el;
}
// axis charts
const par = sp.type === 'pareto'; const hz = sp.type === 'bar';
const cats = par ? (sp.slices || []).map((x) => x.label) : sp.cats;
const series = par ? [{ name: sp.valName || 'Raised', vals: (sp.slices || []).map((x) => x.v), color: sp.series[0] ? sp.series[0].color : '1F64B0' }] : sp.series;
const n = Math.max(1, cats.length); const stacked = sp.type === 'stack' || sp.type === 'area';
const lineIx = sp.type === 'combo' ? sp.line : -1; const barS = sp.type === 'line' || sp.type === 'area' ? [] : series.filter((s, i) => i !== lineIx);
const lineS = sp.type === 'line' ? series : (lineIx >= 0 ? [series[lineIx]] : []);
let mx = 0; if (stacked) { for (let i = 0; i < n; i++) mx = Math.max(mx, series.reduce((a, s) => a + (s.vals[i] || 0), 0)); } else series.forEach((s) => s.vals.forEach((v) => { mx = Math.max(mx, v); }));
const sc = sp.unit === '%' ? { top: 100, step: 20 } : this.tzNice(mx);
const legItems = par ? [{ name: series[0].name, color: series[0].color }, { name: 'Cumulative %', color: 'A3361F', line: true }] : series.map((s, i) => ({ name: s.name, color: s.color, line: sp.type === 'line' || i === lineIx }));
const legH = 16 + 15 * Math.max(0, Math.ceil(legItems.reduce((a, it) => a + 16 + tw(it.name, 9) + 18, 0) / W) - 1);
const labW = hz ? Math.min(170, Math.max(60, Math.max(...cats.map((c) => tw(cut(c, 30), 8.5))) + 8)) : 34;
const x0 = labW; const x1 = W - (par ? 34 : 8); const y0 = top + 10; const y1 = H - legH - (hz ? 22 : 36); let bwU = 0;
if (y1 - y0 < 40) return el;
const grid = '000000';
if (!hz) {
for (let k = 0; k <= Math.round(sc.top / sc.step); k++) { const v = k * sc.step; const yy = y1 - (y1 - y0) * v / sc.top; el.push({ t: 'line', pts: [[x0, yy], [x1, yy]], st: k ? 'E3E8E6' : '9AA5A1', w: k ? 0.5 : 0.8 }); T(x0 - 4, yy + 3, this.tzFmtN(v), 8, { a: 'end', fill: '5B6965' }); }
if (par) [0, 25, 50, 75, 100].forEach((v) => { const yy = y1 - (y1 - y0) * v / 100; T(x1 + 4, yy + 3, v + '%', 8, { fill: 'A3361F' }); });
const gw = (x1 - x0) / n; const every = Math.ceil(n / Math.max(1, Math.floor((x1 - x0) / 56)));
const room = Math.max(6, Math.floor((gw * every - 4) / 4.6)); cats.forEach((c, i) => { if (i % every) return; const cx = x0 + gw * i + gw / 2; const s0 = String(c); if (s0.length <= room) { T(cx, y1 + 13, s0, 8.5, { a: 'middle' }); return; } let k = s0.lastIndexOf(' ', room); if (k < 3) k = room; T(cx, y1 + 12, s0.slice(0, k).trim(), 8, { a: 'middle' }); T(cx, y1 + 22, cut(s0.slice(k).trim(), room), 8, { a: 'middle' }); });
const Y = (v) => y1 - (y1 - y0) * Math.min(v, sc.top) / sc.top;
if (sp.type === 'area') { const base = new Array(n).fill(0); series.forEach((s) => { const up = base.map((b, i) => b + (s.vals[i] || 0)); const X = (i) => (n === 1 ? x0 + gw / 2 : x0 + gw / 2 + gw * i); const pts = up.map((v, i) => [X(i), Y(v)]).concat(base.map((v, i) => [X(i), Y(v)]).reverse()); el.push({ t: 'poly', pts, fill: s.color, st: 'FFFFFF', w: 0.6 }); if (sp.lbl) s.vals.forEach((v, i) => { if (v && Y(base[i]) - Y(up[i]) > 10) T(X(i), (Y(base[i]) + Y(up[i])) / 2 + 3, this.tzFmtN(v), 8, { a: 'middle', fill: 'FFFFFF', b: true }); }); for (let i = 0; i < n; i++) base[i] = up[i]; }); }
if (barS.length) {
const bw = stacked ? Math.min(46, gw * 0.6) : Math.min(barS.length === 1 ? 46 : 22, gw * (barS.length === 1 ? 0.55 : 0.78) / barS.length); bwU = barS.length === 1 || stacked ? bw : 0;
cats.forEach((c, i) => { const cx = x0 + gw * i + gw / 2; let acc = 0;
barS.forEach((s, j) => { const v = s.vals[i] || 0; if (stacked) { const ya = Y(acc); const yb = Y(acc + v); if (v) { el.push({ t: 'rect', x: cx - bw / 2, y: yb, w: bw, h: ya - yb, fill: s.color }); if (sp.lbl && ya - yb > 11) T(cx, (ya + yb) / 2 + 3, this.tzFmtN(v), 8, { a: 'middle', fill: 'FFFFFF', b: true }); } acc += v; }
else { const bx = cx - bw * barS.length / 2 + j * bw; const yb = Y(v); if (v) el.push({ t: 'rect', x: bx + 0.5, y: yb, w: bw - 1, h: y1 - yb, fill: s.color }); if (sp.lbl && v) T(bx + bw / 2, yb - 3, this.tzFmtN(v), 7.5, { a: 'middle', fill: '1F2A27' }); } });
if (stacked && sp.lbl && acc) T(cx, Y(acc) - 3, this.tzFmtN(acc), 8, { a: 'middle', b: true }); });
}
const drawLine = (vals, color, YY, sfx, side) => { const pts = vals.map((v, i) => [x0 + gw * i + gw / 2, YY(v)]); if (pts.length > 1) el.push({ t: 'line', pts, st: color, w: 2 }); pts.forEach((p, i) => { el.push({ t: 'circle', x: p[0], y: p[1], r: 2.8, fill: color }); if (sp.lbl && (vals[i] || sfx)) T(side ? p[0] + Math.max(6, bwU / 2 + 3) : p[0], p[1] - 6, this.tzFmtN(vals[i]) + (sfx || ''), 7.5, { a: side ? 'start' : 'middle', fill: color, b: true }); }); };
lineS.forEach((s) => drawLine(s.vals, s.color, Y, sp.unit === '%' ? '%' : '', barS.length > 0));
if (par) drawLine((sp.slices || []).map((x) => x.cum), 'A3361F', (v) => y1 - (y1 - y0) * v / 100, '%', true);
} else {
for (let k = 0; k <= Math.round(sc.top / sc.step); k++) { const v = k * sc.step; const xx = x0 + (x1 - x0) * v / sc.top; el.push({ t: 'line', pts: [[xx, y0], [xx, y1]], st: k ? 'E3E8E6' : '9AA5A1', w: k ? 0.5 : 0.8 }); T(xx, y1 + 12, this.tzFmtN(v), 8, { a: 'middle', fill: '5B6965' }); }
const gh = (y1 - y0) / n; const bh = Math.min(16, gh * 0.8 / series.length); const X = (v) => x0 + (x1 - x0) * Math.min(v, sc.top) / sc.top;
cats.forEach((c, i) => { const cy = y0 + gh * i + gh / 2; T(x0 - 5, cy + 3, cut(c, 30), 8.5, { a: 'end' }); series.forEach((s, j) => { const v = s.vals[i] || 0; const by = cy - bh * series.length / 2 + j * bh; if (v) el.push({ t: 'rect', x: x0, y: by + 0.5, w: X(v) - x0, h: bh - 1, fill: s.color }); if (sp.lbl && v) T(X(v) + 3, by + bh / 2 + 3, this.tzFmtN(v), 7.5); }); });
}
legend(legItems, H - legH + 10);
return el;
}
tzSvg(sp, W, H) {
W = W || 760; H = H || 330; const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = (v) => (Math.round(v * 10) / 10).toString();
const body = this.tzScene(sp, W, H).map((o) => {
if (o.t === 'text') return '<text x="' + f(o.x) + '" y="' + f(o.y) + '" font-size="' + o.sz + '" text-anchor="' + (o.a === 'middle' ? 'middle' : o.a === 'end' ? 'end' : 'start') + '" fill="#' + o.fill + '"' + (o.b ? ' font-weight="600"' : '') + '>' + e(o.s) + '</text>';
if (o.t === 'rect') return '<rect x="' + f(o.x) + '" y="' + f(o.y) + '" width="' + f(Math.max(0, o.w)) + '" height="' + f(Math.max(0, o.h)) + '" fill="#' + o.fill + '"/>';
if (o.t === 'line') return '<polyline points="' + o.pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ') + '" fill="none" stroke="#' + o.st + '" stroke-width="' + o.w + '" stroke-linejoin="round"/>';
if (o.t === 'poly') return '<polygon points="' + o.pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ') + '" fill="#' + o.fill + '"' + (o.st ? ' stroke="#' + o.st + '" stroke-width="' + o.w + '"' : '') + '/>';
if (o.t === 'circle') return '<circle cx="' + f(o.x) + '" cy="' + f(o.y) + '" r="' + o.r + '" fill="#' + o.fill + '"/>';
return '';
}).join('');
return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -4 ' + (W + 24) + ' ' + (H + 8) + '" width="' + (W + 24) + '" height="' + (H + 8) + '" font-family="Segoe UI, Roboto, Helvetica, Arial, sans-serif"><rect x="-12" y="-4" width="' + (W + 24) + '" height="' + (H + 8) + '" fill="#FFFFFF"/>' + body + '</svg>';
}
tzSvgUrl(sp, W, H) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(this.tzSvg(sp, W, H)); }
tzSpecAlt(sp) {
if (sp.err) return sp.err;
if (sp.slices) return sp.title + '. ' + (sp.total ? sp.slices.map((x) => x.label + ' ' + x.v + (x.cum !== undefined ? ' (cumulative ' + x.cum + '%)' : '')).join('; ') : 'No data') + '.';
return sp.title + '. ' + sp.series.map((s) => s.name + ': ' + sp.cats.map((c, i) => c + ' ' + this.tzFmtN(s.vals[i])).join(', ')).join('. ') + '.';
}
