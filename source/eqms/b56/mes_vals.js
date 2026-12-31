bpAdvance(bid) {
const bs = this.state.bpBatch || []; const b = bs.find((x) => x.id === bid); if (!b || b.status !== 'In progress') return;
const r = this.bpSkipAhead(b, b.steps); if (!r.notes.length) return;
const today = this.lbFmt(new Date());
this.setState({ bpBatch: bs.map((x) => (x.id === bid ? Object.assign({}, x, { steps: r.steps, hist: x.hist.concat(r.notes.map((t) => ({ when: today, who: 'eQMS (condition)', text: t }))) }) : x)) });
}
bpMes(X) {
const { out, b, cur, signOk, sigDone, block, setB, today, nowT, num, limOf, optsOf, opts, L, DEPT, canRaise, canRev, canQa, involved, recCalc, batches, mbrs, tab, chipSel, ok, warn, info, grey, actor, can } = X;
const s = this.state; const tx = this.bpTxt; const o = {};
const lots = s.bpLots || []; const eqSt = s.bpEqSt || []; const pos = s.bpPo || [];
const pd = (t) => this.lbParse(String(t || '').split(' ').slice(0, 3).join(' '));
const now0 = new Date(); now0.setHours(0, 0, 0, 0);
const venOf = (id) => { const v = (s.supVen || []).find((x) => x.id === id); return v ? (v.code || v.id) + ' ' + v.name : id; };
const matOf = (id) => (s.supMat || []).find((x) => x.id === id) || null;
const userPerm = (u, p) => !!u && u.active !== false && (u.roles || []).some((r) => { const ro = (s.rmRoles || []).find((x) => x.id === r); return !!(ro && ro.perms && ro.perms[p]); });
const raiseDev = (text, bRec) => { const n = s.dvNext; const id = 'DEV-2026-' + ('000' + n).slice(-4); const dept = (X.c.masters.dept || []).some((x) => x.active && x.v === actor.dept) ? actor.dept : ''; const f = Object.assign(this.dvBlank(), { orgName: dept, initDept: dept, details: text, batchNo: bRec.batchNo, product: bRec.product, procType: 'Production process', howObs: 'During execution of the batch', docKind: bRec.kind === 'eBPR' ? 'Batch packaging record' : 'Batch manufacturing record', docNo: bRec.id }); const rec = { id, by: actor.name, on: this.dvIso(0), status: 'Draft', initApprover: '', qaApprover: '', files: [], remDone: null, corDone: null, bp: bRec.id, hist: [{ when: this.dvIso(0), who: actor.name, text: 'Raised automatically from ' + bRec.id + ': ' + text }] }; rec.f = f; return { id, rec }; };
const tabs = [['batches', 'Batch records'], ['po', 'Process orders (ERP)'], ['lots', 'Material lots'], ['eqst', 'Equipment status'], ['mbr', 'Master records'], ['dash', 'Dashboard']];
Object.assign(o, { bpTabs: tabs.map((x) => ({ label: x[1], style: tab === x[0] ? chipSel : '', go: () => { this.setState({ bpTab: x[0], bpMsg: '' }); } })), bpIsPo: tab === 'po', bpIsLots: tab === 'lots', bpIsEqst: tab === 'eqst' });
// ---------- execution of the current step
const regLots = cur && cur.t === 'material' && cur.mat ? lots.filter((l) => l.mat === cur.mat) : [];
const lotReg = regLots.length > 0;
const usable = (l) => l.status === 'Released' && pd(l.exp) >= now0 && l.left > 0;
const fefo = regLots.filter(usable).sort((a, z) => pd(a.exp) - pd(z.exp) || String(a.id).localeCompare(z.id));
const selLot = lotReg ? regLots.find((l) => l.id === tx.lsel) || null : null;
const target = (x, lot) => (x.adj && lot && lot.potency !== '' && +lot.potency > 0 ? Math.round(x.theo * 100 / +lot.potency * 1000) / 1000 : x.theo);
const balR = this.bpBalR && b && this.bpBalR.bid === b.id && cur && this.bpBalR.no === cur.no ? this.bpBalR : { tare: null, gross: null };
const prevDone = (x) => { const i = b.steps.findIndex((y) => y.no === x.no); for (let k = i - 1; k >= 0; k--) { const d = b.steps[k].done; if (d && !d.na) return d; } return null; };
const tsOf = (d) => (d ? (d.ts || pd(d.when).getTime() + (/(\d\d):(\d\d)$/.test(d.when) ? (+RegExp.$1 * 60 + +RegExp.$2) * 60000 : 0)) : 0);
const twOf = (x) => { if (!x || !x.tw) return null; const ref = b.steps.find((y) => y.key === x.tw.ref); if (!ref || !ref.done || ref.done.na) return { wait: true, txt: 'The time window starts when step ' + (ref ? ref.no : x.tw.ref) + ' is recorded.' }; const t0 = tsOf(ref.done); const opn = x.tw.min !== '' ? t0 + x.tw.min * 60000 : t0; const cls = x.tw.max !== '' ? t0 + x.tw.max * 60000 : null; const n = Date.now(); return { t0, opn, cls, early: n < opn, late: cls !== null && n > cls, txt: n < opn ? 'Not before ' + this.bpTs(opn) + ': opens in ' + this.bpMmss(opn - n) + '.' : (cls !== null ? (n > cls ? 'The window closed at ' + this.bpTs(cls) + ', ' + this.bpMmss(n - cls) + ' ago. Recording now is flagged.' : 'Window open until ' + this.bpTs(cls) + ': ' + this.bpMmss(cls - n) + ' left.') : 'Window open.'), ref }; };
const tw = cur && b ? twOf(cur) : null;
const ipcR = cur && cur.t === 'ipc' ? (cur.ipcR || []) : [];
const ipcNext = cur && cur.t === 'ipc' ? (() => { const last = ipcR.length ? ipcR[ipcR.length - 1].ts : tsOf(prevDone(cur)) || Date.now(); return last + cur.ipc.every * 60000; })() : 0;
const eqOpts = (ids) => (ids || []).map((id) => { const eqx = (s.eqList || []).find((e0) => e0.id === id); const r = this.bpEqReady(id, b ? b.id : ''); return { v: id, l: id + (eqx ? ' · ' + eqx.name : '') + ' · ' + (r.ok ? 'ready' : 'blocked') }; });
const balList = (s.eqList || []).filter((e0) => /balance/i.test(e0.name) || /BAL/.test(e0.id));
const balGo = async (k) => {
if (!b || !cur || cur.t !== 'material') return;
if (!tx.bal) { block('Select the balance first.'); return; }
const be = balList.find((e0) => e0.id === tx.bal); if (be) { const es = this.eqState(be); if (!es.ok) { block(es.why); return; } }
if (k === 'gross' && !(balR.tare && balR.tare.bal === tx.bal)) { block('Read the tare on balance ' + tx.bal + ' first.'); return; }
let r; try { r = await this.bpBalRead(); } catch (er) { block(String(er && er.message || er)); return; }
const G = { mg: 1, g: 1, kg: 1 }; const ru = String(r.unit || '').toLowerCase(); const cu = String(cur.unit || '').toLowerCase();
if (ru !== cu && !(G[ru] && G[cu])) { block('The balance reads in ' + r.unit + '; step ' + cur.no + ' is in ' + cur.unit + '. Set the balance unit.'); return; }
const v = this.bpConv(r.v, ru, cu);
const prev = this.bpBalR && this.bpBalR.bid === b.id && this.bpBalR.no === cur.no ? this.bpBalR : { bid: b.id, no: cur.no, tare: null, gross: null };
this.bpBalR = Object.assign({}, prev, { [k]: { v, bal: tx.bal, at: nowT().split(' ').pop(), raw: r.v + ' ' + r.unit } });
this.setState({ bpMsg: (k === 'tare' ? 'Tare' : 'Gross') + ' read from balance ' + tx.bal + ': ' + v + ' ' + cur.unit + (ru !== cu ? ' (' + r.v + ' ' + r.unit + ')' : '') + '.', bpOk: true });
};
const pouMats = b ? b.steps.filter((y) => y.t === 'material' && y.done && !y.done.na) : [];
const scans = (this.bpScans && b && cur && this.bpScans[b.id + ':' + cur.no]) || [];
if ((tw && (tw.early || tw.cls)) || (cur && cur.t === 'ipc')) { if (!this._bpTk) this._bpTk = setTimeout(() => { this._bpTk = null; if (this.state.view === 'bpr') this.setState({ bpTick: Date.now() }); }, 15000); }
Object.assign(o, {
bpExecIsMat: !!cur && cur.t === 'material' && !lotReg,
bpExecLotReg: lotReg, bpLotSelOpts: [{ value: '', label: 'Select the lot (released, in date, first expiry first)', selected: !tx.lsel }].concat(fefo.map((l, i) => ({ value: l.id, label: l.id + ' · expiry ' + l.exp + ' · ' + l.left + ' ' + l.uom + ' left' + (l.potency !== '' ? ' · potency ' + l.potency + '%' : '') + (i === 0 ? ' · FEFO' : ''), selected: tx.lsel === l.id }))), bpSetLotSel: (e) => { this.bpTxt.lsel = e.target.value; this.setState({ bpTick: Date.now() }); },
bpFefoLine: lotReg ? (fefo.length ? 'First expiry, first out: use ' + fefo[0].id + ' (expiry ' + fefo[0].exp + ') first. ' : 'No released lot in date with stock. ') + (regLots.length - fefo.length ? (regLots.length - fefo.length) + ' lot' + (regLots.length - fefo.length === 1 ? ' is' : 's are') + ' not offered: ' + regLots.filter((l) => !usable(l)).map((l) => l.id + ' ' + (l.status !== 'Released' ? l.status.toLowerCase() : (pd(l.exp) < now0 ? 'expired ' + l.exp : 'no stock'))).join(', ') + '.' : '') : '',
bpFefoNeed: lotReg && !!selLot && fefo.length > 0 && selLot.id !== fefo[0].id, bpFefoVal: tx.fefo || '', bpSetFefo: (e) => { this.bpTxt.fefo = e.target.value; },
bpTargetShow: !!cur && cur.t === 'material', bpTargetLine: cur && cur.t === 'material' ? (cur.adj ? (selLot && selLot.potency !== '' ? 'Target ' + target(cur, selLot) + ' ' + cur.unit + ' = theoretical ' + cur.theo + ' x 100 / potency ' + selLot.potency + ' percent of lot ' + selLot.id + ' (QC ' + selLot.ar + '), tolerance ' + cur.tol + ' percent.' : 'Target adjusted for the potency of the lot: select the lot.') : 'Target ' + cur.theo + ' ' + cur.unit + ', tolerance ' + cur.tol + ' percent.') : '',
bpExecBal: !!cur && cur.t === 'material' && !!cur.bal,
bpBalOpts: opts(balList.map((e0) => { const es = this.eqState(e0); return { v: e0.id, l: e0.id + ' · ' + e0.name + ' · ' + es.state }; }), tx.bal || '', 'Select the balance'), bpSetBal: (e) => { this.bpTxt.bal = e.target.value; },
bpBalLine: cur && cur.bal ? ['Tare ' + (balR.tare ? balR.tare.v + ' ' + cur.unit + ' (' + balR.tare.bal + ', ' + balR.tare.at + ')' : 'not read'), 'gross ' + (balR.gross ? balR.gross.v + ' ' + cur.unit + ' (' + balR.gross.bal + ', ' + balR.gross.at + ')' : 'not read'), balR.tare && balR.gross ? 'net ' + (Math.round((balR.gross.v - balR.tare.v) * 100000) / 100000) + ' ' + cur.unit : ''].filter((z) => z).join(' · ') : '',
bpBalTare: async () => { await balGo('tare'); }, bpBalGross: async () => { await balGo('gross'); },
bpMtVal: tx.mt || '', bpSetMt: (e) => { this.bpTxt.mt = e.target.value; }, bpMgVal: tx.mg || '', bpSetMg: (e) => { this.bpTxt.mg = e.target.value; }, bpMrVal: tx.mr || '', bpSetMr: (e) => { this.bpTxt.mr = e.target.value; },
bpExecIsVal: !!cur && (cur.t === 'value' || cur.t === 'text' || cur.t === 'ipc' || (cur.t === 'material' && !cur.bal)),
bpExecValLabel: cur ? (cur.t === 'material' ? 'Quantity weighed (' + cur.unit + ')' : (cur.t === 'value' ? 'Value (' + cur.unit + ')' : (cur.t === 'ipc' ? 'Reading ' + (ipcR.length + 1) + ' of ' + cur.ipc.count + ' (' + cur.unit + ')' : 'Observation'))) : '',
bpExecIsAck: !!cur && cur.t === 'ack', bpAckLine: cur && cur.t === 'ack' ? 'Read the instruction. Signing records that you have read and understood it, with the time; the acknowledgment cannot be changed afterwards.' : '',
bpExecIsIpc: !!cur && cur.t === 'ipc', bpIpcLine: cur && cur.t === 'ipc' ? (ipcR.length ? 'Readings: ' + ipcR.map((r) => r.v + ' at ' + r.when.split(' ').pop() + (r.flag ? ' (flagged)' : '')).join(', ') + '. ' : 'No reading yet. ') + (Date.now() > ipcNext ? 'Check overdue by ' + this.bpMmss(Date.now() - ipcNext) + ': it will be flagged as missed.' : 'Next check due in ' + this.bpMmss(ipcNext - Date.now()) + ' (every ' + cur.ipc.every + ' min).') : '', bpIpcStyle: cur && cur.t === 'ipc' && Date.now() > ipcNext ? warn : info,
bpExecIsClean: !!cur && cur.t === 'clean', bpCTypeOpts: opts(['Full cleaning', 'Batch-to-batch cleaning'], tx.ctype || '', 'Type of cleaning'), bpSetCType: (e) => { this.bpTxt.ctype = e.target.value; },
bpExecIsSel: !!cur && (cur.t === 'select' || cur.t === 'equip' || cur.t === 'mdref' || cur.t === 'clean'), bpExecSelLabel: cur ? (cur.t === 'equip' || cur.t === 'clean' ? 'Equipment ID' : 'Select') : '',
bpExecSelOpts: cur && (cur.t === 'equip' || cur.t === 'clean') ? [{ value: '', label: 'Select the equipment', selected: !tx.ssel }].concat((cur.t === 'clean' ? (cur.opts || []).map((id) => { const st = eqSt.find((x) => x.id === id); return { v: id, l: id + (st && st.last ? ' · last cleaned ' + this.bpTs(st.last) : '') }; }) : eqOpts(cur.opts)).map((x) => ({ value: x.v, label: x.l, selected: tx.ssel === x.v }))) : out.bpExecSelOpts,
bpEqLine: cur && cur.t === 'equip' && tx.ssel ? (() => { const r = this.bpEqReady(tx.ssel, b.id); return r.ok ? r.line : r.why; })() : '', bpEqLineShow: !!(cur && cur.t === 'equip' && tx.ssel),
bpExecIsPou: !!cur && cur.t === 'pou', bpScanVal: '', bpSetScan: (e) => { const v = String(e.target.value || '').trim(); e.target.value = ''; if (v) this.bpScan(v, b, cur); },
bpPouRows: cur && cur.t === 'pou' ? pouMats.map((y) => { const sc = scans.find((z) => z.no === y.no); const age = (Date.now() - tsOf(y.done)) / 3600000; return { text: 'Step ' + y.no + ' ' + y.title + ': lot ' + y.done.lot + ', ' + y.done.v + ' ' + y.unit + ', dispensed ' + y.done.when + ' (' + age.toFixed(1) + ' h ago)', state: sc ? 'Verified ' + sc.when.split(' ').pop() : 'Scan the label', style: sc ? ok : grey }; }) : [],
bpPouLine: cur && cur.t === 'pou' ? scans.length + ' of ' + pouMats.length + ' dispensed containers verified. Dispensing hold time ' + cur.hold + ' hours. Scan each container label with the barcode scanner.' : '',
bpTwShow: !!tw, bpTwLine: tw ? tw.txt : '', bpTwStyle: tw && (tw.late || tw.early) ? warn : info,
bpLabelShow: false,
bpSetSel: (e) => { this.bpTxt.ssel = e.target.value; if (cur && (cur.t === 'equip' || cur.t === 'clean')) this.setState({ bpTick: Date.now() }); }
});
// labels of dispensed materials, to print and stick on the container
const lastMat = b ? b.steps.filter((y) => y.t === 'material' && y.done && y.done.code && !y.done.na).slice(-6) : [];
Object.assign(o, { bpLabels: lastMat.map((y) => ({ text: 'Step ' + y.no + ' ' + y.title + ' · lot ' + y.done.lot + ' · net ' + y.done.v + ' ' + y.unit, code: y.done.code })), bpHasLabels: lastMat.length > 0 && !!b && b.status === 'In progress',
bpPrintLabels: () => { try { const w = window.open('', '_blank'); if (!w) { block('The label window was blocked by the browser.'); return; } w.document.write('<html><head><title>Dispensing labels ' + b.id + '</title></head><body style="font-family:monospace">' + lastMat.map((y) => '<div style="border:1px solid #000;padding:8px;margin:8px;display:inline-block"><b>' + b.product + '</b><br>Batch ' + b.batchNo + ' · ' + b.id + '<br>' + y.title + '<br>Lot ' + y.done.lot + ' · net ' + y.done.v + ' ' + y.unit + '<br>Dispensed ' + y.done.when + ' by ' + y.done.by + '<br>' + this.bpC128(y.done.code) + '<br><span style="font-size:11px">' + y.done.code + '</span></div>').join('') + '</body></html>'); w.document.close(); w.print(); } catch (er) { block('The labels could not be printed.'); } } });
// ---------- record the current step
o.bpDoStep = () => {
if (!canRaise) { block(actor.name + ' cannot record a step. It needs the Raise permission.'); return; }
{ const em = (s.mdEmp || []).find((x) => x.user === actor.name); if (!em || em.status !== 'Active') { block(actor.name + ' has no active record in the employee master and cannot record a batch step.'); return; } }
if (!b || b.status !== 'In progress' || !cur) { block('There is no step to record.'); return; }
if (cur.who && DEPT[cur.who] && cur.who !== 'WH' && actor.dept !== DEPT[cur.who]) { block('Step ' + cur.no + ' is done by ' + cur.who + ' (' + DEPT[cur.who] + '). ' + actor.name + ' is in ' + actor.dept + '.'); return; }
if (cur.cond) { const r = this.bpCond(b, cur.cond); if (r.err) { block('Step ' + cur.no + ': ' + r.err); return; } if (!r.ok) { this.bpAdvance(b.id); return; } }
let twFlag = '';
if (tw) { if (tw.wait) { block(tw.txt); return; } if (tw.early) { block('Step ' + cur.no + ' is timed from step ' + tw.ref.no + ': ' + tw.txt); return; } if (tw.late) twFlag = 'Recorded ' + this.bpMmss(Date.now() - tw.cls) + ' after the time window closed (' + (cur.tw.min !== '' ? cur.tw.min : 0) + ' to ' + cur.tw.max + ' min after step ' + tw.ref.no + ')'; }
const nowMs = Date.now();
let v = ''; let flag = ''; let soft = ''; let lot = (tx.slot || '').trim(); let lotS = String(tx.sslot || '').trim(); const extra = {}; let eqUpd = null; let lotUpd = null; let ipcDone = true; let newIpc = null;
if (cur.t === 'check') v = 'Yes';
else if (cur.t === 'ack') { v = 'Read and understood'; extra.ack = true; }
else if (cur.t === 'select' || cur.t === 'mdref') {
if (cur.t === 'mdref' && tx.ssel && optsOf(cur).indexOf(String(tx.ssel).trim()) < 0) { block(String(tx.ssel).trim() + ' is no longer an active record of the master data type.'); return; }
v = String(tx.ssel || '').trim(); if (!v) { block('Select the value from the list.'); return; }
if (cur.t === 'select' && cur.lot && !lotS) { block('Enter the lot and serial number.'); return; }
if (cur.good && cur.good.indexOf(v) < 0) { if (cur.rem && cur.rem.indexOf(v) >= 0) soft = cur.title + ': ' + v; else flag = cur.title + ': ' + v + ' (acceptable: ' + cur.good.join(' or ') + ')'; }
}
else if (cur.t === 'equip') {
v = String(tx.ssel || '').trim(); if (!v) { block('Select the equipment ID.'); return; }
const r = this.bpEqReady(v, b.id); if (!r.ok) { block(r.why + ' Execution is blocked.'); return; }
const st = eqSt.find((x) => x.id === v); if (st && (st.used || []).indexOf(b.id) < 0) eqUpd = Object.assign({}, st, { used: (st.used || []).concat([b.id]), hist: st.hist.concat([{ when: nowT(), who: actor.name, text: 'Used for ' + b.id + ', batch ' + b.batchNo + '. Campaign ' + ((st.used || []).length + 1) + ' of ' + st.camp + '.' }]) });
extra.eqLine = r.line;
}
else if (cur.t === 'clean') {
v = String(tx.ssel || '').trim(); if (!v) { block('Select the equipment that was cleaned.'); return; }
if (!tx.ctype) { block('Select the type of cleaning.'); return; }
const st = eqSt.find((x) => x.id === v) || { id: v, hold: 72, camp: 3, last: 0, type: '', by: '', used: [], hist: [] };
eqUpd = Object.assign({}, st, { last: nowMs, type: tx.ctype, by: actor.name, used: tx.ctype === 'Full cleaning' ? [] : (st.used || []), hist: st.hist.concat([{ when: nowT(), who: actor.name, text: tx.ctype + ' recorded in ' + b.id + ' step ' + cur.no + '.' + (tx.ctype === 'Full cleaning' ? ' Campaign count reset.' : '') }]) });
v = v + ', ' + tx.ctype.toLowerCase();
}
else if (cur.t === 'calc') { const r = this.bpCalc(b, cur); if (r.err) { block(r.err); return; } v = String(r.v); if ((cur.min !== '' && r.v < +cur.min) || (cur.max !== '' && r.v > +cur.max)) flag = cur.title + ' ' + v + (cur.unit ? ' ' + cur.unit : '') + ' is outside ' + limOf(cur); }
else if (cur.t === 'text') { v = (tx.sv || '').trim(); if (!v) { block('Enter the observation, or write None.'); return; } }
else if (cur.t === 'pou') {
const miss = pouMats.filter((y) => !scans.some((z) => z.no === y.no)); if (!pouMats.length) { block('No material has been dispensed in this batch record.'); return; }
if (miss.length) { block('Scan the label of every dispensed container first. Not verified: step ' + miss.map((y) => y.no).join(', ') + '.'); return; }
v = scans.length + ' containers verified'; extra.scans = scans;
}
else if (cur.t === 'ipc') {
const n = num(tx.sv); if (isNaN(n)) { block('Enter the reading as a number.'); return; }
let rf = ''; if ((cur.min !== '' && n < +cur.min) || (cur.max !== '' && n > +cur.max)) rf = 'Reading ' + n + ' ' + cur.unit + ' is outside ' + limOf(cur);
if (nowMs > ipcNext + cur.ipc.every * 60000 * 0.1) rf = (rf ? rf + '; ' : '') + 'check missed: ' + Math.round((nowMs - (ipcNext - cur.ipc.every * 60000)) / 60000) + ' min since the last check, every ' + cur.ipc.every + ' min';
const remark0 = (tx.sremark || '').trim(); if (rf && !remark0) { block(rf + '. Enter a remark that explains it.'); return; }
newIpc = ipcR.concat([{ v: String(n), when: nowT(), ts: nowMs, by: actor.name, flag: rf, remark: rf ? remark0 : '' }]);
ipcDone = newIpc.length >= cur.ipc.count; v = newIpc.map((r) => r.v).join(', ');
if (rf) flag = 'In-process check: ' + rf;
}
else {
// value or material
if (cur.t === 'material') {
let lot0 = null;
if (lotReg) {
lot0 = selLot; if (!lot0) { block('Select the lot. Only QA-released lots in date are offered, first expiry first.'); return; }
if (!usable(lot0)) { block(lot0.id + ' is ' + lot0.status.toLowerCase() + (pd(lot0.exp) < now0 ? ', expired ' + lot0.exp : '') + '. It cannot be dispensed.'); return; }
if (fefo.length && lot0.id !== fefo[0].id) { const w = String(tx.fefo || '').trim(); if (w.length < 15) { block('First expiry, first out: ' + fefo[0].id + ' (expiry ' + fefo[0].exp + ') must be used before ' + lot0.id + '. Give the reason to use ' + lot0.id + ', at least fifteen characters; it is flagged for QA review.'); return; } extra.fefo = { first: fefo[0].id, firstExp: fefo[0].exp, why: w }; }
const vg = this.supUse(lot0.ven, cur.mat); if (vg) { block(vg); return; }
lot = lot0.id; extra.ven = lot0.ven; extra.potency = lot0.potency; extra.ar = lot0.ar;
} else {
if (!lot) { block('Enter the lot number of the material.'); return; }
{ const vg = this.supUse(s.bpVen || '', cur.mat || ''); if (vg) { block(vg); return; } } extra.ven = s.bpVen || '';
}
if (cur.mat) { const w0 = this.mdMatOk(matOf(cur.mat)); if (w0) { block(w0 + ' It cannot be dispensed.'); return; } }
let n;
if (cur.bal) {
if (!tx.bal) { block('Select the balance.'); return; }
const be = balList.find((e0) => e0.id === tx.bal); if (be) { const es = this.eqState(be); if (!es.ok) { block(es.why); return; } }
if (balR.tare && balR.gross && balR.tare.bal === tx.bal && balR.gross.bal === tx.bal) { n = Math.round((balR.gross.v - balR.tare.v) * 100000) / 100000; Object.assign(extra, { tare: balR.tare.v, gross: balR.gross.v, src: 'Balance', bal: tx.bal }); }
else {
const mt = num(tx.mt); const mg = num(tx.mg); const why = String(tx.mr || '').trim();
if (isNaN(mt) || isNaN(mg)) { block('Read the tare and the gross weight from the balance ' + tx.bal + '. If the balance cannot be reached, type both weights and give the reason.'); return; }
if (why.length < 15) { block('Typed weights are not from the balance. Give the reason, at least fifteen characters. A second person must check the step and QA sees it as an exception.'); return; }
n = Math.round((mg - mt) * 100000) / 100000; Object.assign(extra, { tare: mt, gross: mg, src: 'Manual', manWhy: why, bal: tx.bal });
}
if (!(n > 0)) { block('The net weight must be above zero: gross minus tare.'); return; }
} else { n = num(tx.sv); if (isNaN(n)) { block('Enter the quantity weighed as a number.'); return; } }
v = String(n); const tg = target(cur, lot0); extra.target = tg;
const dv = (n - tg) / tg * 100; if (Math.abs(dv) > cur.tol) flag = 'Quantity ' + v + ' ' + cur.unit + ' differs from the target ' + tg + ' by ' + dv.toFixed(1) + ' percent, tolerance ' + cur.tol + ' percent';
if (lot0) { if (this.bpConv(n, cur.unit, lot0.uom) > lot0.left + 1e-9) { block('Lot ' + lot0.id + ' has only ' + lot0.left + ' ' + lot0.uom + ' left.'); return; } lotUpd = Object.assign({}, lot0, { left: Math.round((lot0.left - this.bpConv(n, cur.unit, lot0.uom)) * 100000) / 100000, use: (lot0.use || []).concat([{ bid: b.id, step: cur.no, qty: n, unit: cur.unit, when: nowT(), by: actor.name }]), hist: lot0.hist.concat([{ when: today, who: actor.name, text: n + ' ' + cur.unit + ' dispensed to ' + b.id + ' step ' + cur.no + '.' }]) }); }
extra.code = ['DSP', b.batchNo, cur.no, cur.mat || 'NA', lot, v].join('|');
} else {
const n = num(tx.sv); if (isNaN(n)) { block('Enter the value as a number.'); return; }
v = String(tx.sv).trim();
if ((cur.min !== '' && n < +cur.min) || (cur.max !== '' && n > +cur.max)) flag = cur.title + ' ' + v + ' ' + cur.unit + ' is outside ' + (cur.min !== '' && cur.max !== '' ? cur.min + ' to ' + cur.max : limOf(cur));
}
}
if (twFlag) flag = flag ? flag + '; ' + twFlag : twFlag;
const remark = (tx.sremark || '').trim(); let dev = (tx.sdev || '').trim().toUpperCase(); let devNew = null;
if (soft && !remark) { block(soft + '. Enter a remark that explains it.'); return; }
if (flag && !remark) { block(flag + '. Enter a remark that explains it.'); return; }
if (flag && dev && !(s.dvRecs || []).some((d) => d.id === dev && d.status !== 'Rejected')) { block(dev + ' is not a deviation in Deviations. Leave it empty to raise one automatically.'); return; }
const evF = this.atRowsOf(b.id, 'Step ' + cur.no).filter((f) => f.status === 'Current').map((f) => f.id);
if (/\battach/i.test(String(cur.instr || '')) && !evF.length && ipcDone) { block('Step ' + cur.no + ' asks for the report to be attached. Attach the file, or capture or paste the screenshot, as evidence first.'); return; }
const sg = signOk('Performer', 'Performed and recorded', false); if (!sg) return; sigDone();
if (flag && !dev) { devNew = raiseDev(b.id + ' step ' + cur.no + ' ' + cur.title + ': ' + flag + '. Remark: ' + remark, b); dev = devNew.id; }
if (newIpc && flag) newIpc[newIpc.length - 1].dev = dev;
let steps;
if (cur.t === 'ipc' && !ipcDone) steps = b.steps.map((y) => (y.no === cur.no ? Object.assign({}, y, { ipcR: newIpc }) : y));
else { const dn = Object.assign({ files: evF, v, lot: cur.t === 'select' ? lotS : lot, by: actor.name, when: sg.when, ts: nowMs, flag, remark: flag || soft ? remark : '', dev: flag ? dev : '', ver: null, twFlag }, extra, newIpc ? { ipc: newIpc } : {}); steps = b.steps.map((y) => (y.no === cur.no ? Object.assign({}, y, { done: dn, ipcR: undefined }) : y)); }
const sk = this.bpSkipAhead(b, steps); steps = sk.steps;
this.bpTxt = {}; this.bpBalR = null; if (this.bpScans) delete this.bpScans[b.id + ':' + cur.no];
const histT = (cur.t === 'ipc' && !ipcDone ? 'Step ' + cur.no + ' reading ' + newIpc.length + ' of ' + cur.ipc.count + ' (' + newIpc[newIpc.length - 1].v + ' ' + cur.unit + ') recorded and signed.' : 'Step ' + cur.no + ' recorded and signed.' + (extra.src === 'Balance' ? ' Weights read from balance ' + extra.bal + ': tare ' + extra.tare + ', gross ' + extra.gross + '.' : '') + (extra.src === 'Manual' ? ' Weights typed in: ' + extra.manWhy : '') + (extra.fefo ? ' FEFO override: ' + extra.fefo.why : '')) + (flag ? ' Flagged: ' + flag + '. Deviation ' + dev + (devNew ? ' raised automatically' : '') + '.' : '');
const patch = { bpBatch: batches.map((x) => (x.id === b.id ? Object.assign({}, x, { steps, hist: x.hist.concat([{ when: today, who: actor.name, text: histT }], sk.notes.map((t) => ({ when: today, who: 'eQMS (condition)', text: t }))) }) : x)), bpSig: { m: '' }, bpOk: !flag,
bpMsg: (cur.t === 'ipc' && !ipcDone ? 'Reading ' + newIpc.length + ' of ' + cur.ipc.count + ' recorded. Next check in ' + cur.ipc.every + ' minutes.' : b.id + ' step ' + cur.no + ' recorded and signed by ' + actor.name + '.') + (extra.code ? ' Label ' + extra.code + '.' : '') + (flag ? ' Flagged: ' + flag + '. ' + (devNew ? 'Deviation ' + dev + ' raised automatically and the supervisors alerted.' : 'Linked to deviation ' + dev + '.') : '') + (cur.crit || extra.src === 'Manual' ? ' A second person must check this step.' : '') + (sk.notes.length ? ' ' + sk.notes.join(' ') : '') };
if (eqUpd) patch.bpEqSt = eqSt.some((x) => x.id === eqUpd.id) ? eqSt.map((x) => (x.id === eqUpd.id ? eqUpd : x)) : eqSt.concat([eqUpd]);
if (lotUpd) patch.bpLots = lots.map((x) => (x.id === lotUpd.id && x.mat === lotUpd.mat ? lotUpd : x));
if (devNew) { patch.dvRecs = (s.dvRecs || []).concat([devNew.rec]); patch.dvNext = s.dvNext + 1; }
this.setState(patch);
};
// ---------- second person in the same session
const needChk = b ? b.steps.filter((y) => y.done && !y.done.na && !y.done.ver && (y.crit || y.done.src === 'Manual')) : [];
Object.assign(o, {
bpVfShow: !!b && b.status === 'In progress' && needChk.length > 0,
bpVfOpts: [{ value: '', label: 'Step to check', selected: !tx.vfs }].concat(needChk.map((y) => ({ value: String(y.no), label: 'Step ' + y.no + ': ' + y.title + ' · ' + y.done.v + (y.unit ? ' ' + y.unit : '') + ' · by ' + y.done.by + (y.done.src === 'Manual' ? ' · typed weights' : ''), selected: tx.vfs === String(y.no) }))), bpSetVfs: (e) => { this.bpTxt.vfs = e.target.value; },
bpVflVal: tx.vfl || '', bpSetVfl: (e) => { this.bpTxt.vfl = e.target.value; }, bpVfpVal: '', bpSetVfp: (e) => { this.bpTxt.vfp = e.target.value; }, bpVfcVal: tx.vfc || '', bpSetVfc: (e) => { this.bpTxt.vfc = e.target.value; },
bpVerifyHere: () => {
const y = needChk.find((z) => String(z.no) === String(tx.vfs)); if (!y) { block('Select the step to check.'); return; }
const lg = String(tx.vfl || '').trim().toLowerCase(); const u = (s.rmUsers || []).find((x) => x.login === lg && x.active !== false);
const cm = String(tx.vfc || '').trim(); const pw = String(tx.vfp || '');
if (!u) { block('Enter the login ID of the person who checks the step.'); return; }
if (!pw) { block('The checker enters their own password.'); return; }
if (u.name === y.done.by) { block('The person who did the step cannot check it. A second person must sign.'); return; }
if (!userPerm(u, 'review')) { block(u.name + ' cannot check a step. It needs the Review permission.'); return; }
if (y.chk && DEPT[y.chk] && u.dept !== DEPT[y.chk]) { block('Step ' + y.no + ' is checked by ' + y.chk + ', a reviewer in ' + DEPT[y.chk] + '. ' + u.name + ' is in ' + u.dept + '.'); return; }
{ const tg = this.alTrainGap(u.name); if (tg) { block(tg); return; } }
if (cm.length < 5) { block('Enter the checker comment, at least five characters.'); return; }
if (!this.uaPwOk(u.name, pw)) { this.bpTxt.vfp = ''; try { const el = document.getElementById('bp-vfp'); if (el) el.value = ''; } catch (er) { } this.setState({ bpMsg: 'Blocked. Signature failed for ' + u.name + '. The password is not correct.', bpOk: false }); return; }
const when = nowT();
this.bpTxt = {}; try { const el = document.getElementById('bp-vfp'); if (el) el.value = ''; } catch (er) { }
this.setState({ bpBatch: setB(b.id, { steps: b.steps.map((z) => (z.no === y.no ? Object.assign({}, z, { done: Object.assign({}, z.done, { ver: { by: u.name, when, comment: cm, session: actor.name } }) }) : z)) }, 'Step ' + y.no + ' checked and signed by ' + u.name + ' (' + u.login + ') in the session of ' + actor.name + ', meaning Checked, data is accurate and complete. Comment: ' + cm), bpMsg: 'Step ' + y.no + ' checked and signed by ' + u.name + ' without signing out. ' + actor.name + ' stays signed in.', bpOk: true });
}
});
// ---------- review by exception, audit log, PDF
const EXC = b ? this.bpExceptions(b) : [];
const excSet = EXC.map((x) => x.no);
if (s.bpExcOnly && b) { const keep = out.bpSteps.filter((r) => excSet.indexOf(r.no) >= 0); o.bpSteps = keep.map((r, i) => Object.assign({}, r, { head: false })); }
Object.assign(o, {
bpExcBtn: [{ label: s.bpExcOnly ? 'Showing exceptions only (' + EXC.length + ')' : 'Show exceptions only (' + EXC.length + ')', style: s.bpExcOnly ? chipSel : '', go: () => { this.setState({ bpExcOnly: !s.bpExcOnly }); } }],
bpExcShow: !!b && (b.status === 'QA review' || ((b.status === 'Released' || b.status === 'Rejected') && !!b.excRev)), bpExcRows: EXC.map((x) => ({ kind: x.kind, text: x.text })), bpExcNone: EXC.length === 0,
bpExcLine: b ? (EXC.length ? EXC.length + ' exception' + (EXC.length === 1 ? '' : 's') + ' to review. QA reviews these; every other entry was within limits, signed and checked.' : 'No exception: every entry was within limits, signed and checked.') + (b.excRev ? ' Reviewed by ' + b.excRev.by + ', ' + b.excRev.when + (b.excRev.n !== EXC.length ? ', but the exceptions have changed since: review them again.' : '.') : '') : '',
bpExcReviewShow: !!b && b.status === 'QA review' && EXC.length > 0 && !(b.excRev && b.excRev.n === EXC.length),
bpExcReview: () => {
if (!canQa) { block(actor.name + ' cannot review the exceptions. It needs the QA approver role.'); return; }
if (involved.indexOf(actor.name) >= 0) { block(actor.name + ' took part in this batch record and cannot review it.'); return; }
const sg = signOk('QA reviewer', 'Reviewed and found suitable', true); if (!sg) return; sigDone();
this.setState({ bpBatch: setB(b.id, { excRev: { by: actor.name, when: sg.when, n: EXC.length, comment: sg.comment } }, 'Review by exception signed: ' + EXC.length + ' exceptions reviewed. Comment: ' + sg.comment), bpSig: { m: '' }, bpMsg: EXC.length + ' exceptions reviewed and signed by ' + actor.name + '. The disposition can be signed.', bpOk: true });
},
bpAudRows: b ? (this.auditLive || []).filter((a) => a.record === b.id).slice(-60).reverse().map((a) => ({ when: a.when, who: a.who, text: a.action + ': ' + a.change })) : [],
bpAudNone: !b || !(this.auditLive || []).some((a) => a.record === b.id)
});
const pdfOut = (view) => {
if (!b) return;
const L0 = []; const H = (t) => L0.push([t, 12, true, 4]); const T = (t, sz) => L0.push([t, sz || 9]);
const titles = { full: 'Executed batch record', cpp: 'Critical process parameters', exc: 'Exceptions', yield: 'Yield summary' };
L0.push([titles[view] + ': ' + b.id, 15, true, 4]);
T(b.kind + ' · ' + b.product + ' · batch ' + b.batchNo + ' · ' + b.size + ' ' + b.unit + ' · master record ' + (b.docNo || b.mid) + ' v' + b.ver);
T('Status ' + b.status + (b.disp ? ', disposition ' + b.disp : '') + ' · issued ' + b.issued + ' by ' + b.by, 9); L0.push(['', 6]);
const stepLine = (x) => { const d = x.done; return 'Step ' + x.no + (x.sec ? ' (' + x.sec + ')' : '') + ': ' + x.title + (x.crit ? ' [critical]' : '') + ' = ' + (d ? (d.na ? 'not applicable, ' + d.why : (x.t === 'material' ? d.v + ' ' + x.unit + ', lot ' + d.lot + (d.target !== undefined ? ', target ' + d.target : '') + (d.src ? ', ' + (d.src === 'Balance' ? 'balance ' + d.bal + ' tare ' + d.tare + ' gross ' + d.gross : 'typed: ' + d.manWhy) : '') : d.v + (x.unit && x.t !== 'text' ? ' ' + x.unit : '')) + ' · ' + d.by + ', ' + d.when + (d.ver ? ' · checked by ' + d.ver.by + ', ' + d.ver.when + (d.ver.session ? ' (in the session of ' + d.ver.session + ')' : '') : '') + (d.flag ? ' · FLAGGED: ' + d.flag + ', deviation ' + d.dev : '')) : 'not done'); };
if (view === 'full') { H('Steps'); b.steps.forEach((x) => T(stepLine(x))); }
if (view === 'cpp') { H('Critical steps and parameters with limits'); b.steps.filter((x) => x.crit || ((x.t === 'value' || x.t === 'calc' || x.t === 'ipc') && (x.min !== '' || x.max !== '')) || x.t === 'material').forEach((x) => T(stepLine(x) + ((x.min !== '' || x.max !== '') ? ' · limit ' + limOf(x) + ' ' + (x.unit || '') : ''))); }
if (view === 'exc' || view === 'full') { H('Exceptions (' + EXC.length + ')'); if (!EXC.length) T('None.'); EXC.forEach((x) => T(x.kind + ': ' + x.text)); if (b.excRev) T('Reviewed by exception: ' + b.excRev.by + ', ' + b.excRev.when + '. ' + b.excRev.comment); }
if (view === 'yield' || view === 'full') { H('Reconciliation and yield'); const cc = b.recon ? recCalc(b.recon, b) : null; if (!cc) T('No reconciliation.'); else { T('Issued ' + b.recon.issued + ', good ' + b.recon.good + ', rejected ' + b.recon.rej + ', returned ' + b.recon.ret + '.'); T('Yield ' + cc.yp.toFixed(2) + ' percent (minimum ' + b.minY + '). Balance ' + cc.bal + ', ' + cc.balPct.toFixed(2) + ' percent (limit 0.5).' + (b.recon.dev ? ' Deviation ' + b.recon.dev + (b.recon.auto ? ', raised automatically.' : '.') : ' Within limits.')); T('Recorded by ' + b.recon.by + ', ' + b.recon.when + '.'); }
H('Materials dispensed'); const ms = b.steps.filter((x) => x.t === 'material' && x.done && !x.done.na); if (!ms.length) T('None.'); ms.forEach((x) => T(x.title + ': ' + x.done.v + ' ' + x.unit + ' of lot ' + x.done.lot + (x.done.potency !== undefined && x.done.potency !== '' ? ' (potency ' + x.done.potency + ' percent)' : '') + (x.done.target !== undefined ? ', target ' + x.done.target : ''))); }
if (view === 'full') { H('History'); b.hist.forEach((h) => T(h.when + ' · ' + h.who + ' · ' + h.text, 8)); }
const name = b.id + '-' + view + '.pdf'; const bytes = this.bpPdf(L0, 'eQMS ' + titles[view] + ' ' + b.id + ' · batch ' + b.batchNo, 'Generated ' + nowT() + ' by ' + actor.name + ' from eQMS. Electronic record; signatures are electronic (21 CFR Part 11).');
this.bpSave(name, bytes, 'application/pdf').then((r) => { this.setState({ bpMsg: r === 'saved' ? b.id + ' saved as ' + name + '.' : 'Download of ' + name + ' ' + r + '.', bpOk: r === 'saved' }); });
};
Object.assign(o, { bpPdfFull: () => pdfOut('full'), bpPdfCpp: () => pdfOut('cpp'), bpPdfExc: () => pdfOut('exc'), bpPdfYield: () => pdfOut('yield') });
// ---------- FEFO pick list
const pickSteps = b ? b.steps.filter((y) => y.t === 'material' && y.mat && lots.some((l) => l.mat === y.mat)) : [];
Object.assign(o, { bpPickShow: !!b && b.status === 'In progress' && pickSteps.some((y) => !y.done), bpPickRows: pickSteps.map((y) => { const av = lots.filter((l) => l.mat === y.mat && usable(l)).sort((a, z) => pd(a.exp) - pd(z.exp)); const m0 = matOf(y.mat) || {}; return { text: 'Step ' + y.no + ' · ' + (m0.item ? m0.item + ' ' : '') + (m0.name || y.mat) + ' · ' + y.theo + ' ' + y.unit + (y.adj ? ' before potency adjustment' : ''), lots: y.done ? (y.done.na ? 'Not applicable' : 'Dispensed from ' + y.done.lot) : (av.length ? av.map((l) => l.id + ' (expiry ' + l.exp + ', ' + l.left + ' ' + l.uom + ')').join(' then ') : 'No released lot in date with stock'), style: y.done ? ok : (av.length ? info : warn) }; }) });
// ---------- reconciliation with automatic deviation
o.bpSaveRecon = () => {
if (!canRaise) { block(actor.name + ' cannot record the reconciliation. It needs the Raise permission.'); return; }
const r = { issued: String(tx.ri !== undefined ? tx.ri : (b.recon ? b.recon.issued : b.size)).trim(), good: String(tx.rg !== undefined ? tx.rg : (b.recon ? b.recon.good : '')).trim(), rej: String(tx.rr !== undefined ? tx.rr : (b.recon ? b.recon.rej : '')).trim(), ret: String(tx.rt !== undefined ? tx.rt : (b.recon ? b.recon.ret : '')).trim(), dev: String(tx.rd !== undefined ? tx.rd : (b.recon ? b.recon.dev : '')).trim().toUpperCase(), by: actor.name, when: nowT(), auto: false };
const cc = recCalc(r, b); if (!cc) { block('Enter all four quantities as numbers. The first must be above zero.'); return; }
let devNew = null;
if (cc.flag && r.dev && !(s.dvRecs || []).some((d) => d.id === r.dev && d.status !== 'Rejected')) { block(r.dev + ' is not a deviation in Deviations. Leave it empty to raise one automatically.'); return; }
if (cc.flag && !r.dev) { devNew = raiseDev(b.id + ' reconciliation: yield ' + cc.yp.toFixed(1) + ' percent (minimum ' + b.minY + '), balance ' + cc.bal + ' (' + cc.balPct.toFixed(2) + ' percent, limit 0.5).', b); r.dev = devNew.id; r.auto = true; }
if (!cc.flag) { r.dev = ''; }
this.bpTxt = {};
const patch = { bpBatch: setB(b.id, { recon: r }, 'Reconciliation saved. Yield ' + cc.yp.toFixed(1) + ' percent, balance ' + cc.bal + '.' + (devNew ? ' Out of range: deviation ' + r.dev + ' raised automatically and the supervisors alerted.' : '')), bpMsg: 'Reconciliation saved. Yield ' + cc.yp.toFixed(1) + ' percent, balance ' + cc.bal + (cc.flag ? (devNew ? '. Out of range: deviation ' + r.dev + ' raised automatically and the production and QA supervisors alerted.' : ', linked to deviation ' + r.dev + '.') : ', within limit.'), bpOk: !cc.flag };
if (devNew) { patch.dvRecs = (s.dvRecs || []).concat([devNew.rec]); patch.dvNext = s.dvNext + 1; }
this.setState(patch);
};
// ---------- wraps of existing actions
{ const orig = out.bpDecide; o.bpDecide = () => { if (b && EXC.length && !(b.excRev && b.excRev.n === EXC.length) && (s.bpDec || {}).disp === 'Released') { block('Review the ' + EXC.length + ' exceptions and sign the review first (review by exception).'); return; } orig(); }; }
{ const orig = out.bpSubmit; o.bpSubmit = () => { const man = b ? b.steps.filter((y) => y.done && y.done.src === 'Manual' && !y.done.ver) : []; if (man.length) { block('Step ' + man.map((y) => y.no).join(', ') + ' has typed weights and needs a check by a second person first.'); return; } const ipc = b ? b.steps.filter((y) => !y.done && (y.ipcR || []).length) : []; if (ipc.length) { block('In-process check step ' + ipc[0].no + ' is not complete.'); return; } orig(); }; }
{ const orig = out.bpMarkNa; o.bpMarkNa = () => { if (cur && (cur.t === 'ack' || cur.t === 'pou' || cur.t === 'clean')) { block('Step ' + cur.no + ' (' + (cur.t === 'ack' ? 'acknowledgment' : (cur.t === 'pou' ? 'point-of-use verification' : 'cleaning')) + ') cannot be marked not applicable.'); return; } if (cur && (cur.ipcR || []).length) { block('Readings of step ' + cur.no + ' are recorded. Complete the checks.'); return; } const id = b ? b.id : ''; orig(); if (id) this.bpAdvance(id); }; }
{ const orig = out.bpCorrect; o.bpCorrect = () => { const y = b ? b.steps.find((z) => String(z.no) === String(s.bpCs)) : null; if (y && (y.t === 'ack' || y.t === 'pou' || y.t === 'ipc' || y.t === 'clean' || y.t === 'equip')) { block('Step ' + y.no + ' cannot be corrected: it is a ' + ({ ack: 'locked acknowledgment', pou: 'point-of-use verification', ipc: 'series of timed checks', clean: 'cleaning record', equip: 'equipment record with interlock checks' })[y.t] + '. Raise a deviation if it is wrong.'); return; } if (y && y.done && y.done.src) { block('Step ' + y.no + ' was weighed on balance ' + y.done.bal + '. A weight cannot be typed over: weigh again under a deviation.'); return; } if (y && y.key && b.steps.some((z) => z.cond && z.done && new RegExp('^\\s*' + y.key + '\\b').test(z.cond))) { block('A later step depends on step ' + y.no + ' through its condition. Raise a deviation instead of correcting it.'); return; } orig(); }; }
// ---------- ERP process orders
const P = s.bpPoF || {};
const mbrFor = (po) => mbrs.filter((m) => m.status === 'Effective' && m.pcode === po.pcode && (!po.line || m.line === po.line)).sort((a, z) => parseFloat(z.ver) - parseFloat(a.ver))[0];
const createBatch = (po, m) => { const code = m.kind === 'eBMR' ? 'bmr' : 'bpr'; const id = (m.kind === 'eBMR' ? 'BMR-' : 'BPR-') + new Date().getFullYear() + '-' + ('000' + s.bpNext[code]).slice(-4); let steps = m.steps.map((st) => Object.assign({}, st, { done: null })); const nb = { id, mid: m.id, ver: m.ver, kind: m.kind, product: m.product, title: m.title, batchNo: po.batchNo, size: po.size, unit: po.unit, minY: m.minY, std: m.std || '', fill: m.fill || '', docNo: this.bpDocNo(m), bomId: m.bomId || '', bomVer: m.bomId && this.mdBomEff(m.bomId) ? this.mdBomEff(m.bomId).ver : '', status: 'In progress', issued: today, by: actor.name, po: po.po, steps, recon: null, disp: '', hist: [{ when: today, who: actor.name, text: 'Batch record created automatically from process order ' + po.po + ' (' + po.src + ') on QA release, from ' + m.id + ' v' + m.ver + '.' }] }; return { nb, code }; };
Object.assign(o, {
bpPoRows: pos.slice().reverse().map((po) => ({ id: po.po, line: po.pcode + (po.line ? ' · line ' + po.line : '') + ' · batch ' + po.batchNo + ' · ' + po.size + ' ' + po.unit + ' · start ' + po.start + ' · from ' + po.src, status: po.status, style: po.status === 'Batch record created' ? ok : (po.status === 'Rejected' ? grey : warn), note: po.bid ? 'Batch record ' + po.bid + '. Released by ' + po.rel.by + ', ' + po.rel.when + '.' : (po.status === 'Rejected' ? 'Rejected: ' + (po.why || '') : (() => { const m = mbrFor(po); return m ? 'Will use ' + m.kind + ' ' + this.bpDocNo(m) + ' v' + m.ver + '.' : 'No effective master record for product code ' + po.pcode + (po.line ? ' on line ' + po.line : '') + '.'; })()), canRel: po.status === 'Received', relLabel: 'QA release ' + po.po, rejLabel: 'Reject ' + po.po,
release: () => {
if (!canQa) { block(actor.name + ' cannot release a process order. It needs the QA approver role.'); return; }
const m = mbrFor(po); if (!m) { block('No effective master record for product code ' + po.pcode + (po.line ? ' on line ' + po.line : '') + '. Approve one first.'); return; }
if (m.bomId) { const bo = this.mdBomEff(m.bomId); if (!bo) { block(m.bomId + ' has no effective version.'); return; } const bad0 = bo.lines.map((l) => this.mdMatOk(matOf(l.mat))).filter((x) => x); if (bad0.length) { block('Bill of materials ' + bo.id + ': ' + bad0[0]); return; } }
if (batches.some((x) => x.kind === m.kind && x.batchNo === po.batchNo && x.status !== 'Rejected')) { block('A ' + m.kind + ' record for batch ' + po.batchNo + ' already exists.'); return; }
if (!(po.size > 0)) { block('The process order has no batch size.'); return; }
const sg = signOk('QA approver', 'Approved for use', true); if (!sg) return; sigDone();
const { nb, code } = createBatch(po, m);
this.setState({ bpBatch: batches.concat([nb]), bpNext: Object.assign({}, s.bpNext, { [code]: s.bpNext[code] + 1 }), bpPo: pos.map((x) => (x.id === po.id ? Object.assign({}, x, { status: 'Batch record created', bid: nb.id, rel: { by: actor.name, when: sg.when, comment: sg.comment }, hist: x.hist.concat([{ when: today, who: actor.name, text: 'Released by QA and signed. Batch record ' + nb.id + ' created automatically. Comment: ' + sg.comment }]) }) : x)), bpSig: { m: '' }, bpMsg: 'Process order ' + po.po + ' released. Batch record ' + nb.id + ' for batch ' + po.batchNo + ' created automatically from ' + this.bpDocNo(m) + ' v' + m.ver + '.', bpOk: true });
},
reject: () => {
if (!canQa) { block(actor.name + ' cannot reject a process order. It needs the QA approver role.'); return; }
const w = String(tx.porj || '').trim(); if (w.length < 10) { block('Enter the reason to reject the process order, at least ten characters.'); return; }
const sg = signOk('QA approver', 'Reviewed and returned', true); if (!sg) return; sigDone();
this.bpTxt = {};
this.setState({ bpPo: pos.map((x) => (x.id === po.id ? Object.assign({}, x, { status: 'Rejected', why: w, hist: x.hist.concat([{ when: today, who: actor.name, text: 'Rejected by QA and signed: ' + w }]) }) : x)), bpSig: { m: '' }, bpMsg: 'Process order ' + po.po + ' rejected. Inform the planner in the ERP.', bpOk: false });
} })),
bpPoNone: pos.length === 0, bpPorjVal: tx.porj || '', bpSetPorj: (e) => { this.bpTxt.porj = e.target.value; },
bpPoPcOpts: opts(L('bpPCode').map((x) => ({ v: String(x).split(' - ')[0].trim(), l: x })), P.pc || '', 'Product code'), bpSetPoPc: (e) => { this.setState({ bpPoF: Object.assign({}, P, { pc: e.target.value }) }); },
bpPoLnOpts: opts(L('bpLineCode').map((x) => ({ v: String(x).split(' - ')[0].trim(), l: x })), P.ln || '', 'Line'), bpSetPoLn: (e) => { this.setState({ bpPoF: Object.assign({}, P, { ln: e.target.value }) }); },
bpPoUOpts: opts(L('bpUnit'), P.u || '', 'Unit'), bpSetPoU: (e) => { this.setState({ bpPoF: Object.assign({}, P, { u: e.target.value }) }); },
bpPoNVal: tx.pon || '', bpSetPoN: (e) => { this.bpTxt.pon = e.target.value; }, bpPoBVal: tx.pob || '', bpSetPoB: (e) => { this.bpTxt.pob = e.target.value; }, bpPoSVal: tx.pos || '', bpSetPoS: (e) => { this.bpTxt.pos = e.target.value; }, bpPoDVal: tx.pod || '', bpSetPoD: (e) => { this.bpTxt.pod = e.target.value; },
bpPoAdd: () => {
if (!canRaise) { block(actor.name + ' cannot enter a process order. It needs the Raise permission.'); return; }
const r = this.bpPoCheck({ po: tx.pon, pcode: P.pc, line: P.ln, batch: tx.pob, size: tx.pos, unit: P.u, start: tx.pod }, pos); if (r.err) { block(r.err); return; }
this.bpTxt = {};
this.setState({ bpPo: pos.concat([Object.assign(r.rec, { src: 'Manual entry', by: actor.name, when: today, hist: [{ when: today, who: actor.name, text: 'Entered by hand; not received from the ERP.' }] })]), bpPoF: {}, bpMsg: 'Process order ' + r.rec.po + ' entered. QA releases it to create the batch record.', bpOk: true });
},
bpPoFile: async (e) => {
const inp = e.target; const f = inp.files && inp.files[0]; try { inp.value = ''; } catch (er) { }
if (!canRaise) { block(actor.name + ' cannot import process orders. It needs the Raise permission.'); return; }
if (!f) return; const txt = await f.text();
const rows = this.bpCsv(txt); if (rows.length < 2) { block('The file has no process orders.'); return; }
const hd = rows[0].map((h) => h.toLowerCase()); const col = (re) => hd.findIndex((h) => re.test(h));
const ci = { po: col(/order/), pcode: col(/product code|material|pcode/), line: col(/line/), batch: col(/batch/), size: col(/quantity|size|qty/), unit: col(/unit|uom/), start: col(/start|date/) };
if (ci.po < 0 || ci.pcode < 0 || ci.batch < 0 || ci.size < 0) { block('The file needs the columns Process order, Product code, Batch, Quantity (and Unit, Line, Start date).'); return; }
let list = pos.slice(); const added = []; const bad = [];
rows.slice(1).forEach((rw, i) => { if (!rw.join('').trim()) return; const g = (k) => (ci[k] >= 0 ? String(rw[ci[k]] || '').trim() : ''); const r = this.bpPoCheck({ po: g('po'), pcode: g('pcode'), line: g('line'), batch: g('batch'), size: g('size'), unit: g('unit') || 'vials', start: g('start') }, list); if (r.err) { bad.push('row ' + (i + 2) + ': ' + r.err); return; } const rec = Object.assign(r.rec, { src: 'ERP file ' + f.name, by: actor.name, when: today, hist: [{ when: today, who: actor.name, text: 'Imported from ' + f.name + '.' }] }); list = list.concat([rec]); added.push(rec.po); });
this.setState({ bpPo: list, bpMsg: added.length + ' process order' + (added.length === 1 ? '' : 's') + ' imported' + (added.length ? ': ' + added.join(', ') : '') + '.' + (bad.length ? ' Not imported: ' + bad.slice(0, 4).join('; ') + '.' : ''), bpOk: !bad.length && added.length > 0 });
}
});
// ---------- material lots
const LF = s.bpLotF || {};
Object.assign(o, {
bpLotRows: lots.slice().sort((a, z) => String(a.mat).localeCompare(z.mat) || pd(a.exp) - pd(z.exp)).map((l) => { const m0 = matOf(l.mat) || {}; const ex = pd(l.exp) < now0; return { id: l.id, line: (m0.item ? m0.item + ' ' : '') + (m0.name || l.mat) + ' · vendor ' + venOf(l.ven) + ' · ' + l.left + ' of ' + l.qty + ' ' + l.uom + ' left · expiry ' + l.exp + (l.potency !== '' ? ' · potency ' + l.potency + '%' : '') + (l.ar ? ' · ' + l.ar : ''), status: ex && l.status === 'Released' ? 'Expired' : l.status, style: l.status === 'Released' && !ex ? ok : (l.status === 'Quarantine' ? warn : grey) }; }),
bpLotMatOpts: opts((s.supMat || []).filter((x) => !this.mdMatOk(x)).map((x) => ({ v: x.id, l: (x.item || x.code) + ' ' + x.name + ' (' + x.uom + ')' })), LF.mat || '', 'Material'), bpSetLotMat: (e) => { this.setState({ bpLotF: Object.assign({}, LF, { mat: e.target.value }) }); },
bpLotVenOpts: opts((s.supVen || []).filter((v) => v.status !== 'Deleted').map((v) => ({ v: v.id, l: v.code + ' ' + v.name + ' (' + v.status + ')' })), LF.ven || '', 'Vendor'), bpSetLotVen: (e) => { this.setState({ bpLotF: Object.assign({}, LF, { ven: e.target.value }) }); },
bpLnVal: tx.ln || '', bpSetLn: (e) => { this.bpTxt.ln = e.target.value; }, bpLqVal: tx.lq || '', bpSetLq: (e) => { this.bpTxt.lq = e.target.value; }, bpLmVal: tx.lm || '', bpSetLm: (e) => { this.bpTxt.lm = e.target.value; }, bpLeVal: tx.le || '', bpSetLe: (e) => { this.bpTxt.le = e.target.value; },
bpLotReceive: () => {
if (!canRaise) { block(actor.name + ' cannot receive a lot. It needs the Raise permission.'); return; }
const m0 = matOf(LF.mat); if (!m0) { block('Select the material.'); return; } { const w0 = this.mdMatOk(m0); if (w0) { block(w0); return; } }
if (!LF.ven) { block('Select the vendor.'); return; } { const vg = this.supUse(LF.ven, m0.id); if (vg) { block(vg); return; } }
const lot = String(tx.ln || '').trim().toUpperCase(); if (!/^[A-Z0-9][A-Z0-9-/.]{2,24}$/.test(lot)) { block('Enter the lot number of the vendor or the in-house lot number.'); return; }
if (lots.some((l) => l.id === lot && l.mat === m0.id)) { block('Lot ' + lot + ' of ' + m0.name + ' is already received.'); return; }
const q = num(tx.lq); if (isNaN(q) || q <= 0) { block('Enter the quantity received.'); return; }
const iso = (v) => { const p = String(v || '').split('-'); return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]) : null; };
const mf = iso(tx.lm); const ex = iso(tx.le); if (!mf || !ex) { block('Select the date of manufacture and the expiry or retest date.'); return; } if (ex <= mf) { block('The expiry date must be after the date of manufacture.'); return; } if (ex <= now0) { block('The lot is already expired. It cannot be received for use.'); return; } if (mf > now0) { block('The date of manufacture is in the future.'); return; }
const sg = signOk('Warehouse', 'Performed and recorded', false); if (!sg) return; sigDone();
this.bpTxt = {};
this.setState({ bpLots: lots.concat([{ id: lot, mat: m0.id, ven: LF.ven, qty: q, left: q, uom: m0.uom, mfg: this.lbFmt(mf), exp: this.lbFmt(ex), status: 'Quarantine', ar: '', potency: '', rel: null, use: [], by: actor.name, hist: [{ when: today, who: actor.name, text: 'Received into quarantine and signed. ' + q + ' ' + m0.uom + '.' }] }]), bpLotF: {}, bpSig: { m: '' }, bpMsg: 'Lot ' + lot + ' received into quarantine. It cannot be dispensed until QA releases it.', bpOk: true });
},
bpQLotOpts: opts(lots.filter((l) => l.status === 'Quarantine').map((l) => ({ v: l.mat + '|' + l.id, l: l.id + ' · ' + ((matOf(l.mat) || {}).name || l.mat) })), LF.q || '', 'Lot in quarantine'), bpSetQLot: (e) => { this.setState({ bpLotF: Object.assign({}, LF, { q: e.target.value }) }); },
bpQDecOpts: opts(['Release', 'Reject'], LF.d || '', 'QA decision'), bpSetQDec: (e) => { this.setState({ bpLotF: Object.assign({}, LF, { d: e.target.value }) }); },
bpLaVal: tx.la || '', bpSetLa: (e) => { this.bpTxt.la = e.target.value; }, bpLpVal: tx.lp || '', bpSetLp: (e) => { this.bpTxt.lp = e.target.value; },
bpLotDecide: () => {
if (!canQa) { block(actor.name + ' cannot release or reject a lot. It needs the QA approver role.'); return; }
const l = lots.find((x) => x.mat + '|' + x.id === LF.q); if (!l) { block('Select the lot in quarantine.'); return; } if (!LF.d) { block('Select Release or Reject.'); return; }
if (l.by === actor.name) { block('The person who received the lot cannot release it.'); return; }
const ar = String(tx.la || '').trim().toUpperCase(); if (!ar) { block('Enter the QC analytical report number (from the LIMS).'); return; }
const pt = String(tx.lp || '').trim(); const ptn = pt === '' ? '' : num(pt); if (pt !== '' && (isNaN(ptn) || ptn < 50 || ptn > 110)) { block('Enter the potency as a percent from 50 to 110, or leave it empty.'); return; }
const sg = signOk('QA approver', LF.d === 'Release' ? 'Approved for use' : 'Reviewed and returned', true); if (!sg) return; sigDone();
const st = LF.d === 'Release' ? 'Released' : 'Rejected';
this.bpTxt = {};
this.setState({ bpLots: lots.map((x) => (x === l ? Object.assign({}, x, { status: st, ar, potency: ptn, rel: { by: actor.name, when: sg.when }, hist: x.hist.concat([{ when: today, who: actor.name, text: st + ' by QA and signed. QC report ' + ar + (ptn !== '' ? ', potency ' + ptn + ' percent' : '') + '. Comment: ' + sg.comment }]) }) : x)), bpLotF: {}, bpSig: { m: '' }, bpMsg: 'Lot ' + l.id + ' ' + st.toLowerCase() + '.' + (st === 'Released' ? ' It is offered for dispensing in first expiry, first out order.' : ''), bpOk: st === 'Released' });
}
});
// ---------- equipment status: cleaning, clean hold time, campaign
const EF = s.bpEqF || {};
const procEq = (s.eqList || []).filter((e0) => /process|vessel|tank|machine/i.test(e0.type + ' ' + e0.name) || eqSt.some((x) => x.id === e0.id));
Object.assign(o, {
bpEqRows: procEq.map((e0) => { const st = eqSt.find((x) => x.id === e0.id); const r = this.bpEqReady(e0.id, ''); return { id: e0.id, line: e0.name + (st ? ' · last ' + (st.type || 'cleaning').toLowerCase() + ' ' + (st.last ? this.bpTs(st.last) + ' by ' + st.by : 'none') + ' · hold ' + st.hold + ' h · campaign ' + (st.used || []).length + ' of ' + st.camp + ((st.used || []).length ? ' (' + st.used.join(', ') + ')' : '') : ' · no cleaning rule'), status: r.ok ? (st ? 'Ready' : 'No rule') : 'Blocked', note: r.ok ? '' : r.why, style: r.ok ? (st ? ok : grey) : warn }; }),
bpEqSelOpts: opts(procEq.map((e0) => ({ v: e0.id, l: e0.id + ' · ' + e0.name })), EF.id || '', 'Equipment'), bpSetEqSel: (e) => { this.setState({ bpEqF: Object.assign({}, EF, { id: e.target.value }) }); },
bpEhVal: tx.eh || '', bpSetEh: (e) => { this.bpTxt.eh = e.target.value; }, bpEcVal: tx.ec || '', bpSetEc: (e) => { this.bpTxt.ec = e.target.value; },
bpEqRule: () => {
if (!canQa) { block(actor.name + ' cannot set the cleaning rule. It needs the QA approver role.'); return; }
if (!EF.id) { block('Select the equipment.'); return; }
const h = num(tx.eh); const c0 = num(tx.ec); if (isNaN(h) || h < 1 || h > 720) { block('Enter the clean hold time in hours, from 1 to 720, as validated.'); return; } if (isNaN(c0) || c0 < 1 || c0 > 50 || c0 !== Math.floor(c0)) { block('Enter the campaign length in batches, from 1 to 50, as validated.'); return; }
const sg = signOk('QA approver', 'Approved for use', true); if (!sg) return; sigDone();
const st = eqSt.find((x) => x.id === EF.id);
const nr = st ? Object.assign({}, st, { hold: h, camp: c0, hist: st.hist.concat([{ when: nowT(), who: actor.name, text: 'Rule set and signed: clean hold time ' + h + ' h, campaign ' + c0 + ' batches. Comment: ' + sg.comment }]) }) : { id: EF.id, hold: h, camp: c0, last: 0, type: '', by: '', used: [], hist: [{ when: nowT(), who: actor.name, text: 'Rule set and signed: clean hold time ' + h + ' h, campaign ' + c0 + ' batches. No cleaning recorded yet. Comment: ' + sg.comment }] };
this.bpTxt = {};
this.setState({ bpEqSt: st ? eqSt.map((x) => (x.id === EF.id ? nr : x)) : eqSt.concat([nr]), bpSig: { m: '' }, bpMsg: EF.id + ': clean hold time ' + h + ' hours, campaign ' + c0 + ' batches.' + (st ? '' : ' Record its cleaning before use.'), bpOk: true });
}
});
// dashboard attention: yields out of range and blocked equipment
if (out.bpAttn) { const at = out.bpAttn.slice(); batches.forEach((x) => { if (x.recon && x.recon.auto && x.status !== 'Released' && x.status !== 'Rejected') at.unshift({ id: x.id, text: 'Yield out of range: deviation ' + x.recon.dev + ' raised automatically', style: warn }); }); pos.filter((p0) => p0.status === 'Received').forEach((p0) => at.push({ id: p0.po, text: 'Process order from ' + p0.src + ' waiting for QA release', style: info })); o.bpAttn = at; o.bpHasAttn = at.length > 0; }
return o;
}
bpPoCheck(r, list) {
const po = String(r.po || '').trim(); if (!/^[A-Za-z0-9-]{4,20}$/.test(po)) return { err: 'Enter the process order number.' };
if (list.some((x) => x.po === po)) return { err: 'Process order ' + po + ' is already in eQMS.' };
const pc = String(r.pcode || '').split(' - ')[0].trim(); if (!pc) return { err: 'Enter the product code.' };
const b = String(r.batch || '').trim(); if (!b) return { err: 'Enter the batch number.' };
const sz = parseFloat(String(r.size || '').replace(/,/g, '')); if (!(sz > 0)) return { err: 'Enter the quantity as a number above zero.' };
let st = String(r.start || '').trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(st)) { const p = st.split('-'); st = this.lbFmt(new Date(+p[0], +p[1] - 1, +p[2])); }
return { rec: { id: 'PO-' + po, po, pcode: pc, line: String(r.line || '').split(' - ')[0].trim(), batchNo: b, size: sz, unit: String(r.unit || '').trim() || 'vials', start: st || 'Not given', status: 'Received', rel: null, bid: '' } };
}
bpCsv(t) { const rows = []; let row = []; let f = ''; let q = false; const s = String(t).replace(/^﻿/, ''); for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',' || c === ';' || c === '\t') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c; } if (f || row.length) { row.push(f); rows.push(row); } return rows; }
bpScan(code, b, cur) {
const parts = String(code).split('|'); const key = b.id + ':' + cur.no; this.bpScans = this.bpScans || {}; const list = this.bpScans[key] || [];
const msg = (m, okk) => this.setState({ bpMsg: (okk ? '' : 'Blocked. ') + m, bpOk: !!okk });
if (parts[0] !== 'DSP' || parts.length < 6) { msg('The barcode ' + code.slice(0, 40) + ' is not an eQMS dispensing label.'); return; }
if (parts[1] !== String(b.batchNo)) { msg('Wrong batch: the label is for batch ' + parts[1] + ', this is batch ' + b.batchNo + '. Do not use this container.'); return; }
const st = b.steps.find((y) => String(y.no) === parts[2] && y.t === 'material' && y.done && !y.done.na);
if (!st) { msg('The label does not match a dispensed material of this batch record.'); return; }
if (st.done.code !== code) { msg('The label does not match the record of step ' + st.no + ' (' + st.done.lot + ', ' + st.done.v + ' ' + st.unit + '). The quantity or lot differs: do not use the container, raise a deviation.'); return; }
const hold = +cur.hold || 24; const ts = st.done.ts || 0; const age = ts ? (Date.now() - ts) / 3600000 : 0;
if (ts && age > hold) { msg(st.title + ' was dispensed ' + age.toFixed(1) + ' hours ago. The dispensing hold time is ' + hold + ' hours: it cannot be used. Raise a deviation.'); return; }
if (list.some((z) => z.no === st.no)) { msg('Step ' + st.no + ' is already verified.', true); return; }
const d = new Date(); const when = this.lbFmt(new Date(d.getFullYear(), d.getMonth(), d.getDate())) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
this.bpScans[key] = list.concat([{ no: st.no, code, when, by: (this.uaCur() || {}).name || '' }]);
msg('Verified: ' + st.title + ', lot ' + st.done.lot + ', ' + st.done.v + ' ' + st.unit + ', within the hold time (' + age.toFixed(1) + ' of ' + hold + ' h).', true);
}
bpMesRows(X, o) {
const { out, b, cur, ok, grey } = X;
const rows = o.bpSteps || out.bpSteps || [];
if (!b) return rows;
return rows.map((r) => {
const x = b.steps.find((y) => y.no === r.no); if (!x) return r; const d = x.done; const add = {};
const ext = [];
if (x.cond) ext.push('runs only if ' + x.cond);
if (x.tw) ext.push('timed from step ' + ((b.steps.find((y) => y.key === x.tw.ref) || {}).no || x.tw.ref) + (x.tw.min !== '' ? ', not before ' + x.tw.min + ' min' : '') + (x.tw.max !== '' ? ', within ' + x.tw.max + ' min' : ''));
if (x.t === 'ipc') ext.push('check every ' + x.ipc.every + ' min, ' + x.ipc.count + ' readings' + (x.min !== '' || x.max !== '' ? ', ' + X.limOf(x) + ' ' + x.unit : ''));
if (x.t === 'material' && x.adj) ext.push('quantity adjusted for the potency of the lot');
if (x.t === 'material' && x.bal) ext.push('weighed on a connected balance');
if (x.t === 'pou') ext.push('barcode check of every dispensed container, hold time ' + x.hold + ' h');
if (x.t === 'ack') ext.push('acknowledgment, locked when signed');
if (x.t === 'clean') ext.push('cleaning record for ' + (x.opts || []).join(' or '));
if (ext.length) add.lim = [r.lim, ext.join(', ')].filter((z) => z).join(' · ');
if (d && d.auto) { add.state = 'Skipped'; add.style = grey; add.result = d.why; }
if (d && !d.na && x.t === 'material' && (d.src || d.fefo || d.target !== undefined)) add.result = r.result + (d.target !== undefined && String(d.target) !== String(x.theo) ? ', target ' + d.target + ' (potency ' + d.potency + '%)' : '') + (d.src === 'Balance' ? ', balance ' + d.bal + ' (tare ' + d.tare + ', gross ' + d.gross + ')' : '') + (d.src === 'Manual' ? ', typed weights on ' + d.bal + ' (tare ' + d.tare + ', gross ' + d.gross + '): ' + d.manWhy : '') + (d.fefo ? '. FEFO override: ' + d.fefo.why : '') + (d.code ? '. Label ' + d.code : '');
if (d && x.t === 'ipc') add.result = 'Readings: ' + (d.ipc || []).map((z) => z.v + ' at ' + z.when.split(' ').pop() + (z.flag ? ' (flagged, ' + z.dev + ')' : '')).join(', ');
if (d && x.t === 'ack') add.result = 'Read and understood, locked';
if (!d && (x.ipcR || []).length) add.result = 'Readings so far: ' + x.ipcR.map((z) => z.v + ' at ' + z.when.split(' ').pop()).join(', ');
if (d && d.src === 'Manual' && !d.ver && b.status === 'In progress') { add.canVerify = true; add.verLine = 'Weights typed in. Waiting for a second person to check it.'; }
if (d && d.ver && d.ver.session) add.verLine = 'Checked by ' + d.ver.by + ', ' + d.ver.when + ', in the session of ' + d.ver.session + '. ' + d.ver.comment;
return Object.assign({}, r, add);
});
}
bpMesMbr(X) {
const { out, msel, SF, num, block, chipSel, L } = X;
const tx = this.bpTxt; const o = {};
const types = { ipc: 1, clean: 1, pou: 1, ack: 1 };
Object.assign(o, {
bpSTypeOpts: out.bpSTypeOpts.concat([['ack', 'Acknowledgment (GMP instruction, locked)'], ['ipc', 'In-process check (timed, repeated)'], ['clean', 'Equipment cleaning record'], ['pou', 'Material check at point of use (barcode)']].map((x) => ({ value: x[0], label: x[1], selected: SF.t === x[0] }))),
bpSNeedUnit: out.bpSNeedUnit || SF.t === 'ipc', bpSIsVal: out.bpSIsVal || SF.t === 'ipc',
bpSHasOpts: out.bpSHasOpts || SF.t === 'clean', bpSOptsLabel: SF.t === 'clean' ? 'Equipment cleaned (IDs separated by ;)' : out.bpSOptsLabel, bpSOptsPh: SF.t === 'clean' ? 'PF-MVL-2002; PF-MVL-2001' : out.bpSOptsPh,
bpSIsIpc: SF.t === 'ipc', bpSIpeVal: tx.ipe || '', bpSetSIpe: (e) => { this.bpTxt.ipe = e.target.value; }, bpSIpnVal: tx.ipn || '', bpSetSIpn: (e) => { this.bpTxt.ipn = e.target.value; },
bpSIsPou: SF.t === 'pou', bpSHoldVal: tx.phold || '', bpSetSHold: (e) => { this.bpTxt.phold = e.target.value; },
bpSMatX: SF.t === 'material' ? [{ label: SF.adj ? 'Adjusted for potency of the lot' : 'Not adjusted for potency', style: SF.adj ? chipSel : '', go: () => { this.setState({ bpSF: Object.assign({}, SF, { adj: !SF.adj }) }); } }, { label: SF.bal ? 'Weighed on a connected balance' : 'Weight typed in', style: SF.bal ? chipSel : '', go: () => { this.setState({ bpSF: Object.assign({}, SF, { bal: !SF.bal }) }); } }] : [],
bpSCondVal: tx.scond || '', bpSetSCond: (e) => { this.bpTxt.scond = e.target.value; },
bpSTwrVal: tx.twr || '', bpSetSTwr: (e) => { this.bpTxt.twr = e.target.value; }, bpSTwnVal: tx.twn || '', bpSetSTwn: (e) => { this.bpTxt.twn = e.target.value; }, bpSTwxVal: tx.twx || '', bpSetSTwx: (e) => { this.bpTxt.twx = e.target.value; }
});
const keys = msel ? msel.steps.filter((y) => y.key).map((y) => y.key) : [];
o.bpMSteps = (out.bpMSteps || []).map((r) => { const x = msel.steps.find((y) => y.no === r.n); if (!x) return r; const ext = []; if (x.t === 'ipc') ext.push('every ' + x.ipc.every + ' min, ' + x.ipc.count + ' readings, ' + X.limOf(x) + ' ' + x.unit); if (x.t === 'clean') ext.push((x.opts || []).join(' or ')); if (x.t === 'pou') ext.push('hold time ' + x.hold + ' h'); if (x.adj) ext.push('potency adjusted'); if (x.bal) ext.push('connected balance'); if (x.cond) ext.push('only if ' + x.cond); if (x.tw) ext.push('timed from ' + x.tw.ref + (x.tw.min !== '' ? ', not before ' + x.tw.min + ' min' : '') + (x.tw.max !== '' ? ', within ' + x.tw.max + ' min' : '')); return ext.length ? Object.assign({}, r, { kind: r.kind + ' · ' + ext.join(' · ') }) : r; });
const orig = out.bpAddStep;
o.bpAddStep = () => {
const x = {};
const cs = String(tx.scond || '').trim();
if (cs) { const m = /^\s*([A-Za-z][A-Za-z0-9]{0,3})\s*(>=|<=|!=|=|>|<)\s*(.+?)\s*$/.exec(cs); if (!m) { block('Write the condition as KEY operator value, for example A3 > 7.2 or C1 = Not satisfactory.'); return; } const k = m[1].toUpperCase(); if (keys.indexOf(k) < 0) { block('The condition uses ' + k + ', which no earlier step has as its key.'); return; } if (['>', '<', '>=', '<='].indexOf(m[2]) >= 0 && isNaN(num(m[3]))) { block('Use a number with ' + m[2] + '. Text values are compared with = or !=.'); return; } x.cond = k + ' ' + m[2] + ' ' + m[3]; }
const tr = String(tx.twr || '').trim().toUpperCase(); const tn = String(tx.twn || '').trim(); const tm = String(tx.twx || '').trim();
if (tr || tn || tm) { if (keys.indexOf(tr) < 0) { block('Enter the key of the earlier step the time window starts from.'); return; } const a = tn === '' ? '' : num(tn); const z = tm === '' ? '' : num(tm); if (a === '' && z === '') { block('Enter the earliest time, the latest time, or both, in minutes after step ' + tr + '.'); return; } if ((a !== '' && (isNaN(a) || a < 0 || a > 10080)) || (z !== '' && (isNaN(z) || z <= 0 || z > 10080))) { block('Times of the window are minutes, from 0 to 10080.'); return; } if (a !== '' && z !== '' && a >= z) { block('The earliest time must be before the latest time.'); return; } x.tw = { ref: tr, min: a, max: z }; }
if (SF.t === 'material') { x.adj = !!SF.adj; x.bal = !!SF.bal; }
if (SF.t === 'ipc') { const u = String(tx.sunit || '').trim(); if (!u) { block('Enter the unit.'); return; } const mn = String(tx.smin || '').trim() === '' ? '' : num(tx.smin); const mx = String(tx.smax || '').trim() === '' ? '' : num(tx.smax); if ((mn !== '' && isNaN(mn)) || (mx !== '' && isNaN(mx)) || (mn === '' && mx === '')) { block('Enter the lower limit, the upper limit, or both, as numbers.'); return; } if (mn !== '' && mx !== '' && mn > mx) { block('The lower limit is higher than the upper limit.'); return; } const ev = num(tx.ipe); const ct = num(tx.ipn); if (isNaN(ev) || ev < 1 || ev > 1440 || ev !== Math.floor(ev)) { block('Enter how often the check is done, in whole minutes from 1 to 1440.'); return; } if (isNaN(ct) || ct < 2 || ct > 50 || ct !== Math.floor(ct)) { block('Enter the number of readings, from 2 to 50.'); return; } Object.assign(x, { unit: u, min: mn, max: mx, ipc: { every: ev, count: ct } }); }
if (SF.t === 'clean') { const ids = String(tx.sopts || '').split(';').map((z) => z.trim()).filter((z) => z); if (!ids.length) { block('Enter the equipment IDs cleaned, separated by ;.'); return; } const miss = ids.filter((z) => !(this.state.eqList || []).some((e0) => e0.id === z)); if (miss.length) { block(miss.join(', ') + ' is not in Equipment. Register it there first.'); return; } x.opts = ids; }
if (SF.t === 'pou') { const h = num(tx.phold); if (isNaN(h) || h < 1 || h > 720) { block('Enter the dispensing hold time in hours, from 1 to 720.'); return; } if (!msel.steps.some((y) => y.t === 'material')) { block('Add the material weighing steps first: the point-of-use check verifies them.'); return; } x.hold = h; }
if (types[SF.t] && SF.crit && SF.t === 'ack') { block('An acknowledgment is not a critical step. Clear Critical step.'); return; }
this.bpXtra = x; try { orig(); } finally { this.bpXtra = null; }
};
return o;
}
bpC128(txt) {
const W = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232'.split(' ');
const codes = [104]; String(txt).split('').forEach((ch) => { const v = ch.charCodeAt(0) - 32; if (v >= 0 && v <= 94) codes.push(v); });
let sum = 104; for (let i = 1; i < codes.length; i++) sum += codes[i] * i; codes.push(sum % 103);
const pat = codes.map((c0) => W[c0]).join('') + '2331112';
let x = 10; let r = ''; let bar = true;
pat.split('').forEach((d) => { const w = +d; if (bar) r += '<rect x="' + x + '" y="0" width="' + w + '" height="48"/>'; x += w; bar = !bar; });
return '<svg xmlns="http://www.w3.org/2000/svg" width="' + (x + 10) * 1.2 + '" height="48" viewBox="0 0 ' + (x + 10) + ' 48" preserveAspectRatio="none">' + r + '</svg>';
}
