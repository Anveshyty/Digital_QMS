# b67: fixes for the defects found in the tester session of 19 December 2026
P = '/home/claude/eqms/'

METHODS = r"""
// ================= b67: defect fixes from the tester session of 19 December 2026 =================
// draft content (not yet effective) is for the people who work on it, and for the trainees of an approved version
dcDraftOk(d, statusOf) {
const a = this.uaCur(); if (!a || !d) return false; const H = this.dmsH();
if (d.obsolete || (H.released && H.released(d))) return true;
if ((this.state.trRecs || []).some((r) => r.person === a.name && r.mod === d.num + ' v' + d.ver && !r.void)) return true;
if (/external/i.test(a.kind || '') || a.dept === 'External') return false;
return ['raise', 'review', 'approveQa', 'docControl', 'edit', 'admin', 'superadmin'].some((p) => H.can(a, p));
}
// plain-language messages for PDF files that cannot be opened
pvErrText(e) {
const m = String(e && e.message ? e.message : (e || '')); const n = String((e && e.name) || '');
if (n === 'PasswordException' || /password/i.test(m)) return 'This PDF is protected with a password, so eQMS cannot open it. Ask for a copy without a password.';
if (n === 'InvalidPDFException' || /invalid pdf|xref|format ?error|unexpected|corrupt|missing pdf|stream must have data|bad (encoding|header)/i.test(m)) return 'The file is damaged or is not a valid PDF, so it cannot be shown. Download the original to check it, or ask for a new copy.';
return 'The file could not be shown (' + m.replace(/^Error: /, '').slice(0, 120) + ').';
}
pvHasEnc(u8) {
const look = (a, b) => { let s = ''; for (let i = a; i < b; i++) s += String.fromCharCode(u8[i]); return s.indexOf('/Encrypt') >= 0; };
const n = u8.length; const W = 65536; return look(0, Math.min(n, W)) || (n > W && look(Math.max(W, n - W), n));
}
async pvPwCheck(u8) {
try { const L = await this.pvLib(); const d = await L.getDocument({ data: u8.slice(), isEvalSupported: false }).promise; try { d.destroy(); } catch (er) { } return ''; }
catch (e) { const m = String(e && e.message ? e.message : e); if ((e && e.name === 'PasswordException') || /password/i.test(m)) return 'is protected with a password. eQMS cannot show, compare or check a protected file. Upload a copy without a password.'; return ''; }
}
// Cancel on a signature keeps what the person had typed: the form text is taken when the button is pressed and put back on Cancel
esSnapTake() {
const snap = {};
try { Object.keys(this).forEach((k) => { if (/^(state|props|es|pv|cmp|pc|ag|rs|st|fs|al|ua|audit|_)/.test(k)) return; const v = this[k]; if (typeof v === 'string') { snap[k] = { s: v }; return; } if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) { const ks = Object.keys(v); if (ks.length > 60) return; snap[k] = { o: v, c: Object.assign({}, v) }; } }); } catch (er) { }
this.esSnap = snap;
}
esSnapRestore() {
const sn = this.esSnap; this.esSnap = null; if (!sn) return;
Object.keys(sn).forEach((k) => { const e = sn[k]; if (Object.prototype.hasOwnProperty.call(e, 's')) { if (this[k] !== e.s) this[k] = e.s; return; } const cur = this[k]; if (cur !== e.o) { this[k] = Object.assign({}, e.c); return; } const ck = Object.keys(cur || {}); const same = ck.length === Object.keys(e.c).length && ck.every((x) => cur[x] === e.c[x]); if (!same) this[k] = Object.assign({}, e.c); });
}
esFocus(id) { try { this.esRet = document.activeElement; this.esRetId = (this.esRet && this.esRet.id) || ''; } catch (er) { this.esRet = null; this.esRetId = ''; } setTimeout(() => { try { const el = document.getElementById(id); if (el) el.focus(); } catch (er) { } }, 90); }
esKeys() {
if (this._esKeys) return; this._esKeys = true;
try {
document.addEventListener('keydown', (e) => {
if (e.key === 'Escape') {
const back = () => setTimeout(() => { try { const el = this.esRet && this.esRet.isConnected ? this.esRet : (this.esRetId ? document.getElementById(this.esRetId) : null); if (el) el.focus(); } catch (er) { } }, 80);
const es = document.getElementById('es-panel'); if (es) { const b = Array.prototype.slice.call(es.querySelectorAll('button')).find((x) => String(x.textContent || '').trim() === 'Cancel'); if (b) { e.preventDefault(); b.click(); back(); } return; }
const c = document.getElementById('cmp-close'); if (c) { e.preventDefault(); c.click(); back(); return; }
const v = document.getElementById('pv-close'); if (v) { e.preventDefault(); v.click(); back(); }
return;
}
if (e.key === 'Enter' && e.target && e.target.id === 'es-p') { e.preventDefault(); this.esTxt = Object.assign({}, this.esTxt || {}, { p: e.target.value }); this.esSign(); }
}, true);
} catch (er) { }
}
"""


def patch(m, full):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:110])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", METHODS + "\nfsSig(name, u8) {")
    # 1. eBMR: the second person's own password is the signature; the performer is not asked to sign "Checked"
    rep("this.setState({ alFail: flOk, alSigLog: (s.alSigLog || []).concat([{ when, who: u.name, mod: 'eBMR and eBPR', kind: 'Signed', text: 'Checked, data is accurate and complete: '",
        "this.es2nd = Date.now(); this.setState({ alFail: flOk, alSigLog: (s.alSigLog || []).concat([{ when, who: u.name, mod: 'eBMR and eBPR', kind: 'Signed', text: 'Checked, data is accurate and complete: '")
    rep("bpMsg: 'Step ' + y.no + ' checked and signed by ' + u.name + ' without signing out. '",
        "bpMsg: 'Step ' + y.no + ' checked by ' + u.name + ' without signing out. Signed electronically by ' + u.name + ' on ' + this.alStampS() + ' (' + this.alTz() + '): Checked, data is accurate and complete. '")
    rep("const legacy = this.alSigKeys().indexOf(key) >= 0", "const by2 = !!(this.es2nd && Date.now() - this.es2nd < 3000); if (by2) this.es2nd = 0;\nconst legacy = !by2 && this.alSigKeys().indexOf(key) >= 0")
    rep("const sigAll = !legacy && this.alSigAll(key, msg, p);", "const sigAll = !by2 && !legacy && this.alSigAll(key, msg, p);")
    # 2. a step's signature meaning is bound to the step (DMS: authored, reviewed, approved)
    rep("alGate(p) {\nif (!p || typeof p !== 'object') return p;", "alGate(p) {\nif (!p || typeof p !== 'object') return p;\nlet esNeed0 = null; if (Array.isArray(p.esNeed)) { esNeed0 = p.esNeed.slice(); p = Object.assign({}, p); delete p.esNeed; }")
    rep("const need = sigAll ? null : (key === 'dcMsg'", "const need = esNeed0 && esNeed0.length ? esNeed0 : sigAll ? null : (key === 'dcMsg'")
    rep("if (op) { this.esHeld = { p }; return op; }", "if (op) { this.esHeld = { p: esNeed0 ? Object.assign({}, p, { esNeed: esNeed0 }) : p }; return op; }")
    rep("const means = es ? es.need.concat(this.esMeans().filter((m) => es.need.indexOf(m) < 0)) : [];", "const means = es ? (es.need.length ? es.need.slice() : this.esMeans()) : [];")
    rep("let dcGrp = null; let dcHold = false;", "let dcGrp = null; let dcHold = false; const dcNeedM = { Authored: ['Authored and submitted'], Reviewed: ['Reviewed and found suitable'], Approved: ['Approved for use'] }[dcCur.sign] || null; const NEED = dcNeedM ? { esNeed: dcNeedM } : {};")
    rep("this.setState({ dcDocs: dcDocs.map((d) => (d === dcSelDoc ? Object.assign({}, d, { held: true,", "this.setState({ ...NEED, dcDocs: dcDocs.map((d) => (d === dcSelDoc ? Object.assign({}, d, { held: true,")
    rep("this.setState(Object.assign({ dcDocs: docs, dcMsg: m, dcOk: true }, trAdd.length ?", "this.setState(Object.assign({ dcDocs: docs, dcMsg: m, dcOk: true }, NEED, trAdd.length ?")
    rep("this.setState({ dcDocs: docs, dcMsg: m, dcOk: true });\n},\ndcMakeEff", "this.setState({ ...NEED, dcDocs: docs, dcMsg: m, dcOk: true });\n},\ndcMakeEff")
    # 3. a trainee who left: the training coordinator withdraws the assignment; Make effective says so
    rep("const stOf = (r) => { const st = stepsOf(r); if (r.step >= st.length) return 'Completed';", "const stOf = (r) => { if (r.void) return 'Withdrawn'; const st = stepsOf(r); if (r.step >= st.length) return 'Completed';")
    rep("trActShow: !selDone && !qzOn,", """trActShow: !selDone && !qzOn && !sel.void,
trVoidShow: !selDone && !sel.void && can(actor, 'trainMgmt'), trVoidVal: this.trVoidWhy || '', trSetVoid: (e) => { this.trVoidWhy = e.target.value; },
trVoid: () => {
if (!can(actor, 'trainMgmt')) { tSay(actor.name + ' cannot withdraw a training assignment. It needs the training coordinator.', false); return; }
if (sel.void || selDone) { tSay(sel.id + ' is ' + (sel.void ? 'already withdrawn.' : 'completed and cannot be withdrawn.'), false); return; }
const why = String(this.trVoidWhy || '').trim(); if (why.length < 10) { tSay('Give the reason for withdrawing ' + sel.id + ', at least ten characters (for example: left the company on 15 Dec 2026).', false); return; }
this.trVoidWhy = ''; try { const el = document.getElementById('tr-void-why'); if (el) el.value = ''; } catch (er) { }
this.setState({ trRecs: recs.map((r) => (r.id === sel.id ? Object.assign({}, r, { void: { by: actor.name, when: today, why }, hist: r.hist.concat([{ when: today, who: actor.name, text: 'Assignment withdrawn by the training coordinator. Reason: ' + why }]) }) : r)), trMsg: sel.id + ' (' + sel.person + ', ' + sel.mod + ') withdrawn by ' + actor.name + '. Reason: ' + why + '. It no longer counts as pending.', trOk: true });
},""")
    rep('<button type="button" class="btn" onClick="{{trReset}}">Reset for retraining</button></sc-if></div></sc-if>',
        '<button type="button" class="btn" onClick="{{trReset}}">Reset for retraining</button></sc-if></div></sc-if>'
        '<sc-if value="{{trVoidShow}}" hint-placeholder-val="{{false}}"><div id="tr-void-box" style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;border-top:1px solid #E3E8E6;padding-top:12px"><div style="flex:2 1 260px;min-width:0;display:flex;flex-direction:column;gap:4px"><label for="tr-void-why" class="lbl">Reason to withdraw the assignment (training coordinator)</label><input id="tr-void-why" class="inp" value="{{trVoidVal}}" onChange="{{trSetVoid}}"></div><button id="tr-void" type="button" class="btn" onClick="{{trVoid}}">Withdraw the assignment</button></div></sc-if>')
    rep("if (tp.pend.length) { dcSay('Blocked. The training is not complete: '", "const gone = tp.pend.filter((n) => { const u = (this.state.rmUsers || []).find((x) => x.name === n); return !u || u.active === false; });\nif (tp.pend.length) { dcSay('Blocked. The training is not complete: '")
    rep("'. A version is made effective only after everyone assigned has completed the read and understood training.', false); return; }",
        "'. A version is made effective only after everyone assigned has completed the read and understood training.' + (gone.length ? ' ' + gone.join(', ') + (gone.length === 1 ? ' is' : ' are') + ' no longer active: the training coordinator withdraws ' + (gone.length === 1 ? 'that assignment' : 'those assignments') + ' in Training (Withdraw the assignment, with the reason).' : ''), false); return; }")
    # 4. scanned (image-only) PDFs are not reported as the same
    rep("if (ta.err || tb.err) { C.st = 'err'; C.err = (ta.err ? A.label + ': ' + ta.err : '') + (tb.err ? ' ' + B.label + ': ' + tb.err : ''); tick(); return; }",
        "if (ta.err || tb.err) { C.st = 'err'; C.err = (ta.err ? A.label + ': ' + ta.err : '') + (tb.err ? ' ' + B.label + ': ' + tb.err : ''); tick(); return; }\n"
        "{ const noTxt = [[ta, A], [tb, B]].filter((x) => !(x[0].lines || []).some((l) => String(l == null ? '' : (l.t !== undefined ? l.t : l)).trim())); if (noTxt.length) { C.st = 'err'; C.err = noTxt.map((x) => x[1].label + ' (' + (x[0].pages || '?') + ' page' + (x[0].pages === 1 ? '' : 's') + ')').join(' and ') + (noTxt.length === 1 ? ' has' : ' have') + ' no text that can be read: it looks like a scanned or image-only PDF. The versions cannot be compared as text, and they are not reported as the same. Compare the pages in the viewer, or attach a searchable (OCR) PDF.'; this.setState({ pvTick: (this.state.pvTick || 0) + 1, pvLog: (this.state.pvLog || []).concat([{ when: this.alStamp(), who: C.who, act: 'Comparison not possible: no text in ' + noTxt.map((x) => x[1].label).join(' and '), what: C.o.title, mod: C.o.mod || '' }]).slice(-2000) }); return; } }")
    # 5. drafts hidden from viewers and external accounts
    rep("const src = this.dcPvSrc(sel, statusOf); const vers = this.dcPvVers(docs, sel.num, statusOf); const key = sel.num + '|' + sel.ver;",
        "const okSel = this.dcDraftOk(sel, statusOf); const src = okSel ? this.dcPvSrc(sel, statusOf) : null; const vers = this.dcPvVers(docs, sel.num, statusOf).filter((v) => { const dd = (docs || []).find((x) => x.num + '|' + x.ver === v.key); return !dd || this.dcDraftOk(dd, statusOf); }); const key = sel.num + '|' + sel.ver;", 2)
    rep("dcCanView: !!src,", "dcCanView: !!src, dcPvHidden: !okSel, dcPvHiddenText: sel.num + ' v' + sel.ver + ' is not effective. Its content is shown only to the people who work on it (authors, reviewers, approvers and Document controllers) and, once approved, to the people assigned its read and understood training.', ...(okSel ? {} : { dcFileOpenable: false }),")
    rep("' has no file to show.', vlOk: false }); },", "(okSel ? ' has no file to show.' : ' is not effective; its content is shown only to the people who work on it.'), vlOk: false }); },")
    rep('<sc-if value="{{dcHasRendNote}}" hint-placeholder-val="{{false}}"><div class="muted" style="font-size:12px">{{dcRendNote}}</div></sc-if>',
        '<sc-if value="{{dcPvHidden}}" hint-placeholder-val="{{false}}"><div id="dc-pv-hidden" class="muted" style="font-size:12px">{{dcPvHiddenText}}</div></sc-if><sc-if value="{{dcHasRendNote}}" hint-placeholder-val="{{false}}"><div class="muted" style="font-size:12px">{{dcRendNote}}</div></sc-if>')
    # 6. Telugu, Chinese, Rupee and other characters: drawn as images, with an invisible Unicode text layer for search and comparison
    rep("const COL = { add: ['0.85 0.94 0.88'", r"""const uniNeed = (s) => { if (typeof document === 'undefined') return false; const a = String(s == null ? '' : s); return (this.cvEnc(a).match(/\?/g) || []).length > (a.match(/\?/g) || []).length; };
let uCvs = null; const uniUsed = {};
const uniLines = (t, f, size, ind, rgb, roomK, stepK) => {
if (!uCvs) uCvs = document.createElement('canvas');
const S = 3; const font = (f === 'F2' ? 'bold ' : '') + (size * S) + 'px "Segoe UI","Nirmala UI","Gautami","Noto Sans Telugu","Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Noto Sans",Arial,sans-serif';
const ctx = uCvs.getContext('2d'); ctx.font = font; const Wd = (CW - ind) * S; const lines = []; let line = '';
String(t).replace(/\s+/g, ' ').trim().split(/(\s)/).forEach((w) => { const tt = line + w; if (ctx.measureText(tt).width <= Wd) { line = tt; return; } if (line.trim()) lines.push(line.trim()); line = ''; let rest = w.trim(); while (rest && ctx.measureText(rest).width > Wd) { let k = rest.length - 1; while (k > 1 && ctx.measureText(rest.slice(0, k)).width > Wd) k--; lines.push(rest.slice(0, k)); rest = rest.slice(k); } line = rest; });
if (line.trim()) lines.push(line.trim());
const css = 'rgb(' + String(rgb || '0.09 0.13 0.12').split(' ').map((v) => Math.round(parseFloat(v) * 255)).join(',') + ')';
lines.forEach((l) => {
room(size * roomK); y -= size * stepK;
ctx.font = font; const w = Math.max(4, Math.ceil(ctx.measureText(l).width) + 6); const h = Math.ceil(size * S * 1.45);
uCvs.width = w; uCvs.height = h; const c2 = uCvs.getContext('2d'); c2.fillStyle = '#ffffff'; c2.fillRect(0, 0, w, h); c2.font = font; c2.fillStyle = css; c2.textBaseline = 'alphabetic'; c2.fillText(l, 3, Math.round(size * S * 1.1));
const bin = atob(uCvs.toDataURL('image/jpeg', 0.92).split(',')[1]); const jpg = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) jpg[i] = bin.charCodeAt(i);
const n = imgs.length; imgs.push({ w, h, jpg }); const pw = w / S; const ph = h / S; const x = ML + ind;
ops.push('q ' + pw.toFixed(2) + ' 0 0 ' + ph.toFixed(2) + ' ' + (x - 1).toFixed(2) + ' ' + (y + size * 1.1 - ph).toFixed(2) + ' cm /Im' + n + ' Do Q');
let hex = ''; for (let i = 0; i < l.length; i++) { const cu = l.charCodeAt(i); uniUsed[cu] = 1; hex += ('000' + cu.toString(16)).slice(-4).toUpperCase(); }
ops.push('q BT 3 Tr /F4 ' + size + ' Tf ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td <' + hex + '> Tj ET Q');
});
};
const COL = { add: ['0.85 0.94 0.88'""")
    rep("if (bl.k === 'h') { const size", "if (bl.k === 'h' && uniNeed(bl.t)) { const size = bl.lvl === 1 ? 15 : (bl.lvl === 2 ? 12.5 : 11); y -= bl.lvl === 1 ? 4 : 8; uniLines(bl.t, 'F2', size, 0, null, 1.35, 1.25); y -= 4; return; }\nif (bl.k === 'h') { const size")
    rep("if (bl.k === 'p') { const f = bl.mono", "if (bl.k === 'p' && !bl.mono && uniNeed(bl.t) && String(bl.t).trim()) { const size = bl.size || 10; uniLines(bl.t, 'F1', size, bl.ind || 0, bl.rgb, 1.4, 1.32); y -= bl.tight ? 1 : 3; return; }\nif (bl.k === 'p') { const f = bl.mono")
    rep("const kids = [];\nfor (let i = 0; i < N; i++) {", "const uniOn = Object.keys(uniUsed).length > 0; const F4N = firstPage + N * 2 + 1;\nconst kids = [];\nfor (let i = 0; i < N; i++) {")
    rep("/F3 5 0 R >>' + xo + ' >> /Contents", "/F3 5 0 R' + (uniOn ? ' /F4 ' + F4N + ' 0 R' : '') + ' >>' + xo + ' >> /Contents")
    rep("const xo0 = off; const n = info + 1;", r"""let nLast = info;
if (uniOn) {
const cps = Object.keys(uniUsed).map(Number).sort((a, b) => a - b);
let cm = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
for (let i = 0; i < cps.length; i += 100) { const ch = cps.slice(i, i + 100); cm += ch.length + ' beginbfchar\n' + ch.map((c) => { const h = ('000' + c.toString(16)).slice(-4).toUpperCase(); return '<' + h + '> <' + h + '>'; }).join('\n') + '\nendbfchar\n'; }
cm += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
obj(F4N, ['<< /Type /Font /Subtype /Type0 /BaseFont /EQMSUnicodeText /Encoding /Identity-H /DescendantFonts [' + (F4N + 1) + ' 0 R] /ToUnicode ' + (F4N + 3) + ' 0 R >>']);
obj(F4N + 1, ['<< /Type /Font /Subtype /CIDFontType2 /BaseFont /EQMSUnicodeText /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ' + (F4N + 2) + ' 0 R /DW 500 /CIDToGIDMap /Identity >>']);
obj(F4N + 2, ['<< /Type /FontDescriptor /FontName /EQMSUnicodeText /Flags 32 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 900 /Descent -200 /CapHeight 700 /StemV 80 >>']);
obj(F4N + 3, ['<< /Length ' + cm.length + ' >>\nstream\n' + cm + '\nendstream']);
nLast = F4N + 3;
}
const xo0 = off; const n = nLast + 1;""")
    # 7. Cancel on a signature keeps the form
    rep("if (!b || b.closest('#es-panel')) return; this.esBtn = b; this.esBtnAt = Date.now(); }, true);", "if (!b || b.closest('#es-panel')) return; this.esBtn = b; this.esBtnAt = Date.now(); this.esSnapTake(); }, true); this.esKeys();")
    rep("esCancel: () => { this.esPay = null; this.esHeld = null;", "esCancel: () => { if (this.esHeld) this.esSnapRestore(); this.esPay = null; this.esHeld = null;")
    # 8 and 9. password-protected PDFs refused at upload; plain messages for damaged or protected files
    rep("const sg = this.fsSig(nm, u8); if (sg) return { err: nm + ' ' + sg + '.' };", "const sg = this.fsSig(nm, u8); if (sg) return { err: nm + ' ' + sg + '.' };\nif (this.pvIsPdf(u8) && this.pvHasEnc(u8)) { const pe = await this.pvPwCheck(u8); if (pe) return { err: nm + ' ' + pe }; }")
    rep("this.pv.err = 'The file could not be shown: ' + (e && e.message ? e.message : e);", "this.pv.err = this.pvErrText(e);")
    rep("C.err = 'The comparison could not be made: ' + (e && e.message ? e.message : e);", "C.err = 'The comparison could not be made. ' + this.pvErrText(e);")
    rep("it.st = 'err'; it.err = String(e && e.message ? e.message : e).replace(/^Error: /, '');", "it.st = 'err'; it.err = /password|invalid pdf|xref|format ?error|corrupt|unexpected/i.test(String(e && e.message ? e.message : e) + ' ' + String((e && e.name) || '')) ? this.pvErrText(e) : String(e && e.message ? e.message : e).replace(/^Error: /, '');")
    # 10. dialogs: aria-modal, focus on open, Escape closes; Enter in the password field signs
    rep('role="dialog" aria-label="Document viewer"', 'role="dialog" aria-modal="true" aria-label="Document viewer"')
    rep('role="dialog" aria-label="Compare versions"', 'role="dialog" aria-modal="true" aria-label="Compare versions"')
    rep("this.pv = { o, id, st: 'load',", "this.esFocus('pv-close'); this.pv = { o, id, st: 'load',")
    rep("this.cmp = { o, a: o.a || o.vers[1].key,", "this.esFocus('cmp-close'); this.cmp = { o, a: o.a || o.vers[1].key,")
    rep("return { es: { need: needs, comReq: !!comReq, label,", "this.esFocus('es-p'); return { es: { need: needs, comReq: !!comReq, label,")
    # 11. comparison details fit a phone screen
    rep('id="cmp-meta" style="display:grid;grid-template-columns:160px 1fr 1fr;', 'id="cmp-meta" style="display:grid;grid-template-columns:minmax(64px,26%) minmax(0,1fr) minmax(0,1fr);overflow-wrap:anywhere;')
    return m


if __name__ == '__main__':
    for src, dst, full in [(P + 'Main_b66.html', P + 'Main_b67.html', False), (P + 'eQMS_full_b66.html', P + 'eQMS_full_b67.html', True)]:
        m = open(src).read(); m = patch(m, full); open(dst, 'w').write(m); print('patched', dst, len(m))
