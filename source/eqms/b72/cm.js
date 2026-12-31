// ---- b72: comments on documents in the viewer: placed on a page, with the nearby text; kept and signed for DMS versions, for the session elsewhere
cmPerm(u, p) { if (!u || u.active === false) return false; const roles = this.state.rmRoles || []; return (u.roles || []).some((r) => { const x = roles.find((y) => y.id === r); return !!(x && x.perms && x.perms[p]); }); }
cmDoc(key) { return (this.state.dcDocs || []).find((d) => d.num + '|' + d.ver === key) || null; }
cmPhase(d) { if (!d) return 'none'; if (d.obsolete) return 'obsolete'; if (d.eff) return 'effective'; if (d.apv || d.held) return 'approved'; if (!d.stage) return 'draft'; return 'review'; }
cmNorm(c, i) { const o = Object.assign({ id: 'CMT-' + (i + 1), page: 0, x: 0, y: 0, quote: '', rep: [] }, c); if (!o.status) o.status = c.done ? 'Resolved' : 'Open'; return o; }
cmItems(o) { if (o && o.cmDoc) { const d = this.cmDoc(o.cmDoc); return ((d && d.comments) || []).map((c, i) => this.cmNorm(c, i)); } return ((this.pv && this.pv.cmS) || []).map((c, i) => this.cmNorm(c, i)); }
cmRules(o, actor) {
if (!o || !o.cmDoc) return { mode: 'ses', open: true, canAdd: !!actor, canComment: true, isAuthor: false, isQa: false, why: '' };
const d = this.cmDoc(o.cmDoc); const ph = this.cmPhase(d);
const canComment = this.cmPerm(actor, 'review') || this.cmPerm(actor, 'approveQa') || this.cmPerm(actor, 'approveDept') || this.cmPerm(actor, 'docControl');
const isAuthor = !!d && !!actor && actor.name === d.author; const isQa = this.cmPerm(actor, 'approveQa');
const open = ph === 'review' || ph === 'draft'; const canAdd = ph === 'review' && canComment && !isAuthor;
const why = !d ? 'The document version was not found.' : ph === 'draft' ? 'Review comments are added while the version is in review or approval. The author answers the comments of the last review here.' : ph === 'approved' ? 'The version is approved; comments are closed and stay with the version.' : ph === 'effective' ? 'The version is effective; comments are closed and stay with the version. Comments for the next revision go in its draft.' : ph === 'obsolete' ? 'The version is obsolete; its comments are kept for reference.' : isAuthor ? (actor.name + ' wrote this version: the author answers comments but does not add review comments to their own version.') : !canComment ? (actor ? actor.name : 'This person') + ' cannot add review comments: it needs the reviewer, approver or Document controller role.' : '';
return { mode: 'rec', d, phase: ph, open, canAdd, canComment, isAuthor, isQa, why };
}
cmCan(R, c, act, actor) {
if (!actor || !R.open) return false; const mine = c.who === actor.name; const ses = R.mode === 'ses';
if (act === 'reply') return c.status === 'Open' && (ses || R.canComment || R.isAuthor);
if (act === 'resolve') return c.status === 'Open' && (ses || R.isAuthor || mine || R.isQa);
if (act === 'withdraw') return c.status === 'Open' && (ses || mine);
if (act === 'reopen') return c.status === 'Resolved' && (ses || mine || R.isQa);
return false;
}
cmNextId() { const y = new Date().getFullYear(); let n = 0; (this.state.dcDocs || []).forEach((d) => (d.comments || []).forEach((c) => { const m = /^CMT-(\d{4})-(\d+)$/.exec(c.id || ''); if (m && +m[1] === y) n = Math.max(n, +m[2]); })); return 'CMT-' + y + '-' + ('000' + (n + 1)).slice(-4); }
// one change to the comments: signed and logged for a DMS version, kept in the viewer otherwise
cmApply(o, mut, msg, need, log) {
if (o && o.cmDoc) {
const key = o.cmDoc; const actor = this.uaCur();
const docs = (this.state.dcDocs || []).map((d) => { if (d.num + '|' + d.ver !== key) return d; const cms = mut((d.comments || []).map((c, i) => this.cmNorm(c, i))).map((c) => Object.assign({}, c, { done: c.status !== 'Open' })); return Object.assign({}, d, { comments: cms, log: (d.log || []).concat([{ when: this.dcTodayS ? this.dcTodayS() : this.alStamp().slice(0, 11), who: actor ? actor.name : '', text: log }]) }); });
this.setState({ dcDocs: docs, dcMsg: msg, dcOk: true, esNeed: need });
return true;
}
const P = this.pv; if (!P) return false; P.cmS = mut((P.cmS || []).map((c, i) => this.cmNorm(c, i))); P.cmMsg = msg; P.cmMsgOk = true; this.setState({ pvTick: (this.state.pvTick || 0) + 1 }); return true;
}
cmAdd(o, dr, say) {
const actor = this.uaCur(); const R = this.cmRules(o, actor);
if (!R.canAdd) { say('Blocked. ' + (R.why || 'Comments cannot be added here.')); return false; }
const t = String(dr.text || '').trim(); if (t.length < 5) { say('Blocked. Write the comment, at least five characters.'); return false; }
const kind = ['Must fix', 'Suggestion', 'Question'].indexOf(dr.kind) >= 0 ? dr.kind : 'Must fix';
const rec = R.mode === 'rec'; const id = rec ? this.cmNextId() : 'S-' + (((this.pv && this.pv.cmS) || []).length + 1);
const where = dr.page ? 'page ' + dr.page : 'general'; const c = { id, who: actor.name, when: this.alStamp(), kind, text: t, status: 'Open', done: false, page: dr.page || 0, x: Math.round((dr.x || 0) * 10000) / 10000, y: Math.round((dr.y || 0) * 10000) / 10000, quote: String(dr.quote || '').slice(0, 200), rep: [] };
const nm = rec ? R.d.num + ' v' + R.d.ver : 'this file';
return this.cmApply(o, (l) => l.concat([c]), 'Comment ' + id + ' recorded on ' + nm + ' (' + where + ', ' + kind.toLowerCase() + ').', ['Authored and submitted'], 'Review comment ' + id + ' recorded (' + kind + ', ' + where + ').') ? id : false;
}
cmDo(o, id, act, text, say) {
const actor = this.uaCur(); const R = this.cmRules(o, actor); const c = this.cmItems(o).find((x) => x.id === id);
if (!c) { say('Blocked. Comment ' + id + ' was not found.'); return false; }
if (!this.cmCan(R, c, act, actor)) { say('Blocked. ' + (!R.open ? R.why : act === 'withdraw' ? 'Only ' + c.who + ', who wrote ' + id + ', can withdraw it.' : act === 'resolve' ? 'Only the author of the document, ' + c.who + ' or a QA approver can resolve ' + id + '.' : act === 'reopen' ? 'Only ' + c.who + ' or a QA approver can reopen ' + id + '.' : 'You cannot reply to ' + id + '.') + (c.status !== 'Open' && act !== 'reopen' ? ' It is ' + c.status.toLowerCase() + '.' : '')); return false; }
const t = String(text || '').trim(); const min = act === 'reply' ? 5 : 10;
if (t.length < min) { say('Blocked. ' + ({ reply: 'Write the reply', resolve: 'Write how the comment was addressed', withdraw: 'Give the reason for withdrawing', reopen: 'Give the reason for reopening' }[act]) + ', at least ' + (min === 5 ? 'five' : 'ten') + ' characters.'); return false; }
const now = this.alStamp(); const nm = R.mode === 'rec' ? R.d.num + ' v' + R.d.ver : 'this file';
const M = { reply: ['Reply to ' + id + ' recorded on ' + nm + '.', ['Authored and submitted'], 'Reply to review comment ' + id + '.'], resolve: ['Comment ' + id + ' resolved on ' + nm + ': ' + t.slice(0, 120), ['Performed and recorded'], 'Review comment ' + id + ' resolved: ' + t.slice(0, 160)], withdraw: ['Comment ' + id + ' withdrawn on ' + nm + ': ' + t.slice(0, 120), ['Performed and recorded'], 'Review comment ' + id + ' withdrawn: ' + t.slice(0, 160)], reopen: ['Comment ' + id + ' reopened on ' + nm + ': ' + t.slice(0, 120), ['Reviewed and returned'], 'Review comment ' + id + ' reopened: ' + t.slice(0, 160)] }[act];
return this.cmApply(o, (l) => l.map((x) => { if (x.id !== id) return x; const y = Object.assign({}, x, { rep: (x.rep || []).slice() });
if (act === 'reply') y.rep.push({ who: actor.name, when: now, text: t }); else if (act === 'resolve') { y.status = 'Resolved'; y.res = { who: actor.name, when: now, text: t }; } else if (act === 'withdraw') { y.status = 'Withdrawn'; y.wd = { who: actor.name, when: now, text: t }; } else if (act === 'reopen') { y.status = 'Open'; y.reo = (x.reo || []).concat([{ who: actor.name, when: now, text: t }]); y.res = null; }
return y; }), M[0], M[1], M[2]);
}
cmOpenMust(d) { return ((d && d.comments) || []).map((c, i) => this.cmNorm(c, i)).filter((c) => c.kind === 'Must fix' && c.status === 'Open'); }
// the text near the place clicked on the page, from the PDF text layer
async pvQuote(n, x, y) {
const P = this.pv; if (!P || !P.pdf) return '';
try { const pg = await P.pdf.getPage(n); const vp = pg.getViewport({ scale: 1 }); const tc = await pg.getTextContent(); const U = window.pdfjsLib && window.pdfjsLib.Util; if (!U) return '';
const px = x * vp.width; const py = y * vp.height;
const its = tc.items.filter((it) => it.str && it.str.trim()).map((it) => { const t = U.transform(vp.transform, it.transform); const h = Math.hypot(t[2], t[3]) || 10; return { s: it.str, x: t[4], y: t[5], h, w: (it.width || 0) * vp.scale }; });
if (!its.length) return '';
let best = null; let bd = 1e9; its.forEach((it) => { const cy = it.y - it.h * 0.35; const dx = px < it.x ? it.x - px : (px > it.x + it.w ? px - it.x - it.w : 0); const dd = Math.abs(cy - py) + dx * 0.05; if (dd < bd) { bd = dd; best = it; } });
if (!best || bd > 60) return '';
const line = its.filter((it) => Math.abs(it.y - best.y) < best.h * 0.5).sort((a, b) => a.x - b.x).map((it) => it.s).join(' ').replace(/\s+/g, ' ').trim();
return line.length > 160 ? line.slice(0, 157) + '…' : line; } catch (e) { return ''; }
}
pvCmVals(P, o) {
const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 }); const actor = this.uaCur(); const R = this.cmRules(o, actor); const items = this.cmItems(o);
if (P.cmPend && P.cmPend(items)) { P.cmDraft = null; P.cmAct = null; P.cmPend = null; this.pvCmTxt = ''; this.pvCmIn = ''; P.cmMsg = ''; ['pv-cm-text', 'pv-cm-in'].forEach((k) => { try { const el = document.getElementById(k); if (el) el.value = ''; } catch (e) { } }); }
const say = (m) => { P.cmMsg = m; P.cmMsgOk = !/^Blocked\./.test(m); tick(); };
const filt = P.cmFilt || 'Open'; const nOpen = items.filter((c) => c.status === 'Open').length;
const shown = items.filter((c) => filt === 'All' || c.status === 'Open');
const stSty = { Open: 'background:#FBEBD3;color:#7A3A06', Resolved: 'background:#D9F0E1;color:#14562F', Withdrawn: 'background:#EEF3F1;color:#5B6965' };
const kSty = { 'Must fix': 'background:#F8E1DC;color:#A3361F', Suggestion: 'background:#E6EEF8;color:#1F64B0', Question: 'background:#EFE8FB;color:#5B3FB0' };
const num = {}; items.forEach((c, i) => { num[c.id] = i + 1; });
const go = (c) => () => { P.cmSel = c.id; if (c.page) { P.cur = c.page; try { const el = document.getElementById('pv-pg-' + c.page); if (el) el.scrollIntoView({ block: 'center' }); } catch (e) { } } tick(); try { const el = document.getElementById('pv-cm-' + c.id); if (el) el.scrollIntoView({ block: 'nearest' }); } catch (e) { } };
const recMsg = P.cmTouched && o.cmDoc ? String(this.state.dcMsg || '') : '';
const msg = P.cmMsg || (/^(Comment |Reply to |Blocked\.)/.test(recMsg) ? recMsg : '');
const dr = P.cmDraft;
return {
pvCmTogText: 'Comments (' + nOpen + ' open)', pvCmTog: () => { P.cmOn = !P.cmOn; tick(); }, pvCmOn: !!P.cmOn,
pvCmMode: R.mode === 'rec' ? 'Comments on ' + o.cmDoc.replace('|', ' v') + ' are kept with the version, signed and shown in the audit trail. Open must-fix comments block the review, the approval and Make effective.' : 'Comments on this file are kept while the viewer is open. Download the PDF with comments to keep them; it opens with the comments in any PDF reader.',
pvCmWhy: R.why || '', pvCmHasWhy: !!R.why && !R.canAdd,
pvCmCanAdd: R.canAdd && !dr && !P.cmPlace, pvCmPlaceOn: () => { P.cmPlace = true; P.cmMsg = ''; P.cmDraft = null; P.cmTouched = true; tick(); }, pvCmGeneral: () => { P.cmPlace = false; P.cmDraft = { page: 0, x: 0, y: 0, quote: '' }; P.cmMsg = ''; P.cmTouched = true; tick(); },
pvCmPlacing: !!P.cmPlace, pvCmPlaceText: 'Click the place on the page where the comment belongs.', pvCmPlaceOff: () => { P.cmPlace = false; tick(); },
pvCmDraft: !!dr, pvCmDraftWhere: dr ? (dr.page ? 'Page ' + dr.page + (dr.quote ? ', at: “' + dr.quote + '”' : '') : 'General comment on the document') : '',
pvCmKindOpts: ['Must fix', 'Suggestion', 'Question'].map((k) => ({ value: k, label: k, selected: (P.cmKind || 'Must fix') === k })), pvCmSetKind: (e) => { P.cmKind = e.target.value; },
pvCmSetText: (e) => { this.pvCmTxt = e.target.value; }, pvCmTxtV: this.pvCmTxt || '',
pvCmAdd: () => { const d0 = P.cmDraft; if (!d0) return; P.cmTouched = true; const id = this.cmAdd(o, { page: d0.page, x: d0.x, y: d0.y, quote: d0.quote, kind: P.cmKind || 'Must fix', text: this.pvCmTxt || '' }, say); if (id) { P.cmMsg = ''; P.cmPend = (l) => l.some((c) => c.id === id); tick(); } },
pvCmCancel: () => { P.cmDraft = null; P.cmPlace = false; P.cmMsg = ''; this.pvCmTxt = ''; tick(); },
pvCmFiltOpts: [{ value: 'Open', label: 'Open comments (' + nOpen + ')', selected: filt === 'Open' }, { value: 'All', label: 'All comments (' + items.length + ')', selected: filt === 'All' }], pvCmSetFilt: (e) => { P.cmFilt = e.target.value; tick(); },
pvCmNone: !shown.length, pvCmNoneText: items.length ? 'No open comments. Choose All comments to see the resolved and withdrawn ones.' : 'No comments yet.',
pvCmList: shown.map((c) => { const a = P.cmAct && P.cmAct.id === c.id ? P.cmAct.act : '';
const can = (k) => this.cmCan(R, c, k, actor);
const start = (k) => () => { P.cmAct = { id: c.id, act: k }; P.cmMsg = ''; P.cmTouched = true; this.pvCmIn = ''; tick(); };
return { id: 'pv-cm-' + c.id, n: num[c.id], ref: c.id + (c.page ? ' · page ' + c.page : ' · general'), kind: c.kind, kSty: kSty[c.kind] || kSty.Suggestion, status: c.status, sSty: stSty[c.status] || stSty.Open, quote: c.quote ? '“' + c.quote + '”' : '', hasQuote: !!c.quote, text: c.text, meta: c.who + ' · ' + c.when,
box: 'padding:10px 12px;border-radius:8px;border:1px solid ' + (P.cmSel === c.id ? '#0E6B5B' : '#D5DDD9') + ';background:#FFFFFF;display:flex;flex-direction:column;gap:5px',
reps: (c.rep || []).map((r) => ({ t: r.text, m: r.who + ' · ' + r.when })).concat(c.reo ? c.reo.map((r) => ({ t: 'Reopened: ' + r.text, m: r.who + ' · ' + r.when })) : []), hasReps: !!((c.rep || []).length || (c.reo || []).length),
end: c.res ? 'Resolved by ' + c.res.who + ' · ' + c.res.when + ': ' + c.res.text : (c.wd ? 'Withdrawn by ' + c.wd.who + ' · ' + c.wd.when + ': ' + c.wd.text : ''), hasEnd: !!(c.res || c.wd),
show: go(c), canShow: !!c.page,
canReply: can('reply') && !a, reply: start('reply'), canResolve: can('resolve') && !a, resolve: start('resolve'), canWithdraw: can('withdraw') && !a, withdraw: start('withdraw'), canReopen: can('reopen') && !a, reopen: start('reopen'),
acting: !!a, actLabel: { reply: 'Your reply', resolve: 'How the comment was addressed', withdraw: 'Reason for withdrawing', reopen: 'Reason for reopening' }[a] || '', actBtn: { reply: 'Save the reply', resolve: 'Resolve', withdraw: 'Withdraw', reopen: 'Reopen' }[a] || '',
actSet: (e) => { this.pvCmIn = e.target.value; }, actV: a ? (this.pvCmIn || '') : '', actGo: () => { const before = JSON.stringify(c); if (this.cmDo(o, c.id, a, this.pvCmIn || '', say)) { P.cmMsg = ''; P.cmPend = (l) => { const n2 = l.find((x) => x.id === c.id); return !!n2 && JSON.stringify(n2) !== before; }; tick(); } }, actCancel: () => { P.cmAct = null; this.pvCmIn = ''; tick(); } }; }),
pvCmMsg: msg, pvCmHasMsg: !!msg, pvCmMsgSty: /^Blocked\./.test(msg) ? 'background:#FBEFEA;color:#8A2D12' : 'background:#E3F1EC;color:#14562F',
pvCmCanPdf: !!P.bytes && items.some((c) => c.status !== 'Withdrawn'), pvCmPdf: () => { this.pvCmPdf(P, o, items); },
pvPageClick: (n) => (e) => { if (!P.cmPlace) return; let img = null; try { img = document.querySelector('#pv-pg-' + n + ' img'); } catch (er) { img = null; } if (!img || !e) return; const r = img.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height; if (x < 0 || x > 1 || y < 0 || y > 1) return;
P.cmPlace = false; P.cmDraft = { page: n, x, y, quote: '' }; tick(); this.pvQuote(n, x, y).then((q) => { if (P.cmDraft && P.cmDraft.page === n) { P.cmDraft.quote = q; tick(); } }); try { setTimeout(() => { const el = document.getElementById('pv-cm-text'); if (el) el.focus(); }, 60); } catch (er) { } },
pvPins: (n) => items.filter((c) => c.page === n && c.status !== 'Withdrawn').map((c) => ({ n: num[c.id], label: 'Comment ' + num[c.id] + ' (' + c.id + '), ' + c.status.toLowerCase() + ': ' + c.text.slice(0, 80), go: go(c),
style: 'position:absolute;left:' + (c.x * 100).toFixed(2) + '%;top:calc(' + (c.y * 100).toFixed(2) + '% - 24px);width:24px;height:24px;border-radius:50% 50% 50% 0;border:2px solid #FFFFFF;box-shadow:0 1px 4px rgba(0,0,0,0.35);font-size:11px;font-weight:700;padding:0;cursor:pointer;color:#FFFFFF;background:' + (c.status === 'Open' ? (c.kind === 'Must fix' ? '#C2410C' : '#1F64B0') : '#2E8B57') + (P.cmSel === c.id ? ';outline:3px solid #F2C94C' : '') })).concat(P.cmDraft && P.cmDraft.page === n ? [{ n: '+', label: 'New comment', go: () => { }, style: 'position:absolute;left:' + (P.cmDraft.x * 100).toFixed(2) + '%;top:calc(' + (P.cmDraft.y * 100).toFixed(2) + '% - 24px);width:24px;height:24px;border-radius:50% 50% 50% 0;border:2px dashed #0E6B5B;background:#FFFFFF;color:#0E6B5B;font-weight:700;padding:0' }] : [])
};
}
// the PDF with the comments as notes on the pages (any PDF reader shows them) and a list of the comments at the end
async pvCmPdf(P, o, items) {
const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 });
try {
const L = await this.pcLib(); const doc = await L.PDFDocument.load(P.bytes, { ignoreEncryption: true }); const ctx = doc.context; const pages = doc.getPages();
const keep = items.filter((c) => c.status !== 'Withdrawn'); const num = {}; items.forEach((c, i) => { num[c.id] = i + 1; });
const pdfDate = (s) => { const d = new Date(); const p = (n) => ('0' + n).slice(-2); return 'D:' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); };
keep.filter((c) => c.page && pages[c.page - 1]).forEach((c) => { const pg = pages[c.page - 1]; const { width, height } = pg.getSize(); const x = c.x * width; const y = (1 - c.y) * height;
const body = '[' + num[c.id] + '] ' + c.id + ' · ' + c.kind + ' · ' + c.status + '\n' + c.text + (c.quote ? '\nAt: “' + c.quote + '”' : '') + (c.rep || []).map((r) => '\n— ' + r.who + ' (' + r.when + '): ' + r.text).join('') + (c.res ? '\nResolved by ' + c.res.who + ' (' + c.res.when + '): ' + c.res.text : '');
const col = c.status === 'Open' ? (c.kind === 'Must fix' ? [0.76, 0.25, 0.05] : [0.12, 0.39, 0.69]) : [0.18, 0.55, 0.34];
const a = ctx.obj({ Type: 'Annot', Subtype: 'Text', Rect: [x - 10, y - 10, x + 10, y + 10], Contents: L.PDFHexString.fromText(body), T: L.PDFHexString.fromText(c.who), NM: L.PDFHexString.fromText(c.id), M: L.PDFString.of(pdfDate()), Name: 'Comment', C: col, F: 4, Open: false });
pg.node.addAnnot(ctx.register(a)); });
const nm = o.cmDoc ? o.cmDoc.replace('|', ' v') : (o.title || 'Document');
const rows = [['No.', 'Comment', 'Where', 'Type', 'Status', 'Text', 'By', 'Outcome']].concat(items.map((c) => [String(num[c.id]), c.id, c.page ? 'Page ' + c.page + (c.quote ? ': ' + c.quote : '') : 'General', c.kind, c.status, c.text + (c.rep || []).map((r) => ' | Reply, ' + r.who + ': ' + r.text).join(''), c.who + ', ' + c.when, c.res ? c.res.who + ', ' + c.res.when + ': ' + c.res.text : (c.wd ? 'Withdrawn: ' + c.wd.text : '')]));
const sum = await this.cvPdf({ title: 'Review comments: ' + nm, foot: 'List of comments added to the PDF by eQMS on ' + this.alStamp() + ' for ' + P.who + '. ' + items.length + ' comment(s), ' + items.filter((c) => c.status === 'Open').length + ' open.', blocks: [{ k: 'h', t: 'Review comments: ' + nm, lvl: 1 }, { k: 'p', t: (o.cmDoc ? 'Comments recorded in eQMS for this version, with their signatures in the audit trail.' : 'Comments added in the eQMS viewer; they are not stored in eQMS.') + ' Each comment is also a note on its page.' }, { k: 'tbl', rows, head: true, ws: [0.04, 0.14, 0.17, 0.10, 0.09, 0.22, 0.12, 0.12], size: 7 }] });
const sd = await L.PDFDocument.load(sum.u8); const cp = await doc.copyPages(sd, sd.getPageIndices()); cp.forEach((p) => doc.addPage(p));
const out = await doc.save(); const base = this.pcBase((o.meta && o.meta.name) || o.title || 'document') + '_with_comments.pdf';
const r = await this.fsDl(new Blob([out], { type: 'application/pdf' }), base); this.pvCmLast = out;
P.err2 = r === 'saved' ? base + ' downloaded, with ' + keep.length + ' comment' + (keep.length === 1 ? '' : 's') + ' as notes on the pages and a list at the end.' : (r === 'cancelled' ? 'Download cancelled.' : 'The download failed.');
const u = { pvTick: (this.state.pvTick || 0) + 1 }; if (r === 'saved') { u.pvMsg = (o.title || base) + ' downloaded as PDF with ' + items.length + ' comment(s) (' + base + ') by ' + P.who + '.'; u.pvOk = true; u.pvLog = (this.state.pvLog || []).concat([{ when: this.alStamp(), who: P.who, act: 'Downloaded the PDF with comments', what: o.title, mod: o.mod || '' }]).slice(-2000); }
this.setState(u);
} catch (e) { P.err2 = 'The PDF with comments could not be made: ' + (e && e.message ? e.message : e); tick(); }
}
