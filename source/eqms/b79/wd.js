// ===== b79: native Word editing inside eQMS. Opens a .docx, edits headings, paragraphs, bold, italic, underline, lists, tables, header and footer text, and saves a new .docx.
// Unchanged paragraphs and tables keep their original Word XML; pictures, fields, hyperlinks, content controls and tracked changes are kept as they are (locked).
wdNs() { return 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'; }
wdSer(d) { return new XMLSerializer().serializeToString(d).replace(/^<\?xml[^>]*\?>\s*/, ''); }
wdEsc(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
wdKids(el, n) { return Array.prototype.filter.call(el ? el.childNodes : [], (c) => c.nodeType === 1 && (!n || c.localName === n)); }
wdAttr(el, n) { if (!el) return null; const v = el.getAttributeNS(this.wdNs(), n); return v === '' || v === null ? el.getAttribute('w:' + n) : v; }
wdOn(el) { if (!el) return false; const v = this.wdAttr(el, 'val'); return v === null || v === undefined || ['0', 'false', 'off', 'none'].indexOf(String(v).toLowerCase()) < 0; }
// styles of the document: id by name, for headings, title and lists
wdStyles(z) {
const out = { byName: {}, names: {}, has: {} }; const f = z['word/styles.xml']; if (!f) return out;
const x = this.cvXml(f); this.cvAll(x.documentElement, 'style').forEach((s) => { if (this.wdAttr(s, 'type') !== 'paragraph') return; const id = this.wdAttr(s, 'styleId'); const nm = this.wdKids(s, 'name')[0]; const n = String(nm ? this.wdAttr(nm, 'val') : id || '').toLowerCase(); out.byName[n] = id; out.names[id] = n; });
return out;
}
wdKindOf(st, S) { const n = String((S.names[st] || st || '')).toLowerCase(); let m = /^heading ?(\d)$/.exec(n); if (m) return 'h' + Math.min(3, +m[1]); if (n === 'title') return 'title'; if (n === 'list bullet') return 'lb'; if (n === 'list number') return 'ln'; return ''; }
// a paragraph as runs of text with bold, italic and underline; anything Word-only makes it locked
wdPara(p, S) {
const pPr = this.wdKids(p, 'pPr')[0]; const ps = pPr ? this.wdKids(pPr, 'pStyle')[0] : null; const st = ps ? this.wdAttr(ps, 'val') : ''; const np = pPr ? this.wdKids(pPr, 'numPr')[0] : null;
const runs = []; let lock = ''; const IGN = ['proofErr', 'bookmarkStart', 'bookmarkEnd', 'commentRangeStart', 'commentRangeEnd', 'permStart', 'permEnd', 'pPr', 'lastRenderedPageBreak'];
const LOCK = { hyperlink: 'hyperlink', fldSimple: 'field', smartTag: 'smart tag', sdt: 'content control', ins: 'tracked change', del: 'tracked change', moveFrom: 'tracked change', moveTo: 'tracked change', customXml: 'custom XML', oMath: 'equation', oMathPara: 'equation' };
const run = (r) => { const rp = this.wdKids(r, 'rPr')[0]; const f = { b: !!(rp && this.wdOn(this.wdKids(rp, 'b')[0])), i: !!(rp && this.wdOn(this.wdKids(rp, 'i')[0])), u: !!(rp && this.wdKids(rp, 'u')[0] && this.wdOn(this.wdKids(rp, 'u')[0])) };
this.wdKids(r).forEach((c) => { const n = c.localName; if (n === 'rPr' || n === 'lastRenderedPageBreak' || n === 'softHyphen') return; if (n === 't') runs.push(Object.assign({ t: c.textContent }, f)); else if (n === 'tab' || n === 'ptab') runs.push(Object.assign({ t: '\t' }, f)); else if (n === 'br' || n === 'cr') { if (this.wdAttr(c, 'type') === 'page') lock = lock || 'page break'; else runs.push(Object.assign({ t: '\n' }, f)); } else if (n === 'noBreakHyphen') runs.push(Object.assign({ t: '-' }, f)); else if (n === 'drawing' || n === 'pict' || n === 'object') lock = lock || 'picture'; else if (n === 'fldChar' || n === 'instrText') lock = lock || 'field'; else if (/Reference$/.test(n)) lock = lock || 'note reference'; else if (n === 'sym') lock = lock || 'symbol'; else lock = lock || n; }); };
this.wdKids(p).forEach((c) => { const n = c.localName; if (IGN.indexOf(n) >= 0) return; if (n === 'r') run(c); else lock = lock || LOCK[n] || n; });
const m = []; runs.forEach((r) => { const l = m[m.length - 1]; if (l && l.b === r.b && l.i === r.i && l.u === r.u) l.t += r.t; else m.push(Object.assign({}, r)); });
return { st: st || '', kind: this.wdKindOf(st, S) || (np ? 'num' : ''), num: !!np, runs: m.filter((r) => r.t !== ''), lock, text: m.map((r) => r.t).join('') };
}
wdTable(t, S) {
let lock = ''; const rows = this.wdKids(t, 'tr').map((tr) => this.wdKids(tr, 'tc').map((tc) => { if (this.wdKids(tc, 'tbl').length) lock = lock || 'nested table'; return this.wdKids(tc, 'p').map((p) => this.wdPara(p, S)); }));
if (this.wdKids(t).some((c) => c.localName === 'sdt' || c.localName === 'customXml')) lock = lock || 'content control';
return { rows, lock };
}
// the parts that are edited: the body, then each header and footer
wdParts(z) {
const out = [{ name: 'word/document.xml', label: 'Document', kind: 'body' }]; const rel = z['word/_rels/document.xml.rels']; if (!rel) return out;
const R = this.cvXml(rel); const seen = {}; this.cvAll(R.documentElement, 'Relationship').forEach((r) => { const ty = r.getAttribute('Type') || ''; const tg = String(r.getAttribute('Target') || '').replace(/^\/?word\//, '').replace(/^\//, ''); const k = /\/header$/.test(ty) ? 'header' : (/\/footer$/.test(ty) ? 'footer' : ''); if (!k || seen[tg] || !z['word/' + tg]) return; seen[tg] = 1; out.push({ name: 'word/' + tg, label: (k === 'header' ? 'Header' : 'Footer') + ' (' + tg.replace(/\.xml$/, '') + ')', kind: k }); });
return out;
}
wdModel(z) {
const S = this.wdStyles(z); const parts = this.wdParts(z).map((P) => { const x = this.cvXml(z[P.name]); const root = P.kind === 'body' ? this.cvAll(x.documentElement, 'body')[0] : x.documentElement; const blocks = this.wdKids(root).map((c, i) => { const n = c.localName; if (n === 'p') return Object.assign({ k: 'p', i }, this.wdPara(c, S)); if (n === 'tbl') return Object.assign({ k: 'tbl', i }, this.wdTable(c, S)); if (n === 'sectPr') return { k: 'sect', i }; if (n === 'bookmarkStart' || n === 'bookmarkEnd') return { k: 'skip', i }; return { k: 'raw', i, lock: n === 'sdt' ? 'content control' : n }; }); return Object.assign({}, P, { blocks }); });
return { S, parts };
}
// ---------- the editor window (outside the page markup, so the app never redraws over the person's typing)
wdCss() {
if (document.getElementById('wd-css')) return; const st = document.createElement('style'); st.id = 'wd-css';
st.textContent = '#wd-ov{position:fixed;inset:0;z-index:70;background:rgba(16,32,29,.55);display:flex;flex-direction:column;font-family:inherit}#wd-ov .wd-bar{background:#fff;border-bottom:1px solid #D5DDDA;padding:8px 14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}#wd-ov .wd-tb{background:#F4F6F4;border-bottom:1px solid #D5DDDA;padding:6px 14px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}#wd-ov button{height:30px;padding:0 10px;border:1px solid #C9D2CE;border-radius:6px;background:#fff;font:inherit;font-size:13px;cursor:pointer}#wd-ov button.p{background:#0E6B5B;color:#fff;border-color:#0E6B5B}#wd-ov button.on{background:#DCEEEA;border-color:#0E6B5B}#wd-ov select,#wd-ov input{height:30px;border:1px solid #C9D2CE;border-radius:6px;font:inherit;font-size:13px;padding:0 6px;background:#fff}#wd-ov .wd-scroll{flex:1;overflow:auto;padding:24px 12px}#wd-ov .wd-page{background:#fff;max-width:794px;margin:0 auto 24px;box-shadow:0 2px 12px rgba(0,0,0,.25);padding:56px 64px;box-sizing:border-box;font-family:Calibri,Carlito,Arial,sans-serif;font-size:11pt;line-height:1.35;color:#111}#wd-ov .wd-part{font-size:11px;color:#5B6965;text-transform:uppercase;letter-spacing:.04em;margin:8px 0 4px;border-top:1px dashed #C9D2CE;padding-top:6px}#wd-ov .wd-p{min-height:1.35em;white-space:pre-wrap;outline:none;padding:1px 2px;margin:0 0 6px;border-radius:3px}#wd-ov .wd-p:focus{background:#F3F8F6}#wd-ov .wd-h1{font-size:16pt;font-weight:700;color:#0A4F43;margin-top:10px}#wd-ov .wd-h2{font-size:13pt;font-weight:700;color:#0A4F43;margin-top:8px}#wd-ov .wd-h3{font-size:12pt;font-weight:700}#wd-ov .wd-title{font-size:20pt;font-weight:700}#wd-ov .wd-lb,#wd-ov .wd-ln,#wd-ov .wd-num{padding-left:26px;position:relative}#wd-ov .wd-lb::before{content:"\\2022";position:absolute;left:10px}#wd-ov .wd-ln::before,#wd-ov .wd-num::before{content:"#";position:absolute;left:6px;color:#5B6965;font-size:10px;top:3px}#wd-ov .wd-lock{background:#F1F3F2;color:#3B4744;border:1px dashed #A8B5B0;cursor:pointer}#wd-ov .wd-lock::after{content:attr(data-why);display:block;font-size:10px;color:#7A3A06;text-transform:none}#wd-ov table.wd-t{border-collapse:collapse;width:100%;margin:4px 0 10px}#wd-ov table.wd-t td{border:1px solid #8FA39D;vertical-align:top;padding:3px 5px;min-width:30px}#wd-ov table.wd-t td .wd-p{margin:0}#wd-ov .wd-cur{box-shadow:inset 3px 0 0 #0E6B5B}#wd-ov .wd-msg{font-size:13px}#wd-ov .wd-raw{font-size:11px;color:#5B6965;border:1px dashed #C9D2CE;padding:2px 6px;margin:2px 0 6px}';
document.head.appendChild(st);
}
wdRunsHtml(runs) { if (!runs.length) return '<br>'; return runs.map((r) => { let h = this.wdEsc(r.t).replace(/\n/g, '<br>'); if (r.u) h = '<u>' + h + '</u>'; if (r.i) h = '<i>' + h + '</i>'; if (r.b) h = '<b>' + h + '</b>'; return h; }).join('') + (/\n$/.test(runs[runs.length - 1].t) ? '<br>' : ''); }
wdPEl(m, key, edit) {
const d = document.createElement('div'); d.className = 'wd-p' + (m.kind ? ' wd-' + m.kind : '') + (m.lock ? ' wd-lock' : ''); if (key !== null && key !== undefined) d.setAttribute('data-k', key); d.setAttribute('data-st', m.st || ''); d.setAttribute('data-kind', m.kind || '');
if (m.lock) { d.setAttribute('data-why', 'Kept unchanged: ' + m.lock); d.textContent = m.text || ''; d.tabIndex = 0; } else { d.contentEditable = edit ? 'true' : 'false'; d.innerHTML = this.wdRunsHtml(m.runs || []); }
return d;
}
wdTblEl(t, key, edit) {
const tb = document.createElement('table'); tb.className = 'wd-t'; if (key !== null && key !== undefined) tb.setAttribute('data-k', key); if (t.lock) { tb.setAttribute('data-lock', t.lock); tb.style.opacity = '.7'; }
t.rows.forEach((row, ri) => { const tr = document.createElement('tr'); tr.setAttribute('data-r', ri); row.forEach((cell) => { const td = document.createElement('td'); (cell.length ? cell : [{ runs: [], st: '', kind: '' }]).forEach((pm, pi) => { const pe = this.wdPEl(pm, pi, edit && !t.lock); td.appendChild(pe); }); tr.appendChild(td); }); tb.appendChild(tr); });
return tb;
}
async wdOpen(o) {
const W = this.wd = { o, busy: false, cur: null, dirty: false };
let z; try { z = await this.cvUnzip(o.u8); if (!z['word/document.xml']) throw new Error('word/document.xml is missing'); } catch (e) { return { err: (o.name || 'The file') + ' is not a Word (.docx) file that can be edited: ' + (e && e.message ? e.message : e) + '.' }; }
W.z = z; W.M = this.wdModel(z); this.wdCss();
const old = document.getElementById('wd-ov'); if (old) old.remove();
const ov = document.createElement('div'); ov.id = 'wd-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Word editor');
const edit = o.canEdit !== false;
ov.innerHTML = '<div class="wd-bar"><div style="flex:1 1 260px;min-width:0"><div style="font-weight:600" id="wd-title"></div><div style="font-size:12px;color:#5B6965" id="wd-sub"></div></div><span class="wd-msg" id="wd-msg" role="status"></span>' + (edit ? '<button type="button" class="p" id="wd-save">Save as new file version</button>' : '') + '<button type="button" id="wd-close">Close</button></div>'
+ (edit ? '<div class="wd-tb"><select id="wd-style" aria-label="Paragraph style"></select><button type="button" id="wd-b" title="Bold (Ctrl+B)"><b>B</b></button><button type="button" id="wd-i" title="Italic (Ctrl+I)"><i>I</i></button><button type="button" id="wd-u" title="Underline (Ctrl+U)"><u>U</u></button><span style="width:8px"></span><button type="button" id="wd-addp">Add paragraph</button><button type="button" id="wd-delp">Delete paragraph</button><span style="width:8px"></span><input id="wd-tr" type="number" min="1" max="50" value="3" style="width:52px" aria-label="Rows"><span style="font-size:12px">x</span><input id="wd-tc" type="number" min="1" max="12" value="3" style="width:52px" aria-label="Columns"><button type="button" id="wd-tbl">Insert table</button><button type="button" id="wd-addr">Add row</button><button type="button" id="wd-delr">Delete row</button><span style="width:8px"></span><input id="wd-find" placeholder="Find" style="width:120px"><input id="wd-repl" placeholder="Replace with" style="width:120px"><button type="button" id="wd-rall">Replace all</button><span id="wd-count" style="font-size:12px;color:#5B6965;margin-left:auto"></span></div>' : '')
+ '<div class="wd-scroll"><div class="wd-page" id="wd-page"></div></div>';
document.body.appendChild(ov);
ov.querySelector('#wd-title').textContent = o.title || 'Word editor'; ov.querySelector('#wd-sub').textContent = (o.name || '') + (o.sub ? ' · ' + o.sub : '') + (edit ? ' · Changes are saved as a new file version with your electronic signature; the earlier version is kept.' : ' · Read only.');
const page = ov.querySelector('#wd-page');
W.M.parts.forEach((P, pi) => { const sec = document.createElement('div'); sec.className = 'wd-sec'; sec.setAttribute('data-part', pi); if (P.kind !== 'body') { const h = document.createElement('div'); h.className = 'wd-part'; h.textContent = P.label; sec.appendChild(h); } P.blocks.forEach((b) => { if (b.k === 'p') sec.appendChild(this.wdPEl(b, b.i, edit)); else if (b.k === 'tbl') sec.appendChild(this.wdTblEl(b, b.i, edit)); else if (b.k === 'raw') { const d = document.createElement('div'); d.className = 'wd-raw'; d.setAttribute('data-k', b.i); d.textContent = 'Kept unchanged: ' + b.lock; sec.appendChild(d); } }); page.appendChild(sec); });
// headers first, body, footers last
const secs = Array.prototype.slice.call(page.children); secs.sort((a, c) => { const ka = W.M.parts[+a.getAttribute('data-part')].kind; const kc = W.M.parts[+c.getAttribute('data-part')].kind; const r = { header: 0, body: 1, footer: 2 }; return r[ka] - r[kc]; }).forEach((s) => page.appendChild(s));
W.orig = this.wdHarvestAll(page);
const msg = (t, bad) => { const m = ov.querySelector('#wd-msg'); m.textContent = t; m.style.color = bad ? '#9A3412' : '#0A4F43'; };
W.msg = msg;
const close = () => { if (W.dirty && !W.closeOk) { W.closeOk = true; msg('There are unsaved changes. Press Close again to leave without saving.', true); return; } ov.remove(); this.wd = null; if (o.onClose) o.onClose(); };
ov.querySelector('#wd-close').addEventListener('click', close);
ov.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.getElementById('es-panel')) { e.preventDefault(); close(); } });
if (!edit) return { ok: true };
const sty = ov.querySelector('#wd-style'); const S = W.M.S;
const opts = [['', 'Normal'], ['title', 'Title'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['lb', 'List bullet'], ['ln', 'List number']];
const curP = () => { const c = W.cur; return c && c.isConnected ? c : null; };
const setOpts = () => { const c = curP(); const k = c ? c.getAttribute('data-kind') : ''; const st = c ? c.getAttribute('data-st') : ''; const own = c && st && !k ? [['keep:' + st, 'Style: ' + (S.names[st] || st)]] : []; sty.innerHTML = own.concat(opts).map((x) => '<option value="' + this.wdEsc(x[0]) + '">' + this.wdEsc(x[1]) + '</option>').join(''); sty.value = own.length ? own[0][0] : (k === 'num' ? '' : k); sty.disabled = !c || c.classList.contains('wd-lock'); };
const count = () => { const t = page.innerText || ''; const n = (t.match(/\S+/g) || []).length; ov.querySelector('#wd-count').textContent = n + ' words'; };
page.addEventListener('focusin', (e) => { const p = e.target.closest && e.target.closest('.wd-p'); if (!p) return; if (W.cur && W.cur !== p) W.cur.classList.remove('wd-cur'); W.cur = p; p.classList.add('wd-cur'); setOpts(); });
page.addEventListener('click', (e) => { const p = e.target.closest && e.target.closest('.wd-p.wd-lock'); if (p) { if (W.cur && W.cur !== p) W.cur.classList.remove('wd-cur'); W.cur = p; p.classList.add('wd-cur'); setOpts(); } });
page.addEventListener('input', () => { W.dirty = true; W.closeOk = false; count(); });
const mkP = (kind, st) => this.wdPEl({ runs: [], st: st || '', kind: kind || '' }, null, true);
const caretTo = (el, end) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(!end); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); el.focus(); };
page.addEventListener('keydown', (e) => {
const p = e.target.closest && e.target.closest('.wd-p'); if (!p || p.classList.contains('wd-lock')) return;
const sel = window.getSelection(); if (!sel.rangeCount) return; const r = sel.getRangeAt(0);
if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); r.deleteContents(); const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEnd(p, p.childNodes.length); const frag = tail.extractContents(); const k = p.getAttribute('data-kind'); const n = mkP(k === 'lb' || k === 'ln' || k === 'num' ? k : '', k === 'lb' || k === 'ln' || k === 'num' ? p.getAttribute('data-st') : ''); n.innerHTML = ''; n.appendChild(frag); if (!(n.textContent || '').length && !n.querySelector('br')) n.innerHTML = '<br>'; if (!(p.textContent || '').length && !p.querySelector('br')) p.innerHTML = '<br>'; p.parentNode.insertBefore(n, p.nextSibling); caretTo(n, false); W.dirty = true; count(); return; }
if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); document.execCommand('insertLineBreak'); W.dirty = true; return; }
if (e.key === 'Backspace' && r.collapsed) { const pre = document.createRange(); pre.setStart(p, 0); pre.setEnd(r.startContainer, r.startOffset); if (pre.toString() === '' && !pre.cloneContents().querySelector('br')) { const prev = p.previousElementSibling; if (prev && prev.classList.contains('wd-p') && !prev.classList.contains('wd-lock')) { e.preventDefault(); const emptyPrev = !(prev.textContent || '').length; if (emptyPrev) prev.innerHTML = ''; const mark = document.createElement('span'); prev.appendChild(mark); while (p.firstChild) { if (p.firstChild.nodeName === 'BR' && p.childNodes.length === 1) { p.removeChild(p.firstChild); break; } prev.appendChild(p.firstChild); } p.remove(); const rr = document.createRange(); rr.setStartBefore(mark); rr.collapse(true); mark.remove(); if (!prev.childNodes.length) prev.innerHTML = '<br>'; sel.removeAllRanges(); sel.addRange(rr); prev.focus(); W.dirty = true; count(); } } }
});
const fmt = (c) => { const p = curP(); if (!p || p.classList.contains('wd-lock')) { msg('Click in a paragraph first.', true); return; } document.execCommand('styleWithCSS', false, false); document.execCommand(c); W.dirty = true; };
ov.querySelector('#wd-b').addEventListener('mousedown', (e) => { e.preventDefault(); fmt('bold'); }); ov.querySelector('#wd-i').addEventListener('mousedown', (e) => { e.preventDefault(); fmt('italic'); }); ov.querySelector('#wd-u').addEventListener('mousedown', (e) => { e.preventDefault(); fmt('underline'); });
sty.addEventListener('change', () => { const p = curP(); if (!p || p.classList.contains('wd-lock')) return; const v = sty.value; if (/^keep:/.test(v)) return; ['wd-h1', 'wd-h2', 'wd-h3', 'wd-title', 'wd-lb', 'wd-ln', 'wd-num'].forEach((c) => p.classList.remove(c)); p.setAttribute('data-kind', v); p.setAttribute('data-st', ''); if (v) p.classList.add('wd-' + v); W.dirty = true; setOpts(); p.focus(); });
ov.querySelector('#wd-addp').addEventListener('click', () => { const p = curP(); const n = mkP('', ''); const host = p ? p : (page.querySelector('.wd-sec[data-part="0"]') || page); if (p) p.parentNode.insertBefore(n, p.nextSibling); else host.appendChild(n); caretTo(n, false); W.dirty = true; });
ov.querySelector('#wd-delp').addEventListener('click', () => { const p = curP(); if (!p) { msg('Click in a paragraph first.', true); return; } const td = p.closest('td'); if (td && td.querySelectorAll('.wd-p').length <= 1) { p.innerHTML = '<br>'; W.dirty = true; return; } const nx = p.nextElementSibling || p.previousElementSibling; p.remove(); W.cur = null; if (nx && nx.classList.contains('wd-p')) caretTo(nx, false); W.dirty = true; count(); });
ov.querySelector('#wd-tbl').addEventListener('click', () => { const R = Math.max(1, Math.min(50, parseInt(ov.querySelector('#wd-tr').value, 10) || 3)); const C = Math.max(1, Math.min(12, parseInt(ov.querySelector('#wd-tc').value, 10) || 3)); let p = curP(); if (p && p.closest('td')) p = p.closest('table'); const t = this.wdTblEl({ rows: Array.from({ length: R }, () => Array.from({ length: C }, () => [])), lock: '' }, null, true); t.setAttribute('data-new', '1'); const host = page.querySelector('.wd-sec[data-part="0"]'); if (p) p.parentNode.insertBefore(t, p.nextSibling); else host.appendChild(t); const after = mkP('', ''); t.parentNode.insertBefore(after, t.nextSibling); caretTo(t.querySelector('.wd-p'), false); W.dirty = true; msg('Table of ' + R + ' rows and ' + C + ' columns inserted.'); });
ov.querySelector('#wd-addr').addEventListener('click', () => { const p = curP(); const tr = p && p.closest('tr'); if (!tr) { msg('Click in a table cell first.', true); return; } if (tr.closest('table').getAttribute('data-lock')) { msg('This table is kept unchanged (' + tr.closest('table').getAttribute('data-lock') + ').', true); return; } const n = document.createElement('tr'); n.setAttribute('data-r', 'new'); Array.prototype.forEach.call(tr.children, () => { const td = document.createElement('td'); td.appendChild(mkP('', '')); n.appendChild(td); }); tr.parentNode.insertBefore(n, tr.nextSibling); caretTo(n.querySelector('.wd-p'), false); W.dirty = true; });
ov.querySelector('#wd-delr').addEventListener('click', () => { const p = curP(); const tr = p && p.closest('tr'); if (!tr) { msg('Click in a table cell first.', true); return; } const tb = tr.closest('table'); if (tb.getAttribute('data-lock')) { msg('This table is kept unchanged.', true); return; } if (tb.querySelectorAll('tr').length <= 1) { msg('A table needs at least one row. Delete the table with Delete paragraph on each cell, or keep it.', true); return; } tr.remove(); W.cur = null; W.dirty = true; });
ov.querySelector('#wd-rall').addEventListener('click', () => { const f = ov.querySelector('#wd-find').value; const t = ov.querySelector('#wd-repl').value; if (!f) { msg('Enter the text to find.', true); return; } let n = 0; page.querySelectorAll('.wd-p[contenteditable="true"]').forEach((p) => { const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); const nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode); nodes.forEach((x) => { const parts = x.nodeValue.split(f); if (parts.length > 1) { n += parts.length - 1; x.nodeValue = parts.join(t); } }); }); if (n) W.dirty = true; msg(n ? n + ' replaced.' : 'Not found.', !n); count(); });
ov.querySelector('#wd-save').addEventListener('click', async () => { if (W.busy) return; W.busy = true; try { await this.wdSave(); } finally { W.busy = false; } });
setOpts(); count(); const f0 = page.querySelector('.wd-sec[data-part="0"] .wd-p[contenteditable="true"]'); if (f0) caretTo(f0, false);
return { ok: true };
}
// ---------- reading the editor back
wdPModel(el) {
if (el.classList.contains('wd-lock')) return { lock: 1 };
const runs = []; const walk = (n, f) => { if (n.nodeType === 3) { if (n.nodeValue) runs.push({ t: n.nodeValue.replace(/\u00a0/g, ' ').replace(/\u200b/g, ''), b: f.b, i: f.i, u: f.u }); return; } if (n.nodeType !== 1) return; const tg = n.nodeName; if (tg === 'BR') { runs.push({ t: '\n', b: f.b, i: f.i, u: f.u }); return; } const cs = n.style || {}; const g = { b: f.b || tg === 'B' || tg === 'STRONG' || /^(bold|[6-9]00)$/.test(cs.fontWeight || ''), i: f.i || tg === 'I' || tg === 'EM' || cs.fontStyle === 'italic', u: f.u || tg === 'U' || /underline/.test(cs.textDecoration || cs.textDecorationLine || '') }; if (cs.fontWeight === 'normal') g.b = false; if ((tg === 'DIV' || tg === 'P') && n !== el && runs.length && !/\n$/.test(runs[runs.length - 1].t)) runs.push({ t: '\n', b: f.b, i: f.i, u: f.u }); Array.prototype.forEach.call(n.childNodes, (c) => walk(c, g)); };
walk(el, { b: false, i: false, u: false });
const last = el.lastChild; if (runs.length && last && last.nodeName === 'BR' && /\n$/.test(runs[runs.length - 1].t)) { const l = runs[runs.length - 1]; l.t = l.t.slice(0, -1); }
const m = []; runs.filter((r) => r.t !== '').forEach((r) => { const l = m[m.length - 1]; if (l && l.b === r.b && l.i === r.i && l.u === r.u) l.t += r.t; else m.push(Object.assign({}, r)); });
return { kind: el.getAttribute('data-kind') || '', st: el.getAttribute('data-st') || '', runs: m };
}
wdSig(m) { return JSON.stringify([m.kind === 'num' ? '' : m.kind, m.kind ? '' : m.st, (m.runs || []).map((r) => [r.t, !!r.b, !!r.i, !!r.u])]); }
wdHarvestAll(page) {
return Array.prototype.map.call(page.querySelectorAll('.wd-sec'), (sec) => ({ part: +sec.getAttribute('data-part'), items: Array.prototype.filter.call(sec.children, (c) => !c.classList.contains('wd-part')).map((c) => {
const k = c.getAttribute('data-k'); const key = k === null ? null : +k;
if (c.tagName === 'TABLE') return { k: 'tbl', key: c.getAttribute('data-new') ? null : key, lock: c.getAttribute('data-lock') || '', rows: Array.prototype.map.call(c.querySelectorAll(':scope > tbody > tr, :scope > tr'), (tr) => ({ r: tr.getAttribute('data-r'), cells: Array.prototype.map.call(tr.children, (td) => Array.prototype.map.call(td.querySelectorAll(':scope > .wd-p'), (p) => this.wdPModel(p))) })) };
if (c.classList.contains('wd-p')) return Object.assign({ k: 'p', key }, this.wdPModel(c));
return { k: 'raw', key };
}) }));
}
// ---------- building the new .docx
wdOrder() { return { pPr: ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr', 'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid', 'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'], rPr: ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'] }; }
wdSort(el, kind) { const O = this.wdOrder()[kind]; const ks = this.wdKids(el); ks.sort((a, b) => { const ia = O.indexOf(a.localName); const ib = O.indexOf(b.localName); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); }); ks.forEach((k) => el.appendChild(k)); }
wdEl(doc, n, attrs) { const e = doc.createElementNS(this.wdNs(), 'w:' + n); Object.keys(attrs || {}).forEach((k) => e.setAttributeNS(this.wdNs(), 'w:' + k, attrs[k])); return e; }
// paragraph style ids for the kinds the editor offers; missing styles are added to styles.xml, lists get numbering
wdStyleFor(kind, ctx) {
const S = ctx.S; const nm = { title: 'title', h1: 'heading 1', h2: 'heading 2', h3: 'heading 3', lb: 'list bullet', ln: 'list number' }[kind]; if (!nm) return { st: '' };
if (S.byName[nm]) return { st: S.byName[nm], num: null, list: kind === 'lb' || kind === 'ln' };
const id = { title: 'Title', h1: 'Heading1', h2: 'Heading2', h3: 'Heading3', lb: 'ListBullet', ln: 'ListNumber' }[kind];
ctx.addStyles[id] = kind; S.byName[nm] = id; S.names[id] = nm; return { st: id, list: kind === 'lb' || kind === 'ln', newList: kind === 'lb' || kind === 'ln' };
}
wdFixStyles(ctx) {
const ids = Object.keys(ctx.addStyles); if (!ids.length) return; const z = ctx.z; const NS = this.wdNs();
const sx = z['word/styles.xml'] ? this.cvXml(z['word/styles.xml']) : new DOMParser().parseFromString('<w:styles xmlns:w="' + NS + '"/>', 'application/xml');
const def = { Title: ['title', '<w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr>'], Heading1: ['heading 1', '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="0A4F43"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr>'], Heading2: ['heading 2', '<w:pPr><w:keepNext/><w:spacing w:before="200" w:after="60"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="0A4F43"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr>'], Heading3: ['heading 3', '<w:pPr><w:keepNext/><w:spacing w:before="160" w:after="40"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>'], ListBullet: ['list bullet', '<w:pPr><w:numPr><w:numId w:val="' + (ctx.numIds.lb || 0) + '"/></w:numPr><w:ind w:left="720" w:hanging="360"/></w:pPr>'], ListNumber: ['list number', '<w:pPr><w:numPr><w:numId w:val="' + (ctx.numIds.ln || 0) + '"/></w:numPr><w:ind w:left="720" w:hanging="360"/></w:pPr>'] };
ids.forEach((id) => { const d = def[id]; const frag = new DOMParser().parseFromString('<w:style xmlns:w="' + NS + '" w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + d[0] + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' + d[1] + '</w:style>', 'application/xml').documentElement; sx.documentElement.appendChild(sx.importNode(frag, true)); });
z['word/styles.xml'] = new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + this.wdSer(sx));
if (!ctx.hadStyles) this.wdAddPart(z, 'word/styles.xml', 'styles.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles');
}
wdAddPart(z, path, target, ctype, rtype) {
const ct = this.cvXml(z['[Content_Types].xml']); const NSC = 'http://schemas.openxmlformats.org/package/2006/content-types';
if (!this.cvAll(ct.documentElement, 'Override').some((o) => o.getAttribute('PartName') === '/' + path)) { const o = ct.createElementNS(NSC, 'Override'); o.setAttribute('PartName', '/' + path); o.setAttribute('ContentType', ctype); ct.documentElement.appendChild(o); z['[Content_Types].xml'] = new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + this.wdSer(ct)); }
const rp = 'word/_rels/document.xml.rels'; const NSR = 'http://schemas.openxmlformats.org/package/2006/relationships'; const rx = z[rp] ? this.cvXml(z[rp]) : new DOMParser().parseFromString('<Relationships xmlns="' + NSR + '"/>', 'application/xml');
const rs = this.cvAll(rx.documentElement, 'Relationship'); if (!rs.some((r) => r.getAttribute('Type') === rtype)) { let n = 1; while (rs.some((r) => r.getAttribute('Id') === 'rIdEq' + n)) n++; const r = rx.createElementNS(NSR, 'Relationship'); r.setAttribute('Id', 'rIdEq' + n); r.setAttribute('Type', rtype); r.setAttribute('Target', target); rx.documentElement.appendChild(r); z[rp] = new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + this.wdSer(rx)); }
}
wdNumbering(ctx, kind) {
if (ctx.numIds[kind]) return ctx.numIds[kind]; const z = ctx.z; const NS = this.wdNs(); const had = !!z['word/numbering.xml'];
const nx = ctx.numX || (ctx.numX = had ? this.cvXml(z['word/numbering.xml']) : new DOMParser().parseFromString('<w:numbering xmlns:w="' + NS + '"/>', 'application/xml'));
const R = nx.documentElement; const an = this.cvAll(R, 'abstractNum').map((a) => +this.wdAttr(a, 'abstractNumId') || 0); const nn = this.cvAll(R, 'num').map((a) => +this.wdAttr(a, 'numId') || 0);
const aid = (an.length ? Math.max(...an) : 0) + 1 + (kind === 'ln' ? 1 : 0) + 100; const nid = (nn.length ? Math.max(...nn) : 0) + 1;
const lvl = kind === 'lb' ? '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/></w:rPr></w:lvl>' : '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>';
const a = nx.importNode(new DOMParser().parseFromString('<w:abstractNum xmlns:w="' + NS + '" w:abstractNumId="' + aid + '"><w:multiLevelType w:val="singleLevel"/>' + lvl + '</w:abstractNum>', 'application/xml').documentElement, true);
const firstNum = this.wdKids(R, 'num')[0]; R.insertBefore(a, firstNum || null);
const n = nx.importNode(new DOMParser().parseFromString('<w:num xmlns:w="' + NS + '" w:numId="' + nid + '"><w:abstractNumId w:val="' + aid + '"/></w:num>', 'application/xml').documentElement, true); R.appendChild(n);
ctx.numIds[kind] = nid; ctx.numDirty = true; ctx.numHad = had; return nid;
}
wdBuildP(doc, m, base, ctx, rbase) {
const W = (n, a) => this.wdEl(doc, n, a); const p = W('p');
const origKind = base ? this.wdPara(base, ctx.S).kind : null; const mk = m.kind || '';
let pPr = base ? this.wdKids(base, 'pPr')[0] : null; pPr = pPr ? pPr.cloneNode(true) : W('pPr');
if (!base || mk !== origKind) {
if (!(base && mk === 'num')) { this.wdKids(pPr, 'pStyle').forEach((x) => pPr.removeChild(x)); this.wdKids(pPr, 'numPr').forEach((x) => pPr.removeChild(x)); this.wdKids(pPr, 'outlineLvl').forEach((x) => pPr.removeChild(x)); }
if (mk && mk !== 'num') { const sf = this.wdStyleFor(mk, ctx); if (sf.st) pPr.appendChild(W('pStyle', { val: sf.st })); if (sf.list && !ctx.S.listOk[mk]) { const nid = this.wdNumbering(ctx, mk); const np = W('numPr'); np.appendChild(W('ilvl', { val: '0' })); np.appendChild(W('numId', { val: String(nid) })); pPr.appendChild(np); } }
else if (!mk && !base && m.st) pPr.appendChild(W('pStyle', { val: m.st }));
}
this.wdSort(pPr, 'pPr'); if (pPr.childNodes.length) p.appendChild(pPr);
let rb = null; const src = base || rbase; if (src) { const r0 = this.wdKids(src, 'r').find((r) => this.wdKids(r, 't').length) || this.wdKids(src, 'r')[0]; const rp = r0 ? this.wdKids(r0, 'rPr')[0] : null; if (rp) { rb = rp.cloneNode(true); ['b', 'bCs', 'i', 'iCs', 'u'].forEach((n) => this.wdKids(rb, n).forEach((x) => rb.removeChild(x))); } }
(m.runs || []).forEach((r) => { const rr = W('r'); const rp = rb ? rb.cloneNode(true) : W('rPr'); if (r.b) { rp.appendChild(W('b')); rp.appendChild(W('bCs')); } if (r.i) { rp.appendChild(W('i')); rp.appendChild(W('iCs')); } if (r.u) rp.appendChild(W('u', { val: 'single' })); this.wdSort(rp, 'rPr'); if (rp.childNodes.length) rr.appendChild(rp);
String(r.t).split(/(\t|\n)/).forEach((seg) => { if (seg === '\t') rr.appendChild(W('tab')); else if (seg === '\n') rr.appendChild(W('br')); else if (seg) { const t = W('t'); t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); t.textContent = seg; rr.appendChild(t); } });
p.appendChild(rr); });
return p;
}
wdBuildTbl(doc, t, base, ctx, ob) {
const W = (n, a) => this.wdEl(doc, n, a);
if (base) {
const tb = base.cloneNode(false); this.wdKids(base).forEach((c) => { if (c.localName !== 'tr') tb.appendChild(c.cloneNode(true)); });
const orows = this.wdKids(base, 'tr'); const last = orows[orows.length - 1];
t.rows.forEach((row) => { const src = row.r !== null && row.r !== 'new' && orows[+row.r] ? orows[+row.r] : last; const tr = src.cloneNode(true); const tcs = this.wdKids(tr, 'tc');
const orow = ob && row.r !== null && row.r !== 'new' ? ob.rows.find((q) => q.r === row.r) : null; const isNew = !(row.r !== null && row.r !== 'new' && orows[+row.r]);
tcs.forEach((tc, ci) => { const cell = row.cells[ci]; if (!cell) return; const ops = this.wdKids(tc, 'p'); const oc = orow ? orow.cells[ci] || [] : null; const keep = !isNew && oc && cell.length === oc.length && cell.every((m, k) => m.lock || this.wdSig(m) === this.wdSig(oc[k])); if (keep) return; const b0 = ops[0] || null; const lockN = {}; ops.forEach((x, k) => { if (!isNew && cell[k] && cell[k].lock) lockN[k] = x; }); ops.forEach((x) => tc.removeChild(x)); (cell.length ? cell : [{ runs: [], kind: '', st: '' }]).forEach((m, k) => { if (m.lock && lockN[k]) tc.appendChild(lockN[k]); else if (!m.lock) tc.appendChild(this.wdBuildP(doc, m, isNew ? null : (ops[k] || b0), ctx, b0)); }); if (!this.wdKids(tc, 'p').length) tc.appendChild(W('p')); });
tb.appendChild(tr); });
return tb;
}
const C = Math.max(1, ...t.rows.map((r) => r.cells.length)); const w = Math.floor(9000 / C);
const tb = W('tbl'); const pr = W('tblPr'); const ts = ctx.S.byName['table grid']; if (ts) pr.appendChild(W('tblStyle', { val: ts })); pr.appendChild(W('tblW', { w: '5000', type: 'pct' }));
if (!ts) { const bd = W('tblBorders'); ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].forEach((s) => bd.appendChild(W(s, { val: 'single', sz: '4', space: '0', color: '8FA39D' }))); pr.appendChild(bd); }
pr.appendChild(W('tblLook', { val: '04A0' })); tb.appendChild(pr); const g = W('tblGrid'); for (let i = 0; i < C; i++) g.appendChild(W('gridCol', { w: String(w) })); tb.appendChild(g);
t.rows.forEach((row) => { const tr = W('tr'); for (let i = 0; i < C; i++) { const tc = W('tc'); const tp = W('tcPr'); tp.appendChild(W('tcW', { w: String(w), type: 'dxa' })); tc.appendChild(tp); const cell = row.cells[i] || []; (cell.length ? cell : [{ runs: [], kind: '', st: '' }]).forEach((m) => tc.appendChild(this.wdBuildP(doc, m, null, ctx))); tr.appendChild(tc); } tb.appendChild(tr); });
return tb;
}
async wdSave() {
const W = this.wd; if (!W) return; const page = document.getElementById('wd-page'); if (!page) return;
const now = this.wdHarvestAll(page); const z = Object.assign({}, W.z); const S = JSON.parse(JSON.stringify(W.M.S)); S.listOk = { lb: !!S.byName['list bullet'], ln: !!S.byName['list number'] };
const ctx = { z, S, addStyles: {}, numIds: {}, hadStyles: !!z['word/styles.xml'] }; const sum = { changed: 0, added: 0, removed: 0, rowsAdded: 0, rowsRemoved: 0, tablesAdded: 0, tablesChanged: 0 };
const ser = new XMLSerializer();
now.forEach((sec) => {
const P = W.M.parts[sec.part]; const orig = W.orig.find((o) => o.part === sec.part) || { items: [] };
const x = this.cvXml(z[P.name]); const root = P.kind === 'body' ? this.cvAll(x.documentElement, 'body')[0] : x.documentElement; const kids = this.wdKids(root);
const used = {}; const out = []; let rbase = null;
sec.items.forEach((it) => {
if (it.k === 'p') { const base = it.key !== null ? kids[it.key] : null; if (base && !it.lock && !this.wdPara(base, W.M.S).kind) rbase = base; const ob = it.key !== null ? orig.items.find((o) => o.k === 'p' && o.key === it.key) : null; if (base) used[it.key] = 1; if (it.lock) { if (base) out.push(base); return; } if (base && ob && this.wdSig(ob) === this.wdSig(it)) { out.push(base); return; } if (base) sum.changed++; else sum.added++; out.push(this.wdBuildP(x, it, base, ctx, rbase)); return; }
if (it.k === 'tbl') { const base = it.key !== null ? kids[it.key] : null; if (base) used[it.key] = 1; if (it.lock && base) { out.push(base); return; } const ob = it.key !== null ? orig.items.find((o) => o.k === 'tbl' && o.key === it.key) : null; if (base && ob && JSON.stringify(ob.rows.map((r) => [r.r, r.cells.map((c) => c.map((m) => this.wdSig(m)))])) === JSON.stringify(it.rows.map((r) => [r.r, r.cells.map((c) => c.map((m) => this.wdSig(m)))]))) { out.push(base); return; } if (base) { sum.tablesChanged++; const ok = ob ? ob.rows.map((r) => r.r) : []; sum.rowsAdded += it.rows.filter((r) => r.r === 'new').length; sum.rowsRemoved += ok.filter((r) => !it.rows.some((q) => q.r === r)).length; } else sum.tablesAdded++; out.push(this.wdBuildTbl(x, it, base, ctx, ob)); return; }
if (it.k === 'raw' && it.key !== null && kids[it.key]) { used[it.key] = 1; out.push(kids[it.key]); }
});
// body-level items the editor does not show (bookmarks, section properties) stay; sectPr stays last
kids.forEach((c, i) => { if (used[i]) return; const n = c.localName; if (n === 'sectPr' || n === 'bookmarkStart' || n === 'bookmarkEnd') return; if (n === 'p' || n === 'tbl') sum.removed++; });
const tail = kids.filter((c) => c.localName === 'sectPr');
const lead = kids.filter((c, i) => (c.localName === 'bookmarkStart' || c.localName === 'bookmarkEnd') && !used[i]);
while (root.firstChild) root.removeChild(root.firstChild);
lead.concat(out).concat(tail).forEach((n) => root.appendChild(n));
if (P.kind !== 'body' && !root.childNodes.length) root.appendChild(this.wdEl(x, 'p'));
if (P.kind === 'body' && !out.length) root.insertBefore(this.wdEl(x, 'p'), tail[0] || null);
z[P.name] = new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + this.wdSer(x));
});
['lb', 'ln'].forEach((k) => { if (ctx.addStyles[k === 'lb' ? 'ListBullet' : 'ListNumber'] && !ctx.numIds[k]) this.wdNumbering(ctx, k); });
if (ctx.numDirty) { z['word/numbering.xml'] = new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + this.wdSer(ctx.numX)); if (!ctx.numHad) this.wdAddPart(z, 'word/numbering.xml', 'numbering.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering'); }
this.wdFixStyles(ctx);
const nothing = !sum.changed && !sum.added && !sum.removed && !sum.tablesAdded && !sum.tablesChanged;
if (nothing) { W.msg('There are no changes to save.', true); return; }
const names = Object.keys(W.z); Object.keys(z).forEach((k) => { if (names.indexOf(k) < 0) names.push(k); });
const ct = names.indexOf('[Content_Types].xml'); if (ct > 0) { names.splice(ct, 1); names.unshift('[Content_Types].xml'); }
const u8 = this.erZip(names.map((n) => ({ name: n, data: z[n] })));
try { const chk = await this.cvUnzip(u8); this.cvXml(chk['word/document.xml']).documentElement; } catch (e) { W.msg('The new file could not be checked: ' + (e && e.message ? e.message : e) + '. Nothing was saved.', true); return; }
sum.text = [sum.changed ? sum.changed + ' paragraph' + (sum.changed === 1 ? '' : 's') + ' changed' : '', sum.added ? sum.added + ' added' : '', sum.removed ? sum.removed + ' removed' : '', sum.tablesAdded ? sum.tablesAdded + ' table' + (sum.tablesAdded === 1 ? '' : 's') + ' inserted' : '', sum.tablesChanged ? sum.tablesChanged + ' table' + (sum.tablesChanged === 1 ? '' : 's') + ' edited' + (sum.rowsAdded ? ' (' + sum.rowsAdded + ' row' + (sum.rowsAdded === 1 ? '' : 's') + ' added)' : '') + (sum.rowsRemoved ? ' (' + sum.rowsRemoved + ' row' + (sum.rowsRemoved === 1 ? '' : 's') + ' removed)' : '') : ''].filter((t) => t).join(', ');
this.wdLast = { u8, sum };
W.msg('Saving: sign at the step if the signature panel opens.');
const r = await W.o.onSave(u8, sum);
if (r && r.err) { W.msg(r.err, true); return; }
const t0 = Date.now(); const done = r && r.done ? r.done : () => true;
await new Promise((res) => { const tick = () => { if (done()) { res(); return; } const es = document.getElementById('es-panel'); if (!es && Date.now() - t0 > 1500) { res(); return; } if (Date.now() - t0 > 300000) { res(); return; } setTimeout(tick, 250); }; tick(); });
if (done()) { W.dirty = false; const ov = document.getElementById('wd-ov'); if (ov) ov.remove(); this.wd = null; if (W.o.onDone) W.o.onDone(sum); } else W.msg('Not saved: the signature was cancelled or refused. Your edits are still here; save again.', true);
}
// ---------- where Word files are edited
async wdBytes(meta) { const r = await this.fsGet(meta); if (r.err) return { err: r.err }; return { u8: new Uint8Array(await r.blob.arrayBuffer()) }; }
wdIsDocx(name) { return /\.docx$/i.test(String(name || '')); }
async wdFileFrom(u8, name) { const f = new File([u8], name, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }); return this.fsTake(f, { exts: /\.docx$/i, extTxt: 'Word only.' }); }
// DMS: the author edits the Word file of a draft version; a draft with no file starts from the effective template
wdDcVals(X) {
const { actor, doc } = X; const o = {}; const s = this.state;
const f = doc && doc.file; const draft = !!doc && !doc.obsolete && doc.stage === 0; const author = !!doc && actor && actor.name === doc.author;
o.wdDcShow = draft && author && (!f || !f.name || this.wdIsDocx(f.name) || f.example);
o.wdDcLabel = f && f.name && !f.example ? 'Edit in Word editor' : 'Write in Word editor';
o.wdDcNote = f && f.name && !f.example ? 'Edit ' + f.name + ' here. Saving makes a new file version with your signature; the earlier file is kept in the file history.' : 'Write the document here, starting from the effective template of the document type. Saving attaches it as the Word file of this draft.';
o.wdDcHist = (doc && doc.fileHist ? doc.fileHist : []).slice().reverse().map((h) => ({ line: h.name + ' · SHA-256 ' + String(h.hash || '').slice(0, 16) + ' · ' + h.by + ', ' + h.when + (h.how ? ' · ' + h.how : '') })); o.wdDcHasHist = o.wdDcHist.length > 0;
o.wdDcEdit = async () => {
const say = (m) => this.setState({ dcMsg: 'Blocked. ' + m, dcOk: false });
if (!draft) { say('Only a draft version can be edited. Start a revision to change an effective document.'); return; }
if (!author) { say('Only the author, ' + doc.author + ', can edit the file of the draft.'); return; }
let u8 = null; let name = ''; let from = '';
if (f && f.name && !f.example) { if (!this.wdIsDocx(f.name)) { say(f.name + ' is not a Word (.docx) file. Only Word files are edited here.'); return; } const b = await this.wdBytes(f); if (b.err) { say(b.err); return; } u8 = b.u8; name = f.name; from = 'file'; }
else { const tid = doc.tpl || ''; const tp = (s.tpRecs || []).filter((t) => (tid ? t.id === String(tid).split(' ')[0] : t.type === doc.typeId) && t.status === 'Effective').sort((a, b) => parseFloat(b.ver) - parseFloat(a.ver))[0]; const tn = ((s.lcTypes || []).find((t) => t.id === doc.typeId) || { name: doc.typeId }).name; if (tp && tp.word && tp.word.fid) { const b = await this.wdBytes(tp.word); if (b.err) { say(b.err); return; } u8 = b.u8; } else if (tp) u8 = this.tpDocx(tp, tn); else u8 = this.tpDocx({ id: 'TPL', ver: '-', title: doc.title, type: doc.typeId, sections: this.tpSkel(doc.typeId), layout: { hdr: [], ftr: [], sig: ['Prepared by', 'Reviewed by', 'Approved by (QA)'] } }, tn); name = doc.num + '_v' + doc.ver + '.docx'; from = tp ? 'template ' + tp.id + ' v' + tp.ver : 'the standard sections of ' + tn; }
const key = doc.num + '|' + doc.ver;
const r = await this.wdOpen({ title: doc.num + ' v' + doc.ver + ' · ' + doc.title, name, sub: from === 'file' ? 'Draft, author ' + doc.author : 'New Word file from ' + from, u8, canEdit: true,
onSave: async (nu8, sum) => { const tk = await this.wdFileFrom(nu8, name); if (tk.err) return { err: tk.err }; const fp = this.fsStore([tk]); const cur = (this.state.dcDocs || []).find((d) => d.num + '|' + d.ver === key); if (!cur || cur.stage !== 0) return { err: 'The version is no longer a draft. Nothing was saved.' }; const had = cur.file && cur.file.name && !cur.file.example; const prev = had ? Object.assign({}, cur.file, { how: cur.file.how || 'uploaded' }) : null; this.wdPend = { key, hash: tk.hash };
const stamp = this.alStamp(); const fm = { name, size: tk.size, by: actor.name, when: stamp.split(' ').slice(0, 3).join(' '), type: tk.type, hash: tk.hash, fid: tk.fid, how: 'Word editor' };
this.setState(Object.assign({}, fp, { dcDocs: (this.state.dcDocs || []).map((d) => (d.num + '|' + d.ver === key ? Object.assign({}, d, { file: fm, needsFile: false, fileHist: (d.fileHist || []).concat(prev ? [prev] : []), log: d.log.concat([{ when: stamp, who: actor.name, text: (had ? 'File edited in the Word editor: ' : 'File written in the Word editor from ' + from + ': ') + name + ' (SHA-256 ' + tk.hash.slice(0, 16) + '). ' + sum.text + '.' + (prev ? ' Earlier file kept: SHA-256 ' + String(prev.hash || '').slice(0, 16) + '.' : '') + (tk.pdf ? ' PDF rendition made: ' + tk.pdf.pages + ' page(s).' : '') }]) }) : d)), dcMsg: name + (had ? ' edited in the Word editor' : ' written in the Word editor') + ' on ' + doc.num + ' v' + doc.ver + ': ' + sum.text + '.', dcOk: true }));
return { done: () => { const d = (this.state.dcDocs || []).find((y) => y.num + '|' + y.ver === key); return !!(d && d.file && d.file.hash === tk.hash); } }; },
onDone: () => { this.setState({ dcTick: (this.state.dcTick || 0) + 1 }); } });
if (r && r.err) say(r.err);
};
return o;
}
// document templates: the author edits the Word layout of a draft template; the effective version is then issued as that Word file
wdTpVals(X) {
const { actor, sel, can } = X; const o = {}; if (!sel) return o;
const draft = ['Draft', 'Returned'].indexOf(sel.status) >= 0; const author = actor && sel.author === actor.name;
o.wdTpShow = !!actor && (draft && author || !!sel.word); o.wdTpEditable = draft && author; o.wdTpLabel = draft && author ? 'Edit the Word template' : 'Open the Word template';
o.wdTpNote = sel.word ? 'Word layout edited in eQMS: ' + sel.word.name + ' (SHA-256 ' + String(sel.word.hash || '').slice(0, 16) + ', ' + sel.word.by + ', ' + sel.word.when + '). The effective version is issued as this Word file.' : 'The Word template is made from the sections, header, footer and signature block. Edit it here to set the exact Word layout.';
o.wdTpEdit = async () => {
const say = (m) => this.setState({ tpMsg: 'Blocked. ' + m, tpOk: false });
const tName = ((this.state.lcTypes || []).find((t) => t.id === sel.type) || { name: sel.type }).name;
let u8; if (sel.word && sel.word.fid) { const b = await this.wdBytes(sel.word); if (b.err) { say(b.err); return; } u8 = b.u8; } else u8 = this.tpDocx(sel, tName);
const name = sel.id + '_v' + sel.ver + '_template.docx'; const key = sel.id + '|' + sel.ver; const editable = draft && author;
const r = await this.wdOpen({ title: sel.id + ' v' + sel.ver + ' · ' + sel.title, name, sub: editable ? 'Draft template, author ' + sel.author : sel.status, u8, canEdit: editable,
onSave: async (nu8, sum) => { const tk = await this.wdFileFrom(nu8, name); if (tk.err) return { err: tk.err }; const fp = this.fsStore([tk]); const stamp = this.alStamp(); const recs = this.state.tpRecs || []; const cur = recs.find((t) => t.id + '|' + t.ver === key); if (!cur || ['Draft', 'Returned'].indexOf(cur.status) < 0) return { err: 'The template is no longer a draft. Nothing was saved.' };
this.setState(Object.assign({}, fp, { tpRecs: recs.map((t) => (t.id + '|' + t.ver === key ? Object.assign({}, t, { word: { name, size: tk.size, hash: tk.hash, fid: tk.fid, by: actor.name, when: stamp }, wordHist: (t.wordHist || []).concat(t.word ? [t.word] : []), hist: (t.hist || []).concat([{ when: stamp, who: actor.name, text: 'Word layout edited in the Word editor: ' + sum.text + '. SHA-256 ' + tk.hash.slice(0, 16) + '.' }]) }) : t)), tpMsg: sel.id + ' v' + sel.ver + ': Word layout edited by ' + actor.name + ' (' + sum.text + ').', tpOk: true }));
return { done: () => { const t = (this.state.tpRecs || []).find((y) => y.id + '|' + y.ver === key); return !!(t && t.word && t.word.hash === tk.hash); } }; } });
if (r && r.err) say(r.err);
};
return o;
}
// eBMR and eBPR designer: edit the chosen draft before the AI reads it
wdBdVals(X) {
const o = {}; o.wdBdShow = !!(this.bdFile && this.wdIsDocx(this.bdFile.name));
o.wdBdEdit = async () => {
const f = this.bdFile; if (!f) return; const u8 = new Uint8Array(await f.arrayBuffer());
const r = await this.wdOpen({ title: 'Draft for the AI designer', name: f.name, sub: 'The edited draft is what the AI reads; it is kept with the design', u8, canEdit: true,
onSave: async (nu8, sum) => { this.bdFile = new File([nu8], f.name, { type: f.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }); this.bdEdited = sum.text; this.setState({ bdPickN: (this.state.bdPickN || 0) + 1, bpMsg: f.name + ' edited in the Word editor (' + sum.text + '). Press Design with AI.', bpOk: true }); return { done: () => true }; } });
if (r && r.err) this.setState({ bpMsg: 'Blocked. ' + r.err, bpOk: false });
};
return o;
}
