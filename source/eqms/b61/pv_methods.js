// ================= PDF RENDITIONS, IN-APP PDF VIEWER AND VERSION COMPARISON (b61) =================
// WinAnsi bytes for the standard PDF fonts; characters outside it become '?'
cvEnc(s) {
const SP = { 8364: 128, 8218: 130, 402: 131, 8222: 132, 8230: 133, 8224: 134, 8225: 135, 710: 136, 8240: 137, 352: 138, 8249: 139, 338: 140, 381: 142, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149, 8211: 150, 8212: 151, 732: 152, 8482: 153, 353: 154, 8250: 155, 339: 156, 382: 158, 376: 159 };
const SUB = { 8804: '<=', 8805: '>=', 946: 'beta', 945: 'alpha', 947: 'gamma', 8594: '->', 8592: '<-', 8800: '!=', 8776: '~', 10003: 'v', 10007: 'x', 9679: '*', 9675: 'o', 8209: '-', 8203: '', 160: ' ', 9:' ' };
let o = '';
for (const ch of String(s == null ? '' : s)) {
const c = ch.codePointAt(0);
if (SUB[c] !== undefined) { o += SUB[c]; continue; }
if (c >= 32 && c < 127) o += ch;
else if (c >= 161 && c <= 255) o += String.fromCharCode(c);
else if (SP[c]) o += String.fromCharCode(SP[c]);
else if (c === 10 || c === 13) o += ' ';
else o += '?';
}
return o;
}
cvEsc(b) { let o = ''; for (let i = 0; i < b.length; i++) { const c = b.charCodeAt(i); if (c === 40 || c === 41 || c === 92) o += '\\' + b[i]; else if (c > 126 || c < 32) o += '\\' + ('00' + c.toString(8)).slice(-3); else o += b[i]; } return o; }
cvW(b, f, size) {
const H = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
if (f === 'F3') return b.length * 600 * size / 1000;
let w = 0; for (let i = 0; i < b.length; i++) { const c = b.charCodeAt(i); w += (c >= 32 && c <= 126) ? H[c - 32] : 556; }
return w * size / 1000 * (f === 'F2' ? 1.06 : 1);
}
cvWrap(b, f, size, width) {
const out = []; const words = b.split(/ +/); let line = '';
const push = (w) => { while (this.cvW(w, f, size) > width && w.length > 1) { let k = w.length - 1; while (k > 1 && this.cvW(w.slice(0, k), f, size) > width) k--; out.push(w.slice(0, k)); w = w.slice(k); } return w; };
words.forEach((w) => { const t = line ? line + ' ' + w : w; if (this.cvW(t, f, size) <= width) { line = t; return; } if (line) out.push(line); line = push(w); });
out.push(line); return out;
}
async cvDeflate(u8) {
try { if (typeof fflate !== 'undefined' && fflate.zlibSync) return fflate.zlibSync(u8, { level: 6 }); } catch (e) { }
try { if (typeof CompressionStream === 'undefined') return null; const cs = new CompressionStream('deflate'); const w = cs.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()); } catch (e) { return null; }
}
// lays out blocks (h, p, tbl, img, diff) on A4 pages and writes the PDF; returns { u8, pages }
async cvPdf(doc) {
const PW = 595.28; const PH = 841.89; const ML = 50; const MR = 50; const TOP = 70; const BOT = 64; const CW = PW - ML - MR;
const pages = []; let ops = []; let y = PH - TOP; const imgs = [];
const room = (h) => { if (y - h < BOT) { pages.push(ops); ops = []; y = PH - TOP; } };
const txt = (x, yy, b, f, size, rgb) => { ops.push((rgb || '0.09 0.13 0.12') + ' rg BT /' + f + ' ' + size + ' Tf ' + x.toFixed(2) + ' ' + yy.toFixed(2) + ' Td (' + this.cvEsc(b) + ') Tj ET'); };
const rect = (x, yy, w, h, rgb) => { ops.push(rgb + ' rg ' + x.toFixed(2) + ' ' + yy.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f'); };
const box = (x, yy, w, h) => { ops.push('0.6 0.64 0.62 RG 0.5 w ' + x.toFixed(2) + ' ' + yy.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re S'); };
const COL = { add: ['0.85 0.94 0.88', '0.05 0.33 0.18'], del: ['0.98 0.87 0.86', '0.55 0.11 0.09'], chg: ['1 0.95 0.84', '0.48 0.23 0.02'] };
(doc.blocks || []).forEach((bl) => {
if (bl.k === 'page') { if (ops.length) { pages.push(ops); ops = []; y = PH - TOP; } return; }
if (bl.k === 'h') { const size = bl.lvl === 1 ? 15 : (bl.lvl === 2 ? 12.5 : 11); const L = this.cvWrap(this.cvEnc(bl.t), 'F2', size, CW); y -= bl.lvl === 1 ? 4 : 8; L.forEach((l) => { room(size * 1.35); y -= size * 1.25; txt(ML, y, l, 'F2', size); }); y -= 4; return; }
if (bl.k === 'p') { const f = bl.mono ? 'F3' : 'F1'; const size = bl.size || (bl.mono ? 8.5 : 10); const ind = bl.ind || 0; const raw = this.cvEnc(bl.t); if (!raw.trim()) { y -= size * 0.8; return; } const L = this.cvWrap(raw, f, size, CW - ind); L.forEach((l) => { room(size * 1.4); y -= size * 1.32; txt(ML + ind, y, l, f, size, bl.rgb); }); y -= bl.tight ? 1 : 3; return; }
if (bl.k === 'diff') { const size = 8.5; const c = COL[bl.c]; const raw = this.cvEnc((bl.mark || ' ') + ' ' + bl.t); const L = this.cvWrap(raw, 'F1', size, CW - 8); const h = L.length * size * 1.3 + 4; room(h); if (c) rect(ML, y - h, CW, h, c[0]); L.forEach((l) => { y -= size * 1.3; txt(ML + 4, y, l, 'F1', size, c ? c[1] : null); }); y -= 4; return; }
if (bl.k === 'tbl') {
const rows = (bl.rows || []).map((r) => r.map((c) => this.cvEnc(c))); if (!rows.length) return;
const nc = Math.max(...rows.map((r) => r.length)); const size = bl.size || (nc > 8 ? 6.5 : (nc > 5 ? 7.5 : 8.5));
const len = Array.from({ length: nc }, (_, i) => Math.min(60, Math.max(4, ...rows.map((r) => String(r[i] || '').length))));
const tot = len.reduce((a, b) => a + b, 0); const ws = bl.ws ? bl.ws.map((w) => w * CW) : len.map((l) => CW * l / tot);
rows.forEach((r, ri) => {
const head = bl.head !== false && ri === 0;
const cells = ws.map((w, i) => this.cvWrap(String(r[i] || ''), head ? 'F2' : 'F1', size, w - 6).slice(0, 40));
const h = Math.max(...cells.map((c) => c.length)) * size * 1.25 + 6;
if (y - h < BOT) { pages.push(ops); ops = []; y = PH - TOP; }
let x = ML; if (head) rect(ML, y - h, CW, h, '0.91 0.93 0.92'); else if (bl.fill && bl.fill[ri]) rect(ML, y - h, CW, h, COL[bl.fill[ri]] ? COL[bl.fill[ri]][0] : bl.fill[ri]);
cells.forEach((c, i) => { box(x, y - h, ws[i], h); let yy = y - 3; c.forEach((l) => { yy -= size * 1.18; txt(x + 3, yy, l, head ? 'F2' : 'F1', size, bl.fill && bl.fill[ri] && COL[bl.fill[ri]] ? COL[bl.fill[ri]][1] : null); }); x += ws[i]; });
y -= h;
});
y -= 8; return;
}
if (bl.k === 'img') {
if (ops.length && y < PH - TOP - 5) { pages.push(ops); ops = []; y = PH - TOP; }
const sc = Math.min(CW / bl.w, (PH - TOP - BOT - 10) / bl.h); const w = bl.w * sc; const h = bl.h * sc; const n = imgs.length; imgs.push(bl);
ops.push('q ' + w.toFixed(2) + ' 0 0 ' + h.toFixed(2) + ' ' + (ML + (CW - w) / 2).toFixed(2) + ' ' + (PH - TOP - h).toFixed(2) + ' cm /Im' + n + ' Do Q');
y = PH - TOP - h - 10; return;
}
});
pages.push(ops);
const fin = pages.filter((p, i) => p.length || i === 0);
const N = fin.length; const head = this.cvEnc(doc.title || ''); const foot = this.cvEnc(doc.foot || '');
fin.forEach((p, i) => {
const hdr = this.cvWrap(head, 'F2', 8.5, CW)[0] || '';
p.unshift('0.36 0.41 0.40 rg BT /F2 8.5 Tf ' + ML + ' ' + (PH - 40) + ' Td (' + this.cvEsc(hdr) + ') Tj ET 0.75 0.79 0.77 RG 0.5 w ' + ML + ' ' + (PH - 46) + ' m ' + (PW - MR) + ' ' + (PH - 46) + ' l S');
const fl = this.cvWrap(foot, 'F1', 7, CW - 70);
let fy = 40; fl.slice(0, 3).forEach((l) => { p.push('0.36 0.41 0.40 rg BT /F1 7 Tf ' + ML + ' ' + fy.toFixed(2) + ' Td (' + this.cvEsc(l) + ') Tj ET'); fy -= 9; });
p.push('0.36 0.41 0.40 rg BT /F1 7 Tf ' + (PW - MR - 52) + ' 40 Td (' + this.cvEsc('Page ' + (i + 1) + ' of ' + N) + ') Tj ET');
});
// write the file
const enc = new TextEncoder(); const parts = []; let off = 0; const xref = [];
const put = (x) => { const b = typeof x === 'string' ? Uint8Array.from(x, (c) => c.charCodeAt(0) & 255) : x; parts.push(b); off += b.length; };
const obj = (n, body) => { xref[n] = off; put(n + ' 0 obj\n'); body.forEach(put); put('\nendobj\n'); };
put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
const nImg = imgs.length; const firstPage = 6 + nImg;
obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
obj(3, ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']);
obj(4, ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']);
obj(5, ['<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>']);
imgs.forEach((im, i) => obj(6 + i, ['<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.jpg.length + ' >>\nstream\n', im.jpg, '\nendstream']));
const kids = [];
for (let i = 0; i < N; i++) {
const pn = firstPage + i * 2; const cn = pn + 1; kids.push(pn + ' 0 R');
const xo = nImg ? ' /XObject << ' + imgs.map((im, k) => '/Im' + k + ' ' + (6 + k) + ' 0 R').join(' ') + ' >>' : '';
obj(pn, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>' + xo + ' >> /Contents ' + cn + ' 0 R >>']);
const raw = Uint8Array.from(fin[i].join('\n'), (c) => c.charCodeAt(0) & 255);
const z = await this.cvDeflate(raw);
if (z) obj(cn, ['<< /Length ' + z.length + ' /Filter /FlateDecode >>\nstream\n', z, '\nendstream']); else obj(cn, ['<< /Length ' + raw.length + ' >>\nstream\n', raw, '\nendstream']);
}
obj(2, ['<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + N + ' >>']);
const info = firstPage + N * 2;
obj(info, ['<< /Producer (eQMS PDF rendition) /Title (' + this.cvEsc(head) + ') >>']);
const xo0 = off; const n = info + 1;
let x = 'xref\n0 ' + n + '\n0000000000 65535 f \n'; for (let i = 1; i < n; i++) x += ('0000000000' + (xref[i] || 0)).slice(-10) + ' 00000 n \n';
put(x + 'trailer\n<< /Size ' + n + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xo0 + '\n%%EOF\n');
const out = new Uint8Array(off); let p0 = 0; parts.forEach((b) => { out.set(b, p0); p0 += b.length; });
void enc; return { u8: out, pages: N };
}
async cvUnzip(u8) {
if (typeof fflate !== 'undefined' && fflate.unzipSync) return fflate.unzipSync(u8);
const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e <= 0) throw new Error('not a ZIP file');
const cnt = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = {}; const dec = new TextDecoder();
for (let i = 0; i < cnt; i++) {
const meth = dv.getUint16(p + 10, true); const csz = dv.getUint32(p + 20, true); const nl = dv.getUint16(p + 28, true); const xl = dv.getUint16(p + 30, true); const cl = dv.getUint16(p + 32, true); const lo = dv.getUint32(p + 42, true); const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true); const raw = u8.subarray(ds, ds + csz);
if (meth === 0) out[name] = raw; else if (meth === 8) { const st = new DecompressionStream('deflate-raw'); const w = st.writable.getWriter(); w.write(raw); w.close(); out[name] = new Uint8Array(await new Response(st.readable).arrayBuffer()); }
}
return out;
}
cvXml(u8) { const s = new TextDecoder().decode(u8); return new DOMParser().parseFromString(s, 'application/xml'); }
cvKids(el, name) { return Array.prototype.filter.call(el ? el.childNodes : [], (n) => n.nodeType === 1 && (!name || n.localName === name)); }
cvAll(el, name) { const o = []; const walk = (n) => { Array.prototype.forEach.call(n.childNodes || [], (c) => { if (c.nodeType !== 1) return; if (c.localName === name) o.push(c); walk(c); }); }; if (el) walk(el); return o; }
cvDocx(z) {
const d = z['word/document.xml']; if (!d) throw new Error('word/document.xml is missing');
const x = this.cvXml(d); const body = this.cvAll(x.documentElement, 'body')[0]; const blocks = [];
const ptext = (p) => { let s = ''; const walk = (n) => { Array.prototype.forEach.call(n.childNodes || [], (c) => { if (c.nodeType !== 1) return; const ln = c.localName; if (ln === 't') s += c.textContent; else if (ln === 'tab') s += '    '; else if (ln === 'br' || ln === 'cr') s += ' '; else if (ln !== 'pPr' && ln !== 'rPr' && ln !== 'instrText' && ln !== 'del') walk(c); }); }; walk(p); return s; };
const pstyle = (p) => { const pp = this.cvKids(p, 'pPr')[0]; const ps = pp ? this.cvKids(pp, 'pStyle')[0] : null; const v = ps ? (ps.getAttribute('w:val') || ps.getAttributeNS(ps.namespaceURI, 'val') || '') : ''; const num = pp ? this.cvKids(pp, 'numPr').length > 0 : false; return { v, num }; };
this.cvKids(body).forEach((n) => {
if (n.localName === 'p') { const t = ptext(n); const st = pstyle(n); const m = /^(Heading|heading)\s*(\d)/.exec(st.v) || (/^Title$/i.test(st.v) ? [0, 0, '1'] : null); if (m && t.trim()) blocks.push({ k: 'h', t, lvl: Math.min(3, +m[2] || 1) }); else blocks.push({ k: 'p', t: (st.num && t.trim() ? '- ' : '') + t, ind: st.num ? 12 : 0 }); }
else if (n.localName === 'tbl') { const rows = this.cvKids(n, 'tr').map((tr) => this.cvKids(tr, 'tc').map((tc) => this.cvKids(tc, 'p').map(ptext).join(' ').trim())); if (rows.length) blocks.push({ k: 'tbl', rows, head: true }); }
});
return blocks;
}
cvCol(ref) { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return 0; let n = 0; for (const c of m[1]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; }
cvXlsx(z) {
const ss = []; if (z['xl/sharedStrings.xml']) this.cvAll(this.cvXml(z['xl/sharedStrings.xml']).documentElement, 'si').forEach((si) => ss.push(this.cvAll(si, 't').map((t) => t.textContent).join('')));
const wb = z['xl/workbook.xml'] ? this.cvXml(z['xl/workbook.xml']) : null; const rel = z['xl/_rels/workbook.xml.rels'] ? this.cvXml(z['xl/_rels/workbook.xml.rels']) : null;
const rmap = {}; if (rel) this.cvAll(rel.documentElement, 'Relationship').forEach((r) => { rmap[r.getAttribute('Id')] = r.getAttribute('Target'); });
let sheets = wb ? this.cvAll(wb.documentElement, 'sheet').map((s) => { const id = s.getAttribute('r:id') || Array.prototype.map.call(s.attributes, (a) => (a.localName === 'id' ? a.value : '')).join(''); let t = rmap[id] || ''; t = t.replace(/^\/?xl\//, '').replace(/^\//, ''); return { name: s.getAttribute('name'), path: 'xl/' + t }; }) : [];
if (!sheets.length) sheets = Object.keys(z).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort().map((k, i) => ({ name: 'Sheet ' + (i + 1), path: k }));
const blocks = []; let cut = false;
sheets.forEach((sh, si) => {
const d = z[sh.path]; if (!d) return; const x = this.cvXml(d); const grid = [];
this.cvAll(x.documentElement, 'row').slice(0, 1500).forEach((r, ri) => { const row = []; this.cvKids(r, 'c').forEach((c, ci) => { const col = c.getAttribute('r') ? this.cvCol(c.getAttribute('r')) : ci; if (col > 25) { cut = true; return; } const t = c.getAttribute('t'); const v = this.cvKids(c, 'v')[0]; let val = ''; if (t === 's') val = ss[+(v ? v.textContent : 0)] || ''; else if (t === 'inlineStr') val = this.cvAll(c, 't').map((q) => q.textContent).join(''); else val = v ? v.textContent : ''; if (/^-?\d+\.\d{6,}$/.test(val)) val = String(Math.round(parseFloat(val) * 1e6) / 1e6); row[col] = val; }); grid[ri] = row; });
if (this.cvAll(x.documentElement, 'row').length > 1500) cut = true;
const rows = grid.filter((r) => r && r.some((v) => String(v || '').trim())); const nc = Math.max(0, ...rows.map((r) => r.length));
if (si) blocks.push({ k: 'page' }); blocks.push({ k: 'h', t: 'Sheet: ' + sh.name, lvl: 2 });
if (!rows.length) { blocks.push({ k: 'p', t: 'This sheet is empty.' }); return; }
blocks.push({ k: 'tbl', rows: rows.map((r) => Array.from({ length: nc }, (_, i) => r[i] || '')), head: true });
});
if (cut) blocks.push({ k: 'p', t: 'Only the first 1,500 rows and 26 columns of each sheet are shown in the rendition. The original workbook is kept unchanged.', rgb: '0.48 0.23 0.02' });
return blocks;
}
cvPptx(z) {
const sl = Object.keys(z).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.replace(/\D/g, ''), 10) - parseInt(b.replace(/\D/g, ''), 10));
const blocks = [];
sl.forEach((k, i) => { const x = this.cvXml(z[k]); blocks.push({ k: 'h', t: 'Slide ' + (i + 1), lvl: 2 }); this.cvAll(x.documentElement, 'p').forEach((p) => { const t = this.cvAll(p, 't').map((q) => q.textContent).join(''); if (t.trim()) blocks.push({ k: 'p', t }); }); });
return blocks;
}
cvCsv(s) {
const rows = []; let row = []; let f = ''; let q = false;
for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"' && s[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; } else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
if (f || row.length) { row.push(f); rows.push(row); }
return rows.slice(0, 3000);
}
async cvImg(u8, ext) {
const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }[ext] || 'image/png';
const bmp = await createImageBitmap(new Blob([u8], { type: mime }));
const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height)); const w = Math.max(1, Math.round(bmp.width * k)); const h = Math.max(1, Math.round(bmp.height * k));
const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.9)); const jpg = new Uint8Array(await blob.arrayBuffer());
return { jpg, w, h };
}
// makes the PDF rendition of an uploaded file; answers { pdf: true } for a PDF, { u8, pages, how } for a rendition, or { note } when the type cannot be converted
async cvToPdf(name, u8, by) {
const ext = (String(name).split('.').pop() || '').toLowerCase();
if (ext === 'pdf') return { pdf: true };
const when = this.alStamp(); const foot = 'PDF rendition of ' + name + ', made by eQMS on upload (' + when + (by ? ', ' + by : '') + '). The original file is kept unchanged and stays the master record.';
const T = (blocks, how) => this.cvPdf({ title: name, foot, blocks }).then((r) => Object.assign(r, { how }));
try {
if (['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'].indexOf(ext) >= 0) { const im = await this.cvImg(u8, ext); return T([{ k: 'img', jpg: im.jpg, w: im.w, h: im.h }], 'Converted from the ' + ext.toUpperCase() + ' image.'); }
if (ext === 'docx') { const z = await this.cvUnzip(u8); return T(this.cvDocx(z), 'Converted from Word (DOCX): text, headings, lists and tables. Fonts, images and page layout are simplified.'); }
if (ext === 'xlsx') { const z = await this.cvUnzip(u8); return T(this.cvXlsx(z), 'Converted from Excel (XLSX): every sheet as a table of cell values. Formulas show their last saved result.'); }
if (ext === 'pptx') { const z = await this.cvUnzip(u8); return T(this.cvPptx(z), 'Converted from PowerPoint (PPTX): the text of each slide.'); }
if (ext === 'csv') { const rows = this.cvCsv(new TextDecoder().decode(u8)); return T([{ k: 'tbl', rows, head: true }], 'Converted from CSV as a table.'); }
if (ext === 'txt' || ext === 'eml' || ext === 'log') { const lines = new TextDecoder().decode(u8).replace(/\r/g, '').split('\n').slice(0, 20000); return T(lines.map((l) => ({ k: 'p', t: l, mono: true, tight: true })), 'Converted from plain text.'); }
} catch (e) { return { note: 'The PDF rendition of ' + name + ' could not be made (' + (e && e.message ? e.message : 'unreadable content') + '). The original is kept; download it to read it.' }; }
const old = { doc: 'Word 97-2003 (.doc)', xls: 'Excel 97-2003 (.xls)', msg: 'Outlook message (.msg)', zip: 'ZIP archive', tif: 'TIFF image', tiff: 'TIFF image' }[ext];
return { note: (old || ext.toUpperCase() + ' files') + ' cannot be converted to PDF inside the browser. The original is kept; download it to read it, or save it as PDF, DOCX or XLSX and upload it again.' };
}
// example records carry no file: their content is generated so that viewing and comparing can be tried
cvExample(d) {
const v = parseFloat(d.ver) || 1; const M = Math.floor(v + 0.001); const topic = String(d.title || 'the activity').replace(/\s+procedure$/i, '');
const low = topic.charAt(0).toLowerCase() + topic.slice(1);
const B = [{ k: 'p', t: 'EXAMPLE CONTENT generated for this demonstration record. It is not a controlled document.', rgb: '0.55 0.11 0.09', size: 9 }, { k: 'h', t: d.title, lvl: 1 }, { k: 'tbl', head: false, rows: [['Document number', d.num, 'Version', d.ver], ['Department', d.dept || '', 'Author', d.author || ''], ['Status', d.status || '', 'Effective date', d.eff || 'Not yet effective']] }];
if (d.typeId === 'fmt' || d.typeId === 'app') {
const rows = [['No.', 'Field', 'Entry', 'Done by / date']].concat(['Date and time', 'Batch or equipment number', 'Activity performed', 'Observation', 'Result within limits (Yes / No)'].map((f, i) => [String(i + 1), f, '', '']));
if (M >= 2) rows.splice(4, 0, [String(rows.length), 'Reference SOP and version', '', '']);
if (M >= 2) rows.push([String(rows.length), 'Checked by (second person)', '', '']);
B.push({ k: 'h', t: 'Record', lvl: 2 }, { k: 'tbl', rows, head: true }, { k: 'p', t: M >= 2 ? 'Use blue or black indelible ink. Cross out errors with a single line, sign, date and give the reason.' : 'Use indelible ink. Cross out errors with a single line and sign.' });
return B;
}
const steps = ['Raise the record in eQMS as soon as the event is identified, and inform the supervisor.', 'Record the details: what happened, where, when, the batch or equipment involved and the people present.', 'Assess the immediate impact on product quality and take containment actions within 24 hours.', 'QA classifies the event as minor, major or critical using the risk matrix in Annexure 1.', 'Carry out the investigation with a cross-functional team and identify the root cause.', 'Define corrective and preventive actions with owners and target dates.', 'QA reviews the evidence and approves the closure of the record.', 'Trend the records every quarter and present the trend at the management review.'];
if (M >= 2) { steps[2] = 'Assess the immediate impact on product quality and take containment actions within one working day.'; steps.splice(5, 0, 'Use the 5 Why or fishbone tool and attach the analysis to the record.'); }
if (M >= 3) { steps[3] = 'QA classifies the event within two working days as minor, major or critical using the risk matrix in Annexure 1.'; steps[steps.length - 1] = 'Trend the records every month and present the trend at the quality council and the management review.'; }
if (M >= 4) { steps[0] = 'Raise the record in eQMS within one working day of identifying the event, and inform the supervisor and QA.'; steps.splice(steps.length - 1, 0, 'Check the effectiveness of each CAPA 90 days after it is implemented.'); }
const resp = ['Initiator: raises the record and gives the facts.', 'Department head: reviews the record and the investigation.', 'QA: classifies, reviews and approves the closure.'];
if (M >= 4) resp.push('Head of QA: approves critical events and their CAPA.');
const refs = ['EU GMP Part I, Chapter 1 and Chapter 8', '21 CFR 211.192 Production record review'];
if (M >= 3) refs.push('ICH Q10 Pharmaceutical quality system');
if (M >= 2) refs.push('ICH Q9(R1) Quality risk management');
B.push({ k: 'h', t: '1. Purpose', lvl: 2 }, { k: 'p', t: 'To describe how ' + low + ' is carried out and recorded at the site, so that every step is traceable and the product quality is protected.' });
B.push({ k: 'h', t: '2. Scope', lvl: 2 }, { k: 'p', t: 'This procedure applies to ' + (M >= 3 ? 'all GMP areas of the site, including the warehouse, the QC laboratory and the utilities.' : 'the manufacturing and QC areas of the site.') });
B.push({ k: 'h', t: '3. Responsibilities', lvl: 2 }); resp.forEach((r) => B.push({ k: 'p', t: '- ' + r, ind: 12 }));
B.push({ k: 'h', t: '4. Procedure', lvl: 2 }); steps.forEach((s0, i) => B.push({ k: 'p', t: '4.' + (i + 1) + ' ' + s0, ind: 12 }));
B.push({ k: 'h', t: '5. Records', lvl: 2 }, { k: 'p', t: 'Keep the records in eQMS ' + (M >= 4 ? 'for one year after the expiry of the batch or seven years, whichever is longer.' : 'for five years.') });
B.push({ k: 'h', t: '6. References', lvl: 2 }); refs.forEach((r) => B.push({ k: 'p', t: '- ' + r, ind: 12 }));
const hist = [['Version', 'Change', 'Effective']]; const CH = { 1: 'New procedure.', 2: 'Containment within one working day; root cause tools added.', 3: 'Classification within two working days; monthly trending; scope extended.', 4: 'Record raised within one working day; CAPA effectiveness check; retention updated.' };
for (let i = 1; i <= M; i++) hist.push([i + '.0', CH[i] || 'Periodic revision.', i === M ? (d.eff || 'Not yet effective') : '']);
B.push({ k: 'h', t: '7. Revision history', lvl: 2 }, { k: 'tbl', rows: hist, head: true });
return B;
}
// ---- loading pdf.js (embedded in eQMS.html; from cdnjs where it is not embedded)
async pvLib() {
if (this.pvLibP) return this.pvLibP;
const add = (txt, src) => new Promise((res, rej) => { const s = document.createElement('script'); if (src) { s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('The PDF viewer could not be loaded from ' + src + '.')); document.head.appendChild(s); } else { s.textContent = txt; document.head.appendChild(s); res(); } });
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
this.pvLibP = (async () => {
const a = document.getElementById('eqms-pdfjs'); const w = document.getElementById('eqms-pdfw');
if (!window.pdfjsLib) { if (a) await add(a.textContent); else await add(null, CDN + 'pdf.min.js'); }
if (!window.pdfjsWorker) { if (w) await add(w.textContent); else await add(null, CDN + 'pdf.worker.min.js'); }
const L = window.pdfjsLib; if (!L) throw new Error('The PDF viewer is not available.');
return L;
})();
this.pvLibP.catch(() => { this.pvLibP = null; });
return this.pvLibP;
}
pvIsPdf(u8) { if (!u8 || u8.length < 5) return false; const n = Math.min(1024, u8.length - 5); for (let i = 0; i <= n; i++) { if (u8[i] === 37 && u8[i + 1] === 80 && u8[i + 2] === 68 && u8[i + 3] === 70 && u8[i + 4] === 45) return true; } return false; }
async pvHash(u8) { try { const h = await crypto.subtle.digest('SHA-256', u8); return Array.prototype.map.call(new Uint8Array(h), (b) => ('0' + b.toString(16)).slice(-2)).join(''); } catch (e) { return ''; } }
// the PDF to show for a source: the original PDF, the rendition kept at upload, a rendition made now, or example content
async pvBytes(o) {
if (o.example) { const r = await this.cvPdf({ title: o.example.num + ' v' + o.example.ver + ' · ' + o.example.title, foot: 'Example content generated by eQMS for a demonstration record. It is not a controlled document.', blocks: this.cvExample(o.example) }); return { u8: r.u8, how: 'Example content generated for this demonstration record (no file is stored for it).', kind: 'Example content', verified: '' }; }
let blob = o.blob || null; const meta = o.meta || {};
if (!blob) { const r = await this.fsGet(meta); if (r.err) return { err: r.err }; blob = r.blob; }
const u8 = new Uint8Array(await blob.arrayBuffer()); const verified = meta.hash ? 'SHA-256 of the original verified' : '';
if (this.pvIsPdf(u8)) return { u8, how: 'Original PDF, shown as uploaded.', kind: 'Original PDF', verified };
const pf = meta.fid ? meta.fid + '-PDF' : '';
if (pf) {
let pb = null; try { pb = (this.fsMem && this.fsMem[pf]) || this.fsBlob(pf, 'application/pdf'); } catch (e) { pb = null; }
if (pb) { const pu = new Uint8Array(await pb.arrayBuffer()); const part = (this.state.fsBin || []).find((c) => c.f === pf); const hx = await this.pvHash(pu); if (!part || !part.h || part.h === hx) return { u8: pu, how: (part && part.cv) || 'PDF rendition made at upload.', kind: 'PDF rendition', verified: verified + (part && part.h ? '; rendition SHA-256 verified' : '') }; return { err: 'The PDF rendition of ' + (meta.name || 'the file') + ' failed the integrity check. Do not use it; inform QA. The original can still be downloaded.' }; }
}
const cv = await this.cvToPdf(meta.name || o.title || 'file', u8, '');
if (cv.u8) return { u8: cv.u8, how: cv.how + ' Made now for viewing; no rendition was kept with this upload.', kind: 'PDF rendition', verified };
return { err: cv.note || 'This file cannot be shown in the viewer.', canDl: true };
}
async pvTextOf(o) {
const b = await this.pvBytes(o); if (b.err) return { err: b.err };
const L = await this.pvLib(); const doc = await L.getDocument({ data: b.u8.slice(), isEvalSupported: false }).promise;
let head = ''; try { const md = await doc.getMetadata(); if (md && md.info && /eQMS PDF rendition/.test(md.info.Producer || '')) head = String(md.info.Title || '').replace(/\s+/g, ' ').trim(); } catch (e) { head = ''; }
const pages = [];
for (let i = 1; i <= Math.min(doc.numPages, 200); i++) {
const pg = await doc.getPage(i); const tc = await pg.getTextContent(); const by = [];
tc.items.forEach((it) => { if (!it.str || !it.str.trim()) return; const yy = Math.round(it.transform[5]); let row = by.find((r) => Math.abs(r.y - yy) <= 2); if (!row) { row = { y: yy, it: [] }; by.push(row); } row.it.push({ x: it.transform[4], e: it.transform[4] + (it.width || 0), s: it.str }); });
by.sort((a, c) => c.y - a.y);
const rows = by.map((r) => { const it = r.it.sort((a, c) => a.x - c.x); let tab = false; for (let k = 1; k < it.length; k++) { if (it[k].x - it[k - 1].e > 12) tab = true; } return { t: it.map((q) => q.s).join(' ').replace(/\s+/g, ' ').trim(), xs: it[0].x, xe: it[it.length - 1].e, tab, y: r.y }; }).filter((r) => r.t);
const right = Math.max(0, ...rows.map((r) => r.xe));
const out = [];
rows.forEach((r) => { const prev = out[out.length - 1]; if (prev && !prev.tab && !r.tab && prev.y - r.y <= 18 && prev.xe >= right - 45 && r.xs >= prev.xs - 2 && !/[.:;!?]$/.test(prev.t) && !/^(\d+(\.\d+)*\s|[-•]\s)/.test(r.t)) { prev.t += ' ' + r.t; prev.xe = r.xe; prev.y = r.y; } else out.push(Object.assign({}, r)); });
pages.push(out.map((r) => r.t));
}
try { doc.destroy(); } catch (e) { }
const cnt = {}; pages.forEach((p) => p.filter((l, i, a) => a.indexOf(l) === i).forEach((l) => { cnt[l] = (cnt[l] || 0) + 1; }));
const lines = [].concat(...pages.map((p) => p.filter((l) => !/^Page \d+ of \d+$/.test(l) && !/^PDF rendition of /.test(l) && !/^(made by eQMS on upload|Example content generated by eQMS)/.test(l) && !(head && l === head) && !(pages.length > 1 && cnt[l] >= Math.max(2, Math.ceil(pages.length * 0.6))))));
return { lines, how: b.how, kind: b.kind, pages: doc.numPages, verified: b.verified };
}
pvSrc(meta, title, extra) { return Object.assign({ meta, title: title || (meta && meta.name) || 'File' }, extra || {}); }
pvOpen(o) {
const who = this.uaCur(); if (!who) return;
const id = Date.now(); this.pv = { o, id, st: 'load', imgs: [], n: 0, zoom: 100, err: '', how: '', kind: '', verified: '', shown: 0, canDl: !!(o.meta && o.meta.fid) || !!o.blob, when: this.alStamp(), who: who.name };
this.setState({ pvTick: (this.state.pvTick || 0) + 1, pvLog: (this.state.pvLog || []).concat([{ when: this.alStamp(), who: who.name, act: 'Viewed', what: o.title, mod: o.mod || '' }]).slice(-2000) });
this.pvLoad(id).catch((e) => { if (this.pv && this.pv.id === id) { this.pv.st = 'err'; this.pv.err = 'The file could not be shown: ' + (e && e.message ? e.message : e); this.setState({ pvTick: (this.state.pvTick || 0) + 1 }); } });
}
async pvLoad(id, more) {
const P = this.pv; if (!P || P.id !== id) return;
const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 });
if (!P.pdf) {
const b = await this.pvBytes(P.o); if (!this.pv || this.pv.id !== id) return;
if (b.err) { P.st = 'err'; P.err = b.err; tick(); return; }
P.how = b.how; P.kind = b.kind; P.verified = b.verified; tick();
const L = await this.pvLib(); P.pdf = await L.getDocument({ data: b.u8, isEvalSupported: false }).promise; P.n = P.pdf.numPages;
}
const upto = Math.min(P.n, (more ? P.shown + 30 : 30));
for (let i = P.shown + 1; i <= upto; i++) {
if (!this.pv || this.pv.id !== id) return;
const pg = await P.pdf.getPage(i); const vp = pg.getViewport({ scale: 1.6 }); const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
const g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, cv.width, cv.height);
await pg.render({ canvasContext: g, viewport: vp }).promise;
P.imgs.push({ n: i, src: cv.toDataURL('image/jpeg', 0.9), w: vp.width, h: vp.height }); P.shown = i; P.st = 'ok'; tick();
}
if (!P.n) { P.st = 'ok'; tick(); }
}
pvVals() {
const P = this.pv; if (!P) return { pvShow: false, pvPages: [], pvChips: [] };
const o = P.o; const z = P.zoom;
const go = (d) => () => { const n = Math.max(1, Math.min(P.shown || 1, (P.cur || 1) + d)); P.cur = n; try { const el = document.getElementById('pv-pg-' + n); if (el) el.scrollIntoView({ block: 'start' }); } catch (e) { } this.setState({ pvTick: (this.state.pvTick || 0) + 1 }); };
const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 });
return {
pvShow: true, pvTitle: o.title, pvSub: o.sub || '', pvHow: P.how || 'Preparing the document…',
pvChips: [P.kind ? { t: P.kind, style: 'background:#DEE8F6;color:#1F4478' } : null, P.verified ? { t: P.verified, style: 'background:#D9F0E1;color:#14562F' } : null, o.status ? { t: o.status, style: o.wm ? 'background:#FBEBD3;color:#7A3A06' : 'background:#D9F0E1;color:#14562F' } : null].filter(Boolean),
pvLoading: P.st === 'load', pvLoadText: P.n ? 'Rendering page ' + (P.shown + 1) + ' of ' + P.n + '…' : 'Converting and opening the document…',
pvHasErr: P.st === 'err', pvErr: P.err,
pvPages: P.imgs.map((im) => ({ id: 'pv-pg-' + im.n, src: im.src, label: 'Page ' + im.n + ' of ' + P.n, alt: o.title + ', page ' + im.n })),
pvPageText: P.n ? 'Page ' + (P.cur || 1) + ' of ' + P.n : '',
pvImgStyle: 'width:' + z + '%;max-width:' + (z > 100 ? 'none' : '100%') + ';display:block;margin:0 auto;box-shadow:0 2px 10px rgba(16,48,43,0.18);background:#FFFFFF',
pvHasWm: !!o.wm, pvWm: o.wm || '',
pvStamp: 'Viewed on screen by ' + P.who + ' on ' + P.when + ' (system time). Uncontrolled if printed or downloaded.',
pvPrev: go(-1), pvNext: go(1),
pvZoomIn: () => { P.zoom = Math.min(250, P.zoom + 25); tick(); }, pvZoomOut: () => { P.zoom = Math.max(50, P.zoom - 25); tick(); }, pvFit: () => { P.zoom = 100; tick(); }, pvZoomText: z + '%',
pvHasMore: P.shown < P.n && P.st === 'ok', pvMoreText: 'Show the next pages (' + (P.n - P.shown) + ' more)', pvMore: () => { this.pvLoad(P.id, true); },
pvCanDl: !!P.canDl, pvDl: () => { const m = o.meta || {}; (o.blob ? this.fsDl(o.blob, m.name || o.title) : this.fsSave(m, m.name)).then((r) => { P.err2 = r === 'saved' ? (m.name || o.title) + ' downloaded.' : (r === 'cancelled' ? 'Download cancelled.' : String(r)); this.setState({ pvTick: (this.state.pvTick || 0) + 1, pvLog: (this.state.pvLog || []).concat([{ when: this.alStamp(), who: P.who, act: 'Downloaded the original', what: o.title, mod: o.mod || '' }]).slice(-2000) }); }); },
pvNote: P.err2 || '', pvHasNote: !!P.err2,
pvClose: () => { try { if (P.pdf) P.pdf.destroy(); } catch (e) { } this.pv = null; tick(); }
};
}
// ---- version comparison
cvDiff(a, b) {
const N = a.length; const M = b.length; const max = N + M; const V = new Int32Array(2 * max + 2); const trace = [];
let done = false;
for (let d = 0; d <= max && !done; d++) {
trace.push(V.slice());
for (let k = -d; k <= d; k += 2) {
let x = (k === -d || (k !== d && V[max + k - 1] < V[max + k + 1])) ? V[max + k + 1] : V[max + k - 1] + 1; let y = x - k;
while (x < N && y < M && a[x] === b[y]) { x++; y++; }
V[max + k] = x; if (x >= N && y >= M) { done = true; break; }
}
if (d > 6000) break;
}
if (!done) return a.map((_, i) => ['-', i, -1]).concat(b.map((_, j) => ['+', -1, j]));
const ops = []; let x = N; let y = M;
for (let d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
const v = trace[d]; const k = x - y; const pk = (k === -d || (k !== d && v[max + k - 1] < v[max + k + 1])) ? k + 1 : k - 1; const px = v[max + pk]; const py = px - pk;
while (x > px && y > py) { ops.push(['=', x - 1, y - 1]); x--; y--; }
if (d > 0) { if (x === px) ops.push(['+', -1, y - 1]); else ops.push(['-', x - 1, -1]); }
x = px; y = py;
}
return ops.reverse();
}
cvWords(a, b) {
const A = a.split(/(\s+)/).filter((t) => t); const B = b.split(/(\s+)/).filter((t) => t);
if (A.length * B.length > 250000) return { l: [{ t: a, m: 1 }], r: [{ t: b, m: 1 }] };
const L = Array.from({ length: A.length + 1 }, () => new Int32Array(B.length + 1));
for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
const l = []; const r = []; let i = 0; let j = 0; const pushS = (arr, t, m) => { const last = arr[arr.length - 1]; if (last && last.m === m) last.t += t; else arr.push({ t, m }); };
while (i < A.length && j < B.length) { if (A[i] === B[j]) { pushS(l, A[i], 0); pushS(r, B[j], 0); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) { pushS(l, A[i], 1); i++; } else { pushS(r, B[j], 1); j++; } }
while (i < A.length) pushS(l, A[i++], 1); while (j < B.length) pushS(r, B[j++], 1);
return { l, r };
}
cvCompare(A, B) {
const na = A.map((s) => s.replace(/\s+/g, ' ').trim()); const nb = B.map((s) => s.replace(/\s+/g, ' ').trim());
const ops = this.cvDiff(na, nb); const rows = []; let dels = []; let adds = [];
const sim = (x, y) => { const A = new Set(x.toLowerCase().split(/\W+/).filter((w) => w)); const B = new Set(y.toLowerCase().split(/\W+/).filter((w) => w)); if (!A.size || !B.size) return 0; let n = 0; A.forEach((w) => { if (B.has(w)) n++; }); return n / Math.max(A.size, B.size); };
const pair = (i0, j0) => { const w = this.cvWords(na[i0], nb[j0]); rows.push({ c: 'chg', a: i0 + 1, b: j0 + 1, ta: na[i0], tb: nb[j0], l: w.l, r: w.r }); };
const del1 = (i0) => rows.push({ c: 'del', a: i0 + 1, b: 0, ta: na[i0], tb: '', l: [{ t: na[i0], m: 1 }], r: [] }); const add1 = (j0) => rows.push({ c: 'add', a: 0, b: j0 + 1, ta: '', tb: nb[j0], l: [], r: [{ t: nb[j0], m: 1 }] });
const flush = () => { let q = 0; dels.forEach((i0) => { let best = -1; let bs = 0.34; for (let k = q; k < adds.length; k++) { const sc = sim(na[i0], nb[adds[k]]); if (sc > bs) { bs = sc; best = k; } } if (best < 0) { del1(i0); return; } for (let k = q; k < best; k++) add1(adds[k]); pair(i0, adds[best]); q = best + 1; }); for (let k = q; k < adds.length; k++) add1(adds[k]); dels = []; adds = []; };
ops.forEach((o) => { if (o[0] === '=') { flush(); rows.push({ c: 'same', a: o[1] + 1, b: o[2] + 1, ta: na[o[1]], tb: nb[o[2]], l: [{ t: na[o[1]], m: 0 }], r: [{ t: nb[o[2]], m: 0 }] }); } else if (o[0] === '-') dels.push(o[1]); else adds.push(o[2]); });
flush();
const n = (c) => rows.filter((r) => r.c === c).length;
return { rows, add: n('add'), del: n('del'), chg: n('chg'), same: n('same') };
}
// o: { title, mod, vers: [{ key, label, src, meta: [[label, value]...] }], a, b }
cmpOpen(o) {
const who = this.uaCur(); if (!who) return;
if (!o.vers || o.vers.length < 2) return;
this.cmp = { o, a: o.a || o.vers[1].key, b: o.b || o.vers[0].key, st: 'idle', res: null, only: true, who: who.name, err: '' };
this.setState({ pvTick: (this.state.pvTick || 0) + 1 });
this.cmpRun();
}
async cmpRun() {
const C = this.cmp; if (!C) return; const id = Date.now(); C.id = id; C.st = 'load'; C.err = ''; C.res = null;
const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 }); tick();
const A = C.o.vers.find((v) => v.key === C.a); const B = C.o.vers.find((v) => v.key === C.b);
if (!A || !B) { C.st = 'err'; C.err = 'Select two versions.'; tick(); return; }
if (A.key === B.key) { C.st = 'err'; C.err = 'Select two different versions.'; tick(); return; }
try {
const [ta, tb] = await Promise.all([this.pvTextOf(A.src), this.pvTextOf(B.src)]);
if (!this.cmp || this.cmp.id !== id) return;
if (ta.err || tb.err) { C.st = 'err'; C.err = (ta.err ? A.label + ': ' + ta.err : '') + (tb.err ? ' ' + B.label + ': ' + tb.err : ''); tick(); return; }
C.res = this.cvCompare(ta.lines, tb.lines); C.ta = ta; C.tb = tb; C.st = 'ok';
const r = C.res; const msg = C.o.title + ': ' + A.label + ' compared with ' + B.label + ' by ' + C.who + '. ' + r.add + ' lines added, ' + r.del + ' removed, ' + r.chg + ' changed, ' + r.same + ' unchanged.';
this.setState({ pvMsg: msg, pvOk: true, pvTick: (this.state.pvTick || 0) + 1, pvLog: (this.state.pvLog || []).concat([{ when: this.alStamp(), who: C.who, act: 'Compared ' + A.label + ' with ' + B.label, what: C.o.title, mod: C.o.mod || '' }]).slice(-2000) });
} catch (e) { if (this.cmp && this.cmp.id === id) { C.st = 'err'; C.err = 'The comparison could not be made: ' + (e && e.message ? e.message : e); tick(); } }
}
async cmpReport() {
const C = this.cmp; if (!C || !C.res) return;
const A = C.o.vers.find((v) => v.key === C.a); const B = C.o.vers.find((v) => v.key === C.b); const r = C.res; const when = this.alStamp();
const meta = [['', A.label, B.label]].concat((A.meta || []).map((m, i) => [m[0], m[1], ((B.meta || [])[i] || [])[1] || ''])).concat([['Content', C.ta.kind + ', ' + C.ta.pages + ' page(s)', C.tb.kind + ', ' + C.tb.pages + ' page(s)']]);
const ch = r.rows.filter((x) => x.c !== 'same');
const blocks = [{ k: 'h', t: 'Version comparison: ' + C.o.title, lvl: 1 }, { k: 'p', t: 'Compared by ' + C.who + ' on ' + when + ' (system time). ' + r.add + ' lines added, ' + r.del + ' removed, ' + r.chg + ' changed, ' + r.same + ' unchanged.' }, { k: 'tbl', rows: meta, head: true, ws: [0.24, 0.38, 0.38] }, { k: 'h', t: 'Changes', lvl: 2 }];
if (!ch.length) blocks.push({ k: 'p', t: 'The text of the two versions is the same.' });
else blocks.push({ k: 'tbl', head: true, ws: [0.1, 0.1, 0.4, 0.4], rows: [['Change', 'Lines', A.label, B.label]].concat(ch.map((x) => [x.c === 'add' ? 'Added' : (x.c === 'del' ? 'Removed' : 'Changed'), (x.a ? 'A' + x.a : '') + (x.a && x.b ? ' / ' : '') + (x.b ? 'B' + x.b : ''), x.ta, x.tb])), fill: [null].concat(ch.map((x) => x.c)) });
blocks.push({ k: 'p', t: 'The comparison is made on the text of the PDF renditions. Layout, fonts and pictures are not compared. The approved versions in eQMS remain the controlled records.', rgb: '0.36 0.41 0.40', size: 8.5 });
const pdf = await this.cvPdf({ title: 'Comparison ' + C.o.title + ': ' + A.label + ' and ' + B.label, foot: 'Comparison report generated by eQMS for ' + C.who + ' on ' + when + '. Uncontrolled copy.', blocks });
const name = ('Comparison_' + C.o.title + '_' + A.label + '_' + B.label).replace(/[^A-Za-z0-9._-]+/g, '_') + '.pdf';
const res = await this.fsDl(new Blob([pdf.u8], { type: 'application/pdf' }), name);
C.note = res === 'saved' ? name + ' downloaded.' : (res === 'cancelled' ? 'Download cancelled.' : 'The report could not be downloaded.');
this.setState(Object.assign({ pvTick: (this.state.pvTick || 0) + 1 }, res === 'saved' ? { pvMsg: 'Comparison report ' + name + ' downloaded by ' + C.who + ' (' + C.o.title + ': ' + A.label + ' and ' + B.label + ').', pvOk: true } : {}));
}
cmpVals() {
const C = this.cmp; if (!C) return { cmpShow: false, cmpRows: [], cmpAOpts: [], cmpBOpts: [], cmpMeta: [] };
const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 });
const A = C.o.vers.find((v) => v.key === C.a) || {}; const B = C.o.vers.find((v) => v.key === C.b) || {};
const r = C.res; const segS = (m, side) => (m ? (side === 'l' ? 'background:#F9DCD9;color:#8A1C16;text-decoration:line-through' : 'background:#D9F0E1;color:#14562F;font-weight:600') : '');
const rowBg = { add: 'background:#F1FAF4', del: 'background:#FDF2F1', chg: 'background:#FFF8EA', same: '' };
const mark = { add: '+', del: '−', chg: '~', same: '' };
const shown = r ? r.rows.filter((x) => !C.only || x.c !== 'same') : [];
return {
cmpShow: true, cmpTitle: 'Compare versions: ' + C.o.title,
cmpAOpts: C.o.vers.map((v) => ({ value: v.key, label: v.label, selected: v.key === C.a })), cmpBOpts: C.o.vers.map((v) => ({ value: v.key, label: v.label, selected: v.key === C.b })),
cmpSetA: (e) => { C.a = e.target.value; this.cmpRun(); }, cmpSetB: (e) => { C.b = e.target.value; this.cmpRun(); },
cmpSwap: () => { const t = C.a; C.a = C.b; C.b = t; this.cmpRun(); },
cmpLoading: C.st === 'load', cmpHasErr: C.st === 'err', cmpErr: C.err, cmpReady: C.st === 'ok',
cmpMeta: (A.meta || []).map((m, i) => { const bv = ((B.meta || [])[i] || [])[1] || ''; return { label: m[0], a: m[1], b: bv, style: m[1] !== bv ? 'background:#FFF8EA' : '' }; }),
cmpALabel: A.label || '', cmpBLabel: B.label || '',
cmpSum: r ? [{ t: r.add + ' added', style: 'background:#D9F0E1;color:#14562F' }, { t: r.del + ' removed', style: 'background:#F9DCD9;color:#8A1C16' }, { t: r.chg + ' changed', style: 'background:#FBEBD3;color:#7A3A06' }, { t: r.same + ' unchanged', style: 'background:#E6ECE9;color:#3E4B47' }] : [],
cmpHow: C.ta && C.tb ? A.label + ': ' + C.ta.kind + ', ' + C.ta.pages + ' page(s). ' + B.label + ': ' + C.tb.kind + ', ' + C.tb.pages + ' page(s). Compared on the text of the PDF; layout and pictures are not compared.' : '',
cmpNone: !!r && shown.length === 0, cmpNoneText: r && (r.add + r.del + r.chg) === 0 ? 'The text of the two versions is the same.' : 'No lines to show.',
cmpRows: shown.slice(0, 3000).map((x) => ({ la: x.a ? String(x.a) : '', lb: x.b ? String(x.b) : '', mark: mark[x.c], style: rowBg[x.c], l: x.l.map((s) => ({ t: s.t, style: segS(s.m, 'l') })), r: x.r.map((s) => ({ t: s.t, style: segS(s.m, 'r') })) })),
cmpOnlyLabel: C.only ? 'Show the whole text' : 'Show the changes only', cmpToggle: () => { C.only = !C.only; tick(); },
cmpReport: () => { this.cmpReport(); }, cmpNote: C.note || '', cmpHasNote: !!C.note,
cmpViewA: () => { this.pvOpen(A.src); }, cmpViewB: () => { this.pvOpen(B.src); },
cmpClose: () => { this.cmp = null; tick(); }
};
}
// document sources for the DMS: versions of one document number
dcPvSrc(d, statusOf) {
const st = statusOf ? statusOf(d) : (d.obsolete ? 'Obsolete' : (d.stage >= 4 || d.eff ? 'Effective' : 'Draft'));
const wm = st === 'Effective' ? '' : (d.obsolete ? 'OBSOLETE' : 'DRAFT, NOT FOR USE');
const base = { title: d.num + ' v' + d.ver + ' · ' + d.title, sub: (d.file ? d.file.name + ' · ' : '') + st + ' · ' + (d.dept || '') + ' · author ' + (d.author || ''), status: st, wm, mod: 'Documents' };
if (d.file && d.file.fid) return Object.assign(base, { meta: Object.assign({}, d.file) });
const k = d.num + '|' + d.ver; if (this.dcBlobs && this.dcBlobs[k]) return Object.assign(base, { blob: this.dcBlobs[k], meta: { name: d.file ? d.file.name : d.num + '.pdf' } });
if (d.file && d.file.example) return Object.assign(base, { example: { num: d.num, ver: d.ver, title: d.title, dept: d.dept, author: d.author, eff: d.eff, status: st, typeId: d.typeId } });
return null;
}
dcPvVers(docs, num, statusOf) {
return (docs || []).filter((d) => d.num === num).sort((a, b) => parseFloat(b.ver) - parseFloat(a.ver)).map((d) => { const src = this.dcPvSrc(d, statusOf); if (!src) return null; const st = src.status; return { key: d.num + '|' + d.ver, label: 'v' + d.ver + ' (' + st + ')', src, meta: [['Version', d.ver], ['Status', st], ['Effective date', d.eff || 'Not yet effective'], ['Author', d.author || ''], ['File', d.file ? d.file.name : 'No file'], ['SHA-256', d.file && d.file.hash ? d.file.hash.slice(0, 16) + '…' : (d.file && d.file.example ? 'Example record' : '')]] }; }).filter(Boolean);
}
pvLogRows(match) { return (this.state.pvLog || []).filter((l) => match(l)).slice(-12).reverse().map((l) => ({ when: l.when, who: l.who, text: l.act + ': ' + l.what })); }
// holes for the Document file card of the Documents page
dcPvHoles(sel, docs, statusOf) {
const src = this.dcPvSrc(sel, statusOf); const vers = this.dcPvVers(docs, sel.num, statusOf); const key = sel.num + '|' + sel.ver;
const older = vers.filter((v) => parseFloat(v.key.split('|')[1]) < parseFloat(sel.ver));
const a = older.length ? older[0].key : (vers.find((v) => v.key !== key) || {}).key;
const rend = sel.file && sel.file.fid ? (this.state.fsBin || []).some((c) => c.f === sel.file.fid + '-PDF') : false;
const log = this.pvLogRows((l) => String(l.what || '').indexOf(sel.num + ' v') === 0 || String(l.what || '') === sel.num);
return {
dcCanView: !!src, dcView: () => { if (src) this.pvOpen(src); },
dcCanCmp: vers.length >= 2 && vers.some((v) => v.key === key), dcCmp: () => { this.cmpOpen({ title: sel.num, mod: 'Documents', vers, a, b: key }); },
dcRendNote: rend ? 'A PDF rendition was made at upload and is kept with the original.' : (sel.file && sel.file.example ? 'Example record: the viewer shows generated example content.' : ''), dcHasRendNote: rend || !!(sel.file && sel.file.example),
dcPvLog: log, dcHasPvLog: log.length > 0
};
}
// holes for the document viewer of the Library
dcPvVault(sel, docs, statusOf) {
const src = this.dcPvSrc(sel, statusOf); const vers = this.dcPvVers(docs, sel.num, statusOf); const key = sel.num + '|' + sel.ver;
const older = vers.filter((v) => parseFloat(v.key.split('|')[1]) < parseFloat(sel.ver));
const a = older.length ? older[0].key : (vers.find((v) => v.key !== key) || {}).key;
return {
vdPdf: () => { if (src) this.pvOpen(src); else this.setState({ vlMsg: 'Blocked. ' + sel.num + ' v' + sel.ver + ' has no file to show.', vlOk: false }); },
vdCanCmp: vers.length >= 2 && vers.some((v) => v.key === key), vdCmp: () => { this.cmpOpen({ title: sel.num, mod: 'Library', vers, a, b: key }); },
vdAcc: this.pvLogRows((l) => String(l.what || '').indexOf(sel.num + ' v') === 0 || String(l.what || '') === sel.num), vdNoAcc: !this.pvLogRows((l) => String(l.what || '').indexOf(sel.num + ' v') === 0 || String(l.what || '') === sel.num).length
};
}
