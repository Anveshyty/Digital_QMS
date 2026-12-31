# Control samples: one chronological lifecycle
# 1 sample withdrawal from the batch, 2 handover and receipt, 3 storage and verification, 4 inspection,
# 5 withdrawal for a market complaint, 6 withdrawal for an investigation, 7 destruction
import sys, json
P = '/home/claude/eqms/'

NORM = r'''csSt() { return ['Sampled, waiting for handover', 'Handed over, waiting for receipt', 'Received, waiting for storage', 'Stored, waiting for verification', 'Stored', 'Destroyed']; }
csShort(t) { return { 'Sampled, waiting for handover': 'Sampled', 'Handed over, waiting for receipt': 'Handed over', 'Received, waiting for storage': 'Received', 'Stored, waiting for verification': 'Verification', 'Stored': 'Stored', 'Destroyed': 'Destroyed' }[t] || t; }
// a sample saved before the handover step keeps its data; its handover is marked as recorded before the step existed
csNorm(x) {
if (!x || typeof x !== 'object') return x;
const o = Object.assign({ ho: null, rc: null, insp: [], moves: [], hist: [], mk: [], pos: '', loc: '' }, x);
const map = { 'Collected, waiting for loading': 'Received, waiting for storage', 'Loaded, waiting for verification': 'Stored, waiting for verification' };
if (map[o.status]) o.status = map[o.status];
if (o.status !== 'Sampled, waiting for handover' && o.status !== 'Handed over, waiting for receipt') {
const d0 = (o.moves[0] || {}).date || o.d1 || '';
if (!o.ho) o.ho = { legacy: true, by: 'Recorded before the handover step', when: d0, qty: o.qty, transit: '', note: '' };
if (!o.rc) o.rc = { legacy: true, by: 'Recorded before the handover step', when: d0, qty: o.qty };
}
return o;
}
'''

def patch_js(m):
    def rep(a, b, cnt=1):
        nonlocal m
        n = m.count(a)
        if n != cnt: print('JS COUNT', n, 'for', a[:150]); sys.exit(1)
        m = m.replace(a, b)
    rep("csLocCond(loc) {", NORM + "csLocCond(loc) {")
    rep("csReason: M(['Market complaint investigation', 'OOS or OOT investigation',", "csReason: M(['Market complaint investigation', 'OOS or OOT investigation', 'Deviation or laboratory investigation',")
    # seeds: handover and receipt on the example samples, a sample waiting for handover, and a closed withdrawal
    rep("const S = (o) => Object.assign({ run: '', d3: '', pos: '', seal: 'Intact', loadBy: '', loadOn: '', verBy: '', stored: '', insp: [], dest: null, hist: [] }, o);",
        "const S = (o) => { const x = Object.assign({ run: '', d3: '', pos: '', seal: 'Intact', loadBy: '', loadOn: '', verBy: '', stored: '', insp: [], dest: null, hist: [], ho: null, rc: null }, o); if (x.loadOn && !x.ho) { const d = x.moves[0].date; x.ho = { by: x.by, when: d, qty: x.qty, transit: 'Within the label condition', note: 'Sealed, labelled' }; x.rc = { by: x.loadBy, when: d, qty: x.qty }; x.hist = [H(d, x.by, 'Handed over to the control sample store and signed. ' + x.qty + ' ' + x.unit + '.'), H(d, x.loadBy, 'Received and signed. Count ' + x.qty + ' ' + x.unit + ' matches.')].concat(x.hist); } return x; };")
    rep("status: 'Collected, waiting for loading', by: 'P. Nair', moves: [mv('M1', '30 Oct 2026', 'Collected', 60, 'P. Nair', 'Batch PCM-API-2605')], hist: [H('30 Oct 2026', 'P. Nair', 'Collected and signed. 60 g.')] }),",
        "status: 'Sampled, waiting for handover', by: 'P. Nair', moves: [mv('M1', '30 Oct 2026', 'Collected', 60, 'P. Nair', 'Batch PCM-API-2605')], hist: [H('30 Oct 2026', 'P. Nair', 'Sample withdrawn from the batch and signed. 60 g.')] }),")
    rep("status: 'Loaded, waiting for verification', by: 'P. Nair', loadBy: 'A. Rao', loadOn: '31 Oct 2026',", "status: 'Stored, waiting for verification', by: 'P. Nair', loadBy: 'A. Rao', loadOn: '31 Oct 2026',")
    rep("status: 'Issued', qa: 'Head of QA', qaWhen: '19 Oct 2026', issuedBy: 'A. Rao', issued: '20 Oct 2026', note: '' }", "status: 'Closed', qa: 'Head of QA', qaWhen: '19 Oct 2026', issuedBy: 'A. Rao', issued: '20 Oct 2026', note: '', used: 'Both vials tested for appearance and assay; results within specification. Nothing left.', closedBy: 'P. Nair', closed: '24 Oct 2026' }")
    rep("ref: 'OOS-2026-011', just: ''", "ref: 'OOS-2026-0030', just: ''")
    # values
    rep("const S = s.csSamples || [];", "const S = (s.csSamples || []).map((y) => this.csNorm(y)); const ST = this.csSt();")
    rep("const pendW = (x) => W.filter((w) => w.sid === x.id && (w.status === 'Requested' || w.status === 'Approved'));",
        "const pendW = (x) => W.filter((w) => w.sid === x.id && (w.status === 'Requested' || w.status === 'Approved')); const openW = (x) => W.filter((w) => w.sid === x.id && (w.status === 'Requested' || w.status === 'Approved' || w.status === 'Issued'));")
    rep("{ label: 'Waiting for loading or verification', value: S.filter((y) => /waiting/.test(y.status)).length }",
        "{ label: 'Waiting for handover or receipt', value: S.filter((y) => /handover|receipt/.test(y.status)).length }, { label: 'Waiting for storage or verification', value: S.filter((y) => /storage|verification/.test(y.status)).length }")
    rep("status: 'Collected, waiting for loading', by: actor.name,", "status: 'Sampled, waiting for handover', ho: null, rc: null, by: actor.name,")
    rep("'Collected and signed. ' + q", "'Sample withdrawn from the batch and signed. ' + q")
    rep("csMsg: id + ' collected. Retain until ' + this.csRetain(n).untilTxt + '. Load it into storage next.'", "csMsg: id + ' withdrawn from batch ' + batch + '. Retain until ' + this.csRetain(n).untilTxt + '. Hand it over to the control sample store next.'")
    rep("csFilters: ['All', 'Collected, waiting for loading', 'Loaded, waiting for verification', 'Stored', 'Destroyed'].map((k) => ({ label: k === 'All' ? 'All' : k.split(',')[0],",
        "csFilters: ['All'].concat(ST).map((k) => ({ label: k === 'All' ? 'All' : this.csShort(k),")
    rep("status: inspDue(y) ? 'Inspection due' : (destDue(y) ? 'Due for destruction' : y.status.split(',')[0]),", "status: inspDue(y) ? 'Inspection due' : (destDue(y) ? 'Due for destruction' : this.csShort(y.status)),")
    rep("csLoadShow: x.status === 'Collected, waiting for loading',", "csLoadShow: x.status === 'Received, waiting for storage',")
    rep("status: 'Loaded, waiting for verification' }", "status: 'Stored, waiting for verification' }")
    rep("csVerShow: x.status === 'Loaded, waiting for verification',", "csVerShow: x.status === 'Stored, waiting for verification',")
    rep("if (!canRaise) { block(actor.name + ' cannot load samples. It needs the Raise permission.'); return; }",
        "if (!canRaise) { block(actor.name + ' cannot load samples. It needs the Raise permission.'); return; }\nif (x.status !== 'Received, waiting for storage') { block('The sample is stored after it is handed over and received.'); return; }")
    HANDOVER = r'''// handover and receipt
csHoShow: x.status === 'Sampled, waiting for handover', csRcShow: x.status === 'Handed over, waiting for receipt',
csHoLine: 'Taken by ' + x.by + ': ' + x.qty + ' ' + x.unit + ' of batch ' + x.batch + '. The person who took the sample hands it over to the control sample store, sealed and labelled, at ' + p.cond + '.',
csRcLine: x.ho ? 'Handed over by ' + x.ho.by + ' on ' + x.ho.when + ': ' + x.ho.qty + ' ' + x.unit + '. Transfer: ' + x.ho.transit + '. ' + x.ho.note + ' The receiver is a second person who counts the units and checks the seal and the label.' : '',
csTransitOpts: opts(['Within the label condition', 'Outside the label condition'], D.tr || '', 'Transfer condition'), csSetTransit: (e) => { this.setState({ csDec: Object.assign({}, D, { tr: e.target.value }) }); },
csRcCondOpts: opts(['Seal intact, label complete', 'Seal broken or label wrong'], D.rcc || '', 'Condition on receipt'), csSetRcCond: (e) => { this.setState({ csDec: Object.assign({}, D, { rcc: e.target.value }) }); },
csHandover: () => {
if (x.status !== 'Sampled, waiting for handover') { block('The sample is handed over once, after it is taken from the batch.'); return; }
if (actor.name !== x.by) { block('The handover is signed by the person who took the sample, ' + x.by + '.'); return; }
if (!D.tr) { block('Select the condition during the transfer.'); return; }
if (D.tr === 'Outside the label condition') { block('A sample held outside ' + p.cond + ' during the transfer is not representative. Take a new sample from the batch and record a deviation.'); return; }
const q = num(tx.ho); if (isNaN(q) || q !== Math.floor(q)) { block('Enter the number of ' + x.unit + ' handed over.'); return; }
if (q !== b0) { block('The quantity handed over (' + q + ') must be the quantity taken (' + b0 + ' ' + x.unit + ').'); return; }
const note = String(tx.hn || '').trim(); if (note.length < 5) { block('Describe the packing: sealed, labelled, container.'); return; }
const sg = signOk('Performer', 'Performed and recorded', false); if (!sg) return;
this.csTxt = {}; this.setState({ csSamples: setX(x.id, { ho: { by: actor.name, when: today, qty: q, transit: D.tr, note }, status: 'Handed over, waiting for receipt' }, 'Handed over to the control sample store and signed. ' + q + ' ' + x.unit + '. ' + D.tr + '. ' + note), csDec: {}, csMsg: x.id + ' handed over. A second person in the control sample store receives it.', csOk: true });
},
csReceive: () => {
if (x.status !== 'Handed over, waiting for receipt') { block('Nothing is waiting to be received.'); return; }
if (!canRaise) { block(actor.name + ' cannot receive samples. It needs the Raise permission.'); return; }
if (actor.name === x.ho.by || actor.name === x.by) { block('The receiver is a second person, not the one who took or handed over the sample.'); return; }
const q = num(tx.rq); if (isNaN(q)) { block('Enter the number of ' + x.unit + ' counted on receipt.'); return; }
if (q !== x.ho.qty) { block('The count ' + q + ' does not match the ' + x.ho.qty + ' ' + x.unit + ' handed over. Do not receive it: record a deviation and recount with ' + x.ho.by + '.'); return; }
if (!D.rcc) { block('Check the seal and the label.'); return; }
if (D.rcc !== 'Seal intact, label complete') { block('A sample with a broken seal or a wrong label is not received. Take a new sample and record a deviation.'); return; }
const sg = signOk('Receiver', 'Checked, data is accurate and complete', false); if (!sg) return;
this.csTxt = {}; this.setState({ csSamples: setX(x.id, { rc: { by: actor.name, when: today, qty: q }, status: 'Received, waiting for storage' }, 'Received and signed. Count ' + q + ' ' + x.unit + ' matches. Seal intact, label complete.'), csDec: {}, csMsg: x.id + ' received by ' + actor.name + '. Load it into a storage location at ' + p.cond + '.', csOk: true });
},
// loading
'''
    rep("// loading\n", HANDOVER)
    # withdrawals for market complaints, investigations and other reasons
    a = m.index("csWdShow: x.status === 'Stored',")
    b = m.index("csXW: W.filter", a)
    WD = r'''csWdShow: x.status === 'Stored',
csReasonOpts: opts(L('csReason').filter((y) => !/complaint/i.test(y) && !/OOS|OOT|deviation|laborator|analytical/i.test(y)), D.wr || '', 'Reason'), csSetReason: (e) => { this.setState({ csDec: Object.assign({}, D, { wr: e.target.value }) }); },
csMcOpts: opts((s.mcRecs || []).map((y) => ({ v: y.id, l: y.id + ' · ' + String(y.product || y.prod || y.title || y.desc || '').slice(0, 50) + (y.status ? ' · ' + y.status : '') })), D.wm || '', 'Market complaint'), csSetMc: (e) => { this.setState({ csDec: Object.assign({}, D, { wm: e.target.value }) }); },
csInvROpts: opts(L('csReason').filter((y) => /OOS|OOT|deviation|laborator|analytical/i.test(y) && !/complaint/i.test(y)), D.wir || '', 'Kind of investigation'), csSetInvR: (e) => { this.setState({ csDec: Object.assign({}, D, { wir: e.target.value }) }); },
csInvOpts: opts([].concat((s.ooRec || []).map((y) => ({ v: y.id, l: y.id + ' · OOS · ' + y.test + ' ' + y.batchNo })), (s.otRec || []).map((y) => ({ v: y.id, l: y.id + ' · OOT and OOL' })), (s.liRec || []).map((y) => ({ v: y.id, l: y.id + ' · Laboratory investigation' })), (s.dvRecs || []).map((y) => ({ v: y.id, l: y.id + ' · Deviation · ' + y.status })), (s.invRecs || []).map((y) => ({ v: y.id, l: y.id + ' · Investigation · ' + y.status }))), D.wi || '', 'Investigation record'), csSetInv: (e) => { this.setState({ csDec: Object.assign({}, D, { wi: e.target.value }) }); },
csReqMc: () => mkReq('mc'), csReqInv: () => mkReq('inv'), csRequest: () => mkReq('oth'),
'''
    m = m[:a] + WD + m[b:]
    # the request maker is defined before the values of the selected sample
    rep("if (x) {\nconst r = R(x); const b0 = bal(x);", r'''const mkReq = (kind) => {
const x0 = S.find((y) => y.id === s.csSel) || S[0]; if (!x0) return;
if (!canRaise) { block(actor.name + ' cannot request a withdrawal. It needs the Raise permission.'); return; }
if (x0.status !== 'Stored') { block('Only a stored sample can be withdrawn.'); return; }
const pre = { mc: 'm', inv: 'i', oth: 'w' }[kind];
let reason = ''; let ref = '';
if (kind === 'mc') { reason = (L('csReason').find((y) => /complaint/i.test(y)) || 'Market complaint investigation'); ref = D.wm || ''; if (!ref) { block('Select the market complaint.'); return; } const mc = (s.mcRecs || []).find((y) => y.id === ref); if (!mc) { block(ref + ' is not a complaint in Market complaints.'); return; } if (/closed/i.test(mc.status || '')) { block(ref + ' is closed. A sample is withdrawn only for an open complaint.'); return; } }
else if (kind === 'inv') { reason = D.wir || ''; if (!reason) { block('Select the kind of investigation.'); return; } ref = D.wi || ''; if (!ref) { block('Select the investigation record.'); return; } }
else { reason = D.wr || ''; if (!reason) { block('Select the reason for the withdrawal.'); return; } ref = String(tx.wf || '').trim(); if (ref.length < 3) { block('Enter the reference: the request, recall or case number.'); return; } }
const p0 = prodOf(x0.prod) || { full: 1 }; const b1 = bal(x0);
const q = num(tx[pre + 'q']); if (isNaN(q) || q < 1 || q !== Math.floor(q)) { block('Enter the quantity as a whole number.'); return; }
const free = b1 - pendW(x0).reduce((a2, w) => a2 + w.qty, 0); if (q > free) { block('Only ' + free + ' ' + x0.unit + ' are free to request.'); return; }
const left = free - q; const one = p0.full; const just = String(tx[pre + 'j'] || '').trim();
if (left < one && just.length < 10) { block('After this withdrawal ' + left + ' ' + x0.unit + ' would remain, less than one full test (' + one + ' ' + x0.unit + '). Enter a justification of at least 10 characters. QA decides.'); return; }
const sg = signOk('Performer', 'Performed and recorded', false); if (!sg) return;
const id = 'CSW-' + String(now.getFullYear()).slice(2) + '-' + ('000' + (s.csWNext || 3)).slice(-4);
this.csTxt = {}; this.setState({ csW: W.concat([{ id, sid: x0.id, qty: q, reason, ref, just, by: actor.name, when: today, status: 'Requested', qa: '', qaWhen: '', issuedBy: '', issued: '', note: '', used: '', closedBy: '', closed: '' }]), csWNext: (s.csWNext || 3) + 1, csSamples: setX(x0.id, {}, 'Withdrawal ' + id + ' of ' + q + ' ' + x0.unit + ' requested for ' + ref + ' (' + reason.toLowerCase() + ') and signed.'), csDec: {}, csMsg: id + ' requested for ' + ref + '. QA approves it before the store issues it.', csOk: true });
};
if (x) {
const r = R(x); const b0 = bal(x);''')
    rep("if (pendW(x).length) { block(pendW(x)[0].id + ' is still open. Close it first.'); return; }", "if (openW(x).length) { block(openW(x)[0].id + ' is still open. Close it first.'); return; }")
    rep("csMoves: x.moves.slice().reverse().map((m) => ({ date: m.date, type: m.type,", "csMoves: x.moves.slice().map((m) => ({ date: m.date, type: m.type === 'Collected' ? 'Sampled from batch' : m.type,")
    rep("csHist: x.hist.slice().reverse()", r'''csHist: x.hist.slice(),
csPath: (() => {
const P2 = []; const st = (t, c) => ({ state: t, style: c, box: t === 'Now' ? 'background:#EEF3F1' : '' });
const i0 = ST.indexOf(x.status); const leg = (y) => y && y.legacy;
const wMc = W.filter((w) => w.sid === x.id && /complaint/i.test(w.reason)); const wInv = W.filter((w) => w.sid === x.id && /OOS|OOT|deviation|laborator|analytical/i.test(w.reason)); const wOth = W.filter((w) => w.sid === x.id && wMc.indexOf(w) < 0 && wInv.indexOf(w) < 0);
const wl = (arr) => arr.length ? arr.map((w) => w.id + ' ' + w.ref + ' (' + w.qty + ' ' + x.unit + ', ' + w.status.toLowerCase() + ')').join('; ') : 'None';
const add = (n, title, s0, line) => P2.push(Object.assign({ n, title, line }, s0));
add('1', 'Sample withdrawal from the batch', st('Done', ok), 'By ' + x.by + ', ' + ((x.moves[0] || {}).date || '') + ': ' + x.qty + ' ' + x.unit + ' of batch ' + x.batch + (x.run ? ', ' + x.run : '') + '.');
add('2', 'Handover to the control sample store', x.rc ? st('Done', ok) : (i0 <= 1 ? st('Now', info) : st('Waiting', grey)), x.rc ? (leg(x.rc) ? 'Recorded before the handover step.' : 'Handed over by ' + x.ho.by + ', received by ' + x.rc.by + ' on ' + x.rc.when + '. Count ' + x.rc.qty + '.') : (x.ho ? 'Handed over by ' + x.ho.by + '. Waiting for a second person to receive it.' : 'The person who took the sample hands it over; a second person receives it.'));
add('3', 'Storage', x.verBy ? st('Done', ok) : (i0 === 2 || i0 === 3 ? st('Now', info) : st('Waiting', grey)), x.loc ? x.loc + ', ' + x.pos + '. Loaded by ' + x.loadBy + (x.verBy ? ', verified by ' + x.verBy + ', ' + x.stored : ', waiting for verification by a second person') + '.' : 'At ' + p.cond + ', with a second person verifying.');
add('4', 'Inspection', !r.insp ? st('Not needed', grey) : (x.status === 'Stored' ? (inspDue(x) ? st('Overdue', warn) : st('Ongoing', ok)) : (x.status === 'Destroyed' ? st('Done', ok) : st('Waiting', grey))), !r.insp ? 'Not needed for this category.' : x.insp.length + ' inspection' + (x.insp.length === 1 ? '' : 's') + (x.insp.length ? ', last ' + x.insp[x.insp.length - 1].when + ' (' + x.insp[x.insp.length - 1].result.toLowerCase() + ')' : '') + (ni ? '. Next due ' + this.lbFmt(ni) : '') + '.');
add('5', 'Withdrawal for market complaints', wMc.length ? st(wMc.some((w) => w.status !== 'Closed' && w.status !== 'Rejected') ? 'Open' : 'Done', wMc.some((w) => w.status !== 'Closed' && w.status !== 'Rejected') ? info : ok) : st('As needed', grey), wl(wMc));
add('6', 'Withdrawal for investigations', wInv.length || wOth.length ? st(wInv.concat(wOth).some((w) => w.status !== 'Closed' && w.status !== 'Rejected') ? 'Open' : 'Done', wInv.concat(wOth).some((w) => w.status !== 'Closed' && w.status !== 'Rejected') ? info : ok) : st('As needed', grey), wl(wInv.concat(wOth)));
add('7', 'Destruction', x.dest ? st('Done', ok) : (destDue(x) ? st('Due', warn) : st('Waiting', grey)), x.dest ? x.dest.when + ', ' + x.dest.qty + ' ' + x.unit + ', ' + x.dest.method + ', by ' + x.dest.by + ', witness ' + x.dest.witness + '.' : 'After ' + r.untilTxt + ', by QA with a witness.');
return P2;
})()''')
    # withdrawals: record the use
    rep("canQa: w.status === 'Requested', canIssue: w.status === 'Approved',", r'''canQa: w.status === 'Requested', canIssue: w.status === 'Approved', canClose: w.status === 'Issued', uid: 'cs-wu-' + w.id, uval: tx['wu' + w.id] || '', setU: (e) => { this.csTxt['wu' + w.id] = e.target.value; },
close: () => {
if (w.status !== 'Issued') { block(w.id + ' is not issued.'); return; }
if (actor.name !== w.by && !canRev) { block('The use is recorded by the requester, ' + w.by + ', or a reviewer.'); return; }
const u = String(tx['wu' + w.id] || '').trim(); if (u.length < 10) { block('Record how the sample was used and what happened to any left over, at least ten characters. A withdrawn sample never goes back into storage.'); return; }
const sg = signOk('Performer', 'Performed and recorded', false); if (!sg) return;
this.csTxt = {}; this.setState({ csW: W.map((z) => (z.id === w.id ? Object.assign({}, z, { status: 'Closed', used: u, closedBy: actor.name, closed: today }) : z)), csSamples: S.map((z) => (z.id === w.sid ? Object.assign({}, z, { hist: z.hist.concat([{ when: today, who: actor.name, text: w.id + ' closed and signed. Use: ' + u }]) }) : z)), csMsg: w.id + ' closed. The use is on record against ' + w.ref + '.', csOk: true });
},''')
    rep("+ (w.issued ? '. Issued by ' + w.issuedBy + ', ' + w.issued : '')", "+ (w.issued ? '. Issued by ' + w.issuedBy + ', ' + w.issued : '') + (w.closed ? '. Used: ' + w.used + ' Closed by ' + w.closedBy + ', ' + w.closed : '')")
    rep("style: w.status === 'Issued' ? ok : (w.status === 'Rejected' ? grey : (w.status === 'Approved' ? info : warn))", "style: w.status === 'Closed' || w.status === 'Issued' ? ok : (w.status === 'Rejected' ? grey : (w.status === 'Approved' ? info : warn))")
    rep("S.forEach((y) => { if (y.status === 'Collected, waiting for loading') att.push({ id: y.id, text: 'Waiting for loading', style: info }); if (y.status === 'Loaded, waiting for verification') att.push({ id: y.id, text: 'Loading to be verified by a second person', style: info });",
        "S.forEach((y) => { if (y.status === 'Sampled, waiting for handover') att.push({ id: y.id, text: 'Waiting for the handover by ' + y.by, style: info }); if (y.status === 'Handed over, waiting for receipt') att.push({ id: y.id, text: 'Waiting for receipt by a second person', style: info }); if (y.status === 'Received, waiting for storage') att.push({ id: y.id, text: 'Waiting for storage', style: info }); if (y.status === 'Stored, waiting for verification') att.push({ id: y.id, text: 'Storage to be verified by a second person', style: info });")
    rep("W.filter((w) => w.status === 'Approved').forEach((w) => att.push({ id: w.id, text: 'Approved withdrawal waiting to be issued', style: info }));",
        "W.filter((w) => w.status === 'Approved').forEach((w) => att.push({ id: w.id, text: 'Approved withdrawal waiting to be issued', style: info })); W.filter((w) => w.status === 'Issued').forEach((w) => att.push({ id: w.id, text: 'Issued for ' + w.ref + ': record the use', style: info }));")
    rep("grp('Samples by status', ['Collected, waiting for loading', 'Loaded, waiting for verification', 'Stored', 'Destroyed'].map((k) => ({ label: k.split(',')[0],", "grp('Samples by status', ST.map((k) => ({ label: this.csShort(k),")
    rep("['bt', 'run', 'd1', 'd2', 'd3', 'qt', 'pos', 'vc', 'io', 'id', 'wf', 'wq', 'wj']", "['bt', 'run', 'd1', 'd2', 'd3', 'qt', 'pos', 'vc', 'io', 'id', 'wf', 'wq', 'wj', 'mq', 'mj', 'iq', 'ij', 'ho', 'hn', 'rq']")
    rep("grp('Samples by location',", "grp('Withdrawals by reason', L('csReason').map((k) => ({ label: k, value: W.filter((w) => w.reason === k).length })), '#7C3AED'), grp('Samples by location',")
    # module dashboard stages, reports, SQL catalogue
    rep("['d1'], [], ['stored'], ['Collected, waiting for loading', 'Loaded, waiting for verification', 'Stored', 'Destroyed'], ['Stored', 'Destroyed'])",
        "['d1'], [], ['stored'], ['Sampled, waiting for handover', 'Handed over, waiting for receipt', 'Received, waiting for storage', 'Stored, waiting for verification', 'Stored', 'Destroyed'], ['Stored', 'Destroyed'])")
    rep("{ const css = s.csSamples || [];", "{ const css = (s.csSamples || []).map((x) => this.csNorm(x));")
    rep("add('cs4', 'Control samples', 'Control sample withdrawals', 'Every withdrawal request with reason, reference, quantity, QA decision and issue.', ['Withdrawal', 'Sample', 'Quantity', 'Reason', 'Reference', 'Justification', 'Requested by', 'Requested', 'Status', 'QA', 'QA date', 'Issued by', 'Issued'], csw.map((w) => [w.id, w.sid, w.qty, w.reason, w.ref, w.just, w.by, w.when, w.status, w.qa, w.qaWhen, w.issuedBy, w.issued]));",
        "add('cs4', 'Control samples', 'Control sample withdrawals', 'Every withdrawal for a market complaint, an investigation or another reason, with the reference, quantity, QA approval, issue and the recorded use.', ['Withdrawal', 'Sample', 'Quantity', 'Reason', 'Reference', 'Justification', 'Requested by', 'Requested', 'Status', 'QA', 'QA date', 'Issued by', 'Issued', 'Use', 'Closed by', 'Closed'], csw.map((w) => [w.id, w.sid, w.qty, w.reason, w.ref, w.just, w.by, w.when, w.status, w.qa, w.qaWhen, w.issuedBy, w.issued, w.used || '', w.closedBy || '', w.closed || '']));\nadd('cs7', 'Control samples', 'Control sample handover register', 'Each sample taken from a batch, handed over to the control sample store and received by a second person, with the counts and the transfer condition.', ['Sample', 'Product or material', 'Batch', 'Taken by', 'Quantity', 'Handed over by', 'Handed over', 'Transfer', 'Received by', 'Received', 'Count on receipt'], css.map((x) => [x.id, x.prod, x.batch, x.by, x.qty, x.ho ? x.ho.by : '', x.ho ? x.ho.when : '', x.ho ? x.ho.transit : '', x.rc ? x.rc.by : '', x.rc ? x.rc.when : '', x.rc ? x.rc.qty : '']));")
    C = lambda p, n, t, l: {"path": p, "name": n, "t": t, "len": l}
    addS = [C(["ho", "by"], "handed_over_by", "text", 40), C(["ho", "when"], "handed_over_on", "date", 11), C(["ho", "qty"], "handed_over_qty", "int", 4), C(["ho", "transit"], "transfer_condition", "text", 30), C(["ho", "note"], "handover_note", "text", 200), C(["rc", "by"], "received_by", "text", 40), C(["rc", "when"], "received_on", "date", 11), C(["rc", "qty"], "received_qty", "int", 4)]
    addW = [C(["used"], "used", "text", 300), C(["closedBy"], "closed_by", "text", 40), C(["closed"], "closed_on", "date", 11)]
    rep('{"path":["moves"],"name":"moves","t":"json","len":234}],"csW":[', '{"path":["moves"],"name":"moves","t":"json","len":234},' + ','.join(json.dumps(x, separators=(',', ':')) for x in addS) + '],"csW":[')
    rep('{"path":["issued"],"name":"issued","t":"date","len":11},{"path":["note"],"name":"note","t":"text","len":0}]', '{"path":["issued"],"name":"issued","t":"date","len":11},{"path":["note"],"name":"note","t":"text","len":0},' + ','.join(json.dumps(x, separators=(',', ':')) for x in addW) + ']')
    rep("status: w.status, style: w.status === 'Issued' ? ok : (w.status === 'Rejected' ? grey : info) }))", "status: w.status, style: w.status === 'Issued' || w.status === 'Closed' ? ok : (w.status === 'Rejected' ? grey : info) }))")
    return m

def card(show, title, note, body, btn):
    return (f'<sc-if value="{{{{{show}}}}}" hint-placeholder-val="{{{{false}}}}"><div class="card pad" style="display:flex;flex-direction:column;gap:12px;border-left:4px solid #0E6B5B"><h2 class="h2">{title}</h2><div class="muted" style="font-size:13px">{note}</div>'
            f'<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">{body}{btn}</div></div></sc-if>')
def sel(i, l, opts, st, flex='1 1 220px'):
    return f'<div style="flex:{flex};min-width:0;display:flex;flex-direction:column;gap:4px"><label for="{i}" class="lbl">{l}</label><select id="{i}" class="inp" onChange="{{{{{st}}}}}"><sc-for list="{{{{{opts}}}}}" as="o" hint-placeholder-count="4"><option value="{{{{o.value}}}}" selected="{{{{o.selected}}}}">{{{{o.label}}}}</option></sc-for></select></div>'
def inp(i, l, k, ph='', flex='1 1 140px'):
    return f'<div style="flex:{flex};min-width:0;display:flex;flex-direction:column;gap:4px"><label for="{i}" class="lbl">{l}</label><input id="{i}" type="text" class="inp" placeholder="{ph}" value="{{{{csV{k}}}}}" onChange="{{{{csS{k}}}}}"></div>'
def btn(lbl, h): return f'<button type="button" class="btnp" onClick="{{{{{h}}}}}">{lbl}</button>'

def patch_tpl(m):
    a = m.index('<sc-if value="{{isCsm}}"'); b = m.index('<sc-if value="{{isCbk}}"', a)
    t = m[a:b]
    def rep(x, y):
        nonlocal t
        n = t.count(x)
        if n != 1: print('TPL COUNT', n, x[:120]); sys.exit(1)
        t = t.replace(x, y)
    i = t.index('<div class="muted">', t.index('Control samples</h1>')); j = t.index('</div>', i)
    t = t[:i] + '<div class="muted">The life of a reference or retention sample, in date order: 1. sample withdrawal from the batch, 2. handover to the control sample store and receipt by a second person, 3. storage at the label condition with a second person verifying, 4. inspection every year for finished products, 5. withdrawal for market complaints, 6. withdrawal for investigations, each approved by QA and closed with the recorded use, and 7. destruction after the retention period by QA with a witness. The retention period is the longest of the guidelines of the markets the batch is released for: 21 CFR 211.170 and 600.13, EU GMP Annex 19, ICH Q7, WHO GMP and the revised Schedule M.' + t[j:]
    rep('Collect a control sample</button>', 'Record a sample withdrawal from a batch</button>')
    rep('<h2 class="h2">Collect a control sample</h2>', '<h2 class="h2">1. Sample withdrawal from the batch</h2>')
    rep('Sign and collect', 'Sign the sample withdrawal')
    PATH = ('<div class="card pad" style="display:flex;flex-direction:column;gap:4px"><h2 class="h2">Sample lifecycle, in date order</h2>'
            '<sc-for list="{{csPath}}" as="p" hint-placeholder-count="7"><div class="row" style="{{p.box}}"><span class="mono" style="flex:0 0 24px">{{p.n}}</span><div style="flex:1 1 260px;min-width:0"><div style="font-weight:500">{{p.title}}</div><div class="muted" style="font-size:12px">{{p.line}}</div></div><span class="chip" style="{{p.style}}">{{p.state}}</span></div></sc-for></div>')
    HO = card('csHoShow', '2. Handover to the control sample store', '{{csHoLine}}', sel('cs-tr', 'Condition during the transfer', 'csTransitOpts', 'csSetTransit') + inp('cs-ho', 'Quantity handed over', 'ho', '') + inp('cs-hn', 'Packing', 'hn', 'Sealed bag, labelled', '2 1 240px'), btn('Sign the handover', 'csHandover'))
    RC = card('csRcShow', '2. Receipt by the control sample store', '{{csRcLine}}', inp('cs-rq', 'Count on receipt', 'rq', '') + sel('cs-rcc', 'Seal and label', 'csRcCondOpts', 'csSetRcCond', '2 1 240px'), btn('Sign the receipt', 'csReceive'))
    rep('<sc-if value="{{csLoadShow}}"', PATH + HO + RC + '<sc-if value="{{csLoadShow}}"')
    rep('<h2 class="h2">Load into storage</h2>', '<h2 class="h2">3. Storage: load into the storage location</h2>')
    rep('<h2 class="h2">Verify the loading</h2>', '<h2 class="h2">3. Storage: verification by a second person</h2>')
    rep('Annual visual inspection</h2>', '4. Inspection: annual visual examination</h2>')
    i = t.index('<sc-if value="{{csWdShow}}"'); j = t.index('<sc-if value="{{csDestShow}}"')
    old = t[i:j]; k = old.index('<sc-if value="{{csHasXW}}"'); xw = old[k:old.rindex('</div></sc-if>')]
    MC = card('csWdShow', '5. Withdrawal for a market complaint', 'Select the open complaint the sample is needed for. QA approves the withdrawal, the store issues it, and the requester records the use. If less than one full test would remain, a justification is needed.',
              sel('cs-wm', 'Market complaint', 'csMcOpts', 'csSetMc', '2 1 300px') + inp('cs-mq', 'Quantity', 'mq', '2', '1 1 100px') + inp('cs-mj', 'Justification (if little remains)', 'mj', '', '2 1 240px'), btn('Sign the request for the complaint', 'csReqMc'))
    IV = card('csWdShow', '6. Withdrawal for an investigation', 'For an OOS, OOT, laboratory investigation, deviation or investigation already in eQMS. The same approval, issue and recorded use apply.',
              sel('cs-wir', 'Kind of investigation', 'csInvROpts', 'csSetInvR') + sel('cs-wi', 'Investigation record', 'csInvOpts', 'csSetInv', '2 1 300px') + inp('cs-iq', 'Quantity', 'iq', '2', '1 1 100px') + inp('cs-ij', 'Justification (if little remains)', 'ij', '', '2 1 240px'), btn('Sign the request for the investigation', 'csReqInv'))
    OT = card('csWdShow', 'Other withdrawal: regulatory request, recall or suspected counterfeit', 'Enter the reference of the request or case.',
              sel('cs-wr', 'Reason', 'csReasonOpts', 'csSetReason') + inp('cs-wf', 'Reference', 'wf', 'Request or case number', '1 1 220px') + inp('cs-wq', 'Quantity', 'wq', '2', '1 1 100px') + inp('cs-wj', 'Justification (if little remains)', 'wj', '', '2 1 240px'), btn('Sign the request', 'csRequest'))
    XW = '<sc-if value="{{csHasXW}}" hint-placeholder-val="{{false}}"><div class="card pad" style="display:flex;flex-direction:column;gap:6px"><h2 class="h2">Withdrawals of this sample</h2>' + xw[xw.index('<sc-for'):xw.rindex('</sc-if>')] + '</div></sc-if>'
    t = t[:i] + MC + IV + OT + XW + t[j:]
    rep('Destroy after the retention period</h2>', '7. Destruction after the retention period</h2>')
    rep('<h2 class="h2">Movements</h2>', '<h2 class="h2">Movements, in date order</h2>')
    i = t.index('<sc-for list="{{csHist}}"'); h = t.rindex('<h2', 0, i); e = t.index('</h2>', h)
    t = t[:h] + t[h:e].replace('History', 'History, in date order') + t[e:]
    rep('<sc-if value="{{w.canIssue}}" hint-placeholder-val="{{false}}"><button type="button" class="btnp" style="height:32px;font-size:12px" onClick="{{w.issue}}">Issue the sample</button></sc-if>',
        '<sc-if value="{{w.canIssue}}" hint-placeholder-val="{{false}}"><button type="button" class="btnp" style="height:32px;font-size:12px" onClick="{{w.issue}}">Issue the sample</button></sc-if><sc-if value="{{w.canClose}}" hint-placeholder-val="{{false}}"><input id="{{w.uid}}" type="text" class="inp" style="flex:2 1 260px;height:32px" placeholder="How it was used, what was left over" aria-label="Use of the issued sample" value="{{w.uval}}" onChange="{{w.setU}}"><button type="button" class="btnp" style="height:32px;font-size:12px" onClick="{{w.close}}">Record the use and close</button></sc-if>')
    for x0, y0 in [('onClick="{{w.approve}}">Approve withdrawal</button>', 'onClick="{{w.approve}}">Approve {{w.id}}</button>'), ('onClick="{{w.reject}}">Reject withdrawal</button>', 'onClick="{{w.reject}}">Reject {{w.id}}</button>'), ('onClick="{{w.issue}}">Issue the sample</button>', 'onClick="{{w.issue}}">Issue {{w.id}}</button>'), ('onClick="{{w.close}}">Record the use and close</button>', 'onClick="{{w.close}}">Record the use and close {{w.id}}</button>')]:
        rep(x0, y0)
    return m[:a] + t + m[b:]

if __name__ == '__main__':
    for src, dst in [(P + 'Main_b54.html', P + 'Main_b55.html'), (P + 'eQMS_full_b54.html', P + 'eQMS_full_b55.html')]:
        m = open(src).read(); m = patch_js(m); m = patch_tpl(m); open(dst, 'w').write(m); print('patched', dst)
