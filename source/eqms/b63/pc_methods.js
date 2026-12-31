// ================= FREE PDF CONVERTER AND CONTROLLED PDF DOWNLOADS (b63) =================
// pdf-lib 1.17.1 (MIT): embedded in eQMS.html; from cdnjs where it is not embedded
async pcLib() {
if (window.PDFLib) return window.PDFLib;
if (this.pcLibP) return this.pcLibP;
this.pcLibP = new Promise((res, rej) => {
const e = document.getElementById('eqms-pdflib'); const s = document.createElement('script');
if (e) { s.textContent = e.textContent; document.head.appendChild(s); if (window.PDFLib) res(window.PDFLib); else rej(new Error('The PDF tools could not be started.')); return; }
s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'; s.onload = () => (window.PDFLib ? res(window.PDFLib) : rej(new Error('The PDF tools could not be loaded.'))); s.onerror = () => rej(new Error('The PDF tools could not be loaded.')); document.head.appendChild(s);
});
this.pcLibP.catch(() => { this.pcLibP = null; });
return this.pcLibP;
}
pcState() { if (!this.pc) this.pc = { items: [], name: 'Combined', auto: true, msg: '', ok: true, n: 0, busy: false }; return this.pc; }
pcTick() { this.setState({ pvTick: (this.state.pvTick || 0) + 1 }); }
pcBase(n) { return String(n || 'file').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '_'); }
pcLog(act, what) { const who = this.uaCur(); this.setState({ pvLog: (this.state.pvLog || []).concat([{ when: this.alStampS() + ' (' + this.alTz() + ')', who: who ? who.name : '', act, what, mod: 'PDF converter' }]).slice(-2000) }); }
async pcAdd(files) {
const P = this.pcState(); const who = this.uaCur(); if (!who) return;
const list = Array.from(files || []); if (!list.length) return;
if (P.items.length + list.length > 20) { P.msg = 'Blocked. Up to 20 files can be in the list at a time. Remove files or clear the list first.'; P.ok = false; this.pcTick(); return; }
const EXT = /\.(docx|xlsx|pptx|csv|txt|png|jpe?g|gif|bmp|webp|pdf)$/i; const errs = [];
P.busy = true; P.msg = 'Reading ' + list.length + ' file' + (list.length === 1 ? '' : 's') + '…'; P.ok = true; this.pcTick();
for (const f of list) {
const tk = await this.fsTake(f, { exts: EXT, extTxt: 'The converter takes Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV, text, images (PNG, JPG, GIF, BMP, WebP) and PDF. Save old .doc or .xls files as .docx or .xlsx first.', noPdf: true });
if (tk.err) { errs.push(tk.err); continue; }
if (P.items.some((x) => x.hash && x.hash === tk.hash)) { errs.push(tk.name + ' is already in the list.'); continue; }
P.n++; P.items.push({ id: 'pc' + P.n, name: tk.name, ext: (tk.name.split('.').pop() || '').toLowerCase(), size: tk.size, hash: tk.hash, u8: tk.u8, st: 'wait' });
}
P.busy = false; P.msg = errs.length ? 'Blocked. ' + errs.join(' ') : ''; P.ok = !errs.length; this.pcTick();
if (P.auto) await this.pcConvertAll();
}
async pcConvertAll() { const P = this.pcState(); for (const it of P.items.filter((x) => x.st === 'wait')) await this.pcConvert(it); }
async pcConvert(it) {
const who = this.uaCur(); it.st = 'conv'; it.err = ''; this.pcTick();
try {
if (it.ext === 'pdf') {
const L = await this.pcLib(); const d = await L.PDFDocument.load(it.u8, { ignoreEncryption: true, updateMetadata: false });
if (d.isEncrypted) throw new Error('the PDF is password-protected');
it.pdf = it.u8; it.pages = d.getPageCount(); it.how = 'Already a PDF: kept as it is.';
} else {
const cv = await this.cvToPdf(it.name, it.u8, who ? who.name : '');
if (!cv.u8) throw new Error(cv.note || 'it cannot be converted');
it.pdf = cv.u8; it.pages = cv.pages; it.how = cv.how;
}
it.pdfHash = await this.pvHash(it.pdf); it.st = 'ok';
this.pcLog(it.ext === 'pdf' ? 'Checked PDF' : 'Converted to PDF', it.name + ' (' + it.pages + ' page' + (it.pages === 1 ? '' : 's') + ')');
} catch (e) { it.st = 'err'; it.err = String(e && e.message ? e.message : e).replace(/^Error: /, ''); this.pcTick(); }
}
async pcDl(it) {
const who = this.uaCur(); if (!it || it.st !== 'ok') return;
const name = this.pcBase(it.name) + '.pdf'; const r = await this.fsDl(new Blob([it.pdf], { type: 'application/pdf' }), name);
const P = this.pcState();
if (r === 'saved') { P.msg = name + ' downloaded.'; P.ok = true; this.setState({ pvMsg: it.name + ' converted to PDF (' + it.pages + ' pages, SHA-256 ' + (it.pdfHash || '').slice(0, 16) + ') with the PDF converter and downloaded as ' + name + ' by ' + who.name + '.', pvOk: true, pvTick: (this.state.pvTick || 0) + 1 }); this.pcLog('Downloaded', name); }
else { P.msg = r === 'cancelled' ? 'Download cancelled.' : 'The download failed.'; P.ok = false; this.pcTick(); }
}
async pcCombine() {
const P = this.pcState(); const who = this.uaCur();
const ok = P.items.filter((x) => x.st === 'ok');
if (P.items.some((x) => x.st === 'wait' || x.st === 'conv')) { P.msg = 'Blocked. Wait until every file is converted, or convert the waiting files first.'; P.ok = false; this.pcTick(); return; }
if (ok.length < 2) { P.msg = 'Blocked. At least two converted files are needed to combine.'; P.ok = false; this.pcTick(); return; }
const base = this.pcBase(String(P.name || '').trim()); if (base.length < 1) { P.msg = 'Blocked. Enter a name for the combined PDF.'; P.ok = false; this.pcTick(); return; }
P.busy = true; P.msg = 'Combining ' + ok.length + ' files…'; P.ok = true; this.pcTick();
try {
const L = await this.pcLib(); const out = await L.PDFDocument.create();
for (const it of ok) { const src = await L.PDFDocument.load(it.pdf, { ignoreEncryption: true }); const pages = await out.copyPages(src, src.getPageIndices()); pages.forEach((p) => out.addPage(p)); }
out.setTitle(base); out.setProducer('eQMS PDF converter'); out.setCreator('eQMS'); out.setAuthor(who.name);
const bytes = await out.save(); const n = out.getPageCount(); const name = base + '.pdf';
P.last = { u8: bytes, name, pages: n };
const r = await this.fsDl(new Blob([bytes], { type: 'application/pdf' }), name); P.busy = false;
if (r === 'saved') { P.msg = ok.length + ' files combined into ' + name + ' (' + n + ' pages) and downloaded.'; P.ok = true; this.setState({ pvMsg: ok.length + ' files (' + ok.map((x) => x.name).join(', ') + ') combined into ' + name + ' (' + n + ' pages) with the PDF converter by ' + who.name + '.', pvOk: true, pvTick: (this.state.pvTick || 0) + 1 }); this.pcLog('Combined ' + ok.length + ' files', name + ' (' + n + ' pages)'); }
else { P.msg = r === 'cancelled' ? 'Download cancelled.' : 'The download failed.'; P.ok = false; this.pcTick(); }
} catch (e) { P.busy = false; P.msg = 'Blocked. The files could not be combined: ' + (e && e.message ? e.message : e); P.ok = false; this.pcTick(); }
}
pcCrc(u8) { let t = this.pcCrcT; if (!t) { t = this.pcCrcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } } let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = t[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
pcZip(files) {
const enc = new TextEncoder(); const parts = []; const cen = []; let off = 0;
const h16 = (v) => [v & 255, (v >>> 8) & 255]; const h32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
files.forEach((f) => { const nm = enc.encode(f.name); const crc = this.pcCrc(f.u8); const sz = f.u8.length;
const loc = new Uint8Array([].concat([0x50, 0x4B, 0x03, 0x04], h16(20), h16(0), h16(0), h16(0), h16(0x21), h32(crc), h32(sz), h32(sz), h16(nm.length), h16(0)));
parts.push(loc, nm, f.u8);
cen.push(new Uint8Array([].concat([0x50, 0x4B, 0x01, 0x02], h16(20), h16(20), h16(0), h16(0), h16(0), h16(0x21), h32(crc), h32(sz), h32(sz), h16(nm.length), h16(0), h16(0), h16(0), h16(0), h32(0), h32(off))), nm);
off += loc.length + nm.length + sz; });
const cs = cen.reduce((a, b) => a + b.length, 0);
const end = new Uint8Array([].concat([0x50, 0x4B, 0x05, 0x06], h16(0), h16(0), h16(files.length), h16(files.length), h32(cs), h32(off), h16(0)));
return new Blob(parts.concat(cen, [end]), { type: 'application/zip' });
}
async pcImages(it) {
const P = this.pcState(); const who = this.uaCur(); if (!it || it.st !== 'ok') return;
if (it.pages > 100) { P.msg = 'Blocked. Up to 100 pages can be saved as pictures at a time.'; P.ok = false; this.pcTick(); return; }
P.busy = true; P.msg = 'Drawing ' + it.pages + ' page' + (it.pages === 1 ? '' : 's') + ' as pictures…'; P.ok = true; this.pcTick();
try {
const L = await this.pvLib(); const doc = await L.getDocument({ data: it.pdf.slice(), isEvalSupported: false }).promise; const files = []; const base = this.pcBase(it.name);
for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); const vp = pg.getViewport({ scale: 2 }); const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height); const g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, cv.width, cv.height); await pg.render({ canvasContext: g, viewport: vp }).promise; const b = await new Promise((res) => cv.toBlob(res, 'image/png')); files.push({ name: base + '_page' + ('00' + i).slice(-3) + '.png', u8: new Uint8Array(await b.arrayBuffer()) }); }
try { doc.destroy(); } catch (e) { }
const name = base + '_pages.zip'; const r = await this.fsDl(this.pcZip(files), name); P.busy = false;
if (r === 'saved') { P.msg = files.length + ' page pictures saved in ' + name + '.'; P.ok = true; this.setState({ pvMsg: it.name + ': ' + files.length + ' pages saved as PNG pictures (' + name + ') with the PDF converter by ' + who.name + '.', pvOk: true, pvTick: (this.state.pvTick || 0) + 1 }); this.pcLog('Saved pages as pictures', name); }
else { P.msg = r === 'cancelled' ? 'Download cancelled.' : 'The download failed.'; P.ok = false; this.pcTick(); }
} catch (e) { P.busy = false; P.msg = 'Blocked. The pages could not be drawn: ' + (e && e.message ? e.message : e); P.ok = false; this.pcTick(); }
}
pcVals() {
const P = this.pcState(); const s = this.state; const tick = () => this.pcTick();
const ST = { wait: ['Waiting', 'background:#E6ECE9;color:#3E4B47'], conv: ['Converting…', 'background:#DEE8F6;color:#1F4478'], ok: ['Converted', 'background:#D9F0E1;color:#14562F'], err: ['Not converted', 'background:#F9DCD9;color:#8A1C16'] };
const n = (k) => P.items.filter((x) => x.st === k).length;
const okN = n('ok');
const log = (s.pvLog || []).filter((l) => l.mod === 'PDF converter').slice(-12).reverse().map((l) => ({ when: l.when, who: l.who, text: l.act + ': ' + l.what }));
return {
isPdfc: s.view === 'pdfc',
pcPick: (e) => { const t = e.target; const arr = Array.from(t.files || []); try { t.value = ''; } catch (er) { } this.pcAdd(arr); },
pcAuto: P.auto, pcSetAuto: (e) => { P.auto = !!e.target.checked; tick(); if (P.auto) this.pcConvertAll(); },
pcShowConvert: !P.auto && n('wait') > 0, pcConvertAll: () => { this.pcConvertAll(); },
pcHasMsg: !!P.msg, pcMsg: P.msg, pcMsgStyle: P.ok ? 'background:#EAF5EF;color:#14562F' : 'background:#FBEFEA;color:#8A2D12',
pcHas: P.items.length > 0, pcNone: P.items.length === 0,
pcSummary: P.items.length + ' file' + (P.items.length === 1 ? '' : 's') + ' · ' + okN + ' converted' + (n('err') ? ' · ' + n('err') + ' not converted' : '') + (n('wait') + n('conv') ? ' · ' + (n('wait') + n('conv')) + ' to do' : '') + ' · ' + P.items.filter((x) => x.st === 'ok').reduce((a, x) => a + (x.pages || 0), 0) + ' pages',
pcRows: P.items.map((it, i) => ({
id: 'pc-row-' + (i + 1), name: it.name, info: it.ext.toUpperCase() + ' · ' + this.atSize(it.size) + (it.st === 'ok' ? ' · ' + it.pages + ' page' + (it.pages === 1 ? '' : 's') : ''),
st: ST[it.st][0], stStyle: ST[it.st][1], how: it.st === 'ok' ? it.how : (it.st === 'err' ? it.err : ''), howStyle: it.st === 'err' ? 'color:#8A2D12' : '',
canUse: it.st === 'ok', isErr: it.st === 'err', canRetry: it.st === 'err',
view: () => { this.pvOpen({ blob: new Blob([it.pdf], { type: 'application/pdf' }), meta: { name: this.pcBase(it.name) + '.pdf' }, title: this.pcBase(it.name) + '.pdf', sub: (it.ext === 'pdf' ? 'PDF' : 'Converted from ' + it.name) + ' · made in this browser, not stored in eQMS', how: it.how, kind: it.ext === 'pdf' ? 'PDF' : 'Converted PDF', mod: 'PDF converter' }); },
dl: () => { this.pcDl(it); }, img: () => { this.pcImages(it); }, retry: () => { this.pcConvert(it); },
canUp: i > 0, canDown: i < P.items.length - 1,
up: () => { if (i > 0) { const a = P.items; [a[i - 1], a[i]] = [a[i], a[i - 1]]; tick(); } }, down: () => { const a = P.items; if (i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; tick(); } },
rm: () => { P.items.splice(i, 1); P.msg = it.name + ' removed from the list.'; P.ok = true; tick(); }
})),
pcCanCombine: okN >= 2, pcNameVal: P.name, pcSetName: (e) => { P.name = e.target.value; tick(); }, pcCombine: () => { this.pcCombine(); },
pcClear: () => { P.items = []; P.msg = 'List cleared.'; P.ok = true; tick(); },
pcBusy: !!P.busy,
pcLogRows: log, pcHasLog: log.length > 0
};
}
// controlled PDF of a DMS document version: the PDF (converted automatically from Word at upload), a footer on every page, a watermark when it is not effective, and the approval record as the last page
async dcPdfOut(d, statusOf) {
const who = this.uaCur(); const src = this.dcPvSrc(d, statusOf); if (!src) return { err: d.num + ' v' + d.ver + ' has no file.' };
const b = await this.pvBytes(src); if (b.err) return { err: b.err };
const L = await this.pcLib(); const doc = await L.PDFDocument.load(b.u8, { ignoreEncryption: true });
const H = await doc.embedFont(L.StandardFonts.Helvetica); const HB = await doc.embedFont(L.StandardFonts.HelveticaBold);
const st = src.status; const eff = st === 'Effective';
const asc = (t) => String(t || '').replace(/[^\x20-\x7E\xA0-\xFF]/g, (c) => ({ '\u2264': '<=', '\u2265': '>=', '\u2013': '-', '\u2014': '-', '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"', '\u2022': '*', '\u00B7': '.', '\u2026': '...' }[c] || '?'));
const stamp = asc(d.num + ' v' + d.ver + ' · ' + st + ' · PDF made by eQMS for ' + who.name + ' on ' + this.alStampS() + ' (' + this.alTz() + '). ' + (eff ? 'Controlled copy on screen; uncontrolled if printed.' : 'Not for use.'));
const grey = L.rgb(0.36, 0.41, 0.40);
doc.getPages().forEach((p) => {
const { width, height } = p.getSize();
p.drawRectangle({ x: 0, y: 0, width, height: 18, color: L.rgb(1, 1, 1), opacity: 0.85 });
p.drawText(stamp, { x: 24, y: 6, size: 6.5, font: H, color: grey, maxWidth: width - 48 });
if (!eff) p.drawText(d.obsolete ? 'OBSOLETE' : 'DRAFT, NOT FOR USE', { x: width * 0.16, y: height * 0.3, size: Math.min(width, height) / 9, font: HB, color: L.rgb(0.67, 0.16, 0.12), opacity: 0.14, rotate: L.degrees(35) });
});
const pg = doc.addPage([595.28, 841.89]); let y = 790;
const line = (t, o) => { const f = (o && o.b) ? HB : H; const sz = (o && o.s) || 9.5; const words = asc(t).split(' '); let cur = ''; const out = []; words.forEach((w) => { const c = cur ? cur + ' ' + w : w; if (f.widthOfTextAtSize(c, sz) > ((o && o.w) || 495)) { out.push(cur); cur = w; } else cur = c; }); out.push(cur); out.forEach((l) => { pg.drawText(l, { x: (o && o.x) || 50, y, size: sz, font: f, color: L.rgb(0.09, 0.13, 0.12) }); y -= sz * 1.35; }); };
line('Document approval record', { b: true, s: 15 }); y -= 6;
[['Document', d.num + ' v' + d.ver + ': ' + d.title], ['Status', st + (d.eff ? ', effective ' + d.eff : '')], ['Department', d.dept || ''], ['Author', d.author || ''], ['File', (d.file ? d.file.name : '') + (d.file && d.file.hash ? ' (SHA-256 ' + d.file.hash.slice(0, 16) + '...)' : '')], ['PDF', b.how]].forEach((r) => { const y0 = y; line(r[0], { b: true, w: 110 }); const y1 = y; y = y0; line(r[1], { x: 165, w: 380 }); y = Math.min(y, y1); });
y -= 8; line('History and signatures', { b: true, s: 11.5 }); y -= 2;
const sig = (this.state.alSigLog || []).filter((g) => String(g.text || '').indexOf(d.num + ' v' + d.ver) >= 0).map((g) => ({ when: g.when, who: g.who, text: 'Electronic signature: ' + g.text }));
const rows = (d.log || []).map((l) => ({ when: l.when, who: l.who, text: l.text })).concat(sig);
if (!rows.length) line('No entries.');
rows.slice(-40).forEach((r) => { if (y < 70) return; const y0 = y; line(r.when, { s: 8.5, w: 100 }); const y1 = y; y = y0; line(r.who, { s: 8.5, x: 155, w: 100 }); const y2 = y; y = y0; line(r.text, { s: 8.5, x: 260, w: 285 }); y = Math.min(y, y1, y2) - 3; });
pg.drawText(stamp, { x: 24, y: 6, size: 6.5, font: H, color: grey, maxWidth: 547 });
doc.setTitle(d.num + ' v' + d.ver + ' ' + asc(d.title)); doc.setProducer('eQMS controlled PDF'); doc.setAuthor(asc(d.author || ''));
const u8 = await doc.save();
return { u8, pages: doc.getPageCount(), how: b.how, status: st };
}
async dcPdfDl(d, statusOf) {
const who = this.uaCur();
try {
const r = await this.dcPdfOut(d, statusOf);
if (r.err) { this.dcPdfNote = 'Blocked. ' + r.err; this.pcTick(); return; }
const name = d.num + '_v' + d.ver + '.pdf'; const res = await this.fsDl(new Blob([r.u8], { type: 'application/pdf' }), name);
if (res === 'saved') { this.dcPdfNote = name + ' downloaded (' + r.pages + ' pages, with the approval record page).'; this.setState({ pvMsg: d.num + ' v' + d.ver + ' (' + r.status + ') downloaded as PDF ' + name + ' by ' + who.name + ', ' + r.pages + ' pages with the approval record page.', pvOk: true, pvTick: (this.state.pvTick || 0) + 1, pvLog: (this.state.pvLog || []).concat([{ when: this.alStampS() + ' (' + this.alTz() + ')', who: who.name, act: 'Downloaded as PDF', what: d.num + ' v' + d.ver + ' · ' + d.title, mod: 'Documents' }]).slice(-2000) }); }
else { this.dcPdfNote = res === 'cancelled' ? 'Download cancelled.' : 'The download failed.'; this.pcTick(); }
} catch (e) { this.dcPdfNote = 'Blocked. The PDF could not be made: ' + (e && e.message ? e.message : e); this.pcTick(); }
}
