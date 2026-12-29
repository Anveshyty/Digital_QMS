// ---- b69: action items at every stage (approved before work, verified after) and effectiveness verification after closure, for the quality modules
axMap() {
const st = (r) => String((r && r.status) || '');
const cl = (r) => st(r) === 'Closed';
return {
dvr: { mod: 'Deviations', list: 'dvRecs', sel: 'dvSel', msg: 'dvMsg', ok: 'dvOk', closed: cl, eff: true, dead: (r) => /withdrawn|cancelled|rejected/i.test(st(r)) },
inv: { mod: 'Investigations', list: 'invRecs', sel: 'invSel', msg: 'invMsg', ok: 'invOk', closed: (r) => st(r) === 'Approved', eff: true, dead: (r) => /withdrawn|cancelled/i.test(st(r)) },
crr: { mod: 'CAPA', list: 'crRecs', sel: 'crSel', msg: 'crMsg', ok: 'crOk', closed: cl, eff: false, dead: (r) => /cancelled|rejected/i.test(st(r)) },
oos: { mod: 'Out of specification', list: 'ooRec', sel: 'ooSel', msg: 'ooMsg', ok: 'ooOk', closed: cl, eff: true, dead: (r) => /cancelled/i.test(st(r)) },
oot: { mod: 'OOT and OOL', list: 'otRec', sel: 'otSel', msg: 'otMsg', ok: 'otOk', closed: cl, eff: true, dead: (r) => /cancelled/i.test(st(r)) },
lin: { mod: 'Laboratory investigations', list: 'liRec', sel: 'liSel', msg: 'liMsg', ok: 'liOk', closed: cl, eff: true, dead: (r) => /cancelled/i.test(st(r)) },
mc: { mod: 'Complaints', list: 'mcRecs', sel: 'mcSel', msg: 'mcMsg', ok: 'mcOk', closed: cl, eff: true, dead: (r) => /withdrawn|cancelled/i.test(st(r)) },
rc: { mod: 'Recalls', list: 'rcRecs', sel: 'rcSel', msg: 'rcMsg', ok: 'rcOk', closed: cl, eff: false, dead: (r) => /cancelled|rejected/i.test(st(r)) }
};
}
axAll(rec) { return (this.state.axAct || []).filter((a) => a.rec === rec); }
axOpenOf(rec) { return this.axAll(rec).filter((a) => ['Proposed', 'Approved', 'Done'].indexOf(a.status) >= 0); }
axOpenMsg(view, rec) {
const o = this.axOpenOf(rec); if (!o.length) return '';
const w = { Proposed: 'waiting for approval', Approved: 'not done', Done: 'waiting for verification' };
return rec + ' has action items still open: ' + o.map((a) => a.id + ' (' + w[a.status] + ')').join(', ') + '. Approve or reject, complete and verify them first.';
}
axEffOf(rec) { return (this.state.axEff || []).filter((e) => e.rec === rec).slice(-1)[0] || null; }
axStatusText(a) {
if (a.status === 'Proposed') return 'Waiting for approval';
if (a.status === 'Approved') return 'Approved, open';
if (a.status === 'Done') return 'Done, waiting for verification';
if (a.status === 'Verified') return 'Verified';
return a.status;
}
axSign(actor, need, comReq, say) {
if (need === 'Performed and recorded') { const tg = this.alTrainGap(actor.name); if (tg) { say('Blocked. ' + tg, false); return null; } }
const esP = this.esTake(); if (!esP && this.esOpen(need, comReq)) return null;
if (!esP) { say('Blocked. Sign at the step: press the button again to open the signature panel.', false); return null; }
const cm = String(esP.c || '').trim(); const pw = String(esP.p || ''); const mean = esP.m || '';
if (comReq && cm.length < 5) { say('Blocked. Enter the comment, at least five characters.', false); return null; }
if (!mean) { say('Blocked. Select the meaning of the signature.', false); return null; }
if (mean !== need) { say('Blocked. The meaning ' + mean + ' does not match this step. Choose ' + need + '.', false); return null; }
if (!pw) { say('Blocked. Enter your password to sign.', false); return null; }
if (!this.uaPwOk(actor.name, pw)) { say('Blocked. Signature failed for ' + actor.name + '. The password is not correct.', false); return null; }
this.esDone(); this.es2nd = Date.now(); const g = { who: actor.name, meaning: mean, comment: cm, when: this.alStamp(), stamp: this.alStampS() + ' (' + this.alTz() + ')' }; this.axLastSig = g; return g;
}
axSeedAct() {
return [{ id: 'ACT-2026-0001', mod: 'Deviations', view: 'dvr', rec: 'DEV-2026-0138', desc: 'Check the line clearance records of the next ten filling batches for the second-person signature.', owner: 'R. Iyer', due: '15 Jan 2027', phase: 'After closure', status: 'Approved', by: 'Head of QA', on: '20 Nov 2026', ap: { who: 'S. Menon', when: '21 Nov 2026 10:05', comment: 'Needed as evidence for the effectiveness verification.' }, done: null, ver: null, rej: null, hist: [{ when: '20 Nov 2026 09:40', who: 'Head of QA', text: 'Proposed after closure.' }, { when: '21 Nov 2026 10:05', who: 'S. Menon', text: 'Approved. Signed: Approved for use.' }] }];
}
axSeedEff() {
return [{ id: 'EFV-2026-0001', mod: 'Deviations', view: 'dvr', rec: 'DEV-2026-0138', crit: 'No repeat of a missed line clearance signature in the next ten filling batches.', due: '20 Dec 2026', verifier: 'K. Reddy', status: 'Planned', by: 'Head of QA', on: '20 Nov 2026', res: '', ev: '', follow: '', recBy: '', recOn: '', apBy: '', apOn: '', hist: [{ when: '20 Nov 2026 09:30', who: 'Head of QA', text: 'Effectiveness verification planned, due 20 Dec 2026, verifier K. Reddy. Signed: Approved for use.' }] }];
}
axVals(c) {
const { actor, can } = c; const s = this.state; const tx = this.axTxt || (this.axTxt = {});
const M = this.axMap()[s.view]; const out = { axShow: false, axEffShow: false };
if (!M || !actor) return out;
const list = s[M.list] || []; const r = list.find((x) => x.id === s[M.sel]) || list[0];
if (!r || !r.id) return out;
const F = s.axF || {}; const now = new Date(); now.setHours(0, 0, 0, 0); const today = this.lbFmt(now);
const ok = 'background:#D9F0E1;color:#14562F'; const warn = 'background:#FBEBD3;color:#7A3A06'; const info = 'background:#DEE8F6;color:#1F4478'; const grey = 'background:#E6ECE9;color:#3E4B47';
const put = (q) => { const g = this.axLastSig; if (g && typeof q[M.msg] === 'string' && !/^Blocked/.test(q[M.msg])) { this.axLastSig = null; q[M.msg] = q[M.msg] + ' Signed electronically by ' + g.who + ' on ' + g.stamp + ': ' + g.meaning + '.'; q.alSigLog = (this.state.alSigLog || []).concat([{ when: g.stamp, who: g.who, mod: M.mod, kind: 'Signed', text: g.meaning + '. ' + q[M.msg].slice(0, 140) }]); } this.setState(q); };
const say = (m, good) => { const q = {}; q[M.msg] = m; q[M.ok] = good !== false; put(q); };
const closed = !!M.closed(r); const dead = !!M.dead(r);
const acts = this.axAll(r.id); const eff = M.eff ? this.axEffOf(r.id) : null;
const users = (s.rmUsers || []).filter((u) => u.active && u.dept !== 'External');
const people = users.filter((u) => can(u, 'execute') || can(u, 'review')).map((u) => u.name);
const internal = actor.dept !== 'External';
const mayPropose = internal && (can(actor, 'raise') || can(actor, 'execute') || can(actor, 'review') || can(actor, 'approveQa'));
const effLocked = eff && /^Verified|^Not required/.test(eff.status);
const addOk = !dead && mayPropose && !(closed && M.eff && effLocked);
const isoD = (v) => { const p = String(v || '').split('-'); if (p.length !== 3) return null; const d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? null : d; };
const yr = now.getFullYear(); const nx = s.axNext || { a: 2, e: 2 };
const nid = (k, pre) => pre + '-' + yr + '-' + ('000' + (nx[k] || 1)).slice(-4);
const setA = (id, patch, text, msg2, extra) => { const all = (s.axAct || []).map((a) => (a.id === id ? Object.assign({}, a, patch, { hist: a.hist.concat([{ when: this.alStamp(), who: actor.name, text }]) }) : a)); const q = Object.assign({ axAct: all, axF: Object.assign({}, F, { act: '' }) }, extra || {}); q[M.msg] = msg2; q[M.ok] = true; put(q); };
const aSel = acts.find((a) => a.id === F.act);
const late = (a) => ['Approved', 'Proposed'].indexOf(a.status) >= 0 && a.due && this.cxPd(a.due) < now;
const selOpts = (arr, cur, ph) => [{ value: '', label: ph, selected: !cur }].concat(arr.map((x) => ({ value: x.v, label: x.l, selected: x.v === cur })));
Object.assign(out, {
axShow: true, axTitle: 'Action items of ' + r.id,
axNote: 'Action items can be added at any stage, also after approval and after closure. A new item is approved by a QA approver before work starts, done by its owner with evidence, and verified by a QA approver. ' + (closed ? r.id + ' is closed: open items block the effectiveness verification.' : 'Open items block the closure of ' + r.id + '.'),
axNone: acts.length === 0,
axRows: acts.map((a) => ({ id: a.id, desc: a.desc, meta: 'Owner ' + a.owner + ' · due ' + a.due + ' · ' + a.phase.toLowerCase() + ' · proposed by ' + a.by + ', ' + a.on + (a.ap ? ' · approved by ' + a.ap.who : '') + (a.rej ? ' · rejected by ' + a.rej.who + ': ' + a.rej.comment : '') + (a.done ? ' · done by ' + a.done.who + ', ' + a.done.when + ': ' + a.done.note + (a.done.link ? ' (' + a.done.link + ')' : '') : '') + (a.ver ? ' · verified by ' + a.ver.who + ', ' + a.ver.when : ''), st: late(a) ? this.axStatusText(a) + ', overdue' : this.axStatusText(a), style: a.status === 'Verified' ? ok : (a.status === 'Rejected' ? grey : (late(a) || a.status === 'Proposed' ? warn : info)) })),
axAddShow: addOk,
axOwnerOpts: selOpts(people.map((p) => ({ v: p, l: p })), F.owner || '', 'Action owner'), axSetOwner: (e) => { this.setState({ axF: Object.assign({}, F, { owner: e.target.value }) }); },
axDescVal: tx.d || '', axSetDesc: (e) => { this.axTxt.d = e.target.value; }, axDueVal: tx.du || '', axSetDue: (e) => { this.axTxt.du = e.target.value; },
axPropose: () => {
if (dead) { say('Blocked. ' + r.id + ' is ' + String(r.status).toLowerCase() + '. No action items can be added.', false); return; }
if (!mayPropose) { say('Blocked. ' + actor.name + ' cannot propose action items. It needs the Raise, Execute, Review or QA approver permission.', false); return; }
if (closed && M.eff && effLocked) { say('Blocked. The effectiveness verification of ' + r.id + ' is already approved. Raise a new record for further work.', false); return; }
const ds = String(tx.d || '').trim(); if (ds.length < 8) { say('Blocked. Describe the action, at least eight characters.', false); return; }
if (!F.owner) { say('Blocked. Select the action owner.', false); return; }
const dd = isoD(tx.du); if (!dd) { say('Blocked. Select the due date.', false); return; } if (dd < now) { say('Blocked. The due date cannot be in the past.', false); return; }
const sg = this.axSign(actor, 'Authored and submitted', false, say); if (!sg) return;
const id = nid('a', 'ACT'); this.axTxt.d = ''; this.axTxt.du = '';
const a = { id, mod: M.mod, view: s.view, rec: r.id, desc: ds, owner: F.owner, due: this.lbFmt(dd), phase: closed ? 'After closure' : 'Before closure', stage: String(r.status || ''), status: 'Proposed', by: actor.name, on: today, ap: null, done: null, ver: null, rej: null, hist: [{ when: sg.when, who: actor.name, text: 'Proposed at ' + String(r.status || '').toLowerCase() + '. Signed: ' + sg.meaning + '.' }] };
const q = { axAct: (s.axAct || []).concat([a]), axNext: Object.assign({}, nx, { a: (nx.a || 1) + 1 }), axF: Object.assign({}, F, { owner: '', act: id }) };
q[M.msg] = r.id + ': action item ' + id + ' proposed by ' + actor.name + (closed ? ' after closure' : ' at ' + String(r.status || '').toLowerCase()) + ', owner ' + a.owner + ', due ' + a.due + '. Waiting for approval by a QA approver.'; q[M.ok] = true;
put(q);
},
axDecShow: acts.some((a) => ['Proposed', 'Approved', 'Done'].indexOf(a.status) >= 0),
axActOpts: selOpts(acts.filter((a) => ['Proposed', 'Approved', 'Done'].indexOf(a.status) >= 0).map((a) => ({ v: a.id, l: a.id + ' · ' + this.axStatusText(a) + ' · ' + a.desc.slice(0, 50) + ' (' + a.owner + ')' })), F.act || '', 'Action item'), axSetAct: (e) => { this.setState({ axF: Object.assign({}, F, { act: e.target.value }) }); },
axEvVal: tx.ev || '', axSetEv: (e) => { this.axTxt.ev = e.target.value; }, axLinkVal: tx.lk || '', axSetLink: (e) => { this.axTxt.lk = e.target.value; },
axApprove: () => {
if (!aSel) { say('Blocked. Select the action item.', false); return; }
if (aSel.status !== 'Proposed') { say('Blocked. ' + aSel.id + ' is ' + this.axStatusText(aSel).toLowerCase() + '. Only a proposed item is approved.', false); return; }
if (!can(actor, 'approveQa')) { say('Blocked. ' + actor.name + ' cannot approve action items. It needs the QA approver role.', false); return; }
if (actor.name === aSel.by || actor.name === aSel.owner) { say('Blocked. ' + actor.name + ' proposed or owns ' + aSel.id + ' and cannot approve it.', false); return; }
const sg = this.axSign(actor, 'Approved for use', true, say); if (!sg) return;
setA(aSel.id, { status: 'Approved', ap: sg }, 'Approved. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, r.id + ': action item ' + aSel.id + ' approved by ' + actor.name + '. ' + aSel.owner + ' may start it.');
},
axReject: () => {
if (!aSel) { say('Blocked. Select the action item.', false); return; }
if (aSel.status !== 'Proposed') { say('Blocked. Only a proposed item can be rejected. ' + aSel.id + ' is ' + this.axStatusText(aSel).toLowerCase() + '.', false); return; }
if (!can(actor, 'approveQa')) { say('Blocked. ' + actor.name + ' cannot reject action items. It needs the QA approver role.', false); return; }
if (actor.name === aSel.by) { say('Blocked. ' + actor.name + ' proposed ' + aSel.id + ' and cannot reject it.', false); return; }
const sg = this.axSign(actor, 'Reviewed and returned', true, say); if (!sg) return;
setA(aSel.id, { status: 'Rejected', rej: sg }, 'Rejected. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, r.id + ': action item ' + aSel.id + ' rejected by ' + actor.name + '. Reason: ' + sg.comment);
},
axDone: () => {
if (!aSel) { say('Blocked. Select the action item.', false); return; }
if (aSel.status === 'Proposed') { say('Blocked. ' + aSel.id + ' is waiting for approval. Nothing is done before a QA approver approves it.', false); return; }
if (aSel.status !== 'Approved') { say('Blocked. ' + aSel.id + ' is ' + this.axStatusText(aSel).toLowerCase() + '.', false); return; }
if (actor.name !== aSel.owner) { say('Blocked. Only the action owner, ' + aSel.owner + ', records ' + aSel.id + ' as done.', false); return; }
const ev = String(tx.ev || '').trim(); if (ev.length < 10) { say('Blocked. Describe the evidence, at least ten characters.', false); return; }
const lk = String(tx.lk || '').trim();
const sg = this.axSign(actor, 'Performed and recorded', false, say); if (!sg) return;
this.axTxt.ev = ''; this.axTxt.lk = '';
setA(aSel.id, { status: 'Done', done: { who: actor.name, when: sg.when, note: ev, link: lk } }, 'Done. Evidence: ' + ev + (lk ? ' Linked record ' + lk + '.' : '') + ' Signed: ' + sg.meaning + '.', r.id + ': action item ' + aSel.id + ' signed as done by ' + actor.name + '. Waiting for verification by a QA approver.');
},
axVerify: () => {
if (!aSel) { say('Blocked. Select the action item.', false); return; }
if (aSel.status !== 'Done') { say('Blocked. ' + aSel.id + ' is ' + this.axStatusText(aSel).toLowerCase() + '. Only a done item is verified.', false); return; }
if (!can(actor, 'approveQa')) { say('Blocked. ' + actor.name + ' cannot verify action items. It needs the QA approver role.', false); return; }
if (actor.name === aSel.owner) { say('Blocked. ' + actor.name + ' did ' + aSel.id + ' and cannot verify it.', false); return; }
const sg = this.axSign(actor, 'Verified, data is accurate and complete', true, say); if (!sg) return;
setA(aSel.id, { status: 'Verified', ver: sg }, 'Verified. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, r.id + ': action item ' + aSel.id + ' verified by ' + actor.name + '.');
},
axReturnDone: () => {
if (!aSel) { say('Blocked. Select the action item.', false); return; }
if (aSel.status !== 'Done') { say('Blocked. Only a done item can be returned to its owner.', false); return; }
if (!can(actor, 'approveQa') || actor.name === aSel.owner) { say('Blocked. A QA approver other than the owner returns the item.', false); return; }
const sg = this.axSign(actor, 'Reviewed and returned', true, say); if (!sg) return;
setA(aSel.id, { status: 'Approved', done: null }, 'Returned to the owner. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, r.id + ': action item ' + aSel.id + ' returned to ' + aSel.owner + '. Reason: ' + sg.comment);
}
});
// ---- effectiveness verification after closure
if (!M.eff) return out;
const effStyle = !eff ? grey : (/^Verified effective/.test(eff.status) || eff.status === 'Not required' ? ok : (/not effective/i.test(eff.status) ? warn : (eff.due && this.cxPd(eff.due) < now && ['Planned', 'Returned'].indexOf(eff.status) >= 0 ? warn : info)));
const openActs = acts.filter((a) => ['Proposed', 'Approved', 'Done'].indexOf(a.status) >= 0);
const setE = (patch, text, msg2) => { const all = (s.axEff || []).map((x) => (x.id === eff.id ? Object.assign({}, x, patch, { hist: x.hist.concat([{ when: this.alStamp(), who: actor.name, text }]) }) : x)); this.axTxt.ee = ''; this.axTxt.ef = ''; const q = { axEff: all, axF: Object.assign({}, F, { eres: '' }) }; q[M.msg] = msg2; q[M.ok] = true; put(q); };
const exists = (id) => { const k = String(id || '').trim().toUpperCase(); return !!k && k !== r.id && ['crRecs', 'ncReqs', 'dvRecs', 'invRecs'].some((c) => (s[c] || []).some((x) => x.id === k)); };
Object.assign(out, {
axEffShow: true,
axEffTitle: 'Effectiveness verification after closure',
axEffLine: !closed ? 'Planned by QA once ' + r.id + ' is closed. The verifier judges the result against the criterion on or after the due date, and a QA approver approves the verification.' : (!eff ? r.id + ' is closed. QA plans the effectiveness verification, or records why none is needed.' : eff.id + ' · ' + eff.status + (eff.need === false ? '. ' + eff.just : '. Criterion: ' + eff.crit + ' Due ' + eff.due + ', verifier ' + eff.verifier + '.' + (eff.res ? ' Result: ' + eff.res + '. ' + eff.ev + (eff.follow ? ' Follow-up ' + eff.follow + '.' : '') + ' Recorded by ' + eff.recBy + ', ' + eff.recOn + '.' : '') + (eff.apBy ? ' Approved by ' + eff.apBy + ', ' + eff.apOn + '.' : ''))),
axEffStyle: effStyle, axEffStatus: !eff ? (closed ? 'Not planned' : 'After closure') : eff.status,
axEffPlanShow: closed && (!eff || eff.status === 'Cancelled'),
axEffRecShow: closed && !!eff && ['Planned', 'Returned'].indexOf(eff.status) >= 0,
axEffApShow: closed && !!eff && eff.status === 'Recorded',
axEcVal: tx.ec || '', axSetEc: (e) => { this.axTxt.ec = e.target.value; }, axEdVal: tx.ed || '', axSetEd: (e) => { this.axTxt.ed = e.target.value; },
axNrVal: tx.nr || '', axSetNr: (e) => { this.axTxt.nr = e.target.value; },
axVerOpts: selOpts(people.map((p) => ({ v: p, l: p })), F.ver || '', 'Verifier'), axSetVer: (e) => { this.setState({ axF: Object.assign({}, F, { ver: e.target.value }) }); },
axResOpts: selOpts([{ v: 'Effective', l: 'Effective' }, { v: 'Not effective', l: 'Not effective' }], F.eres || '', 'Result'), axSetRes: (e) => { this.setState({ axF: Object.assign({}, F, { eres: e.target.value }) }); },
axEeVal: tx.ee || '', axSetEe: (e) => { this.axTxt.ee = e.target.value; }, axEfVal: tx.ef || '', axSetEf: (e) => { this.axTxt.ef = e.target.value; },
axEffPlan: () => {
if (!closed) { say('Blocked. The effectiveness verification is planned after ' + r.id + ' is closed.', false); return; }
if (eff && eff.status !== 'Cancelled') { say('Blocked. ' + eff.id + ' is already planned for ' + r.id + '.', false); return; }
if (!can(actor, 'approveQa')) { say('Blocked. ' + actor.name + ' cannot plan the effectiveness verification. It needs the QA approver role.', false); return; }
const crit = String(tx.ec || '').trim(); if (crit.length < 15) { say('Blocked. Write the effectiveness criterion: how you will know the actions worked, at least fifteen characters.', false); return; }
const dd = isoD(tx.ed); if (!dd) { say('Blocked. Select the due date of the verification.', false); return; } if (dd < now) { say('Blocked. The due date cannot be in the past.', false); return; }
const mx = new Date(now); mx.setMonth(mx.getMonth() + 24); if (dd > mx) { say('Blocked. The due date must be within 24 months.', false); return; }
if (!F.ver) { say('Blocked. Select the verifier.', false); return; }
if (F.ver === actor.name) { say('Blocked. The person who plans the verification cannot be the verifier.', false); return; }
const sg = this.axSign(actor, 'Approved for use', true, say); if (!sg) return;
const id = nid('e', 'EFV'); this.axTxt.ec = ''; this.axTxt.ed = '';
const e1 = { id, mod: M.mod, view: s.view, rec: r.id, need: true, crit, due: this.lbFmt(dd), verifier: F.ver, status: 'Planned', by: actor.name, on: today, res: '', ev: '', follow: '', recBy: '', recOn: '', apBy: '', apOn: '', hist: [{ when: sg.when, who: actor.name, text: 'Planned. Due ' + this.lbFmt(dd) + ', verifier ' + F.ver + '. Signed: ' + sg.meaning + '. Comment: ' + sg.comment }] };
const q = { axEff: (s.axEff || []).concat([e1]), axNext: Object.assign({}, nx, { e: (nx.e || 1) + 1 }), axF: Object.assign({}, F, { ver: '' }) };
q[M.msg] = r.id + ': effectiveness verification ' + id + ' planned by ' + actor.name + ', due ' + e1.due + ', verifier ' + e1.verifier + '. Signed.'; q[M.ok] = true; put(q);
},
axEffNotNeeded: () => {
if (!closed) { say('Blocked. This is decided after ' + r.id + ' is closed.', false); return; }
if (eff && eff.status !== 'Cancelled') { say('Blocked. ' + eff.id + ' is already recorded for ' + r.id + '.', false); return; }
if (!can(actor, 'approveQa')) { say('Blocked. ' + actor.name + ' cannot decide this. It needs the QA approver role.', false); return; }
const just = String(tx.nr || '').trim(); if (just.length < 20) { say('Blocked. Justify why no effectiveness verification is needed, at least twenty characters.', false); return; }
if (openActs.length) { say('Blocked. ' + this.axOpenMsg(s.view, r.id), false); return; }
const sg = this.axSign(actor, 'Approved for use', true, say); if (!sg) return;
const id = nid('e', 'EFV'); this.axTxt.nr = '';
const e1 = { id, mod: M.mod, view: s.view, rec: r.id, need: false, just, crit: '', due: '', verifier: '', status: 'Not required', by: actor.name, on: today, res: '', ev: '', follow: '', recBy: '', recOn: '', apBy: actor.name, apOn: today, hist: [{ when: sg.when, who: actor.name, text: 'No effectiveness verification needed: ' + just + ' Signed: ' + sg.meaning + '.' }] };
const q = { axEff: (s.axEff || []).concat([e1]), axNext: Object.assign({}, nx, { e: (nx.e || 1) + 1 }) };
q[M.msg] = r.id + ': no effectiveness verification needed, approved by ' + actor.name + '. ' + just; q[M.ok] = true; put(q);
},
axEffRecord: () => {
if (!eff || ['Planned', 'Returned'].indexOf(eff.status) < 0) { say('Blocked. Nothing is waiting for the verification.', false); return; }
if (actor.name !== eff.verifier) { say('Blocked. Only the verifier, ' + eff.verifier + ', records the effectiveness verification.', false); return; }
if (this.cxPd(eff.due) > now) { say('Blocked. The verification is due on ' + eff.due + '. It cannot be judged before then.', false); return; }
if (openActs.length) { say('Blocked. ' + this.axOpenMsg(s.view, r.id), false); return; }
if (!F.eres) { say('Blocked. Select the result.', false); return; }
const ev = String(tx.ee || '').trim(); if (ev.length < 20) { say('Blocked. Describe the evidence against the criterion, at least twenty characters.', false); return; }
const fu = String(tx.ef || '').trim().toUpperCase();
if (F.eres === 'Not effective' && !exists(fu)) { say('Blocked. Not effective needs a follow-up: enter the number of an existing CAPA, change control, deviation or investigation' + (fu ? '. ' + fu + ' was not found' : '') + '.', false); return; }
const sg = this.axSign(actor, 'Performed and recorded', false, say); if (!sg) return;
setE({ status: 'Recorded', res: F.eres, ev, follow: F.eres === 'Not effective' ? fu : '', recBy: actor.name, recOn: today }, 'Verification recorded: ' + F.eres + '. ' + ev + (F.eres === 'Not effective' ? ' Follow-up ' + fu + '.' : '') + ' Signed: ' + sg.meaning + '.', r.id + ': effectiveness verification ' + eff.id + ' recorded as ' + F.eres.toLowerCase() + ' by ' + actor.name + '. Waiting for approval by a QA approver.');
},
axEffApprove: () => {
if (!eff || eff.status !== 'Recorded') { say('Blocked. Nothing is waiting for approval.', false); return; }
if (!can(actor, 'approveQa')) { say('Blocked. ' + actor.name + ' cannot approve. It needs the QA approver role.', false); return; }
if (actor.name === eff.verifier) { say('Blocked. The verifier cannot approve their own verification.', false); return; }
if (openActs.length) { say('Blocked. ' + this.axOpenMsg(s.view, r.id), false); return; }
const sg = this.axSign(actor, 'Approved for use', true, say); if (!sg) return;
const fin = eff.res === 'Effective' ? 'Verified effective' : 'Verified not effective, follow-up ' + eff.follow;
setE({ status: fin, apBy: actor.name, apOn: today }, 'Approved: ' + fin + '. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, r.id + ': effectiveness verification ' + eff.id + ' approved by ' + actor.name + ': ' + fin.toLowerCase() + '.');
},
axEffReturn: () => {
if (!eff || eff.status !== 'Recorded') { say('Blocked. Nothing is waiting for approval.', false); return; }
if (!can(actor, 'approveQa') || actor.name === eff.verifier) { say('Blocked. A QA approver other than the verifier returns the verification.', false); return; }
const sg = this.axSign(actor, 'Reviewed and returned', true, say); if (!sg) return;
setE({ status: 'Returned', res: '', ev: '', follow: '', recBy: '', recOn: '' }, 'Returned to the verifier. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, r.id + ': effectiveness verification ' + eff.id + ' returned to ' + eff.verifier + '. Reason: ' + sg.comment);
},
axEffHist: eff ? eff.hist.slice().reverse() : []
});
return out;
}
