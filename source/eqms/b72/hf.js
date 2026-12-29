// ---- b72: PDF rendition laid out like the uploaded file (Word, Excel, PowerPoint): pages drawn in the browser, searchable text layer
async hfLibs() {
if (this.hfLibP) return this.hfLibP;
const add = (id, src, test) => new Promise((res, rej) => { if (test()) { res(); return; } const e = document.getElementById(id); const s = document.createElement('script');
if (e) { s.textContent = e.textContent; document.head.appendChild(s); if (test()) res(); else rej(new Error('The page renderer could not be started.')); return; }
s.src = src; s.onload = () => (test() ? res() : rej(new Error('The page renderer could not be loaded.'))); s.onerror = () => rej(new Error('The page renderer could not be loaded from ' + src + '.')); document.head.appendChild(s); });
this.hfLibP = (async () => {
await add('eqms-jszip', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', () => !!window.JSZip);
await add('eqms-docx', 'https://cdn.jsdelivr.net/npm/docx-preview@0.4.1/dist/docx-preview.min.js', () => !!(window.docx && window.docx.renderAsync));
await add('eqms-h2c', 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', () => !!window.html2canvas);
return { JSZip: window.JSZip, docx: window.docx, h2c: window.html2canvas };
})();
this.hfLibP.catch(() => { this.hfLibP = null; });
return this.hfLibP;
}
hfHost() {
const wrap = document.createElement('div'); wrap.className = 'hf-wrap'; wrap.setAttribute('aria-hidden', 'true');
wrap.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;z-index:-1;pointer-events:none';
const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:0;top:0;width:4000px;background:#ffffff;color:#000000';
wrap.appendChild(host); document.body.appendChild(wrap); return { wrap, host, done: () => { try { wrap.remove(); } catch (e) { } } };
}
// Word rules docx-preview does not apply: a section without its own header or footer takes the previous one; a section break (unless continuous) starts a new page
async hfDocxPrep(z, noTitlePg) {
const f = z.file('word/document.xml'); if (!f) throw new Error('word/document.xml is missing');
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const doc = new DOMParser().parseFromString(await f.async('string'), 'application/xml');
const secs = Array.from(doc.getElementsByTagNameNS(W, 'sectPr')); const prev = {}; let titlePg = false;
secs.forEach((s) => {
['headerReference', 'footerReference'].forEach((tag) => { const own = Array.from(s.getElementsByTagNameNS(W, tag)); const types = {}; own.forEach((r) => { types[r.getAttributeNS(W, 'type') || 'default'] = r; });
Object.keys(prev[tag] || {}).forEach((t) => { if (!types[t]) { const c = prev[tag][t].cloneNode(true); s.insertBefore(c, s.firstChild); types[t] = c; } }); prev[tag] = Object.assign({}, prev[tag] || {}, types); });
const tp = s.getElementsByTagNameNS(W, 'titlePg')[0]; if (tp && tp.getAttributeNS(W, 'val') !== '0' && tp.getAttributeNS(W, 'val') !== 'false') { titlePg = true; if (noTitlePg) tp.parentNode.removeChild(tp); }
const ty = s.getElementsByTagNameNS(W, 'type')[0]; const tv = ty ? ty.getAttributeNS(W, 'val') : 'nextPage';
const pPr = s.parentNode; const para = pPr && pPr.localName === 'pPr' ? pPr.parentNode : null;
if (para && tv !== 'continuous') { const r = doc.createElementNS(W, 'w:r'); const br = doc.createElementNS(W, 'w:br'); br.setAttributeNS(W, 'w:type', 'page'); r.appendChild(br); para.appendChild(r); }
});
z.file('word/document.xml', new XMLSerializer().serializeToString(doc));
// page number fields in headers and footers: marked, filled after the pages are known
const names = Object.keys(z.files).filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n));
for (const n of names) {
const d = new DOMParser().parseFromString(await z.file(n).async('string'), 'application/xml'); let ch = false; const tok = (k) => (k === 'PAGE' ? '\u2060#P#\u2060' : '\u2060#N#\u2060');
Array.from(d.getElementsByTagNameNS(W, 'fldSimple')).forEach((fl) => { const k = (fl.getAttributeNS(W, 'instr') || '').trim().split(/\s+/)[0].toUpperCase(); if (k !== 'PAGE' && k !== 'NUMPAGES' && k !== 'SECTIONPAGES') return; const ts = fl.getElementsByTagNameNS(W, 't'); if (ts.length) { ts[0].textContent = tok(k); for (let i = 1; i < ts.length; i++) ts[i].textContent = ''; } else { const r = d.createElementNS(W, 'w:r'); const t = d.createElementNS(W, 'w:t'); t.textContent = tok(k); r.appendChild(t); fl.appendChild(r); } ch = true; });
let st = null;
Array.from(d.getElementsByTagNameNS(W, 'r')).forEach((r) => { const fc = r.getElementsByTagNameNS(W, 'fldChar')[0]; const it = r.getElementsByTagNameNS(W, 'instrText')[0];
if (fc) { const t = fc.getAttributeNS(W, 'fldCharType'); if (t === 'begin') st = { ins: '', ph: 'ins', done: false }; else if (t === 'separate' && st) st.ph = 'res'; else if (t === 'end') st = null; return; }
if (it && st && st.ph === 'ins') { st.ins += it.textContent; return; }
if (st && st.ph === 'res') { const k = st.ins.trim().split(/\s+/)[0].toUpperCase(); if (k === 'PAGE' || k === 'NUMPAGES' || k === 'SECTIONPAGES') { Array.from(r.getElementsByTagNameNS(W, 't')).forEach((t) => { t.textContent = st.done ? '' : tok(k); st.done = true; }); ch = true; } } });
if (ch) z.file(n, new XMLSerializer().serializeToString(d));
}
return titlePg;
}
async hfDocxRender(L, u8, host, noTitlePg) {
const z = await L.JSZip.loadAsync(u8); const titlePg = await this.hfDocxPrep(z, noTitlePg); const b = await z.generateAsync({ type: 'uint8array' });
await L.docx.renderAsync(b, host, host, { inWrapper: false, breakPages: true, ignoreLastRenderedPageBreak: false, renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true, useBase64URL: true, experimental: true, ignoreWidth: false, ignoreHeight: false, ignoreFonts: false, trimXmlDeclaration: true });
// symbol-font bullets (Symbol, Wingdings) as Unicode
const map = { '\uF0B7': '\u2022', '\uF0A7': '\u25AA', '\uF076': '\u2756', '\uF0D8': '\u27A2', '\uF0FC': '\u2713', '\uF0A8': '\u25A1', '\uF0E0': '\u2192', '\uF06E': '\u25A0', '\uF0B2': '\u25CA', '\uF0F0': '\u21E8', '\uF06C': '\u25CF', '\uF0AE': '\u2192' };
Array.from(host.querySelectorAll('style')).forEach((s) => { const t = s.textContent; const n = t.replace(/[\uF000-\uF0FF]/g, (c) => map[c] || '\u2022').replace(/font-family:\s*"?(Symbol|Wingdings)[^;}]*;?/gi, ''); if (n !== t) s.textContent = n; });
const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { if (/[\uF000-\uF0FF]/.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(/[\uF000-\uF0FF]/g, (c) => map[c] || '\u2022'); }
await new Promise((r) => setTimeout(r, 30)); try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { }
const imgs = Array.from(host.querySelectorAll('img')); await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((r) => { im.onload = r; im.onerror = r; setTimeout(r, 3000); }))));
return titlePg;
}
// split pages that run past the paper, at paragraph and table-row boundaries, repeating the header and footer; then fill PAGE and NUMPAGES
hfPaginate(host, tmpl) {
const out = []; const first = Array.from(host.querySelectorAll(':scope > section.docx'));
first.forEach((pg, pi) => {
let cur = pg; let guard = 0;
while (cur && guard++ < 500) {
out.push(cur);
const cs = getComputedStyle(cur); const H = parseFloat(cs.minHeight) || cur.offsetHeight; const padB = parseFloat(cs.paddingBottom) || 0;
if (cur.scrollHeight <= H + 1) break;
const foot = cur.querySelector(':scope > footer'); const footH = foot ? Math.max(0, foot.offsetHeight + (parseFloat(foot.style.marginBottom) || 0)) : 0;
const limit = H - padB - footH; const top0 = cur.getBoundingClientRect().top;
const nxt = cur.cloneNode(false); const T = tmpl && tmpl[pi]; const hd = (T && T.header) || cur.querySelector(':scope > header'); if (hd) nxt.appendChild(hd.cloneNode(true));
let moved = false; const arts = Array.from(cur.querySelectorAll(':scope > article'));
arts.forEach((a, ai) => {
const na = a.cloneNode(false); let cut = false;
Array.from(a.children).forEach((el, i) => {
if (cut) { na.appendChild(el); return; }
if (el.getBoundingClientRect().bottom - top0 <= limit + 0.5) return;
if (el.tagName === 'TABLE') { const body = el.querySelector(':scope > tbody') || el; const rows = Array.from(body.querySelectorAll(':scope > tr')); const k = rows.findIndex((tr) => tr.getBoundingClientRect().bottom - top0 > limit + 0.5);
if (k > 0) { const t2 = el.cloneNode(false); const cg = el.querySelector(':scope > colgroup'); if (cg) t2.appendChild(cg.cloneNode(true)); const dest = body !== el ? t2.appendChild(body.cloneNode(false)) : t2; rows.slice(k).forEach((tr) => dest.appendChild(tr)); na.appendChild(t2); cut = true; return; } }
if (ai === 0 && i === 0) { cut = true; return; }
na.appendChild(el); cut = true;
});
if (na.children.length) { nxt.appendChild(na); moved = true; }
});
if (!moved) break;
const ft = (T && T.footer) || foot; if (ft) nxt.appendChild(ft.cloneNode(true));
cur.parentNode.insertBefore(nxt, cur.nextSibling); cur = nxt;
}
});
const N = out.length;
out.forEach((pg, i) => { const w = document.createTreeWalker(pg, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { if (t.nodeValue.indexOf('#P#') >= 0 || t.nodeValue.indexOf('#N#') >= 0) t.nodeValue = t.nodeValue.replace(/\u2060?#P#\u2060?/g, String(i + 1)).replace(/\u2060?#N#\u2060?/g, String(N)); } });
return out;
}
async hfDocxPages(L, u8, H) {
const titlePg = await this.hfDocxRender(L, u8, H.host, false);
const firsts = Array.from(H.host.querySelectorAll(':scope > section.docx'));
const over = firsts.some((p) => p.scrollHeight > (parseFloat(getComputedStyle(p).minHeight) || p.offsetHeight) + 1);
let tmpl = null;
if (titlePg && over) { // pages that continue the first page of a section take the section's default header and footer
const H2 = this.hfHost(); try { await this.hfDocxRender(L, u8, H2.host, true); tmpl = Array.from(H2.host.querySelectorAll(':scope > section.docx')).map((p) => ({ header: p.querySelector(':scope > header'), footer: p.querySelector(':scope > footer') })); tmpl = tmpl.map((t) => ({ header: t.header ? t.header.cloneNode(true) : null, footer: t.footer ? t.footer.cloneNode(true) : null })); } finally { H2.done(); }
}
return this.hfPaginate(H.host, tmpl);
}
// words and their boxes in each line, in points from the top-left corner of the page (for the invisible text layer)
hfText(pg) {
const R = pg.getBoundingClientRect(); const k = 72 / 96; const lines = []; const rng = document.createRange();
const w = document.createTreeWalker(pg, NodeFilter.SHOW_TEXT); let t;
while ((t = w.nextNode())) {
const s = t.nodeValue; if (!s || !s.trim()) continue; const el = t.parentElement; if (el) { const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue; }
const re = /\S+/g; let m;
while ((m = re.exec(s))) { rng.setStart(t, m.index); rng.setEnd(t, m.index + m[0].length); const rs = rng.getClientRects(); if (!rs.length) continue; const r = rs[0]; if (r.width < 0.3 || r.bottom < R.top || r.top > R.bottom || r.left > R.right) continue;
const x = (r.left - R.left) * k; const y = (r.bottom - R.top) * k; const h = r.height * k;
let Ln = null; for (let i = lines.length - 1; i >= Math.max(0, lines.length - 40); i--) { const l = lines[i]; if (Math.abs(l.y - y) < h * 0.35 && x >= l.x1 - 1 && x - l.x1 < h * 2.5) { Ln = l; break; } }
if (!Ln) lines.push({ x0: x, x1: x + r.width * k, y, h, s: m[0] }); else { Ln.s += (x - Ln.x1 > h * 0.12 ? ' ' : '') + m[0]; Ln.x1 = x + r.width * k; Ln.h = Math.max(Ln.h, h); }
}
}
return lines;
}
// flat colour pages as an indexed image (sharper and smaller than JPEG); photo-like pages as JPEG
hfQuant(cv) {
const w = cv.width; const h = cv.height; const d = cv.getContext('2d').getImageData(0, 0, w, h).data; const N = w * h;
const hist = new Uint32Array(32768); for (let i = 0, p = 0; i < N; i++, p += 4) hist[((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3)]++;
const bins = []; for (let b = 0; b < 32768; b++) if (hist[b]) bins.push(b);
if (bins.length > 7000) return null;
bins.sort((a, b) => hist[b] - hist[a]);
const rgb = (b) => [((b >> 10) & 31) * 8 + 4, ((b >> 5) & 31) * 8 + 4, (b & 31) * 8 + 4];
const K = Math.min(64, bins.length); let cen = bins.slice(0, K).map(rgb);
const near = (r, g, bl) => { let bi = 0; let bd = 1e9; for (let k = 0; k < cen.length; k++) { const c = cen[k]; const dd = (c[0] - r) * (c[0] - r) + (c[1] - g) * (c[1] - g) + (c[2] - bl) * (c[2] - bl); if (dd < bd) { bd = dd; bi = k; } } return bi; };
for (let it = 0; it < 3; it++) { const acc = cen.map(() => [0, 0, 0, 0]); bins.forEach((b) => { const c = rgb(b); const k = near(c[0], c[1], c[2]); const wt = hist[b]; acc[k][0] += c[0] * wt; acc[k][1] += c[1] * wt; acc[k][2] += c[2] * wt; acc[k][3] += wt; }); cen = acc.map((a, k) => (a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : cen[k])); }
cen = cen.map((c) => (c[0] > 246 && c[1] > 246 && c[2] > 246 ? [255, 255, 255] : (c[0] < 12 && c[1] < 12 && c[2] < 12 ? [0, 0, 0] : c.map((v) => Math.round(v)))));
const lut = new Uint8Array(32768); bins.forEach((b) => { const c = rgb(b); lut[b] = near(c[0], c[1], c[2]); });
const idx = new Uint8Array(N); let err = 0;
for (let i = 0, p = 0; i < N; i++, p += 4) { const k = lut[((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3)]; idx[i] = k; const c = cen[k]; const e0 = c[0] - d[p]; const e1 = c[1] - d[p + 1]; const e2 = c[2] - d[p + 2]; err += e0 * e0 + e1 * e1 + e2 * e2; }
if (err / N > 140) return null;
const pal = new Uint8Array(cen.length * 3); cen.forEach((c, k) => { pal[k * 3] = c[0]; pal[k * 3 + 1] = c[1]; pal[k * 3 + 2] = c[2]; });
return { w, h, idx, pal };
}
async hfCapture(L, pages, scale) {
const out = [];
for (const pg of pages) {
const wpt = pg.offsetWidth * 0.75; const hpt = pg.offsetHeight * 0.75;
const cv = await L.h2c(pg, { scale: scale || 1.5, backgroundColor: '#ffffff', logging: false, useCORS: false, imageTimeout: 4000, width: pg.offsetWidth, height: pg.offsetHeight, onclone: (d) => { Array.from(d.querySelectorAll('.hf-wrap')).forEach((w) => { w.style.overflow = 'visible'; w.style.width = 'auto'; w.style.height = 'auto'; }); } });
const lines = this.hfText(pg); let img = null; const q = this.hfQuant(cv);
if (q) { const z = await this.cvDeflate(q.idx); img = z ? { k: 'idx', iw: q.w, ih: q.h, data: z, pal: q.pal } : null; }
if (!img) { const bin = atob(cv.toDataURL('image/jpeg', 0.82).split(',')[1]); const jpg = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) jpg[i] = bin.charCodeAt(i); img = { k: 'jpg', iw: cv.width, ih: cv.height, data: jpg }; }
out.push({ w: wpt, h: hpt, img, lines }); cv.width = 1; cv.height = 1;
}
return out;
}
hfPdf(pages, info) {
const parts = []; let off = 0; const xref = [];
const put = (x) => { const b = typeof x === 'string' ? Uint8Array.from(x, (c) => c.charCodeAt(0) & 255) : x; parts.push(b); off += b.length; };
const obj = (n, body) => { xref[n] = off; put(n + ' 0 obj\n'); body.forEach(put); put('\nendobj\n'); };
const hexU = (s) => { let h = ''; for (let i = 0; i < s.length; i++) h += ('000' + s.charCodeAt(i).toString(16)).slice(-4).toUpperCase(); return h; };
const used = {}; const conts = pages.map((p) => { const ops = ['q ' + p.w.toFixed(2) + ' 0 0 ' + p.h.toFixed(2) + ' 0 0 cm /Im0 Do Q', 'BT 3 Tr'];
p.lines.forEach((l) => { const s = String(l.s || '').replace(/[\u0000-\u001F]/g, ' '); if (!s.trim()) return; for (let i = 0; i < s.length; i++) used[s.charCodeAt(i)] = 1; const size = Math.max(2, l.h * 0.8); const nat = s.length * 0.5 * size; const tz = nat > 0 ? Math.max(5, Math.min(800, (l.x1 - l.x0) / nat * 100)) : 100; const yb = p.h - (l.y - l.h * 0.22);
ops.push('/F1 ' + size.toFixed(2) + ' Tf ' + tz.toFixed(1) + ' Tz 1 0 0 1 ' + l.x0.toFixed(2) + ' ' + yb.toFixed(2) + ' Tm <' + hexU(s) + '> Tj'); });
ops.push('ET'); return ops.join('\n'); });
put('%PDF-1.5\n%\xE2\xE3\xCF\xD3\n');
const N = pages.length; const base = 8; const kids = [];
obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
obj(3, ['<< /Type /Font /Subtype /Type0 /BaseFont /EQMSPageText /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 6 0 R >>']);
obj(4, ['<< /Type /Font /Subtype /CIDFontType2 /BaseFont /EQMSPageText /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 5 0 R /DW 500 /CIDToGIDMap /Identity >>']);
obj(5, ['<< /Type /FontDescriptor /FontName /EQMSPageText /Flags 32 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 900 /Descent -200 /CapHeight 700 /StemV 80 >>']);
const cps = Object.keys(used).map(Number).sort((a, b) => a - b);
let cm = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
for (let i = 0; i < cps.length; i += 100) { const ch = cps.slice(i, i + 100); cm += ch.length + ' beginbfchar\n' + ch.map((c) => { const hh = ('000' + c.toString(16)).slice(-4).toUpperCase(); return '<' + hh + '> <' + hh + '>'; }).join('\n') + '\nendbfchar\n'; }
cm += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
obj(6, ['<< /Length ' + cm.length + ' >>\nstream\n' + cm + '\nendstream']);
const esc = (s) => this.cvEsc(this.cvEnc(String(s || '')));
const now = new Date(); const pd = (n) => ('0' + n).slice(-2);
obj(7, ['<< /Producer (' + esc(info.producer || 'eQMS PDF rendition') + ') /Title (' + esc(info.title) + ') /Subject (' + esc(info.subject) + ') /CreationDate (D:' + now.getFullYear() + pd(now.getMonth() + 1) + pd(now.getDate()) + pd(now.getHours()) + pd(now.getMinutes()) + pd(now.getSeconds()) + ') >>']);
pages.forEach((p, i) => {
const io = base + i * 3; const co = io + 1; const po = io + 2; kids.push(po + ' 0 R'); const im = p.img;
if (im.k === 'idx') { let hx = ''; for (let k = 0; k < im.pal.length; k++) hx += ('0' + im.pal[k].toString(16)).slice(-2); obj(io, ['<< /Type /XObject /Subtype /Image /Width ' + im.iw + ' /Height ' + im.ih + ' /ColorSpace [/Indexed /DeviceRGB ' + (im.pal.length / 3 - 1) + ' <' + hx + '>] /BitsPerComponent 8 /Filter /FlateDecode /Length ' + im.data.length + ' >>\nstream\n', im.data, '\nendstream']); }
else obj(io, ['<< /Type /XObject /Subtype /Image /Width ' + im.iw + ' /Height ' + im.ih + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.data.length + ' >>\nstream\n', im.data, '\nendstream']);
const raw = Uint8Array.from(conts[i], (c) => c.charCodeAt(0) & 255); obj(co, ['<< /Length ' + raw.length + ' >>\nstream\n', raw, '\nendstream']);
obj(po, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + p.w.toFixed(2) + ' ' + p.h.toFixed(2) + '] /Resources << /Font << /F1 3 0 R >> /XObject << /Im0 ' + io + ' 0 R >> >> /Contents ' + co + ' 0 R >>']);
});
obj(2, ['<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + N + ' >>']);
const n = base + N * 3; const xo = off;
let x = 'xref\n0 ' + n + '\n0000000000 65535 f \n'; for (let i = 1; i < n; i++) x += ('0000000000' + (xref[i] || 0)).slice(-10) + ' 00000 n \n';
put(x + 'trailer\n<< /Size ' + n + ' /Root 1 0 R /Info 7 0 R >>\nstartxref\n' + xo + '\n%%EOF\n');
const out = new Uint8Array(off); let p0 = 0; parts.forEach((b) => { out.set(b, p0); p0 += b.length; }); return out;
}
async hfConvert(name, u8, ext, note) {
if (typeof document === 'undefined') throw new Error('no page');
const L = await this.hfLibs(); const H = this.hfHost(); const t0 = Date.now(); this.hfCurName = name;
try {
let pages; let what;
if (ext === 'docx') { pages = await this.hfDocxPages(L, u8, H); what = 'Word (DOCX)'; }
else if (ext === 'xlsx') { pages = await this.hfXlsxPages(L, u8, H); what = 'Excel (XLSX)'; }
else if (ext === 'pptx') { pages = await this.hfPptxPages(L, u8, H); what = 'PowerPoint (PPTX)'; }
else throw new Error('not a supported type');
if (!pages || !pages.length) throw new Error('no pages were produced');
if (pages.length > 300) throw new Error('more than 300 pages');
const cap = await this.hfCapture(L, pages, 1.5);
const out = this.hfPdf(cap, { title: name, subject: note, producer: 'eQMS PDF rendition, ' + what + ' laid out in the browser' });
const kept = ext === 'docx' ? 'pages, fonts, tables, pictures, headers and footers' : (ext === 'xlsx' ? 'each sheet as printed, with cell formats, borders, merged cells and column widths' : 'each slide with its shapes, text, pictures and tables');
return { u8: out, pages: cap.length, how: 'Converted from ' + what + ' as it is laid out: ' + kept + ', drawn at 144 dpi with a searchable text layer (in the browser, ' + cap.length + ' page' + (cap.length === 1 ? '' : 's') + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s). Fonts not installed on this computer are replaced by similar ones.', engine: 'browser' };
} finally { H.done(); }
}
// eQMS server conversion with LibreOffice, when the app is connected to a server that has it
async hfServer(name, u8) {
if (this.rsModeNow !== 'api' || !this.rsB || !this.rsB.call || this.hfNoServer) return null;
let b64 = ''; const CH = 0x8000; for (let i = 0; i < u8.length; i += CH) b64 += String.fromCharCode.apply(null, u8.subarray(i, i + CH)); b64 = btoa(b64);
try { const r = await this.rsB.call('POST', '/convert', { name, b64 }); if (!r || !r.pdf) return null; const bin = atob(r.pdf); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
return { u8: out, pages: r.pages || 0, how: 'Converted on the eQMS server with ' + (r.engine || 'LibreOffice') + ' (' + (r.ms || 0) + ' ms): the layout of the original, with real text.', engine: 'server' }; }
catch (e) { if (e && (e.code === 503 || e.status === 503 || /not set up/i.test(String(e.message || '')))) this.hfNoServer = true; return null; }
}
