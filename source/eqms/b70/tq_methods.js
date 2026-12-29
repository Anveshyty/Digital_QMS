// ---- b70: trend and comparison reports (PDF and Excel) for change control and the other quality modules
tzMods() { return [{ v: 'cc', l: 'Change control' }, { v: 'dvr', l: 'Deviations' }, { v: 'crr', l: 'CAPA' }, { v: 'inv', l: 'Investigations' }, { v: 'oos', l: 'Out of specification (OOS)' }, { v: 'oot', l: 'OOT and OOL' }, { v: 'lin', l: 'Laboratory investigations' }, { v: 'mc', l: 'Complaints' }, { v: 'rc', l: 'Recalls' }, { v: 'all', l: 'All quality modules (summary for management review)' }]; }
tzPresets() { return ['This month', 'Last month', 'This quarter', 'Last quarter', 'This year', 'Last year', 'Last 12 months', 'Custom range']; }
tzD(v) { if (!v) return null; const d = this.schD(v); if (!d || isNaN(d)) return null; d.setHours(0, 0, 0, 0); return d; }
tzLast(r) { const h = (r.hist || []).slice(-1)[0]; return h ? h.when : ''; }
tzAdd(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
tzRange(f) {
const now = new Date(); now.setHours(0, 0, 0, 0); const y = now.getFullYear(); const m = now.getMonth(); const D = (a, b, c) => new Date(a, b, c);
const p = f.per || 'This year'; let a; let b; let unit = '';
if (p === 'This month') { a = D(y, m, 1); b = D(y, m + 1, 0); unit = 'm1'; }
else if (p === 'Last month') { a = D(y, m - 1, 1); b = D(y, m, 0); unit = 'm1'; }
else if (p === 'This quarter') { const q = Math.floor(m / 3) * 3; a = D(y, q, 1); b = D(y, q + 3, 0); unit = 'm3'; }
else if (p === 'Last quarter') { const q = Math.floor(m / 3) * 3 - 3; a = D(y, q, 1); b = D(y, q + 3, 0); unit = 'm3'; }
else if (p === 'This year') { a = D(y, 0, 1); b = D(y, 11, 31); unit = 'm12'; }
else if (p === 'Last year') { a = D(y - 1, 0, 1); b = D(y - 1, 11, 31); unit = 'm12'; }
else if (p === 'Last 12 months') { a = D(y, m - 11, 1); b = D(y, m + 1, 0); unit = 'm12'; }
else { a = this.tzD(f.from); b = this.tzD(f.to); }
if (!a || !b) return { err: 'Select the start and the end of the period.' };
if (b < a) return { err: 'The end of the period is before its start.' };
if ((b - a) / 864e5 > 366 * 3) return { err: 'The period can be at most three years.' };
let pa; let pb;
if (unit) { const k = +unit.slice(1); pa = D(a.getFullYear(), a.getMonth() - k, 1); pb = D(a.getFullYear(), a.getMonth(), 0); }
else if (a.getDate() === 1 && this.tzAdd(b, 1).getDate() === 1) { const k = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1; pa = D(a.getFullYear(), a.getMonth() - k, 1); pb = D(a.getFullYear(), a.getMonth(), 0); }
else { const L = Math.round((b - a) / 864e5) + 1; pb = this.tzAdd(a, -1); pa = this.tzAdd(a, -L); }
const la = D(a.getFullYear() - 1, a.getMonth(), a.getDate()); const lb = D(b.getFullYear() - 1, b.getMonth(), b.getDate());
return { a, b, pa, pb, la, lb, label: p };
}
tzRecs(k) {
const s = this.state; const D = (v) => this.tzD(v); const yes = (v) => /^yes/i.test(String(v || ''));
const dead = (st) => /withdrawn|cancel|rejected/i.test(String(st || ''));
const base = (o) => Object.assign({ cancelled: null, closed: null, due: null, cls: '', qi: false, why: '', dims: {}, extra: [], eff: '' }, o);
if (k === 'cc') return (s.ncReqs || []).map((x) => { const r = this.cxN(x); const cls = r.asm ? r.asm.cls : ({ 'Normal-Minor': 'Minor', 'Normal-Major': 'Major', Critical: 'Critical' }[r.prio] || r.prio || '');
const pq = !!(r.asm && r.asm.areas && r.asm.areas['Product quality'] && r.asm.areas['Product quality'].imp === 'Yes'); const reg = yes(r.ra) || !!(r.asm && /^yes|prior|approval/i.test(String(r.asm.reg || '')));
const why = [/major|critical/i.test(cls) ? cls + ' change' : '', pq ? 'product quality impact' : '', reg ? 'regulatory impact' : ''].filter(Boolean);
const opn = r.acts.filter((a) => !a.done && !a.rej).length;
return base({ id: r.id, title: r.desc, status: r.status, opened: D(r.on), closed: r.status === 'Closed' ? D(r.closedOn) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: D(r.target), cls, qi: why.length > 0, why: why.join(', '),
dims: { 'Change type': r.ctype || '', 'Initial classification': r.prio || '', 'Risk classification': r.asm ? r.asm.cls : 'Not assessed yet', Category: r.cat || '', Department: r.orgName || '', Source: r.source || '', 'Regulatory impact': reg ? 'Yes' : 'No' },
eff: r.pir ? r.pir.res : '', evs: r.ev ? (r.ev.need ? r.ev.status : 'Not required') : '', emerg: /emergency/i.test(r.ctype || ''), temp: /temporary/i.test(r.ctype || ''), reg,
extra: [['Sub-category', r.subcat || ''], ['Initiated by', r.by], ['Change owner', r.owner], ['QA approver', r.qa || r.qaBy || ''], ['Source reference', r.srcref || ''], ['Action items', r.acts.length + (opn ? ' (' + opn + ' open)' : '')], ['Post-implementation review', r.pir ? r.pir.res : ''], ['Effectiveness verification after closure', r.ev ? (r.ev.need ? r.ev.status + (r.ev.due ? ', due ' + r.ev.due : '') : 'Not required') : '']] }); });
if (k === 'dvr') return (s.dvRecs || []).map((r) => { const f = r.f || {}; const op = D(r.on); const sev = f.severity || '';
return base({ id: r.id, title: f.details || '', status: r.status, opened: op, closed: r.status === 'Closed' ? D(this.tzLast(r)) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: op ? this.tzAdd(op, 30) : null, cls: sev, qi: !!sev && !/non-quality/i.test(sev), why: /non-quality/i.test(sev) ? '' : sev + ' deviation',
dims: { Classification: sev || 'Not classified', Department: f.orgName || f.initDept || '', 'Process type': f.procType || '', Area: f.area || '', Product: f.product || '', 'Repeat deviation': f.repeat || 'No' }, repeat: yes(f.repeat),
extra: [['Occurred on', f.occurred || ''], ['Batch', f.batchNo || ''], ['Raised by', r.by], ['QA approver', r.qaApprover || ''], ['How observed', f.howObs || '']] }); });
if (k === 'crr') return (s.crRecs || []).map((r) => { const f = r.f || {}; const dv = (s.dvRecs || []).find((d) => d.id === f.srcDev); const qiS = /complaint|recall|out of spec|oos|regulatory|inspection/i.test(f.srcType || '') || !!(dv && /major|critical/i.test((dv.f || {}).severity || ''));
return base({ id: r.id, title: f.problem || '', status: r.status, opened: D(r.on), closed: r.status === 'Closed' ? D(r.closeOn || this.tzLast(r)) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: D(f.revisedDue || f.dueDate), cls: f.srcType || '', qi: qiS, why: qiS ? 'source: ' + (f.srcType || '') + (dv ? ' ' + dv.id : '') : '',
dims: { 'Source type': f.srcType || 'Not stated', Owner: r.owner || '', 'Due date revised': +(f.revCount || 0) > 0 ? 'Yes' : 'No' }, eff: r.status === 'Closed' ? 'Effective' : '',
extra: [['Source reference', f.srcDev || f.srcRef || ''], ['Team leader', f.teamLeader || ''], ['Verifier', f.verifier || ''], ['Effectiveness criterion', f.effCrit || f.longTerm || ''], ['Effectiveness check due', f.effDue || '']] }); });
if (k === 'inv') return (s.invRecs || []).map((r) => { const f = r.f || {}; const op = D(r.on);
return base({ id: r.id, title: f.details || '', status: r.status, opened: op, closed: r.status === 'Approved' ? D(r.appOn || this.tzLast(r)) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: op ? this.tzAdd(op, 30) : null, cls: f.category || '', qi: /major|critical/i.test(f.category || ''), why: /major|critical/i.test(f.category || '') ? f.category + ' investigation' : '',
dims: { Classification: f.category || '', 'Source type': f.srcType || '', 'Investigation type': f.invType || '', Stage: f.stage || '' },
extra: [['Source reference', f.srcRef || ''], ['Product', f.product || ''], ['Batch', f.batchNo || ''], ['Reviewer', r.reviewer || ''], ['Approver', r.approver || '']] }); });
if (k === 'oos') return (s.ooRec || []).map((r) => { const fin = r.fin || {}; const cl = r.status === 'Closed'; const q = !cl || /confirmed|inconclusive/i.test(fin.outcome || '');
return base({ id: r.id, title: (r.test || '') + ' of ' + (r.product || '') + ' ' + (r.batchNo || ''), status: r.status, opened: D(r.reported || r.tested), closed: cl ? D(fin.when || this.tzLast(r)) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: D(r.due2 || r.due1), cls: cl ? (fin.outcome || '') : 'Open', qi: q, why: q ? (cl ? fin.outcome : 'open, not invalidated') : '',
dims: { 'Material type': r.kind || '', Source: r.src || '', Outcome: cl ? (fin.outcome || '') : 'Open', Test: r.test || '', 'Phase reached': r.from || r.status }, invalid: cl && /invalidated/i.test(fin.outcome || ''), confirmed: cl && /confirmed oos/i.test(fin.outcome || ''),
extra: [['Product', r.product || ''], ['Batch', r.batchNo || ''], ['Limits', (r.lo === undefined ? '' : r.lo) + ' to ' + (r.hi === undefined ? '' : r.hi) + ' ' + (r.unit || '')], ['Analyst', r.analyst || ''], ['Instrument', r.instr || ''], ['Disposition', r.disp || '']] }); });
if (k === 'oot') return (s.otRec || []).map((r) => base({ id: r.id, title: (r.par || '') + ' ' + (r.rules || []).join(', '), status: r.status, opened: D(r.raised), closed: r.status === 'Closed' ? D(this.tzLast(r)) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: D(r.due), cls: r.cls || '', qi: /action|ool/i.test(r.cls || ''), why: /action|ool/i.test(r.cls || '') ? r.cls + ' level' : '',
dims: { Level: r.cls || '', Parameter: r.par || '', Rule: (r.rules || []).join(', ') }, extra: [['Limits', r.lim || ''], ['Raised by', r.by || ''], ['Disposition', r.disp || '']] }));
if (k === 'lin') return (s.liRec || []).map((r) => { const a = r.asm || {}; return base({ id: r.id, title: r.desc || '', status: r.status, opened: D(r.reported || r.evDate), closed: r.status === 'Closed' ? D(this.tzLast(r)) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: D(r.due2 || r.due1), cls: a.cls || '', qi: /major|critical/i.test(a.cls || ''), why: /major|critical/i.test(a.cls || '') ? a.cls + ' event' : '',
dims: { 'Event type': r.type || '', Classification: a.cls || 'Not classified', 'Root cause': (r.inv || {}).rc || '', Instrument: r.instr || '' }, extra: [['Product', r.product || ''], ['Batch', r.batchNo || ''], ['Test', r.test || ''], ['Analyst', r.analyst || ''], ['Disposition', r.disp || '']] }); });
if (k === 'mc') return (s.mcRecs || []).map((r) => { const q = /major|critical/i.test(r.crit || '') || /adverse/i.test(r.cat || ''); return base({ id: r.id, title: r.desc || '', status: r.status, opened: D(r.received), closed: r.status === 'Closed' ? D(r.closedOn) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: D(r.due), cls: r.crit || '', qi: q, why: q ? (/adverse/i.test(r.cat || '') ? 'adverse event' : r.crit + ' complaint') : '',
dims: { Category: r.cat || '', Criticality: r.crit || 'Not classified', Source: r.src || '', Market: r.market || '', Defect: r.defect || '' }, adverse: /adverse/i.test(r.cat || ''), extra: [['Product', r.product || ''], ['Batch', r.batch || ''], ['Owner', r.owner || ''], ['Root cause', r.rc || ''], ['Recall decision', r.rcd || '']] }); });
if (k === 'rc') return (s.rcRecs || []).map((r) => base({ id: r.id, title: r.reason || '', status: r.status, opened: D(r.info), closed: r.status === 'Closed' ? D(r.closedOn) : null, cancelled: dead(r.status) ? D(this.tzLast(r)) : null, due: null, cls: r.cls || '', qi: true, why: (r.cls || '') + ' recall',
dims: { 'Recall class': r.cls || '', Depth: r.depth || '', Source: r.src || '' }, extra: [['Product', r.product || ''], ['Batches', (r.batches || []).join(', ')], ['Regulatory reference', (r.reg || {}).ref || ''], ['CAPA', r.capa || '']] }));
return [];
}
tzStats(recs, a, b0) {
const td = new Date(); td.setHours(0, 0, 0, 0); const b = b0 > td && a <= td ? td : b0;
const inn = (d) => !!d && d >= a && d <= b0;
const gone = (r, t) => (r.closed && r.closed <= t) || (r.cancelled && r.cancelled <= t);
const opened = recs.filter((r) => inn(r.opened)); const closed = recs.filter((r) => inn(r.closed)); const canc = recs.filter((r) => inn(r.cancelled));
const openStart = recs.filter((r) => r.opened && r.opened < a && !gone(r, this.tzAdd(a, -1)));
const openEnd = recs.filter((r) => r.opened && r.opened <= b && !gone(r, b));
const withDue = closed.filter((r) => r.due); const onTime = withDue.filter((r) => r.closed <= r.due).length;
const days = closed.map((r) => Math.round((r.closed - r.opened) / 864e5)).filter((x) => x >= 0);
return { opened, closed, canc, openStart, openEnd, qiOpened: opened.filter((r) => r.qi), qiOpenEnd: openEnd.filter((r) => r.qi),
overdue: openEnd.filter((r) => r.due && r.due < b), aged: openEnd.filter((r) => (b - r.opened) / 864e5 > 90),
onTimePct: withDue.length ? Math.round(onTime * 100 / withDue.length) : null, avgDays: days.length ? Math.round(days.reduce((x, y) => x + y, 0) / days.length) : null, active: recs.filter((r) => r.opened && r.opened <= b && !gone(r, this.tzAdd(a, -1))) };
}
tzMetrics(k, recs, R) {
const P = { cur: this.tzStats(recs, R.a, R.b), prev: this.tzStats(recs, R.pa, R.pb), ly: this.tzStats(recs, R.la, R.lb) };
const n = (f) => ({ cur: f(P.cur), prev: f(P.prev), ly: f(P.ly) });
const cnt = (sel) => n((st) => sel(st).length);
const clsN = (re) => cnt((st) => st.opened.filter((r) => re.test(r.cls)));
const g = { q10: 'ICH Q10 4.1, EU GMP 1.10', pqr: 'EU GMP 1.10, 21 CFR 211.180(e)', q9: 'ICH Q9(R1)' };
const M = [
['Raised in the period', cnt((st) => st.opened), g.pqr], ['Closed in the period', cnt((st) => st.closed), g.pqr], ['Cancelled, withdrawn or rejected in the period', cnt((st) => st.canc), g.pqr],
['Open at the start of the period', cnt((st) => st.openStart), g.q10], ['Open at the end of the period', cnt((st) => st.openEnd), g.q10],
['Quality impacting, raised in the period', cnt((st) => st.qiOpened), g.q9], ['Quality impacting, open at the end of the period', cnt((st) => st.qiOpenEnd), g.q9],
['Overdue at the end of the period', cnt((st) => st.overdue), g.q10], ['Open more than 90 days at the end of the period', cnt((st) => st.aged), g.q10],
['Closed on time (%)', n((st) => st.onTimePct), g.q10], ['Average days to close', n((st) => st.avgDays), g.q10]];
if (['cc', 'dvr', 'inv', 'lin', 'mc'].indexOf(k) >= 0) { M.push(['Critical, raised in the period', clsN(/critical/i), g.q9]); M.push(['Major, raised in the period', clsN(/major/i), g.q9]); M.push(['Minor, raised in the period', clsN(/^minor|normal-minor/i), g.q9]); }
if (k === 'cc') {
M.push(['Emergency changes raised', cnt((st) => st.opened.filter((r) => r.emerg)), 'ICH Q10 3.2.3']); M.push(['Temporary changes raised', cnt((st) => st.opened.filter((r) => r.temp)), 'ICH Q10 3.2.3']);
M.push(['Changes with regulatory impact raised', cnt((st) => st.opened.filter((r) => r.reg)), 'EU GMP 1.10 (v), ICH Q12']);
M.push(['Closed with post-implementation review effective', cnt((st) => st.closed.filter((r) => r.eff === 'Effective')), 'ICH Q10 3.2.3']);
M.push(['Effectiveness verification approved effective', cnt((st) => st.closed.filter((r) => /^Verified effective/.test(r.evs))), 'ICH Q10 3.2.3']);
}
if (k === 'dvr') M.push(['Repeat deviations raised', cnt((st) => st.opened.filter((r) => r.repeat)), 'EU GMP 1.10 (iv)']);
if (k === 'oos') { M.push(['Confirmed OOS, closed', cnt((st) => st.closed.filter((r) => r.confirmed)), '21 CFR 211.192']); M.push(['Invalidated OOS, closed', cnt((st) => st.closed.filter((r) => r.invalid)), 'FDA OOS guidance (2022)']); M.push(['Invalidated OOS rate (%)', n((st) => (st.closed.length ? Math.round(st.closed.filter((r) => r.invalid).length * 100 / st.closed.length) : null)), 'FDA OOS guidance (2022)']); }
if (k === 'oot') { M.push(['Alert level raised', clsN(/alert/i), 'EU GMP Annex 1 (9.)']); M.push(['Action level raised', clsN(/action/i), 'EU GMP Annex 1 (9.)']); M.push(['Out of limit raised', clsN(/ool/i), 'EU GMP Annex 1 (9.)']); }
if (k === 'mc') M.push(['Adverse events reported', cnt((st) => st.opened.filter((r) => r.adverse)), '21 CFR 211.198']);
if (k === 'rc') ['Class I', 'Class II', 'Class III'].forEach((c) => M.push([c + ' recalls', cnt((st) => st.opened.filter((r) => r.cls === c)), 'EU GMP Chapter 8']));
return { P, rows: M.map((m) => ({ label: m[0], cur: m[1].cur, prev: m[1].prev, ly: m[1].ly, guide: m[2] })) };
}
tzBuckets(recs, R, unit) {
const out = []; let s0 = new Date(R.a.getFullYear(), R.a.getMonth(), 1); const step = unit === 'Quarter' ? 3 : 1; if (step === 3) s0 = new Date(s0.getFullYear(), Math.floor(s0.getMonth() / 3) * 3, 1);
const mon = this.lbMon(); let guard = 0;
while (s0 <= R.b && guard++ < 60) { const e0 = new Date(s0.getFullYear(), s0.getMonth() + step, 0); const a = s0 < R.a ? R.a : s0; const b = e0 > R.b ? R.b : e0; const st = this.tzStats(recs, a, b);
out.push({ label: step === 3 ? 'Q' + (Math.floor(s0.getMonth() / 3) + 1) + ' ' + s0.getFullYear() : mon[s0.getMonth()] + ' ' + s0.getFullYear(), opened: st.opened.length, closed: st.closed.length, canc: st.canc.length, qi: st.qiOpened.length, openEnd: st.openEnd.length, overdue: st.overdue.length, onTime: st.onTimePct, avg: st.avgDays });
s0 = new Date(s0.getFullYear(), s0.getMonth() + step, 1); }
return out;
}
tzBasis(k) {
const B = [['ICH Q10, section 4.1 and 4.2', 'Management review of process performance, product quality and the pharmaceutical quality system, including CAPA, change management and complaints, with trends.'],
['EU GMP Part I, Chapter 1, section 1.10', 'Product quality review: review of deviations and non-conformances with their investigations, CAPA effectiveness, changes, complaints, recalls and OOS results, compared with previous reviews to identify trends.'],
['21 CFR 211.180(e)', 'Annual evaluation of the quality standards of each product, including complaints, recalls, returned or salvaged products and investigations.'],
['ICH Q9(R1)', 'Classification by risk (minor, major, critical) and the definition of quality impacting events used in this report.'],
['WHO GMP (TRS 986, Annex 2), section 1.6', 'Regular product quality reviews, including a review of deviations, changes and complaints.'],
['Schedule M (revised 2023)', 'Product quality review and periodic review of the quality system, as required by CDSCO.']];
const X = { cc: [['ICH Q10, section 3.2.3', 'Change management: evaluation, approval, implementation and post-implementation review of changes.'], ['EU GMP Annex 15, section 11', 'Change control of validated processes, equipment and methods.']],
dvr: [['21 CFR 211.192 and 211.100(b)', 'Deviations are recorded, justified and investigated.'], ['EU GMP Chapter 1, 1.4 (xiv) and 8.15', 'Deviations investigated, root cause identified and CAPA taken.']],
crr: [['ICH Q10, section 3.2.2', 'CAPA system: investigation, actions and verification of their effectiveness.']],
inv: [['21 CFR 211.192', 'Thorough investigation of unexplained discrepancies.']],
oos: [['21 CFR 211.192 and FDA guidance on OOS results (2022)', 'Investigation of OOS results; invalidation only with an assignable cause; invalidation rate monitored.']],
oot: [['EU GMP Annex 1 (2022), section 9', 'Alert and action levels, trending of environmental and water monitoring results.']],
lin: [['21 CFR 211.194 and 211.192', 'Laboratory records and investigation of laboratory events.']],
mc: [['21 CFR 211.198 and EU GMP Chapter 8', 'Complaint handling, trending and review of complaints.']],
rc: [['EU GMP Chapter 8 and 21 CFR Part 7', 'Recalls, their classification, effectiveness checks and reconciliation.']] };
const D = [['Raised in the period', 'Records whose raise or report date falls in the period.'], ['Closed in the period', 'Records closed (approved as final) in the period. Cancelled, withdrawn and rejected records are counted separately.'], ['Open at the start or end', 'Raised on or before that day and neither closed nor cancelled by then.'], ['Quality impacting', 'Change control: major or critical, product quality impact or regulatory impact. Deviations: every class except non-quality impacting. Investigations and laboratory events: major or critical. OOS: open, confirmed or inconclusive. OOT and OOL: action level or out of limit. Complaints: major or critical, or adverse events. CAPA: from complaints, recalls, OOS, inspections or major and critical deviations. Recalls: all.'], ['Overdue', 'Open at the end of the period with the target or due date before it. Deviations and investigations: 30 days from raising.'], ['Closed on time', 'Closed on or before the target or due date, as a share of the records closed in the period that have one.'], ['Comparison periods', 'Previous period: the calendar period before (month, quarter, year or 12 months); for a custom range of whole months, the same number of months before it; otherwise a period of the same number of days before it. Same period last year: the same dates one year earlier.']];
return { refs: (X[k] || []).concat(B), defs: D };
}
tzBuild(f) {
const R = this.tzRange(f); if (R.err) return { err: R.err };
const k = f.mod || 'cc'; const mods = this.tzMods(); const name = (mods.find((m) => m.v === k) || {}).l || k; const unit = f.unit || 'Month'; const fmt = (d) => this.lbFmt(d);
const out = { k, name, R, unit, period: fmt(R.a) + ' to ' + fmt(R.b), prevText: fmt(R.pa) + ' to ' + fmt(R.pb), lyText: fmt(R.la) + ' to ' + fmt(R.lb), basis: this.tzBasis(k === 'all' ? '' : k) };
const yn = (b) => (b ? 'Yes' : 'No');
if (k === 'all') {
const per = mods.filter((m) => m.v !== 'all').map((m) => { const recs = this.tzRecs(m.v); const mt = this.tzMetrics(m.v, recs, R); return { m, recs, mt }; });
const keys = ['Raised in the period', 'Closed in the period', 'Cancelled, withdrawn or rejected in the period', 'Open at the end of the period', 'Quality impacting, raised in the period', 'Overdue at the end of the period', 'Closed on time (%)'];
out.modRows = per.map((p) => [p.m.l].concat(keys.map((kk) => { const r = p.mt.rows.find((x) => x.label === kk); return r; })));
out.metrics = keys.filter((kk) => !/%/.test(kk)).map((kk) => { const sum = (w) => per.reduce((a, p) => a + (p.mt.rows.find((x) => x.label === kk)[w] || 0), 0); return { label: kk + ' (all modules)', cur: sum('cur'), prev: sum('prev'), ly: sum('ly'), guide: 'ICH Q10 4.1' }; });
const allRecs = []; per.forEach((p) => p.recs.forEach((r) => allRecs.push(Object.assign({ mod: p.m.l }, r))));
out.buckets = this.tzBuckets(allRecs, R, unit);
out.modBuckets = per.map((p) => ({ mod: p.m.l, b: this.tzBuckets(p.recs, R, unit) }));
out.breakdown = [{ dim: 'Module', rows: per.map((p) => { const r = (l) => p.mt.rows.find((x) => x.label === l); return [p.m.l, r('Raised in the period').cur, r('Raised in the period').prev, r('Raised in the period').ly, r('Closed in the period').cur, r('Open at the end of the period').cur]; }) }];
const cur = this.tzStats(allRecs, R.a, R.b); const inScope = allRecs.filter((r) => cur.active.indexOf(r) >= 0 || cur.canc.indexOf(r) >= 0);
out.detailCols = ['Module', 'Record', 'Title', 'Status today', 'Raised on', 'Due', 'Closed on', 'Cancelled on', 'Classification', 'Quality impacting', 'Raised in period', 'Closed in period', 'Open at end of period', 'Overdue at end', 'Days to close or age'];
out.detailRows = inScope.map((r) => [r.mod, r.id, r.title, r.status, r.opened ? fmt(r.opened) : '', r.due ? fmt(r.due) : '', r.closed ? fmt(r.closed) : '', r.cancelled ? fmt(r.cancelled) : '', r.cls, r.qi ? 'Yes: ' + r.why : 'No', yn(cur.opened.indexOf(r) >= 0), yn(cur.closed.indexOf(r) >= 0), yn(cur.openEnd.indexOf(r) >= 0), yn(cur.overdue.indexOf(r) >= 0), r.closed ? Math.round((r.closed - r.opened) / 864e5) : (r.opened ? Math.round((Math.min(R.b, new Date()) - r.opened) / 864e5) : '')]);
out.count = allRecs.length; return out;
}
const recs = this.tzRecs(k); const mt = this.tzMetrics(k, recs, R); out.metrics = mt.rows; out.buckets = this.tzBuckets(recs, R, unit); out.count = recs.length;
const dimNames = recs.length ? Object.keys(recs[0].dims) : [];
out.breakdown = dimNames.map((dn) => { const vals = recs.map((r) => r.dims[dn] || 'Not stated').filter((v, i, a) => a.indexOf(v) === i).sort(); const c = (st, v) => st.opened.filter((r) => (r.dims[dn] || 'Not stated') === v).length;
return { dim: dn, rows: vals.map((v) => [v, c(mt.P.cur, v), c(mt.P.prev, v), c(mt.P.ly, v), mt.P.cur.closed.filter((r) => (r.dims[dn] || 'Not stated') === v).length, mt.P.cur.openEnd.filter((r) => (r.dims[dn] || 'Not stated') === v).length]) }; });
const cur = mt.P.cur; const inScope = recs.filter((r) => cur.active.indexOf(r) >= 0 || cur.canc.indexOf(r) >= 0);
const exN = recs.length ? recs[0].extra.map((e) => e[0]) : [];
out.detailCols = ['Record', 'Title', 'Status today', 'Raised on', 'Due', 'Closed on', 'Cancelled on', 'Classification', 'Quality impacting', 'Raised in period', 'Closed in period', 'Open at end of period', 'Overdue at end', 'Closed on time', 'Days to close or age'].concat(dimNames.filter((d) => d !== 'Classification')).concat(exN);
out.detailRows = inScope.map((r) => [r.id, r.title, r.status, r.opened ? fmt(r.opened) : '', r.due ? fmt(r.due) : '', r.closed ? fmt(r.closed) : '', r.cancelled ? fmt(r.cancelled) : '', r.cls, r.qi ? 'Yes: ' + r.why : 'No', yn(cur.opened.indexOf(r) >= 0), yn(cur.closed.indexOf(r) >= 0), yn(cur.openEnd.indexOf(r) >= 0), yn(cur.overdue.indexOf(r) >= 0), r.closed && r.due ? yn(r.closed <= r.due) : '', r.closed ? Math.round((r.closed - r.opened) / 864e5) : (r.opened ? Math.round((Math.min(R.b, new Date()) - r.opened) / 864e5) : '')].concat(dimNames.filter((d) => d !== 'Classification').map((d) => r.dims[d])).concat(r.extra.map((e) => e[1])));
return out;
}
tzChg(c, p) { if (c === null || c === undefined || p === null || p === undefined || c === '' || p === '') return ''; const d = c - p; return (d > 0 ? '+' : '') + d + (p ? ' (' + (d > 0 ? '+' : '') + Math.round(d * 100 / p) + '%)' : ''); }
tzFmtV(v) { return v === null || v === undefined ? 'n/a' : v; }
