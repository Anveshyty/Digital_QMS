// ================= eBMR: MES capabilities (lots and FEFO, potency, balance, point-of-use check, cleaning and campaign, timers, conditions, ERP orders, review by exception, PDF) =================
bpLotSeed() {
const f = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return this.lbFmt(d); };
const L = (lot, mat, ven, qty, uom, mfg, exp, status, ar, pot, rel) => ({ id: lot, mat, ven, qty, left: qty, uom, mfg: f(mfg), exp: f(exp), status, ar, potency: pot, rel: rel ? { by: 'Head of QA', when: f(rel) } : null, use: [], by: 'A. Rao', hist: [{ when: f(mfg + 30 > 0 ? -30 : mfg + 30), who: 'A. Rao', text: 'Received into quarantine.' }].concat(rel ? [{ when: f(rel), who: 'Head of QA', text: 'Released by QA after QC testing, ' + ar + '.' }] : []) });
return [
L('MCC-2603', 'MAT-0001', 'SUP-0215', 40, 'kg', -200, 400, 'Released', 'AR-26-0612', 99.1, -60),
L('MCC-2601', 'MAT-0001', 'SUP-0215', 25, 'kg', -330, 60, 'Released', 'AR-26-0388', 98.2, -150),
L('MCC-2605', 'MAT-0001', 'SUP-0215', 50, 'kg', -20, 700, 'Quarantine', '', '', 0),
L('MCC-2511', 'MAT-0001', 'SUP-0215', 10, 'kg', -700, -6, 'Released', 'AR-25-1190', 98.8, -400),
L('SHV-2604', 'MAT-0006', 'SUP-0219', 6, 'kg', -120, 240, 'Released', 'AR-26-0702', '', -90),
L('HCL-2601', 'MAT-0007', 'SUP-0219', 2500, 'mL', -150, 400, 'Released', 'AR-26-0544', '', -120),
L('NAOH-2601', 'MAT-0008', 'SUP-0219', 1000, 'g', -150, 500, 'Released', 'AR-26-0545', '', -120),
L('PFS-2609', 'MAT-0010', 'SUP-0219', 80000, 'nos', -90, 900, 'Released', 'AR-26-0811', '', -60),
L('PST-2610', 'MAT-0011', 'SUP-0219', 80000, 'nos', -80, 900, 'Released', 'AR-26-0812', '', -55)
];
}
bpEqSeed() {
const h = (n) => Date.now() - n * 3600000;
const E = (id, hold, camp, hrs, type, used) => ({ id, hold, camp, last: h(hrs), type, by: 'A. Rao', used: used || [], hist: [{ when: this.bpTs(h(hrs)), who: 'A. Rao', text: type + ' recorded. Clean hold time ' + hold + ' hours, campaign ' + camp + ' batches.' }] });
return [E('PF-MVL-2002', 72, 3, 20, 'Full cleaning', ['BMR-2026-0003']), E('PF-MVL-2001', 72, 3, 100, 'Full cleaning', []), E('PF-FVL-2002', 72, 5, 30, 'Full cleaning', [])];
}
bpPoSeed() {
const f = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return this.lbFmt(d); };
return [{ id: 'PO-1000045821', po: '1000045821', pcode: 'APS', line: 'L2P', batchNo: 'APS-L2P-004-26', size: 25000, unit: 'syringes', start: f(3), src: 'SAP S/4HANA', status: 'Received', by: 'ERP interface', when: f(0), rel: null, bid: '', hist: [{ when: f(0), who: 'ERP interface', text: 'Process order received from SAP S/4HANA.' }] }];
}
bpTs(ms) { const d = new Date(ms); return this.lbFmt(new Date(d.getFullYear(), d.getMonth(), d.getDate())) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
bpMmss(ms) { const t = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); const s = t % 60; return (h ? h + ' h ' : '') + m + ' min ' + ('0' + s).slice(-2) + ' s'; }
// equipment readiness for a batch: calibration and maintenance (Equipment), cleaning record, clean hold time and campaign length
bpEqReady(id, bid) {
const eqx = (this.state.eqList || []).find((e0) => e0.id === id);
if (eqx) { const es = this.eqState(eqx); if (!es.ok) return { ok: false, why: es.why }; }
const st = (this.state.bpEqSt || []).find((x) => x.id === id);
if (!st) return { ok: true, why: '', line: 'No cleaning rule set for ' + id + '.' };
if (!st.last) return { ok: false, why: id + ' has no cleaning record. Record the cleaning first.' };
const age = (Date.now() - st.last) / 3600000;
if (age > st.hold) return { ok: false, why: id + ' was cleaned ' + this.bpTs(st.last) + ', ' + age.toFixed(1) + ' hours ago. The clean hold time is ' + st.hold + ' hours: clean it again before use.' };
const used = (st.used || []).filter((x) => x !== bid);
if (used.length >= st.camp && (st.used || []).indexOf(bid) < 0) return { ok: false, why: id + ' has made ' + used.length + ' batches since its full cleaning (' + used.join(', ') + '). The campaign limit is ' + st.camp + ' batches: do a full cleaning first.' };
return { ok: true, why: '', line: 'Clean since ' + this.bpTs(st.last) + ' (' + st.type.toLowerCase() + '), hold time left ' + (st.hold - age).toFixed(1) + ' h, campaign ' + ((st.used || []).indexOf(bid) < 0 ? used.length : used.length + 1) + ' of ' + st.camp + '.' };
}
// condition of a step, for example A3 > 7.2 or CHK = Satisfactory; keys are earlier steps of the batch
bpCond(b, cond) {
const m = /^\s*([A-Z][A-Z0-9]{0,3})\s*(>=|<=|!=|=|>|<)\s*(.+?)\s*$/.exec(String(cond || ''));
if (!m) return { err: 'The condition must be KEY operator value, for example A3 > 7.2.' };
const st = b.steps.find((y) => y.key === m[1]);
if (!st) return { err: 'No earlier step has the key ' + m[1] + '.' };
if (!st.done || st.done.na) return { ok: false, txt: m[1] + ' (step ' + st.no + ') has no value', missing: true };
const a = String(st.done.v).trim(); const bv = m[3].replace(/^['"]|['"]$/g, '');
const na = parseFloat(a); const nb = parseFloat(bv); const isN = /^-?\d+(\.\d+)?$/.test(a) && /^-?\d+(\.\d+)?$/.test(bv);
let r;
if (isN) r = { '>': na > nb, '<': na < nb, '>=': na >= nb, '<=': na <= nb, '=': na === nb, '!=': na !== nb }[m[2]];
else if (m[2] === '=' || m[2] === '!=') r = (a.toLowerCase() === bv.toLowerCase()) === (m[2] === '=');
else return { err: 'Only = and != compare text values.' };
return { ok: !!r, txt: m[1] + ' ' + m[2] + ' ' + bv + ' (step ' + st.no + ' recorded ' + a + ')' };
}
// skips the next steps whose condition is not met; returns the new steps and the texts for the history
bpSkipAhead(b, steps, who) {
const notes = []; const now = Date.now();
for (;;) {
const nx = steps.find((y) => !y.done); if (!nx || !nx.cond) break;
const r = this.bpCond(Object.assign({}, b, { steps }), nx.cond);
if (r.err || r.ok) break;
const dn = { v: 'NA', na: true, auto: true, why: 'Skipped automatically: condition ' + nx.cond + ' not met, ' + r.txt + '.', lot: '', by: 'eQMS (condition)', when: this.bpTs(now), ts: now, flag: '', remark: '', dev: '', ver: null, files: [] };
steps = steps.map((y) => (y.no === nx.no ? Object.assign({}, y, { done: dn }) : y));
notes.push('Step ' + nx.no + ' skipped automatically: condition ' + nx.cond + ' not met (' + r.txt + ').');
}
return { steps, notes };
}
// MT-SICS over Web Serial (Chrome, Edge): the balance answers SI with "S S <value> <unit>" when stable
async bpBalRead() {
const S = typeof navigator !== 'undefined' ? navigator.serial : null;
if (!S) throw new Error('This browser cannot reach a balance. Open eQMS in Chrome or Edge on the computer the balance is connected to.');
let p = this._bpPort;
if (!p) { const ports = await S.getPorts(); p = ports[0] || await S.requestPort(); this._bpPort = p; }
if (!p.readable) await p.open({ baudRate: 9600 });
const w = p.writable.getWriter(); await w.write(new TextEncoder().encode('SI\r\n')); w.releaseLock();
const r = p.readable.getReader(); let buf = ''; const t0 = Date.now();
try { while (!/\n/.test(buf) && Date.now() - t0 < 4000) { const x = await Promise.race([r.read(), new Promise((res) => setTimeout(() => res({ value: null, done: false, to: true }), 4000))]); if (x.done || x.to) break; if (x.value) buf += new TextDecoder().decode(x.value); } } finally { try { r.releaseLock(); } catch (e) { } }
const m = /S\s+S\s+(-?\d+(?:\.\d+)?)\s*([a-zA-Z]+)/.exec(buf);
if (!m) throw new Error(/S\s+D/.test(buf) ? 'The balance is not stable. Wait for a stable reading and read again.' : (/S\s+[+-]/.test(buf) ? 'The balance is overloaded or underloaded.' : 'No reading from the balance' + (buf.trim() ? ': ' + buf.trim().slice(0, 40) : '') + '.'));
return { v: parseFloat(m[1]), unit: m[2] };
}
bpConv(v, from, to) { const g = { mg: 0.001, g: 1, kg: 1000 }; if (from === to || !g[from] || !g[to]) return v; return Math.round(v * g[from] / g[to] * 100000) / 100000; }
// plain PDF (A4, Helvetica) from lines of text; each line is [text, size, bold]
bpPdf(lines, title, foot) {
const W = 595, Hh = 842, M = 48; const esc = (t) => String(t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/°/g, ' deg ').replace(/µ/g, 'u').replace(/[^\x20-\x7E]/g, '?').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
const wrap = (t, size) => { const max = Math.floor((W - 2 * M) / (size * 0.5)); const out = []; String(t).split('\n').forEach((para) => { let l = ''; para.split(' ').forEach((w0) => { if ((l + ' ' + w0).trim().length > max) { if (l) out.push(l); l = w0; while (l.length > max) { out.push(l.slice(0, max)); l = l.slice(max); } } else l = (l + ' ' + w0).trim(); }); out.push(l); }); return out; };
const pages = []; let cur = []; let y = Hh - M - 20;
const push = (t, size, bold) => { const lh = size * 1.35; if (y - lh < M + 20) { pages.push(cur); cur = []; y = Hh - M - 20; } cur.push({ t, size, bold, y }); y -= lh; };
lines.forEach((l) => { const sz = l[1] || 9; wrap(l[0], sz).forEach((w0) => push(w0, sz, !!l[2])); if (l[3]) y -= l[3]; });
pages.push(cur);
const objs = []; const add = (s) => { objs.push(s); return objs.length; };
const fR = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); const fB = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
const pagesId = objs.length + 1 + pages.length * 2; const kids = [];
pages.forEach((pg, i) => {
let s = 'BT /F2 8 Tf ' + M + ' ' + (Hh - M + 8) + ' Td (' + esc(title) + ') Tj ET\n';
pg.forEach((l) => { s += 'BT /' + (l.bold ? 'F2' : 'F1') + ' ' + l.size + ' Tf ' + M + ' ' + l.y.toFixed(1) + ' Td (' + esc(l.t) + ') Tj ET\n'; });
s += 'BT /F1 7 Tf ' + M + ' ' + (M - 18) + ' Td (' + esc(foot + '   Page ' + (i + 1) + ' of ' + pages.length) + ') Tj ET\n';
const c = add('<< /Length ' + s.length + ' >>\nstream\n' + s + 'endstream');
kids.push(add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + W + ' ' + Hh + '] /Resources << /Font << /F1 ' + fR + ' 0 R /F2 ' + fB + ' 0 R >> >> /Contents ' + c + ' 0 R >>'));
});
add('<< /Type /Pages /Kids [' + kids.map((k) => k + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>');
const cat = add('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
const info = add('<< /Title (' + esc(title) + ') /Producer (eQMS) /CreationDate (D:' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + ') >>');
let pdf = '%PDF-1.4\n'; const off = [];
objs.forEach((o, i) => { off.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
const xr = pdf.length; pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + off.map((o) => ('000000000' + o).slice(-10) + ' 00000 n \n').join('');
pdf += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xr + '\n%%EOF';
const u = new Uint8Array(pdf.length); for (let i = 0; i < pdf.length; i++) u[i] = pdf.charCodeAt(i) & 255; return u;
}
async bpSave(name, bytes, mime) {
let d = null; try { if (typeof claude !== 'undefined' && claude.use) d = await claude.use('downloads'); } catch (e) { d = null; }
if (d) { try { await d.save({ filename: name, data: bytes }); return 'saved'; } catch (e) { return e && e.code === 'declined' ? 'cancelled' : 'failed'; } }
try { const bl = new Blob([bytes], { type: mime }); const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); a.remove(); return 'saved'; } catch (e) { return 'failed'; }
}
// exceptions of a batch record for review by exception
bpExceptions(b) {
const X = [];
b.steps.forEach((x) => {
const d = x.done; if (!d) { (x.ipcR || []).filter((r) => r.flag).forEach((r) => X.push({ no: x.no, kind: 'In-process check', text: 'Step ' + x.no + ' reading ' + r.v + ' at ' + r.when + ': ' + r.flag + '. Remark: ' + r.remark + '. Deviation ' + (r.dev || 'none') + '.' })); return; }
if (d.flag && x.t !== 'ipc') X.push({ no: x.no, kind: d.twFlag && d.flag === d.twFlag ? 'Time window' : 'Out of limit', text: 'Step ' + x.no + ' ' + x.title + ': ' + d.flag + '. Remark: ' + d.remark + '. Deviation ' + d.dev + '.' });
else if (d.remark && !d.na) X.push({ no: x.no, kind: 'Remark', text: 'Step ' + x.no + ' ' + x.title + ': ' + d.v + '. Remark: ' + d.remark + '.' });
if (d.na && !d.auto) X.push({ no: x.no, kind: 'Not applicable', text: 'Step ' + x.no + ' ' + x.title + ' marked not applicable by ' + d.by + ': ' + d.why });
if (d.na && d.auto) X.push({ no: x.no, kind: 'Skipped by condition', text: 'Step ' + x.no + ' ' + x.title + ': ' + d.why });
(d.corr || []).forEach((c0) => X.push({ no: x.no, kind: 'Correction', text: 'Step ' + x.no + ' ' + x.title + ' corrected from ' + c0.old + ' by ' + c0.by + ', ' + c0.when + ': ' + c0.why }));
if (d.src === 'Manual') X.push({ no: x.no, kind: 'Manual weight', text: 'Step ' + x.no + ' ' + x.title + ': weights typed in, not read from the balance. Reason: ' + d.manWhy + (d.ver ? '. Checked by ' + d.ver.by : '') + '.' });
if (d.fefo) X.push({ no: x.no, kind: 'FEFO override', text: 'Step ' + x.no + ' ' + x.title + ': lot ' + d.lot + ' used before ' + d.fefo.first + ' (expiry ' + d.fefo.firstExp + '). Reason: ' + d.fefo.why });
(d.ipc || []).filter((r) => r.flag).forEach((r) => X.push({ no: x.no, kind: 'In-process check', text: 'Step ' + x.no + ' reading ' + r.v + ' at ' + r.when + ': ' + r.flag + '. Remark: ' + r.remark + '. Deviation ' + (r.dev || 'none') + '.' }));
});
if (b.recon) { const i = parseFloat(b.recon.issued); const g = parseFloat(b.recon.good); const rj = parseFloat(b.recon.rej); const rt = parseFloat(b.recon.ret); if (i > 0) { const bal = i - (g + rj + rt); const yp = g / i * 100; if (Math.abs(bal) / i * 100 > 0.5 || yp < b.minY) X.push({ no: 0, kind: 'Yield', text: 'Yield ' + yp.toFixed(1) + ' percent (minimum ' + b.minY + '), balance ' + bal + '. Deviation ' + (b.recon.dev || 'none') + (b.recon.auto ? ', raised automatically' : '') + '.' }); } }
return X;
}
