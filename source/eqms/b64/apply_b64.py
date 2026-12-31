# b64: a DMS version becomes effective only after training, and only when the Document controller makes it effective
P = '/home/claude/eqms/'
TAIL = open('/tmp/adv_tail.js').read()

NEW_TAIL = r"""let st = dcSelDoc.stage + 1; const rel = dcRel(dcT);
const log = [{ when: dcToday(), who: dcActor.name, text: (dcCur.sign === 'None' ? 'Moved' : 'Signed as ' + dcCur.sign + '. Moved') + ' to ' + dcT.stages[st].name + '.' }];
if (dcRevDone) log.push({ when: dcToday(), who: 'System', text: 'Review completed. ' + dcGone + ' review comment' + (dcGone === 1 ? '' : 's') + ' cleared.' });
while (st < rel && dcT.stages[st].role === 'System') { st++; log.push({ when: dcToday(), who: 'System', text: 'Moved to ' + dcT.stages[st].name + '.' }); }
if (st >= rel) {
// approved: the read and understood training comes next; the Document controller makes it effective after the training
let ap = dcSelDoc.stage + 1; if (ap >= rel) ap = dcSelDoc.stage; else { while (ap + 1 < rel && dcT.stages[ap + 1].role === 'System') ap++; }
const alog = [{ when: dcToday(), who: dcActor.name, text: 'Signed as ' + dcCur.sign + '. Approved. Read and understood training next; the Document controller makes it effective after the training.' }];
if (dcRevDone) alog.push({ when: dcToday(), who: 'System', text: 'Review completed. ' + dcGone + ' review comment' + (dcGone === 1 ? '' : 's') + ' cleared.' });
const grp = (dcGrp || dcGroupOf(dcSelDoc)).filter((d) => d !== dcSelDoc); const gk = grp.map(dcKey);
const trAdd = dcT.training ? this.trDocAssign(dcSelDoc, dcActor.name) : [];
const apv = { on: dcToday(), by: dcActor.name, grp: gk, tr: trAdd.length };
const docs = dcDocs.map((d) => (d === dcSelDoc ? Object.assign({}, d, { stage: ap, apv, held: false, comments: [], log: d.log.concat(alog) }) : (gk.indexOf(dcKey(d)) >= 0 ? Object.assign({}, d, { held: false, apv: { on: dcToday(), by: dcActor.name, with: dcKey(dcSelDoc) }, comments: [], log: d.log.concat([{ when: dcToday(), who: 'System', text: 'Approved together with ' + dcSelDoc.num + ' v' + dcSelDoc.ver + '. Becomes effective with it.' }]) }) : d)));
const m = dcSelDoc.num + ' v' + dcSelDoc.ver + ' approved.' + (grp.length ? ' Approved with it: ' + grp.map((d) => d.num + ' v' + d.ver).join(', ') + '.' : '') + (dcT.training ? (trAdd.length ? ' Read and understood training assigned in Training to ' + trAdd.map((x) => x.person + ' (' + x.id + ')').join(', ') + ', due in 14 days.' : ' No one in ' + dcSelDoc.dept + ' needs training on it.') : ' This document type needs no training.') + ' The Document controller makes it effective ' + (trAdd.length ? 'after everyone has completed the training.' : 'next.') + (dcSelDoc.ver !== '1.0' ? ' The current version stays effective until then.' : '');
this.setState(Object.assign({ dcDocs: docs, dcMsg: m, dcOk: true }, trAdd.length ? { trRecs: (this.state.trRecs || []).concat(trAdd) } : {}));
return;
}
const docs = dcDocs.map((d) => (d === dcSelDoc ? Object.assign({}, d, { stage: st, comments: dcRevDone ? [] : (d.comments || []), log: d.log.concat(log) }) : d));
const m = dcSelDoc.num + ' v' + dcSelDoc.ver + ' moved to ' + dcT.stages[st].name + '.' + (dcRevDone ? ' Review completed, ' + dcGone + ' comment' + (dcGone === 1 ? '' : 's') + ' cleared.' : '');
this.setState({ dcDocs: docs, dcMsg: m, dcOk: true });"""

MAKE_EFF = r"""
dcMakeEff: () => {
const d0 = dcSelDoc;
if (!d0.apv || d0.obsolete) { dcSay('Only an approved version can be made effective.', false); return; }
if (d0.apv.with) { dcSay('Blocked. ' + d0.num + ' v' + d0.ver + ' becomes effective together with ' + d0.apv.with.replace('|', ' v') + '. Make that document effective.', false); return; }
if (!dcCan(dcActor, 'docControl')) { dcSay('Blocked. Only the Document controller makes a version effective. ' + dcActor.name + ' does not have the Document controller role.', false); return; }
if (dcActor.name === d0.author) { dcSay('Blocked. ' + dcActor.name + ' wrote this version and cannot make it effective. Another Document controller must do it.', false); return; }
const tp = this.dcTrPend(d0);
if (tp.pend.length) { dcSay('Blocked. The training is not complete: ' + tp.done + ' of ' + tp.total + ' done. Waiting for ' + tp.pend.slice(0, 8).join(', ') + (tp.pend.length > 8 ? ' and ' + (tp.pend.length - 8) + ' more' : '') + '. A version is made effective only after everyone assigned has completed the read and understood training.', false); return; }
const rel = dcRel(dcT); const dcOth = dcDocs.filter((d) => (d0.apv.grp || []).indexOf(dcKey(d)) >= 0);
let docs = dcDocs.map((d) => (d === d0 ? Object.assign({}, d, { stage: rel, eff: dcToday(), apv: null, effBy: dcActor.name, comments: [], log: d.log.concat([{ when: dcToday(), who: dcActor.name, text: 'Made effective by the Document controller' + (tp.total ? ' after the training (' + tp.done + ' of ' + tp.total + ' completed).' : '; no training was required.') }]) }) : d));
docs = docs.map((d) => (d.num === d0.num && dcKey(d) !== dcKey(d0) && dcReleased(d) ? Object.assign({}, d, { obsolete: true, log: d.log.concat([{ when: dcToday(), who: 'System', text: 'Obsolete. Replaced by v' + d0.ver + '.' }]) }) : d));
let dcEncTxt = '';
if (dcOth.length) {
const oKeys = dcOth.map(dcKey);
docs = docs.map((d) => (oKeys.indexOf(dcKey(d)) >= 0 ? Object.assign({}, d, { stage: dcRel(dcTypeOf(d)), eff: dcToday(), held: false, apv: null, effBy: dcActor.name, comments: [], log: d.log.concat([{ when: dcToday(), who: dcActor.name, text: 'Made effective together with ' + d0.num + ' v' + d0.ver + ' by the Document controller.' }]) }) : d));
docs = docs.map((d) => { if (d.obsolete || !dcReleased(d)) return d; const o = dcOth.find((x) => x.num === d.num && x.ver !== d.ver); return o ? Object.assign({}, d, { obsolete: true, obsOn: dcToday(), log: d.log.concat([{ when: dcToday(), who: 'System', text: 'Obsolete. Replaced by v' + o.ver + ', effective with ' + d0.num + ' v' + d0.ver + '.' }]) }) : d; });
dcEncTxt = ' Effective with it: ' + dcOth.map((d) => d.num + ' v' + d.ver).join(', ') + '; their earlier versions are obsolete.' + dcOth.map((d) => dcOutText(d.num, d.ver)).join('');
}
const dcWd = []; [d0].concat(dcOth.filter((d) => !dcIsChild(d))).forEach((p) => { const pv = dcPrevOf(p); if (!pv) return; (pv.binds || []).filter((b) => !(p.binds || []).some((x) => x.num === b.num)).forEach((b) => { const cv = docs.find((x) => x.num === b.num && x.ver === b.ver); if (cv && dcReleased(cv) && !cv.obsolete && !docs.some((q) => !q.obsolete && dcReleased(q) && (q.binds || []).some((x) => x.num === b.num && x.ver === b.ver))) dcWd.push({ cv, p }); }); });
if (dcWd.length) { docs = docs.map((d) => { const w = dcWd.find((x) => x.cv.num === d.num && x.cv.ver === d.ver); return w ? Object.assign({}, d, { obsolete: true, obsOn: dcToday(), log: d.log.concat([{ when: dcToday(), who: 'System', text: 'Obsolete. Withdrawn from ' + w.p.num + ' v' + w.p.ver + ' and not enclosed in any other effective SOP.' }]) }) : d; }); dcEncTxt += ' Withdrawn and now obsolete: ' + dcWd.map((x) => x.cv.num + ' v' + x.cv.ver).join(', ') + '.' + dcWd.map((x) => dcOutText(x.cv.num, '#none')).join(''); }
const m = d0.num + ' v' + d0.ver + ' is now effective, made effective by ' + dcActor.name + ' (Document controller).' + (tp.total ? ' Training complete: ' + tp.done + ' of ' + tp.total + '.' : ' No training was required.') + (d0.ver !== '1.0' ? ' The earlier version is obsolete.' : '') + dcOutText(d0.num, d0.ver) + dcEncTxt;
this.setState({ dcDocs: docs, dcMsg: m, dcOk: true });
},
dcIsApv: !!dcSelDoc.apv && !dcSelDoc.obsolete,
...(() => { const d0 = dcSelDoc; if (!d0.apv) return { dcEffRows: [], dcEffHasRows: false }; const par = d0.apv.with ? dcDocs.find((x) => dcKey(x) === d0.apv.with) : d0; const tp = this.dcTrPend(par || d0); const rows = tp.recs.map((r) => ({ person: r.person, id: r.id, due: r.due, st: r.done ? 'Completed ' + r.done : 'Pending', style: r.done ? 'background:#D9F0E1;color:#14562F' : 'background:#FBEBD3;color:#7A3A06' })); const canDc = dcCan(dcActor, 'docControl'); return { dcEffTitle: d0.apv.with ? 'Approved: becomes effective with ' + d0.apv.with.replace('|', ' v') : (tp.pend.length ? 'Approved: read and understood training in progress' : 'Approved: ready to be made effective'), dcEffText: d0.apv.with ? 'The Document controller makes it effective together with ' + d0.apv.with.replace('|', ' v') + ', after the training on that document is complete.' : (tp.total ? 'Training: ' + tp.done + ' of ' + tp.total + ' completed. ' : 'No training was assigned. ') + (tp.pend.length ? 'Make effective is blocked until everyone has completed the training.' : 'The Document controller makes it effective with an electronic signature.') + (d0.ver !== '1.0' ? ' The current version stays effective until then.' : ''), dcEffRows: rows, dcEffHasRows: rows.length > 0, dcCanMakeEff: !d0.apv.with, dcMakeEffStyle: !d0.apv.with && !tp.pend.length && canDc ? '' : 'background:#C9D2CE;color:#5B6965', dcEffWho: canDc ? 'You are a Document controller.' : 'Only a Document controller can make it effective.' }; })(),"""

def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:100])
        m = m.replace(a, b)
    rep(TAIL, NEW_TAIL)
    rep("\n},\ndcReturn: () => {", "\n}," + MAKE_EFF + "\ndcReturn: () => {")
    # an approved version is not signed again and is not returned
    rep("dcAdvance: () => {\nif (dcIsLast) {", "dcAdvance: () => {\nif (dcSelDoc.apv && !dcSelDoc.obsolete) { dcSay('Blocked. ' + dcSelDoc.num + ' v' + dcSelDoc.ver + ' is approved. The read and understood training comes next; then the Document controller makes it effective.', false); return; }\nif (dcIsLast) {")
    rep("dcReturn: () => {\nif (dcSelDoc.obsolete ||", "dcReturn: () => {\nif (dcSelDoc.apv && !dcSelDoc.obsolete) { dcSay('Blocked. ' + dcSelDoc.num + ' v' + dcSelDoc.ver + ' is approved and the training is assigned, so it cannot be returned. Make it effective after the training and start a revision for further changes.', false); return; }\nif (dcSelDoc.obsolete ||")
    # status, stage bar and next step
    rep("const dcStatus = (d) => (d.obsolete ? 'Obsolete' : (d.held ?", "const dcStatus = (d) => (d.obsolete ? 'Obsolete' : d.apv ? this.dcApvStatus(d, dcDocs) : (d.held ?")
    rep("const status = (d) => (d.obsolete ? 'Obsolete' : (d.held ? 'Approved, held for joint release'", "const status = (d) => (d.obsolete ? 'Obsolete' : d.apv ? this.dcApvStatus(d) : (d.held ? 'Approved, held for joint release'")
    rep("const done = dcSelDoc.obsolete ? !dcTerm(sg.name) : i < dcSelDoc.stage || (i === dcSelDoc.stage && dcReleased(dcSelDoc)); const now = !dcSelDoc.obsolete && i === dcSelDoc.stage && !dcReleased(dcSelDoc);",
        "const done = dcSelDoc.obsolete ? !dcTerm(sg.name) : i < dcSelDoc.stage || (i === dcSelDoc.stage && (dcReleased(dcSelDoc) || !!dcSelDoc.apv)); const now = !dcSelDoc.obsolete && (dcSelDoc.apv ? i === dcSelDoc.stage + 1 : (i === dcSelDoc.stage && !dcReleased(dcSelDoc)));")
    rep("return { name: sg.name, sub: sg.sign === 'None' ? 'Automatic' : sg.role + ' signs: ' + sg.sign,",
        "return { name: sg.name, sub: i === dcRel(dcT) && sg.name === 'Effective' ? 'Document controller, after training' : (sg.sign === 'None' ? 'Automatic' : sg.role + ' signs: ' + sg.sign),")
    rep("dcNextTitle: dcSelDoc.held ?", "dcNextTitle: dcSelDoc.apv && !dcSelDoc.obsolete ? 'Approved: training, then the Document controller makes it effective' : dcSelDoc.held ?")
    rep("dcNextText: dcSelDoc.held ?", "dcNextText: dcSelDoc.apv && !dcSelDoc.obsolete ? 'All approval signatures are done. The people assigned complete the read and understood training in Training; then the Document controller makes the version effective.' : dcSelDoc.held ?")
    rep("dcAdvanceLabel: dcIsLast ?", "dcAdvanceLabel: dcSelDoc.apv ? 'Approved' : dcIsLast ?")
    rep("dcAdvanceStyle: dcIsLast ?", "dcAdvanceStyle: dcSelDoc.apv || dcIsLast ?")
    rep("{ label: 'Training on release', value: dcT.training ? 'Assigned automatically' : 'Not required' }",
        "{ label: 'Training', value: dcT.training ? 'Assigned at approval; required before effective' : 'Not required' }")
    # training text and messages
    rep("text: 'Assigned when ' + doc.num + ' v' + doc.ver + ' became effective. Read and understood within 14 days.'",
        "text: 'Assigned when ' + doc.num + ' v' + doc.ver + ' was approved. Read and understood within 14 days; the version is made effective after the training.'")
    # the approval card
    rep('<div style="display:flex;flex-wrap:wrap;gap:12px"><button type="button" class="btnp" style="{{dcAdvanceStyle}}" onClick="{{dcAdvance}}">{{dcAdvanceLabel}}</button><button type="button" class="btn" onClick="{{dcReturn}}">Return to author</button></div>',
        '<div style="display:flex;flex-wrap:wrap;gap:12px"><button type="button" class="btnp" style="{{dcAdvanceStyle}}" onClick="{{dcAdvance}}">{{dcAdvanceLabel}}</button><button type="button" class="btn" onClick="{{dcReturn}}">Return to author</button></div>'
        '<sc-if value="{{dcIsApv}}" hint-placeholder-val="{{false}}"><div id="dc-eff" style="display:flex;flex-direction:column;gap:10px;padding:14px 16px;border:1px solid #E8C77A;border-radius:8px;background:#FFF8E6">'
        '<div style="font-weight:600" id="dc-eff-title">{{dcEffTitle}}</div><div style="font-size:13px">{{dcEffText}}</div>'
        '<sc-if value="{{dcEffHasRows}}" hint-placeholder-val="{{false}}"><div id="dc-eff-tr" style="display:flex;flex-direction:column;gap:4px"><div class="lbl">Read and understood training</div><sc-for list="{{dcEffRows}}" as="r" hint-placeholder-count="3"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px"><span style="flex:1 1 180px">{{r.person}}</span><span class="mono muted" style="font-size:12px">{{r.id}} · due {{r.due}}</span><span class="chip" style="{{r.style}}">{{r.st}}</span></div></sc-for></div></sc-if>'
        '<sc-if value="{{dcCanMakeEff}}" hint-placeholder-val="{{false}}"><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center"><button id="dc-make-eff" type="button" class="btnp" style="{{dcMakeEffStyle}}" onClick="{{dcMakeEff}}">Make effective</button><span class="muted" style="font-size:12px">{{dcEffWho}}</span></div></sc-if></div></sc-if>')
    # signature meaning for the Document controller
    rep("const need = sigAll ? null : (key === 'schMsg'", "const need = sigAll ? null : (key === 'dcMsg' && /is now effective, made effective by/.test(msg)) ? ['Released, made effective after training'] : (key === 'schMsg'")
    rep("'Authored and submitted', 'Closed, the book is complete']; }", "'Authored and submitted', 'Closed, the book is complete', 'Released, made effective after training']; }")
    # helpers
    rep("\nfsSig(name, u8) {", """
dcTrPend(d) { const mod = d.num + ' v' + d.ver; const recs = (this.state.trRecs || []).filter((r) => r.mod === mod && r.kind === 'Document reading' && !r.void); const done = recs.filter((r) => !!r.done).length; return { recs, total: recs.length, done, pend: recs.filter((r) => !r.done).map((r) => r.person) }; }
dcApvStatus(d, docs) { if (!d.apv) return ''; if (d.apv.with) return 'Approved, effective with ' + d.apv.with.replace('|', ' v'); const tp = this.dcTrPend(d); return tp.pend.length ? 'Approved, training in progress' : 'Approved, ready to be made effective'; }
fsSig(name, u8) {""")
    return m

for src, dst in [(P + 'Main_b63.html', P + 'Main_b64.html'), (P + 'eQMS_full_b63.html', P + 'eQMS_full_b64.html')]:
    m = open(src).read(); m = patch(m); open(dst, 'w').write(m); print('patched', dst, len(m))
