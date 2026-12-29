ooChecklist() {
return ['The analyst is trained and qualified on the method', 'The correct and current version of the test method was used', 'Instrument calibrated, qualified and in use within its due date (logbook checked)', 'System suitability and instrument performance met the requirements', 'Reference standards valid, stored and prepared correctly', 'Reagents, solvents, columns and glassware suitable and in date', 'Sample handling, storage and preparation (dilution, extraction) as per the method', 'Sample container, label and chain of custody checked', 'Earlier results of the same test and product reviewed for a similar pattern'];
}
ooRawList() {
return ['Chromatograms and integration reviewed: peaks, baseline, any manual integration justified', 'Calculations and formulae checked against the method', 'Sequence and injection order checked: blanks, bracketing standards, replicates', 'Records complete and correct: worksheet, weighing printouts, dilutions and transcription', 'Audit trail of the instrument data system reviewed for this run'];
}
ooEvalList() {
return ['Analytical performance (accuracy, precision, recovery)', 'System suitability across all runs', 'Method (validation status, robustness, known issues)', 'Sample (homogeneity, sampling, stability, container)', 'Overall data integrity (raw data, audit trail, second person review)'];
}
ooFullList() {
return ['Laboratory: people, equipment and environment', 'Method: validation, transfer and known limitations', 'Materials: raw and packing materials, reference materials and suppliers', 'OOS history of the product, test and laboratory', 'Manufacturing and batch records: process, deviations, equipment and environment'];
}
ooAddWork(d, n) { const x = new Date(d); let k = 0; while (k < n) { x.setDate(x.getDate() + 1); const w = x.getDay(); if (w !== 0 && w !== 6) k++; } return x; }
// the stage of a record, also for records saved before the three-phase workflow
ooSt(x) {
const t = (x && x.status) || '';
if (t === 'Phase I') return 'Phase 1';
if (t === 'Phase I review') return x.p1 && x.p1.cause === 'Assignable laboratory error' ? 'Final decision' : 'Phase 2';
if (t === 'Retest') return 'Phase 2';
if (t === 'Phase II') return 'Phase 3';
if (t === 'QA decision') return 'Final decision';
return t;
}
// fills the fields of the three-phase workflow; a record saved before it keeps its data and is marked as such
ooNorm(x) {
if (!x || typeof x !== 'object') return x;
const o = Object.assign({ rv1: null, rv2: null, sra: null, p1: null, plan: null, ev: null, p2: null, rs: null, fin: null, from: '', due2: '', checks: [], results: [], hist: [], src: '', kind: '', product: '', batchNo: '', test: '', lo: '', hi: '', unit: '', arNo: '', analyst: '', instr: '', tested: '', reported: '', due1: '', status: 'Phase 1', inv: '', dev: '', capa: '', cc: '', vendor: '', disp: '', by: '' }, x);
const old = ['Phase I', 'Phase I review', 'Retest', 'Phase II', 'QA decision'].indexOf(x.status) >= 0 || (x.status === 'Closed' && !x.rv1 && !x.fin);
if (!old) return o;
const L = { legacy: true, by: 'Recorded before the three-phase workflow', when: o.reported, items: [] };
const st = this.ooSt(x); o.status = st;
const past1 = st !== 'Phase 1' || !!x.p1;
if (past1) { o.rv1 = o.rv1 || L; o.rv2 = o.rv2 || L; o.sra = o.sra || Object.assign({ type: 'Not done (recorded before the three-phase workflow)', n: 0, done: true, sup: '' }, L); }
if (x.status === 'Phase I review' && st === 'Final decision') o.from = 'Phase 1';
if (x.status === 'QA decision') o.from = x.p2 ? 'Phase 3' : 'Phase 1';
if ((st === 'Phase 3' || x.p2) && !o.ev) o.ev = Object.assign({ complies: 'No', err: '', desc: 'Recorded before the three-phase workflow.' }, L);
if (x.p2 && !o.rs) o.rs = Object.assign({ req: (x.plan && x.plan.type === 'Resample') ? 'Yes' : 'No', why: 'Recorded before the three-phase workflow.', done: true, headBy: '', qaBy: '' }, L);
if (x.status === 'Closed' && !o.fin) o.fin = { outcome: /invalidated/i.test(x.disp || '') ? 'Invalidated (OOS not confirmed)' : (/inconclusive/i.test(x.disp || '') ? 'Inconclusive' : 'Confirmed OOS'), risk: '', by: '', when: '', legacy: true };
return o;
}
ooSeedRec() {
const f = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return this.lbFmt(d); };
const H = (when, who, text) => ({ when, who, text });
const it = (list, ans, notes) => list.map((q, i) => ({ q, a: ans[i] || '', note: (notes || {})[i] || '' }));
const Y = (n) => Array(n).fill('Yes');
const CK = this.ooChecklist(); const RW = this.ooRawList(); const EV = this.ooEvalList();
const mk = (o) => Object.assign({ batchRec: '', hold: null, inv: '', dev: '', capa: '', cc: '', vendor: '', rv1: null, rv2: null, sra: null, p1: null, plan: null, ev: null, p2: null, rs: null, fin: null, from: '', disp: '', released: false, by: 'P. Nair', hist: [] }, o);
const c29 = Y(9); c29[4] = 'No';
return [
mk({ id: 'OOS-2026-0029', src: 'Batch release testing', kind: 'Finished product', product: 'Liquid injectable, vial', batchNo: '26B101', test: 'Assay', lo: 95, hi: 105, unit: 'percent', arNo: 'AR-26-1187', analyst: 'P. Nair', instr: 'LB-EQU-0002', tested: f(-34), reported: f(-34), due1: f(-31), due2: f(-4), status: 'Closed',
rv1: { items: it(RW, Y(5)), by: 'P. Nair', when: f(-34) },
checks: it(CK, c29, { 4: 'The standard solution was prepared from a stock that was 3 days past its expiry.' }), rv2: { by: 'K. Reddy', when: f(-33), note: '' },
sra: { type: 'Re-analysis of the same sample preparation', n: 2, reason: 'Re-analyse the sample solutions against a freshly prepared standard to test the expired standard hypothesis.', sup: 'K. Reddy', by: 'K. Reddy', when: f(-33), done: true },
p1: { cause: 'Assignable laboratory error', err: 'Standard or reagent', desc: 'Expired stock of the reference standard was used. The preparation record shows the expiry date was missed at weighing. Re-analysis against a fresh standard gave 99.8 and 100.2 percent.', by: 'K. Reddy', when: f(-32), qaBy: 'Head of QA', qaWhen: f(-30), qaAgree: true },
from: 'Phase 1', fin: { outcome: 'Invalidated (OOS not confirmed)', risk: '', by: 'Head of QA', when: f(-30) },
results: [{ id: 'R1', kind: 'Original', value: 93.8, who: 'P. Nair', when: f(-34), state: 'Invalidated', note: 'Invalidated by QA: proven laboratory error, CAPA-2026-0005.' }, { id: 'R2', kind: 'Supervised re-analysis', value: 99.8, who: 'P. Nair', when: f(-33), state: 'Valid', note: 'Under the supervision of K. Reddy.' }, { id: 'R3', kind: 'Supervised re-analysis', value: 100.2, who: 'P. Nair', when: f(-33), state: 'Valid', note: 'Under the supervision of K. Reddy.' }],
capa: 'CAPA-2026-0005', disp: 'Invalidated (OOS not confirmed), batch can proceed',
hist: [H(f(-34), 'P. Nair', 'OOS reported. Assay 93.8 percent against 95 to 105 percent.'), H(f(-34), 'P. Nair', 'Step 1, analyst raw data review signed. No finding.'), H(f(-33), 'K. Reddy', 'Step 2, supervisor review signed. 1 finding: expired standard stock.'), H(f(-33), 'K. Reddy', 'Step 3, supervised re-analysis plan signed: 2 re-analyses.'), H(f(-33), 'P. Nair', 'Re-analysis results 99.8 and 100.2 percent recorded and signed.'), H(f(-32), 'K. Reddy', 'Phase 1 decision signed: assignable laboratory error (Standard or reagent).'), H(f(-30), 'Head of QA', 'Final decision signed: Invalidated (OOS not confirmed), batch can proceed. CAPA-2026-0005.')] }),
mk({ id: 'OOS-2026-0030', src: 'Raw material testing', kind: 'Raw material', product: 'Microcrystalline cellulose', batchNo: 'RM-2207', test: 'Water content', lo: '', hi: 5, unit: 'percent', arNo: 'AR-26-1203', analyst: 'A. Rao', instr: 'LB-EQU-0002', tested: f(-12), reported: f(-12), due1: f(-9), due2: f(18), status: 'Phase 3', vendor: 'SUP-0215', by: 'A. Rao',
rv1: { items: it(RW, Y(5)), by: 'A. Rao', when: f(-12) }, checks: it(CK, Y(9)), rv2: { by: 'R. Iyer', when: f(-11), note: '' },
sra: { type: 'Re-measurement of the same preparation', n: 1, reason: 'Re-titrate the same weighed sample portion to rule out an end point error.', sup: 'R. Iyer', by: 'R. Iyer', when: f(-11), done: true },
p1: { cause: 'No assignable cause', err: '', desc: 'All checks of the laboratory were satisfactory. Raw data and the audit trail show no anomaly. The re-measurement gave 5.5 percent.', by: 'R. Iyer', when: f(-10), qaBy: '', qaWhen: '', qaAgree: false },
plan: { type: 'Confirmatory analysis (independent preparation)', n: 2, reason: 'Two independent preparations from the retained sample by a second analyst.', analyst: 'S. Menon', by: 'R. Iyer', when: f(-10), done: true, review: '' },
ev: { items: it(EV, Y(5)), complies: 'No', err: '', desc: 'Method, system suitability and sample handling were satisfactory. Both confirmatory results are outside the limit, so the result is not explained by the laboratory.', by: 'K. Reddy', when: f(-8) },
results: [{ id: 'R1', kind: 'Original', value: 5.6, who: 'A. Rao', when: f(-12), state: 'Valid', note: '' }, { id: 'R2', kind: 'Supervised re-analysis', value: 5.5, who: 'A. Rao', when: f(-11), state: 'Valid', note: 'Under the supervision of R. Iyer.' }, { id: 'R3', kind: 'Confirmatory analysis', value: 5.7, who: 'S. Menon', when: f(-9), state: 'Valid', note: '' }, { id: 'R4', kind: 'Confirmatory analysis', value: 5.5, who: 'S. Menon', when: f(-9), state: 'Valid', note: '' }],
hist: [H(f(-12), 'A. Rao', 'OOS reported. Water content 5.6 percent against not more than 5 percent.'), H(f(-12), 'A. Rao', 'Step 1, analyst raw data review signed. No finding.'), H(f(-11), 'R. Iyer', 'Step 2, supervisor review signed. No finding.'), H(f(-11), 'A. Rao', 'Supervised re-measurement 5.5 percent recorded.'), H(f(-10), 'R. Iyer', 'Phase 1 decision signed: no assignable laboratory error. Phase 2 started.'), H(f(-9), 'S. Menon', 'Confirmatory results 5.7 and 5.5 percent recorded.'), H(f(-8), 'K. Reddy', 'Step 5, scientific evaluation signed: the result does not comply. Phase 3 started.')] }),
mk({ id: 'OOS-2026-0031', src: 'Batch release testing', kind: 'Finished product', product: 'Liquid injectable, vial', batchNo: '26B114', test: 'Assay', lo: 95, hi: 105, unit: 'percent', arNo: 'AR-26-1241', analyst: 'P. Nair', instr: 'LB-EQU-0002', tested: f(-1), reported: f(-1), due1: f(2), due2: f(29), status: 'Phase 1',
checks: it(CK, []),
results: [{ id: 'R1', kind: 'Original', value: 94.2, who: 'P. Nair', when: f(-1), state: 'Valid', note: '' }],
hist: [H(f(-1), 'P. Nair', 'OOS reported. Assay 94.2 percent against 95 to 105 percent.')] })
];
}
ooSeedNext() { return { id: 32 }; }
ooVals(c) {
const { actor, can, ok, warn, info, grey, masters } = c;
const s = this.state; const tx = this.ooTxt;
const now = new Date(); now.setHours(0, 0, 0, 0);
const today = this.lbFmt(now);
const nowT = () => { const d = new Date(); return today + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
const chipSel = 'background:#DCEEEA;color:#0A4F43;border-color:#0E6B5B';
const L = (k) => (masters[k] || []).filter((x) => x.active).map((x) => x.v);
const opts = (arr, cur, ph) => [{ value: '', label: ph, selected: !cur }].concat(arr.map((x) => ({ value: x.v === undefined ? x : x.v, label: x.l === undefined ? x : x.l, selected: (x.v === undefined ? x : x.v) === cur })));
const block = (m) => this.setState({ ooMsg: 'Blocked. ' + m, ooOk: false });
const recs = (s.ooRec || []).map((x) => this.ooNorm(x)); const F = s.ooF || {};
const canRaise = can(actor, 'raise'); const canRev = can(actor, 'review'); const canQa = can(actor, 'approveQa'); const canHead = canQa || can(actor, 'smReview');
const M_PERF = 'Performed and recorded'; const M_REV = 'Reviewed and found suitable'; const M_DISP = 'Reviewed and approved for disposition'; const M_RET = 'Reviewed and returned';
const signOk = (step, need, comReq) => {
if (need === M_PERF) { const tg = this.alTrainGap(actor.name); if (tg) { block(tg); return null; } }
const esP = this.esTake(); if (!esP && this.esOpen(need, comReq)) return null; const cm = String(esP ? esP.c : (tx.sigc || '')).trim(); const pw = String(esP ? esP.p : (tx.sigp || '')); const mean = esP ? esP.m : ((s.ooSig || {}).m || '');
if (comReq && cm.length < 5) { block('Enter the comment, at least five characters.'); return null; }
if (!mean) { block('Select the meaning of the signature.'); return null; }
if (mean !== need) { block('The meaning ' + mean + ' does not match this action. Choose ' + need + '.'); return null; }
if (!pw) { block('Enter your password to sign.'); return null; }
if (!this.uaPwOk(actor.name, pw)) { this.setState({ ooMsg: 'Blocked. Signature failed for ' + actor.name + '. The password is not correct.', ooOk: false }); return null; }
this.esDone(); return { step, who: actor.name, meaning: mean, comment: cm, when: nowT() };
};
const sigDone = () => { this.ooTxt.sigc = ''; this.ooTxt.sigp = ''; };
const num = (x) => (x !== '' && x !== undefined && /^-?\d+(\.\d+)?$/.test(String(x).trim()) ? parseFloat(x) : NaN);
const int13 = (x) => { const n = num(x); return !isNaN(n) && n >= 1 && n <= 3 && n === Math.floor(n) ? n : 0; };
const pd = (t) => this.lbParse(String(t).split(' ').slice(0, 3).join(' '));
const isoToFmt = (iso) => { const p = String(iso || '').split('-'); if (p.length !== 3 || !/^\d{4}$/.test(p[0])) return ''; return this.lbFmt(new Date(+p[0], +p[1] - 1, +p[2])); };
const inSpec = (r, v) => (r.lo === '' || v >= r.lo) && (r.hi === '' || v <= r.hi);
const specText = (r) => (r.lo !== '' && r.hi !== '' ? r.lo + ' to ' + r.hi : (r.hi !== '' ? 'Not more than ' + r.hi : 'Not less than ' + r.lo)) + ' ' + r.unit;
const PH = ['Phase 1', 'Phase 2', 'Phase 3', 'Final decision', 'Closed'];
const stStyle = (t) => (t === 'Closed' ? ok : (t === 'Final decision' || t === 'Phase 3' ? warn : info));
const setR = (id, patch, text) => recs.map((r) => (r.id === id ? Object.assign({}, r, patch, { hist: r.hist.concat([{ when: today, who: actor.name, text }]) }) : r));
const r = recs.find((x) => x.id === s.ooSel) || recs[0] || this.ooNorm(Object.assign({ results: [{ id: 'R1', kind: 'Original', value: '', who: '', when: '', state: '', note: '' }] }, this.shp('ooRec')));
const CK = this.ooChecklist(); const RW = this.ooRawList(); const EVL = this.ooEvalList(); const FL = this.ooFullList();
const opn = (x) => x.status !== 'Closed';
const batches = s.bpBatch || [];
const users = (s.rmUsers || []).filter((u) => u.active !== false).map((u) => u.name);
const o = {};
const tab = s.ooTab || 'list';
const setF = (patch) => { this.setState({ ooF: Object.assign({}, F, patch) }); };
Object.assign(o, {
ooHasMsg: !!s.ooMsg, ooMsgText: s.ooMsg, ooMsgStyle: s.ooOk ? ok : warn,
ooTabs: [['list', 'OOS records'], ['dash', 'Dashboard']].map((x) => ({ label: x[1], style: tab === x[0] ? chipSel : '', go: () => { this.setState({ ooTab: x[0], ooMsg: '' }); } })),
ooIsList: tab === 'list', ooIsDash: tab === 'dash',
ooSigMeanOpts: opts(L('bpSig'), (s.ooSig || {}).m || '', 'Select the meaning'), ooSetSigM: (e) => { this.setState({ ooSig: { m: e.target.value } }); }, ooSigCVal: tx.sigc || '', ooSetSigC: (e) => { this.ooTxt.sigc = e.target.value; }, ooSigPVal: tx.sigp || '', ooSetSigP: (e) => { this.ooTxt.sigp = e.target.value; },
ooOpenRpt: () => { this.setState({ view: 'rpt', rptSel: 'oos1', rptMsg: '' }); },
ooTiles: [{ label: 'OOS records', value: recs.length }, { label: 'Open', value: recs.filter(opn).length }, { label: 'Phase 1', value: recs.filter((x) => x.status === 'Phase 1').length }, { label: 'Phase 2', value: recs.filter((x) => x.status === 'Phase 2').length }, { label: 'Phase 3', value: recs.filter((x) => x.status === 'Phase 3').length }, { label: 'Waiting for the final decision', value: recs.filter((x) => x.status === 'Final decision').length }]
});
// ---- new OOS
Object.assign(o, {
ooNewOpen: s.ooNew === true, ooToggleNew: () => { this.ooTxt = {}; this.setState({ ooNew: s.ooNew !== true, ooF: { src: '', test: '', unit: '', analyst: '', instr: '' }, ooMsg: '' }); },
ooSrcOpts: opts(L('ooSource'), F.src, 'Where the result came from'), ooSetSrc: (e) => { setF({ src: e.target.value }); },
ooTestOpts: opts(L('ooTest'), F.test, 'Select the test'), ooSetTest: (e) => { setF({ test: e.target.value }); },
ooUnitOpts: opts(L('ooUnit'), F.unit, 'Unit'), ooSetUnit: (e) => { setF({ unit: e.target.value }); },
ooAnalystOpts: opts(L('ooAnalyst'), F.analyst, 'Analyst'), ooSetAnalyst: (e) => { setF({ analyst: e.target.value }); },
ooInstrOpts: opts((s.lbBook || []).filter((b) => b.type === 'Equipment usage' && b.status === 'Active').map((b) => ({ v: b.id, l: b.id + ' ' + b.area })), F.instr, 'Instrument logbook'), ooSetInstr: (e) => { setF({ instr: e.target.value }); },
ooProdVal: tx.prod || '', ooSetProd: (e) => { this.ooTxt.prod = e.target.value; }, ooBatchVal: tx.batch || '', ooSetBatch: (e) => { this.ooTxt.batch = e.target.value; }, ooArVal: tx.ar || '', ooSetAr: (e) => { this.ooTxt.ar = e.target.value; },
ooLoVal: tx.lo || '', ooSetLo: (e) => { this.ooTxt.lo = e.target.value; }, ooHiVal: tx.hi || '', ooSetHi: (e) => { this.ooTxt.hi = e.target.value; }, ooResVal: tx.res || '', ooSetRes: (e) => { this.ooTxt.res = e.target.value; }, ooDateVal: tx.date || '', ooSetDate: (e) => { this.ooTxt.date = e.target.value; },
ooReport: () => {
if (!canRaise) { block(actor.name + ' cannot report an OOS. It needs the Raise permission.'); return; }
const prod = (tx.prod || '').trim(); const bn = (tx.batch || '').trim(); const ar = (tx.ar || '').trim();
if (!F.src) { block('Select where the result came from.'); return; } if (!prod) { block('Enter the product or material.'); return; } if (!bn) { block('Enter the batch or lot number.'); return; } if (!ar) { block('Enter the sample or AR number.'); return; }
if (!F.test) { block('Select the test.'); return; } if (!F.unit) { block('Select the unit.'); return; } if (!F.analyst) { block('Select the analyst.'); return; } if (!F.instr) { block('Select the instrument logbook.'); return; }
{ const eg = this.alEquipGap(F.instr); if (eg) { block(eg + ' A result from it cannot be reported as an OOS. Report a laboratory investigation instead.'); return; } }
const lo = (tx.lo || '').trim() === '' ? '' : num(tx.lo); const hi = (tx.hi || '').trim() === '' ? '' : num(tx.hi); const v = num(tx.res);
if (lo === '' && hi === '') { block('Enter the lower limit, the upper limit or both.'); return; }
if ((lo !== '' && isNaN(lo)) || (hi !== '' && isNaN(hi))) { block('The limits must be numbers.'); return; }
if (lo !== '' && hi !== '' && lo >= hi) { block('The lower limit must be below the upper limit.'); return; }
if (isNaN(v)) { block('Enter the reported result as a number.'); return; }
const rec0 = { lo, hi, unit: F.unit };
if (inSpec(rec0, v)) { block('The result ' + v + ' is within the specification ' + specText(rec0) + '. It is not an OOS.'); return; }
const td = isoToFmt(tx.date); if (!td) { block('Select the date of the test.'); return; } if (pd(td) > now) { block('The test date is in the future.'); return; }
if (recs.some((x) => x.arNo === ar && x.test === F.test && opn(x))) { block('An open OOS exists for this sample and test.'); return; }
const sg = signOk('Analyst', M_PERF, false); if (!sg) return; sigDone();
const id = 'OOS-' + now.getFullYear() + '-' + ('000' + s.ooNext.id).slice(-4);
const kind = /raw/i.test(F.src) ? 'Raw material' : (/packing/i.test(F.src) ? 'Packing material' : (/in-process/i.test(F.src) ? 'In-process' : (/stability/i.test(F.src) ? 'Stability sample' : (/cell bank/i.test(F.src) ? 'Cell bank sample' : 'Finished product'))));
const bp = batches.find((x) => x.batchNo === bn && /^(BMR|BPR)-/.test(x.id));
let hold = null; let bpNew = batches; let holdText = '';
if (bp && (bp.status === 'In progress' || bp.status === 'QA review')) { hold = { bp: bp.id, prev: bp.status }; bpNew = batches.map((x) => (x.id === bp.id ? Object.assign({}, x, { status: 'On hold', hist: x.hist.concat([{ when: today, who: actor.name, text: 'Put on hold. ' + id + ' reported on batch ' + bn + '.' }]) }) : x)); holdText = ' Batch record ' + bp.id + ' is on hold.'; }
const d2 = new Date(now); d2.setDate(d2.getDate() + 30);
const n = { id, src: F.src, kind, product: prod, batchNo: bn, test: F.test, lo, hi, unit: F.unit, arNo: ar, analyst: F.analyst, instr: F.instr, tested: td, reported: today, due1: this.lbFmt(this.ooAddWork(now, 3)), due2: this.lbFmt(d2), status: 'Phase 1', rv1: null, checks: CK.map((q) => ({ q, a: '', note: '' })), rv2: null, sra: null, p1: null, plan: null, ev: null, p2: null, rs: null, fin: null, from: '', results: [{ id: 'R1', kind: 'Original', value: v, who: F.analyst, when: td, state: 'Valid', note: '' }], batchRec: bp ? bp.id : '', hold, released: !!bp && bp.status === 'Released', inv: '', dev: '', capa: '', cc: '', vendor: '', disp: '', by: actor.name, hist: [{ when: today, who: actor.name, text: 'OOS reported and signed. ' + F.test + ' ' + v + ' ' + F.unit + ' against ' + specText(rec0) + '.' + (hold ? ' Batch record ' + bp.id + ' put on hold.' : '') }] };
this.ooTxt = {};
this.setState({ ooRec: recs.concat([n]), bpBatch: bpNew, ooNext: { id: s.ooNext.id + 1 }, ooSel: id, ooNew: false, ooSig: { m: '' }, ooMsg: id + ' reported. Do not retest. Phase 1 starts with the raw data review by ' + F.analyst + '; it is due ' + n.due1 + '.' + holdText + (n.released ? ' Batch ' + bn + ' is already released: assess market impact.' : ''), ooOk: true });
}
});
// ---- list and record
const filt = s.ooFilter || 'All';
Object.assign(o, {
ooFilters: ['All'].concat(PH).map((k) => ({ label: k, style: filt === k ? chipSel : '', go: () => { this.setState({ ooFilter: k }); } })),
ooRows: recs.filter((x) => filt === 'All' || x.status === filt).slice().reverse().map((x) => ({ id: x.id, line: x.test + ' · ' + x.product + ' · ' + x.batchNo, status: x.status, style: stStyle(x.status), box: r && x.id === r.id ? 'background:#EEF3F1' : '', go: () => { this.ooTxt = {}; this.setState({ ooSel: x.id, ooMsg: '', ooF: {} }); } })),
ooSelId: r.id, ooSelTitle: r.test + ' of ' + r.product + ', ' + r.kind + ', ' + r.batchNo, ooSelStatus: r.status, ooSelStyle: stStyle(r.status)
});
const orig = r.results[0] || { value: '' }; const p1Late = r.status === 'Phase 1' && r.due1 && pd(r.due1) < now; const allLate = opn(r) && r.due2 && pd(r.due2) < now;
const bpRec = r.batchRec ? batches.find((x) => x.id === r.batchRec) : null;
const lb = (s.lbBook || []).find((b) => b.id === r.instr);
const trLate = (s.trRecs || []).filter((t) => t.person === r.analyst && !t.done && pd(t.due) < now).length;
const prevOos = recs.filter((x) => x.id !== r.id && x.test === r.test && x.product === r.product).length;
const otl = (s.otRec || []).filter((x) => x.oos === r.id).map((x) => x.id);
const lil = (s.liRec || []).filter((x) => x.oos === r.id || x.ref === r.id).map((x) => x.id);
const ven = (s.supVen || []).find((v) => v.id === r.vendor);
const inv = (s.invRecs || []).find((x) => x.id === r.inv);
const dv = (s.dvRecs || []).find((x) => x.id === r.dev);
const pi = PH.indexOf(r.status);
// who does step 1: the analyst who reported the result, or the reporter when the analyst has no login
const s1Who = users.indexOf(r.analyst) >= 0 ? r.analyst : r.by;
const kindsOf = (k) => r.results.filter((x) => k.indexOf(x.kind) >= 0);
const KRA = ['Supervised re-analysis']; const KCF = ['Confirmatory analysis', 'Retest']; const KRS = ['Resample'];
const sraRes = kindsOf(KRA); const cfRes = kindsOf(KCF); const rsRes = kindsOf(KRS);
const finds = (arr) => (arr || []).filter((x) => x.a === 'No' || x.a === 'Concern' || x.a === 'Issue found').length;
const p1Finds = finds(r.rv1 && r.rv1.items) + (r.rv2 ? finds(r.checks) : 0);
// current step
let cur = 'done';
if (r.status === 'Phase 1') cur = !r.rv1 ? 's1' : (!r.rv2 ? 's2' : (!r.sra ? 's3' : (!r.sra.done ? 's3r' : 'd1')));
else if (r.status === 'Phase 2') cur = !r.plan ? 's4' : (!r.plan.done ? 's4r' : 'd2');
else if (r.status === 'Phase 3') cur = !r.p2 ? 's6' : (!r.rs ? 'd3' : (r.rs.req === 'Yes' && !r.rs.headBy ? 'd3h' : (r.rs.req === 'Yes' && !r.rs.done ? 'd3r' : 'sub')));
else if (r.status === 'Final decision') cur = 'fin';
const isLeg = (x) => !!(x && x.legacy);
const legLine = 'Recorded before the three-phase workflow.';
const stOf = (doneIf, curIf, skip) => (doneIf ? ['Done', ok] : (curIf ? ['Now', info] : (skip ? ['Not needed', grey] : ['Waiting', grey])));
const skip2 = r.from === 'Phase 1' || (r.status === 'Closed' && r.fin && !r.plan && !r.ev && r.p1 && r.p1.cause === 'Assignable laboratory error');
const skip3 = skip2 || r.from === 'Phase 2' || (r.ev && r.ev.complies === 'Yes');
const P = [];
const step = (phase, title, st, line) => P.push({ phase, title, state: st[0], style: st[1], line, box: st[0] === 'Now' ? 'background:#EEF3F1' : '' });
step('Phase 1', '1. Analyst raw data review', stOf(!!r.rv1, cur === 's1'), r.rv1 ? (isLeg(r.rv1) ? legLine : 'By ' + r.rv1.by + ', ' + r.rv1.when + '. ' + finds(r.rv1.items) + ' finding' + (finds(r.rv1.items) === 1 ? '' : 's') + '.') : 'Chromatograms, calculations, sequence and records, by ' + s1Who + '.');
step('Phase 1', '2. Supervisor review (technical and procedural)', stOf(!!r.rv2, cur === 's2'), r.rv2 ? (isLeg(r.rv2) ? legLine : 'By ' + r.rv2.by + ', ' + r.rv2.when + '. ' + finds(r.checks) + ' finding' + (finds(r.checks) === 1 ? '' : 's') + '.') : 'By the laboratory supervisor, not the analyst.');
step('Phase 1', '3. Supervised re-analysis', stOf(!!r.sra && r.sra.done, cur === 's3' || cur === 's3r'), r.sra ? (isLeg(r.sra) ? legLine : r.sra.type + (r.sra.n ? ': ' + sraRes.length + ' of ' + r.sra.n + ' recorded (' + sraRes.map((x) => x.value).join(', ') + ')' : '') + '. Supervisor ' + r.sra.sup + '.') : 'Repeat analysis under supervision, fixed before testing.');
step('Phase 1', 'Decision: assignable laboratory error?', stOf(!!r.p1, cur === 'd1'), r.p1 ? (r.p1.cause === 'Assignable laboratory error' ? 'Yes: ' + r.p1.err + '. Document and close with CAPA.' : 'No. Continue to Phase 2.') + ' By ' + r.p1.by + ', ' + r.p1.when + '.' : 'Yes: document and close with CAPA. No: Phase 2.');
step('Phase 2', '4. Second analyst review or confirmatory analysis', stOf(!!r.plan && r.plan.done, cur === 's4' || cur === 's4r', skip2), r.plan ? r.plan.type + ' by ' + r.plan.analyst + (r.plan.n ? ': ' + cfRes.length + ' of ' + r.plan.n + ' recorded (' + cfRes.map((x) => x.value).join(', ') + ')' : (r.plan.review ? ': ' + r.plan.review : '')) + '.' : (skip2 ? 'Not needed: a laboratory error was found in Phase 1.' : 'Independent preparation and analysis by a second analyst.'));
step('Phase 2', '5. Scientific evaluation', stOf(!!r.ev, cur === 'd2', skip2), r.ev ? (isLeg(r.ev) ? legLine : finds(r.ev.items) + ' concern' + (finds(r.ev.items) === 1 ? '' : 's') + '. By ' + r.ev.by + ', ' + r.ev.when + '.') : 'Analytical performance, system suitability, method, sample and data integrity.');
step('Phase 2', 'Decision: result complies with specification?', stOf(!!r.ev, cur === 'd2', skip2), r.ev ? (r.ev.complies === 'Yes' ? 'Yes: ' + r.ev.err + '. Document and close with CAPA.' : 'No. Continue to Phase 3.') : 'Yes: document and close with CAPA. No: Phase 3.');
step('Phase 3', '6. Full-scale investigation and potential batch impact', stOf(!!r.p2, cur === 's6', skip3), r.p2 ? 'Root cause: ' + r.p2.rc + '. ' + r.p2.mkt + '. By ' + r.p2.by + ', ' + r.p2.when + '.' + (r.inv ? ' ' + r.inv + (inv ? ' ' + inv.status.toLowerCase() : '') + '.' : '') : (skip3 ? 'Not needed.' : 'Laboratory, method, materials, OOS history and batch records.'));
step('Phase 3', 'Decision: resampling required?', stOf(!!r.rs && (r.rs.req === 'No' || r.rs.done), ['d3', 'd3h', 'd3r'].indexOf(cur) >= 0, skip3), r.rs ? (r.rs.req === 'Yes' ? 'Yes. QA ' + (r.rs.qaBy || '-') + ', Quality Head ' + (r.rs.headBy || 'waiting') + '. ' + rsRes.length + ' of ' + (r.rs.n || 0) + ' resample results (' + rsRes.map((x) => x.value).join(', ') + ').' : 'No. Proceed without resampling: ' + r.rs.why) : (skip3 ? 'Not needed.' : 'Only with justified approval by QA and the Quality Head.'));
step('QA', 'Final decision', stOf(!!r.fin, cur === 'fin'), r.fin ? r.fin.outcome + '. ' + r.disp + (r.fin.by ? '. By ' + r.fin.by + ', ' + r.fin.when : '') + '.' : 'Invalidated (OOS not confirmed), inconclusive, or confirmed OOS.');
Object.assign(o, {
ooFacts: [{ label: 'Source', value: r.src }, { label: 'Sample or AR number', value: r.arNo }, { label: 'Test', value: r.test }, { label: 'Specification', value: specText(r) }, { label: 'Reported result', value: orig.value + ' ' + r.unit }, { label: 'Analyst', value: r.analyst }, { label: 'Instrument logbook', value: r.instr }, { label: 'Tested on', value: r.tested }, { label: 'Phase 1 due', value: r.due1 + (p1Late ? ' (overdue)' : '') }, { label: 'Closure due', value: (r.due2 || 'Not set') + (allLate ? ' (overdue)' : '') }, { label: 'Final decision', value: r.fin ? r.fin.outcome : 'Not decided' }, { label: 'Disposition', value: r.disp || 'Not decided' }],
ooPhaseChips: PH.map((p, i) => ({ label: p, style: i === pi ? 'background:#DCEEEA;color:#0A4F43' : (i < pi ? 'background:#EEF3F1;color:#5B6965' : 'background:#F4F6F4;color:#9AA5A1') })),
ooPath: P, ooPathNote: r.status === 'Closed' ? 'Closed. Every step and result stays on record.' : 'Steps are done in order. Each step is signed by the person who does it at the step.',
ooLinkRows: [
{ k: 'Batch record (eBMR and eBPR)', v: bpRec ? bpRec.id + ' · ' + bpRec.status : (r.batchRec || 'No batch record found for this number'), st: bpRec && bpRec.status === 'On hold' ? warn : grey },
{ k: 'Instrument logbook (eLogbook)', v: lb ? lb.id + ' · ' + lb.area + ' · ' + lb.status + ' · ' + lb.entries.length + ' entries' : r.instr, st: lb && lb.status === 'Active' ? ok : warn },
{ k: 'Training of the analyst (Training)', v: r.analyst + ': ' + (trLate ? trLate + ' overdue training record' + (trLate === 1 ? '' : 's') : 'no overdue training'), st: trLate ? warn : ok },
{ k: 'Earlier OOS of the same test and product', v: prevOos ? prevOos + ' earlier record' + (prevOos === 1 ? '' : 's') : 'None', st: prevOos ? info : grey },
{ k: 'Investigation (Investigations)', v: r.inv ? r.inv + (inv ? ' · ' + inv.status : '') : 'Not raised', st: inv && inv.status === 'Approved' ? ok : (r.inv ? info : grey) },
{ k: 'Deviation (Deviations)', v: r.dev ? r.dev + (dv ? ' · ' + dv.status : '') : 'Not raised', st: r.dev ? info : grey },
{ k: 'CAPA (CAPA)', v: r.capa || 'Not linked', st: r.capa ? ok : grey },
{ k: 'Change control (Change control)', v: r.cc || 'Not linked', st: r.cc ? ok : grey },
{ k: 'Laboratory investigations (Laboratory investigations)', v: lil.length ? lil.join(', ') : 'Not linked', st: lil.length ? info : grey },
{ k: 'OOT and OOL (OOT and OOL)', v: otl.length ? otl.join(', ') : 'Not linked', st: otl.length ? info : grey },
{ k: 'Vendor (Suppliers)', v: ven ? ven.id + ' ' + ven.name + ' · ' + ven.status : (r.vendor || 'Not linked'), st: ven ? info : grey }
],
ooHasRelease: !!r.released, ooReleaseNote: 'Batch ' + r.batchNo + ' was already released. Assess market impact in Phase 3.',
ooResults: r.results.map((x) => ({ id: x.id, kind: x.kind, value: x.value + ' ' + r.unit, spec: inSpec(r, x.value) ? 'Within specification' : 'Outside specification', specStyle: inSpec(r, x.value) ? ok : warn, who: x.who + ', ' + x.when, state: x.state, style: x.state === 'Valid' ? ok : (x.state === 'Invalidated' ? grey : warn), note: x.note })),
ooHist: r.hist.slice().reverse()
});
// item forms: answers in state (selects), notes outside state (typing does not redraw)
const itemForm = (key, list, saved, ansOpts) => list.map((q, i) => { const a = (F[key] || {})[i] !== undefined ? F[key][i] : ((saved && saved[i] && saved[i].a) || ''); const nk = key + 'n' + i; return { n: (i + 1) + '.', q, aid: 'oo-' + key + '-a' + i, nid: 'oo-' + key + '-n' + i, opts: opts(ansOpts, a, 'Answer'), setA: (e) => { setF({ [key]: Object.assign({}, F[key] || {}, { [i]: e.target.value }) }); }, note: tx[nk] !== undefined ? tx[nk] : ((saved && saved[i] && saved[i].note) || ''), setN: (e) => { this.ooTxt[nk] = e.target.value; } }; });
const readItems = (key, list, saved, badWord, minNote) => { const out = []; for (let i = 0; i < list.length; i++) { const a = (F[key] || {})[i] !== undefined ? F[key][i] : ((saved && saved[i] && saved[i].a) || ''); const nk = key + 'n' + i; const note = String(tx[nk] !== undefined ? tx[nk] : ((saved && saved[i] && saved[i].note) || '')).trim(); if (!a) return { err: 'Answer item ' + (i + 1) + ': ' + list[i] + '.' }; if (a === badWord && note.length < minNote) return { err: 'Item ' + (i + 1) + ' is a ' + badWord.toLowerCase() + '. Write what was found, at least ' + minNote + ' characters.' }; out.push({ q: list[i], a, note }); } return { items: out }; };
const YN = ['Yes', 'No', 'Not applicable'];
const notMine = (who, what) => { if (who.filter((x) => x).indexOf(actor.name) >= 0) { block(actor.name + ' ' + what + ' Sign in as another person.'); return false; } return true; };
// ---- Phase 1, step 1
Object.assign(o, {
ooS1Show: cur === 's1', ooS1Who: s1Who, ooS1Items: cur === 's1' ? itemForm('r1', RW, null, YN) : [],
ooSaveS1: () => {
if (r.status !== 'Phase 1' || r.rv1) { block('The raw data review is done once, at the start of Phase 1.'); return; }
if (actor.name !== s1Who) { block('Step 1 is done by the analyst who reported the result, ' + s1Who + '. Sign in as ' + s1Who + '.'); return; }
const m = readItems('r1', RW, null, 'No', 10); if (m.err) { block(m.err); return; }
const sg = signOk('Analyst', M_PERF, false); if (!sg) return; sigDone();
const nf = finds(m.items); this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { rv1: { items: m.items, by: actor.name, when: today } }, 'Step 1, analyst raw data review signed. ' + nf + ' finding' + (nf === 1 ? '' : 's') + '.'), ooF: {}, ooSig: { m: '' }, ooMsg: 'Raw data review signed with ' + nf + ' finding' + (nf === 1 ? '' : 's') + '. Next: the supervisor review.', ooOk: true });
}
});
// ---- Phase 1, step 2
Object.assign(o, {
ooS2Show: cur === 's2', ooS2Items: cur === 's2' ? itemForm('r2', CK, null, YN) : [],
ooSaveS2: () => {
if (cur !== 's2') { block('The supervisor review follows the raw data review, once.'); return; }
if (!canRev) { block(actor.name + ' cannot do the supervisor review. It needs the Review permission.'); return; }
if (!notMine([r.analyst, r.rv1 && r.rv1.by], 'did the analysis or the raw data review and cannot review it.')) return;
const m = readItems('r2', CK, null, 'No', 10); if (m.err) { block(m.err); return; }
const sg = signOk('Supervisor', M_REV, true); if (!sg) return; sigDone();
const nf = finds(m.items); this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { checks: m.items, rv2: { by: actor.name, when: today, note: sg.comment } }, 'Step 2, supervisor review signed. ' + nf + ' finding' + (nf === 1 ? '' : 's') + '. Comment: ' + sg.comment), ooF: {}, ooSig: { m: '' }, ooMsg: 'Supervisor review signed with ' + nf + ' finding' + (nf === 1 ? '' : 's') + '. Next: the supervised re-analysis plan.', ooOk: true });
}
});
// ---- Phase 1, step 3
const S3T = ['Re-injection of the same solution', 'Re-measurement of the same preparation', 'Re-analysis of the same sample preparation', 'Not possible, with the reason'];
const raLeft = r.sra && r.sra.n ? r.sra.n - sraRes.length : 0;
Object.assign(o, {
ooS3PlanShow: cur === 's3', ooS3TypeOpts: opts(S3T, F.s3t, 'Select'), ooSetS3Type: (e) => { setF({ s3t: e.target.value }); },
ooS3NVal: tx.s3n || '', ooSetS3N: (e) => { this.ooTxt.s3n = e.target.value; }, ooS3RVal: tx.s3r || '', ooSetS3R: (e) => { this.ooTxt.s3r = e.target.value; },
ooS3Plan: () => {
if (cur !== 's3') { block('The re-analysis plan follows the supervisor review.'); return; }
if (!canRev) { block(actor.name + ' cannot plan the re-analysis. It needs the Review permission (laboratory supervisor).'); return; }
if (!notMine([r.analyst, r.rv1 && r.rv1.by], 'did the analysis and cannot supervise its re-analysis.')) return;
if (!F.s3t) { block('Select what is repeated, or Not possible.'); return; }
const rs = (tx.s3r || '').trim(); const np = F.s3t === S3T[3];
if (rs.length < 20) { block(np ? 'Write why a supervised re-analysis is not possible, at least twenty characters.' : 'Write the hypothesis the re-analysis tests, at least twenty characters.'); return; }
const n = np ? 0 : int13(tx.s3n); if (!np && !n) { block('Enter the number of repeats, from 1 to 3, fixed before testing.'); return; }
const sg = signOk('Supervisor', M_REV, true); if (!sg) return; sigDone();
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { sra: { type: F.s3t, n, reason: rs, sup: actor.name, by: actor.name, when: today, done: np } }, 'Step 3, supervised re-analysis plan signed: ' + F.s3t + (n ? ', ' + n + ' repeat' + (n === 1 ? '' : 's') : '') + '. ' + rs), ooF: {}, ooSig: { m: '' }, ooMsg: np ? 'Re-analysis recorded as not possible. Next: the Phase 1 decision.' : 'Plan signed. ' + s1Who + ' records ' + n + ' re-analysis result' + (n === 1 ? '' : 's') + ' under the supervision of ' + actor.name + '.', ooOk: true });
},
ooS3ResShow: cur === 's3r' && actor.name === s1Who, ooS3Wait: cur === 's3r' && actor.name !== s1Who,
ooS3WaitLine: cur === 's3r' ? 'Waiting for ' + s1Who + ' to record ' + raLeft + ' more re-analysis result' + (raLeft === 1 ? '' : 's') + ' under the supervision of ' + r.sra.sup + '.' : '',
ooS3ResLine: cur === 's3r' ? r.sra.type + '. ' + raLeft + ' of ' + r.sra.n + ' to record, under the supervision of ' + r.sra.sup + '. Hypothesis: ' + r.sra.reason : '',
ooS3VVal: tx.s3v || '', ooSetS3V: (e) => { this.ooTxt.s3v = e.target.value; }, ooS3VnVal: tx.s3vn || '', ooSetS3Vn: (e) => { this.ooTxt.s3vn = e.target.value; },
ooS3Res: () => {
if (cur !== 's3r') { block('No re-analysis plan is open.'); return; }
if (actor.name !== s1Who) { block('The re-analysis is done by ' + s1Who + ' under supervision.'); return; }
const v = num(tx.s3v); if (isNaN(v)) { block('Enter the result as a number.'); return; }
const sg = signOk('Analyst', M_PERF, false); if (!sg) return; sigDone();
const row = { id: 'R' + (r.results.length + 1), kind: 'Supervised re-analysis', value: v, who: actor.name, when: today, state: 'Valid', note: ('Under the supervision of ' + r.sra.sup + '. ' + (tx.s3vn || '')).trim() };
const done = sraRes.length + 1 >= r.sra.n; this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { results: r.results.concat([row]), sra: Object.assign({}, r.sra, { done }) }, 'Supervised re-analysis result ' + v + ' ' + r.unit + ' recorded and signed (' + (inSpec(r, v) ? 'within' : 'outside') + ' specification).'), ooSig: { m: '' }, ooMsg: 'Result ' + v + ' ' + r.unit + ' recorded. The original result stays on record.' + (done ? ' Next: the Phase 1 decision by the supervisor.' : ''), ooOk: true });
}
});
// ---- Phase 1 decision
Object.assign(o, {
ooD1Show: cur === 'd1', ooD1Opts: opts(['Yes, assignable laboratory error', 'No assignable laboratory error'], F.d1, 'Select'), ooSetD1: (e) => { setF({ d1: e.target.value }); },
ooErrOpts: opts(L('ooCause'), F.err, 'Type of laboratory error'), ooSetErr: (e) => { setF({ err: e.target.value }); },
ooDescVal: tx.desc || '', ooSetDesc: (e) => { this.ooTxt.desc = e.target.value; },
ooDecide1: () => {
if (cur !== 'd1') { block('The Phase 1 decision follows steps 1 to 3.'); return; }
if (!canRev) { block(actor.name + ' cannot take the Phase 1 decision. It needs the Review permission (laboratory supervisor).'); return; }
if (!notMine([r.analyst, r.rv1 && r.rv1.by].concat(sraRes.map((x) => x.who)), 'did the analysis and cannot decide on it.')) return;
if (!F.d1) { block('Select Yes or No.'); return; }
const d = (tx.desc || '').trim(); if (d.length < 30) { block('Describe the evidence in at least thirty characters.'); return; }
const yes = /^Yes/.test(F.d1);
if (yes) {
if (!p1Finds) { block('No finding was recorded in step 1 or step 2, so an assignable laboratory error cannot be claimed. Select No, or the reviews must show the finding.'); return; }
if (!F.err) { block('Select the type of laboratory error.'); return; }
if (!sraRes.length) { block('There is no supervised re-analysis result, so the error is not proven in Phase 1. Select No and continue to Phase 2.'); return; }
if (!sraRes.every((x) => inSpec(r, x.value))) { block('A supervised re-analysis result is outside specification, so the laboratory error does not explain the OOS. Select No and continue to Phase 2.'); return; }
} else if (p1Finds && d.length < 60) { block('The reviews recorded ' + p1Finds + ' finding' + (p1Finds === 1 ? '' : 's') + '. Explain in at least sixty characters why they did not cause the result.'); return; }
const sg = signOk('Supervisor', M_REV, true); if (!sg) return; sigDone();
const p1 = { cause: yes ? 'Assignable laboratory error' : 'No assignable cause', err: yes ? F.err : '', desc: d, by: actor.name, when: today, qaBy: '', qaWhen: '', qaAgree: false };
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, yes ? { p1, status: 'Final decision', from: 'Phase 1' } : { p1, status: 'Phase 2' }, 'Phase 1 decision signed: ' + (yes ? 'assignable laboratory error (' + F.err + '). Sent to QA to close with a CAPA.' : 'no assignable laboratory error. Phase 2 started.') + ' Comment: ' + sg.comment), ooF: {}, ooSig: { m: '' }, ooMsg: yes ? 'Assignable laboratory error recorded. Link the CAPA; QA then gives the final decision.' : 'No assignable laboratory error. Phase 2: plan the second analyst review or confirmatory analysis.', ooOk: true });
}
});
// ---- Phase 2, step 4
const S4T = ['Second analyst review of the original data', 'Confirmatory analysis (independent preparation)'];
const isConf = !!r.plan && /Confirmatory/.test(r.plan.type); const cfLeft = isConf ? r.plan.n - cfRes.length : 0;
Object.assign(o, {
ooS4PlanShow: cur === 's4', ooS4TypeOpts: opts(S4T, F.s4t, 'Select'), ooSetS4Type: (e) => { setF({ s4t: e.target.value }); },
ooPlanAnOpts: opts(L('ooAnalyst').filter((n) => n !== r.analyst), F.pa, 'Second analyst'), ooSetPlanAn: (e) => { setF({ pa: e.target.value }); },
ooPlanNVal: tx.pn || '', ooSetPlanN: (e) => { this.ooTxt.pn = e.target.value; }, ooPlanReasonVal: tx.pr || '', ooSetPlanReason: (e) => { this.ooTxt.pr = e.target.value; },
ooS4Plan: () => {
if (cur !== 's4') { block('The Phase 2 plan is made once, at the start of Phase 2.'); return; }
if (!(canRev || canQa)) { block(actor.name + ' cannot plan Phase 2. It needs the Review permission.'); return; }
if (!notMine([r.analyst], 'did the analysis and cannot plan its confirmation.')) return;
if (!F.s4t) { block('Select the second analyst review or the confirmatory analysis.'); return; }
if (!F.pa) { block('Select the second analyst.'); return; }
if (F.pa === r.analyst) { block('The second analyst must be a person other than ' + r.analyst + '.'); return; }
if (F.pa === actor.name) { block('The person who plans Phase 2 cannot also be the second analyst.'); return; }
const conf = F.s4t === S4T[1]; const n = conf ? int13(tx.pn) : 0; if (conf && !n) { block('Enter the number of confirmatory tests, from 1 to 3, fixed before testing.'); return; }
const rs = (tx.pr || '').trim(); if (rs.length < 20) { block('Write the reason and scope, at least twenty characters.'); return; }
const sg = signOk('Supervisor', M_REV, true); if (!sg) return; sigDone();
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { plan: { type: F.s4t, n, reason: rs, analyst: F.pa, by: actor.name, when: today, done: false, review: '' } }, 'Step 4 plan signed: ' + F.s4t + ' by ' + F.pa + (n ? ', ' + n + ' test' + (n === 1 ? '' : 's') : '') + '. ' + rs), ooF: {}, ooSig: { m: '' }, ooMsg: 'Plan signed. ' + F.pa + ' does the ' + (conf ? 'confirmatory analysis' : 'second analyst review') + '.', ooOk: true });
},
ooS4ConfShow: cur === 's4r' && isConf && actor.name === r.plan.analyst, ooS4RevShow: cur === 's4r' && !isConf && actor.name === r.plan.analyst,
ooS4Wait: cur === 's4r' && actor.name !== r.plan.analyst, ooS4WaitLine: cur === 's4r' ? 'Waiting for ' + r.plan.analyst + ' to ' + (isConf ? 'record ' + cfLeft + ' more confirmatory result' + (cfLeft === 1 ? '' : 's') : 'record the second analyst review') + '.' : '',
ooS4Line: cur === 's4r' ? r.plan.type + '. ' + (isConf ? cfLeft + ' of ' + r.plan.n + ' to record. ' : '') + r.plan.reason : '',
ooRValVal: tx.rv || '', ooSetRVal: (e) => { this.ooTxt.rv = e.target.value; }, ooRNoteVal: tx.rn || '', ooSetRNote: (e) => { this.ooTxt.rn = e.target.value; },
ooS4RvVal: tx.s4rv || '', ooSetS4Rv: (e) => { this.ooTxt.s4rv = e.target.value; },
ooSaveRes: () => {
if (cur !== 's4r' || !isConf) { block('No confirmatory analysis is open.'); return; }
if (actor.name !== r.plan.analyst) { block('Only ' + r.plan.analyst + ' can record the confirmatory results.'); return; }
const v = num(tx.rv); if (isNaN(v)) { block('Enter the result as a number.'); return; }
const sg = signOk('Second analyst', M_PERF, false); if (!sg) return; sigDone();
const row = { id: 'R' + (r.results.length + 1), kind: 'Confirmatory analysis', value: v, who: actor.name, when: today, state: 'Valid', note: (tx.rn || '').trim() };
const done = cfRes.length + 1 >= r.plan.n; this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { results: r.results.concat([row]), plan: Object.assign({}, r.plan, { done }) }, 'Confirmatory result ' + v + ' ' + r.unit + ' recorded and signed (' + (inSpec(r, v) ? 'within' : 'outside') + ' specification).'), ooSig: { m: '' }, ooMsg: 'Result ' + v + ' ' + r.unit + ' recorded (' + (inSpec(r, v) ? 'within' : 'outside') + ' specification). Results are never averaged with the original.' + (done ? ' Next: the scientific evaluation.' : ''), ooOk: inSpec(r, v) });
},
ooS4Review: () => {
if (cur !== 's4r' || isConf) { block('No second analyst review is open.'); return; }
if (actor.name !== r.plan.analyst) { block('Only ' + r.plan.analyst + ' can record the second analyst review.'); return; }
const t = (tx.s4rv || '').trim(); if (t.length < 30) { block('Write the findings of the review, at least thirty characters.'); return; }
const sg = signOk('Second analyst', M_PERF, false); if (!sg) return; sigDone();
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { plan: Object.assign({}, r.plan, { done: true, review: t }) }, 'Second analyst review signed. ' + t), ooSig: { m: '' }, ooMsg: 'Second analyst review signed. Next: the scientific evaluation.', ooOk: true });
}
});
// ---- Phase 2, step 5 and decision
Object.assign(o, {
ooS5Show: cur === 'd2', ooS5Items: cur === 'd2' ? itemForm('r5', EVL, null, ['Satisfactory', 'Concern', 'Not applicable']) : [],
ooS5COpts: opts(['Yes, the result complies', 'No, the result does not comply'], F.s5c, 'Select'), ooSetS5C: (e) => { setF({ s5c: e.target.value }); },
ooS5EOpts: opts(L('ooCause'), F.s5e, 'Type of error'), ooSetS5E: (e) => { setF({ s5e: e.target.value }); },
ooS5DVal: tx.s5d || '', ooSetS5D: (e) => { this.ooTxt.s5d = e.target.value; },
ooSaveS5: () => {
if (cur !== 'd2') { block('The scientific evaluation follows step 4.'); return; }
if (!canRev) { block(actor.name + ' cannot do the scientific evaluation. It needs the Review permission.'); return; }
if (!notMine([r.analyst, r.plan && r.plan.analyst], 'tested this sample and cannot evaluate the results.')) return;
const m = readItems('r5', EVL, null, 'Concern', 10); if (m.err) { block(m.err); return; }
if (!F.s5c) { block('Select whether the result complies with the specification.'); return; }
const d = (tx.s5d || '').trim(); if (d.length < 30) { block('Write the evaluation and reasoning, at least thirty characters.'); return; }
const yes = /^Yes/.test(F.s5c);
if (yes) {
if (!finds(m.items)) { block('No concern was recorded, so nothing explains the original result. Passing results alone cannot replace it. Select No and continue to Phase 3.'); return; }
if (!F.s5e) { block('Select the type of error that explains the original result.'); return; }
if (isConf && !cfRes.length) { block('There is no confirmatory result.'); return; }
if (!isConf) { block('A second analyst review gives no new result. To show that the result complies, a confirmatory analysis is needed. Select No and continue to Phase 3.'); return; }
if (!cfRes.every((x) => inSpec(r, x.value))) { block('A confirmatory result is outside specification. The result does not comply.'); return; }
}
const sg = signOk('Reviewer', M_REV, true); if (!sg) return; sigDone();
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, Object.assign({ ev: { items: m.items, complies: yes ? 'Yes' : 'No', err: yes ? F.s5e : '', desc: d, by: actor.name, when: today } }, yes ? { status: 'Final decision', from: 'Phase 2' } : { status: 'Phase 3' }), 'Step 5, scientific evaluation signed: the result ' + (yes ? 'complies (' + F.s5e + '). Sent to QA to close with a CAPA.' : 'does not comply. Phase 3 started.') + ' Comment: ' + sg.comment), ooF: {}, ooSig: { m: '' }, ooMsg: yes ? 'Evaluation signed: the result complies with a proven cause. Link the CAPA; QA then gives the final decision.' : 'Evaluation signed: the result does not comply. Phase 3: raise the investigation and assess the batch impact.', ooOk: true });
}
});
// ---- links, investigation and deviation
Object.assign(o, {
ooLinkShow: opn(r),
ooCapaVal: tx.capa !== undefined ? tx.capa : (r.capa || ''), ooSetCapa: (e) => { this.ooTxt.capa = e.target.value; }, ooCcVal: tx.cc !== undefined ? tx.cc : (r.cc || ''), ooSetCc: (e) => { this.ooTxt.cc = e.target.value; },
ooVenOpts: opts((s.supVen || []).filter((v) => v.status !== 'Deleted').map((v) => ({ v: v.id, l: v.id + ' ' + v.name })), s.ooVSel !== undefined ? s.ooVSel : r.vendor, 'Vendor of the material'), ooSetVen: (e) => { this.setState({ ooVSel: e.target.value }); },
ooSaveLinks: () => {
if (!canRaise) { block(actor.name + ' cannot link records. It needs the Raise permission.'); return; }
const cp = (tx.capa !== undefined ? tx.capa : r.capa || '').trim(); const cc = (tx.cc !== undefined ? tx.cc : r.cc || '').trim(); const vn = s.ooVSel !== undefined ? s.ooVSel : r.vendor;
if (cp && !(s.crRecs || []).some((x) => x.id === cp)) { block(cp + ' is not a CAPA in the CAPA module.'); return; }
if (cc && !(s.ncReqs || []).some((x) => x.id === cc)) { block(cc + ' is not a change request in Change control.'); return; }
if (vn && !/material/i.test(r.kind)) { block('A vendor is linked only for a raw or packing material.'); return; }
const sg = signOk('Performer', M_PERF, false); if (!sg) return; sigDone();
this.ooTxt = {};
this.setState({ ooVSel: undefined, ooRec: setR(r.id, { capa: cp, cc, vendor: vn || '' }, 'Links saved and signed. CAPA ' + (cp || 'none') + ', change control ' + (cc || 'none') + ', vendor ' + (vn || 'none') + '.'), ooSig: { m: '' }, ooMsg: 'Links saved for ' + r.id + '.', ooOk: true });
},
ooRaiseShow: r.status === 'Phase 3' || (r.status === 'Final decision' && r.from === 'Phase 3'),
ooRaiseInv: () => {
if (!canRaise) { block(actor.name + ' cannot raise an investigation. It needs the Raise permission.'); return; }
if (r.inv) { block(r.id + ' is already linked to ' + r.inv + '.'); return; }
const n = s.invNext; const id = 'INV-2026-' + ('000' + n).slice(-4);
const f = this.invBlank();
Object.assign(f, { srcType: 'Out of specification', srcRef: r.id, details: r.test + ' of ' + r.product + ' batch ' + r.batchNo + ' reported ' + orig.value + ' ' + r.unit + ' against ' + specText(r) + '. Phase 1: ' + (r.p1 ? r.p1.cause : 'in progress') + '. Phase 2: ' + (r.ev ? (r.ev.complies === 'Yes' ? 'complies' : 'does not comply') : 'in progress') + '.', product: r.product, batchNo: r.batchNo, prevHist: 'See ' + r.id, occurrences: '1' });
const rec = { id, by: actor.name, on: this.dvIso(0), status: 'Draft', reviewer: '', approver: '', revOn: '', appOn: '', files: [], hist: [{ when: this.dvIso(0), who: actor.name, text: 'Started the investigation from ' + r.id + '.' }], f };
this.setState({ invRecs: (s.invRecs || []).concat([rec]), invNext: n + 1, ooRec: setR(r.id, { inv: id }, 'Investigation ' + id + ' raised in Investigations.'), ooMsg: id + ' raised in Investigations as a draft with source Out of specification and reference ' + r.id + '.', ooOk: true });
},
ooRaiseDev: () => {
if (!canRaise) { block(actor.name + ' cannot raise a deviation. It needs the Raise permission.'); return; }
if (r.dev) { block(r.id + ' is already linked to ' + r.dev + '.'); return; }
const n = s.dvNext; const id = 'DEV-2026-' + ('000' + n).slice(-4);
const dept = (masters.dept || []).some((x) => x.active && x.v === actor.dept) ? actor.dept : '';
const f = Object.assign(this.dvBlank(), { orgLevel: '', orgName: dept, initDept: dept, details: 'OOS ' + r.id + ': ' + r.test + ' ' + orig.value + ' ' + r.unit + ' against ' + specText(r) + ' for batch ' + r.batchNo + '.', batchNo: r.batchNo, product: r.product, testName: r.test, arNo: r.arNo, equipId: r.instr });
const rec = { id, by: actor.name, on: this.dvIso(0), status: 'Draft', initApprover: '', qaApprover: '', files: [], remDone: null, corDone: null, oos: r.id, hist: [{ when: this.dvIso(0), who: actor.name, text: 'Started a draft from ' + r.id + '.' }], f };
this.setState({ dvRecs: (s.dvRecs || []).concat([rec]), dvNext: n + 1, ooRec: setR(r.id, { dev: id }, 'Deviation ' + id + ' raised in Deviations.'), ooMsg: id + ' raised in Deviations as a draft from ' + r.id + '.', ooOk: true });
}
});
// ---- Phase 3, step 6
Object.assign(o, {
ooS6Show: cur === 's6', ooS6Items: cur === 's6' ? itemForm('r6', FL, null, ['Reviewed, no issue', 'Issue found', 'Not applicable']) : [],
ooRcOpts: opts(L('ooRc'), F.rc, 'Root cause category'), ooSetRc: (e) => { setF({ rc: e.target.value }); },
ooMktOpts: opts(['Yes, batch is released', 'No, batch is not released'], F.mkt, 'Is the batch released?'), ooSetMkt: (e) => { setF({ mkt: e.target.value }); },
ooRcTextVal: tx.rct || '', ooSetRcText: (e) => { this.ooTxt.rct = e.target.value; }, ooBatchesVal: tx.obt || '', ooSetBatches: (e) => { this.ooTxt.obt = e.target.value; },
ooSaveP2: () => {
if (cur !== 's6') { block('The full-scale investigation is done once, in Phase 3.'); return; }
if (!canRev) { block(actor.name + ' cannot sign the investigation. It needs the Review permission.'); return; }
if (!notMine([r.analyst], 'did the analysis and cannot investigate it.')) return;
if (!r.inv) { block('Raise the full investigation in Investigations first.'); return; }
const m = readItems('r6', FL, null, 'Issue found', 10); if (m.err) { block(m.err); return; }
for (let i = 0; i < m.items.length; i++) { if (m.items[i].a === 'Reviewed, no issue' && m.items[i].note.length < 10) { block('Item ' + (i + 1) + ': write what was reviewed, at least ten characters.'); return; } }
if (!F.rc) { block('Select the root cause category.'); return; } const rct = (tx.rct || '').trim(); const obt = (tx.obt || '').trim();
if (rct.length < 30) { block('Describe the root cause or the reason it could not be assigned, at least thirty characters.'); return; }
if (obt.length < 10) { block('List the other batches assessed, or write Not applicable with the reason.'); return; }
if (!F.mkt) { block('Say whether the batch is released.'); return; }
const sg = signOk('Investigator', M_REV, true); if (!sg) return; sigDone();
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { p2: { items: m.items, rc: F.rc, text: rct, batches: obt, mkt: F.mkt, by: actor.name, when: today } }, 'Step 6, full-scale investigation and batch impact signed. Root cause: ' + F.rc + '. Comment: ' + sg.comment), ooF: {}, ooSig: { m: '' }, ooMsg: 'Investigation signed. Next: decide whether resampling is required.', ooOk: true });
}
});
// ---- Phase 3, resampling decision
const rsLeft = r.rs && r.rs.req === 'Yes' ? (r.rs.n || 0) - rsRes.length : 0;
Object.assign(o, {
ooRsShow: cur === 'd3', ooRsOpts: opts(['Yes, resampling required', 'No, proceed without resampling'], F.rs, 'Select'), ooSetRs: (e) => { setF({ rs: e.target.value }); },
ooRsAOpts: opts(L('ooAnalyst').filter((n) => n !== r.analyst), F.rsa, 'Analyst'), ooSetRsA: (e) => { setF({ rsa: e.target.value }); },
ooRsNVal: tx.rsn || '', ooSetRsN: (e) => { this.ooTxt.rsn = e.target.value; }, ooRsWVal: tx.rsw || '', ooSetRsW: (e) => { this.ooTxt.rsw = e.target.value; },
ooRsDecide: () => {
if (cur !== 'd3') { block('The resampling decision follows step 6.'); return; }
if (!F.rs) { block('Select whether resampling is required.'); return; }
const yes = /^Yes/.test(F.rs); const w = (tx.rsw || '').trim();
if (!notMine([r.analyst], 'did the analysis and cannot take this decision.')) return;
if (yes) {
if (!canQa) { block('Resampling needs the QA approval first. ' + actor.name + ' is not a QA approver.'); return; }
if (w.length < 30) { block('Justify the resampling in at least thirty characters: why the original sample is not representative.'); return; }
if (!F.rsa) { block('Select the analyst for the resample.'); return; }
if (F.rsa === r.analyst) { block('The resample is tested by a person other than ' + r.analyst + '.'); return; }
const n = int13(tx.rsn); if (!n) { block('Enter the number of resample tests, from 1 to 3, fixed before testing.'); return; }
const sg = signOk('QA approver', M_REV, true); if (!sg) return; sigDone();
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { rs: { req: 'Yes', why: w, n, analyst: F.rsa, by: actor.name, when: today, qaBy: actor.name, qaWhen: today, headBy: '', headWhen: '', done: false } }, 'Resampling approved by QA and signed: ' + n + ' test' + (n === 1 ? '' : 's') + ' by ' + F.rsa + '. ' + w + ' Comment: ' + sg.comment), ooF: {}, ooSig: { m: '' }, ooMsg: 'QA approved the resampling. The Quality Head approves it next; no resample is tested before that.', ooOk: true });
} else {
if (!(canRev || canQa)) { block(actor.name + ' cannot take this decision. It needs the Review permission.'); return; }
if (w.length < 20) { block('Write why no resampling is needed, at least twenty characters.'); return; }
const sg = signOk('Investigator', M_REV, true); if (!sg) return; sigDone();
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { rs: { req: 'No', why: w, n: 0, analyst: '', by: actor.name, when: today, qaBy: '', qaWhen: '', headBy: '', headWhen: '', done: true } }, 'Decision signed: proceed without resampling. ' + w + ' Comment: ' + sg.comment), ooF: {}, ooSig: { m: '' }, ooMsg: 'Proceeding without resampling. Complete the investigation and batch impact assessment, then submit for the final decision.', ooOk: true });
}
},
ooRsHeadShow: cur === 'd3h', ooRsHeadLine: cur === 'd3h' ? 'Approved by QA (' + r.rs.qaBy + ', ' + r.rs.qaWhen + '): ' + r.rs.n + ' resample test' + (r.rs.n === 1 ? '' : 's') + ' by ' + r.rs.analyst + '. ' + r.rs.why + ' The Quality Head is a second person: a QA approver or senior management, not ' + r.rs.qaBy + '.' : '',
ooRsHead: () => {
if (cur !== 'd3h') { block('No resampling is waiting for the Quality Head.'); return; }
if (!canHead) { block(actor.name + ' cannot approve as the Quality Head. It needs the QA approver role or senior management.'); return; }
if (actor.name === r.rs.qaBy) { block('The Quality Head approval is a second person. ' + actor.name + ' already approved for QA.'); return; }
if (!notMine([r.analyst, r.rs.analyst], 'tests this material and cannot approve the resampling.')) return;
const sg = signOk('Quality Head', M_REV, true); if (!sg) return; sigDone();
this.setState({ ooRec: setR(r.id, { rs: Object.assign({}, r.rs, { headBy: actor.name, headWhen: today }) }, 'Resampling approved by the Quality Head and signed. Comment: ' + sg.comment), ooSig: { m: '' }, ooMsg: 'Resampling approved. ' + r.rs.analyst + ' records the resample results.', ooOk: true });
},
ooRsResShow: cur === 'd3r' && actor.name === r.rs.analyst, ooRsWait: cur === 'd3r' && actor.name !== r.rs.analyst,
ooRsWaitLine: cur === 'd3r' ? 'Waiting for ' + r.rs.analyst + ' to record ' + rsLeft + ' more resample result' + (rsLeft === 1 ? '' : 's') + '.' : '',
ooRsResLine: cur === 'd3r' ? 'Resample of batch ' + r.batchNo + ': ' + rsLeft + ' of ' + r.rs.n + ' to record. The original result stays on record and is not replaced.' : '',
ooRsVVal: tx.rsv || '', ooSetRsV: (e) => { this.ooTxt.rsv = e.target.value; }, ooRsVnVal: tx.rsvn || '', ooSetRsVn: (e) => { this.ooTxt.rsvn = e.target.value; },
ooRsRes: () => {
if (cur !== 'd3r') { block('No approved resampling is open.'); return; }
if (actor.name !== r.rs.analyst) { block('Only ' + r.rs.analyst + ' can record the resample results.'); return; }
const v = num(tx.rsv); if (isNaN(v)) { block('Enter the result as a number.'); return; }
const sg = signOk('Analyst', M_PERF, false); if (!sg) return; sigDone();
const row = { id: 'R' + (r.results.length + 1), kind: 'Resample', value: v, who: actor.name, when: today, state: 'Valid', note: (tx.rsvn || '').trim() };
const done = rsRes.length + 1 >= r.rs.n; this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { results: r.results.concat([row]), rs: Object.assign({}, r.rs, { done }) }, 'Resample result ' + v + ' ' + r.unit + ' recorded and signed (' + (inSpec(r, v) ? 'within' : 'outside') + ' specification).'), ooSig: { m: '' }, ooMsg: 'Resample result ' + v + ' ' + r.unit + ' recorded.' + (done ? ' Submit for the final decision.' : ''), ooOk: inSpec(r, v) });
}
});
// ---- submit
Object.assign(o, {
ooSubmitShow: cur === 'sub',
ooSubmit: () => {
if (cur !== 'sub') { block('Complete step 6 and the resampling decision first.'); return; }
if (!(canRaise || canRev)) { block(actor.name + ' cannot submit. It needs the Raise permission.'); return; }
if (!r.inv) { block('Raise the full investigation in Investigations first.'); return; }
const sg = signOk('Submitter', M_PERF, false); if (!sg) return; sigDone();
this.setState({ ooRec: setR(r.id, { status: 'Final decision', from: 'Phase 3' }, 'Submitted for the final decision and signed.'), ooSig: { m: '' }, ooMsg: r.id + ' submitted for the QA final decision.', ooOk: true });
}
});
// ---- final decision
const OUT = ['Invalidated (OOS not confirmed)', 'Inconclusive', 'Confirmed OOS'];
const outAllowed = r.from === 'Phase 3' ? OUT : [OUT[0]];
const outSel = F.fo || (outAllowed.length === 1 ? outAllowed[0] : '');
const dispList = (L('ooDisp').length ? L('ooDisp') : ['Invalidated (OOS not confirmed), batch can proceed', 'Inconclusive, batch rejected', 'Inconclusive, batch released on QA risk assessment', 'Inconclusive, batch stays on hold', 'Confirmed OOS, batch rejected', 'Confirmed OOS, reprocess under change control', 'Confirmed OOS, material returned to supplier']).filter((d) => (outSel === OUT[0] ? /invalidated/i.test(d) : (outSel === OUT[1] ? /inconclusive/i.test(d) : (outSel === OUT[2] ? /confirmed/i.test(d) && !/invalidated|not confirmed|inconclusive/i.test(d) : false))));
const involved = [r.analyst, r.by, r.rv1 && r.rv1.by, r.rv2 && r.rv2.by, r.sra && r.sra.sup, r.p1 && r.p1.by, r.plan && r.plan.analyst, r.ev && r.ev.by, r.p2 && r.p2.by, r.rs && r.rs.analyst].concat(r.results.map((x) => x.who));
Object.assign(o, {
ooDecShow: cur === 'fin',
ooDecLine: cur === 'fin' ? 'From ' + r.from + '. Results on record: ' + r.results.map((x) => x.kind.toLowerCase() + ' ' + x.value).join(', ') + '. ' + (r.p1 ? 'Phase 1: ' + r.p1.cause + (r.p1.err ? ' (' + r.p1.err + ')' : '') + '. ' : '') + (r.ev ? 'Phase 2: ' + (r.ev.complies === 'Yes' ? 'complies (' + r.ev.err + ')' : 'does not comply') + '. ' : '') + (r.p2 ? 'Phase 3 root cause: ' + r.p2.rc + '. ' : '') + (r.rs ? 'Resampling: ' + r.rs.req + '. ' : '') + (r.from === 'Phase 3' ? '' : 'A laboratory error proven in ' + r.from + ' closes as invalidated with a CAPA.') : '',
ooOutOpts: opts(outAllowed, outSel, 'Final decision'), ooSetOut: (e) => { setF({ fo: e.target.value, disp: '' }); },
ooDispOpts: opts(dispList, F.disp || (dispList.length === 1 ? dispList[0] : ''), 'Disposition'), ooSetDisp: (e) => { setF({ disp: e.target.value }); },
ooRiskVal: tx.risk || '', ooSetRisk: (e) => { this.ooTxt.risk = e.target.value; },
ooFarVal: tx.far || '', ooSetFar: (e) => { this.ooTxt.far = e.target.value; },
ooDecide: () => {
if (cur !== 'fin') { block('The OOS is not waiting for the final decision.'); return; }
if (!canQa) { block(actor.name + ' cannot give the final decision. It needs the QA approver role.'); return; }
if (!notMine(involved, 'tested, reviewed or investigated this OOS and cannot give the final decision.')) return;
const out = outSel; if (!out) { block('Select the final decision.'); return; }
if (outAllowed.indexOf(out) < 0) { block('From ' + r.from + ' the OOS can only be invalidated, or returned to the investigation.'); return; }
const d = F.disp || (dispList.length === 1 ? dispList[0] : ''); if (!d || dispList.indexOf(d) < 0) { block('Select the disposition.'); return; }
const post = r.results.filter((x) => x.kind !== 'Original');
const risk = (tx.risk || '').trim();
if (out === OUT[0]) {
if (!r.capa) { block('Link the CAPA for the laboratory error first.'); return; }
if (r.from === 'Phase 1' && !(r.p1 && r.p1.cause === 'Assignable laboratory error')) { block('Phase 1 did not record an assignable laboratory error.'); return; }
if (r.from === 'Phase 2' && !(r.ev && r.ev.complies === 'Yes')) { block('Phase 2 did not show that the result complies.'); return; }
if (r.from === 'Phase 3') {
if (!(r.p2 && /laborator|method/i.test(r.p2.rc))) { block('Phase 3 did not find a laboratory or method root cause, so the OOS cannot be invalidated. Choose Inconclusive or Confirmed OOS.'); return; }
if (!post.length || !post.every((x) => inSpec(r, x.value))) { block('To invalidate, every result after the original must be within specification. Choose Inconclusive or Confirmed OOS.'); return; }
if (!inv || inv.status !== 'Approved') { block(r.inv + ' must be approved in Investigations first.'); return; }
}
} else {
if (!inv || inv.status !== 'Approved') { block((r.inv || 'The investigation') + ' must be approved in Investigations before the final decision.'); return; }
if (out === OUT[1]) { if (risk.length < 50) { block('An inconclusive OOS is escalated to QA for a risk-based disposition. Write the risk assessment, at least fifty characters.'); return; } if (/released/i.test(d) && !r.capa) { block('Link the CAPA before releasing on a risk assessment.'); return; } }
if (out === OUT[2]) {
if (r.p2 && r.p2.rc !== 'Not assignable' && !r.capa) { block('Link the CAPA for the root cause first.'); return; }
if (/reprocess/i.test(d)) { if (!r.cc) { block('Link the change control for the reprocessing first.'); return; } const cg = this.cxApproved(r.cc); if (cg) { block(cg); return; } }
if ((r.kind === 'Stability sample' || /stability/i.test(r.src || '')) && String(tx.far || '').trim().length < 6) { block('A confirmed OOS on a stability sample of a distributed batch needs the field alert reference, filed within three working days (21 CFR 314.81(b)(1)).'); return; }
if (/supplier/i.test(d) && (!r.vendor || !/material/i.test(r.kind))) { block('Link the vendor of the raw or packing material first.'); return; }
}
}
const sg = signOk('QA approver', M_DISP, true); if (!sg) return; sigDone();
const results = r.results.map((x, i) => (i === 0 ? Object.assign({}, x, { state: out === OUT[0] ? 'Invalidated' : (out === OUT[1] ? 'Inconclusive' : 'Confirmed'), note: (x.note ? x.note + ' ' : '') + (out === OUT[0] ? 'Invalidated by QA: proven laboratory error' + (r.capa ? ', ' + r.capa : '') + '.' : (out === OUT[1] ? 'Inconclusive: QA risk-based disposition.' : 'Confirmed OOS.')) }) : (out === OUT[2] && !inSpec(r, x.value) ? Object.assign({}, x, { state: 'Confirmed' }) : x)));
let bpNew = batches; let bpText = '';
if (r.hold) { const b0 = batches.find((x) => x.id === r.hold.bp); if (b0 && b0.status === 'On hold') { if (out === OUT[0] || /released/i.test(d)) { bpNew = batches.map((x) => (x.id === b0.id ? Object.assign({}, x, { status: r.hold.prev, hist: x.hist.concat([{ when: today, who: actor.name, text: 'Hold removed. ' + r.id + ': ' + d + '.' }]) }) : x)); bpText = ' Batch record ' + b0.id + ' is back to ' + r.hold.prev + '.'; } else if (/rejected/i.test(d)) { bpNew = batches.map((x) => (x.id === b0.id ? Object.assign({}, x, { status: 'Rejected', disp: 'Rejected', hist: x.hist.concat([{ when: today, who: actor.name, text: 'Rejected. ' + r.id + ': ' + d + '.' }]) }) : x)); bpText = ' Batch record ' + b0.id + ' is Rejected.'; } else bpText = ' Batch record ' + b0.id + ' stays on hold.'; } }
const p1 = r.from === 'Phase 1' && r.p1 ? Object.assign({}, r.p1, { qaBy: actor.name, qaWhen: today, qaAgree: true }) : r.p1;
this.ooTxt = {};
this.setState({ ooRec: setR(r.id, { status: 'Closed', disp: d, results, p1, fin: { outcome: out, risk, by: actor.name, when: today } }, 'Final decision signed: ' + out + '. ' + d + '.' + (risk ? ' Risk assessment: ' + risk : '') + ' Comment: ' + sg.comment), bpBatch: bpNew, ooF: {}, ooSig: { m: '' }, ooMsg: r.id + ' closed: ' + out + '. ' + d + '.' + bpText, ooOk: out === OUT[0] });
},
ooReturn: () => {
if (cur !== 'fin') { block('The OOS is not waiting for the final decision.'); return; }
if (!canQa) { block(actor.name + ' cannot return the OOS. It needs the QA approver role.'); return; }
const back = r.from === 'Phase 1' ? { status: 'Phase 1', p1: null, from: '' } : (r.from === 'Phase 2' ? { status: 'Phase 2', ev: null, from: '' } : { status: 'Phase 3', p2: null, rs: r.rs && r.rs.req === 'Yes' ? r.rs : null, from: '' });
const sg = signOk('QA approver', M_RET, true); if (!sg) return; sigDone();
this.setState({ ooRec: setR(r.id, back, 'Returned by QA to ' + back.status + '. Comment: ' + sg.comment), ooF: {}, ooSig: { m: '' }, ooMsg: r.id + ' returned to ' + back.status + '. Every result and signed step stays in the history.', ooOk: true });
}
});
// ---- dashboard
const grp = (title, arr, color) => { const mx = Math.max(1, ...arr.map((x) => x.value)); return { title, bars: arr.map((x) => ({ label: x.label, value: x.value, w: 'width:' + Math.round(100 * x.value / mx) + '%;background:' + color })) }; };
const cnt = (arr, key) => { const m = {}; arr.forEach((x) => { const k = key(x) || 'Not set'; m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map((k) => ({ label: k, value: m[k] })); };
const attn = [];
recs.forEach((x) => {
if (x.status === 'Phase 1' && x.due1 && pd(x.due1) < now) attn.push({ id: x.id, text: 'Phase 1 overdue since ' + x.due1, style: warn }); else if (x.status === 'Phase 1') attn.push({ id: x.id, text: 'Phase 1 due ' + x.due1, style: info });
if (x.status === 'Phase 2') attn.push({ id: x.id, text: 'Phase 2: ' + (!x.plan ? 'plan the second analyst review or confirmatory analysis' : (!x.plan.done ? 'waiting for ' + x.plan.analyst : 'scientific evaluation')), style: info });
if (x.status === 'Phase 3') attn.push({ id: x.id, text: 'Phase 3: ' + (!x.inv ? 'no investigation raised' : (!x.p2 ? 'full-scale investigation' : (!x.rs ? 'resampling decision' : (x.rs.req === 'Yes' && !x.rs.headBy ? 'waiting for the Quality Head' : (x.rs.req === 'Yes' && !x.rs.done ? 'waiting for the resample results' : 'submit for the final decision'))))), style: x.inv ? info : warn });
if (x.status === 'Final decision') attn.push({ id: x.id, text: 'Waiting for the QA final decision', style: warn });
if (opn(x) && x.due2 && pd(x.due2) < now) attn.push({ id: x.id, text: 'Closure overdue since ' + x.due2, style: warn });
});
Object.assign(o, {
ooDashTiles: [{ label: 'Open OOS', value: recs.filter(opn).length }, { label: 'Phase 1 overdue', value: recs.filter((x) => x.status === 'Phase 1' && x.due1 && pd(x.due1) < now).length }, { label: 'Invalidated', value: recs.filter((x) => x.fin && /^Invalidated/.test(x.fin.outcome)).length }, { label: 'Inconclusive', value: recs.filter((x) => x.fin && x.fin.outcome === 'Inconclusive').length }, { label: 'Confirmed OOS', value: recs.filter((x) => x.fin && x.fin.outcome === 'Confirmed OOS').length }, { label: 'Batches on hold', value: batches.filter((x) => x.status === 'On hold').length }],
ooDashGroups: [grp('OOS by stage', PH.map((n) => ({ label: n, value: recs.filter((x) => x.status === n).length })), '#0E6B5B'), grp('Final decisions', OUT.map((n) => ({ label: n.replace(' (OOS not confirmed)', ''), value: recs.filter((x) => x.fin && x.fin.outcome === n).length })), '#7C3AED'), grp('Closed in', ['Phase 1', 'Phase 2', 'Phase 3'].map((n) => ({ label: n, value: recs.filter((x) => x.status === 'Closed' && (x.from === n || (!x.from && n === 'Phase 3' && x.p2))).length })), '#B45309'), grp('OOS by test', cnt(recs, (x) => x.test), '#2F5D8C'), grp('OOS by source', cnt(recs, (x) => x.src), '#B45309'), grp('Phase 3 root cause', cnt(recs.filter((x) => x.p2).map((x) => ({ k: x.p2.rc })), (x) => x.k), '#7C3AED'), grp('Laboratory error types', cnt(recs.filter((x) => (x.p1 && x.p1.err) || (x.ev && x.ev.err)).map((x) => ({ k: (x.p1 && x.p1.err) || x.ev.err })), (x) => x.k), '#0E6B5B')],
ooAttn: attn, ooHasAttn: attn.length > 0
});
return o;
}
