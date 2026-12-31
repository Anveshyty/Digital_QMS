// ---- file store: the bytes of every uploaded file are kept in the record store (collection fsBin), in parts, with the SHA-256 checked on every open
fsMax() { return 20 * 1048576; }
fsSig(name, u8) {
const ext = (String(name).split('.').pop() || '').toLowerCase();
const at = (arr, off) => arr.every((b, i) => u8[(off || 0) + i] === b);
const str = (s, off) => at(s.split('').map((c) => c.charCodeAt(0)), off);
const head = (s, n) => { for (let i = 0; i <= Math.min(n, u8.length - s.length); i++) { if (str(s, i)) return true; } return false; };
if (str('MZ') || at([0x7F, 0x45, 0x4C, 0x46]) || at([0xCF, 0xFA, 0xED, 0xFE]) || at([0xCA, 0xFE, 0xBA, 0xBE]) || str('#!')) return 'is a program, not a document. Programs cannot be attached';
const zip = str('PK\x03\x04') || str('PK\x05\x06'); const ole = at([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);
const text = () => { const n = Math.min(u8.length, 8192); for (let i = 0; i < n; i++) { if (u8[i] === 0) return false; } return true; };
const want = { pdf: () => head('%PDF-', 1024), png: () => at([0x89, 0x50, 0x4E, 0x47]), jpg: () => at([0xFF, 0xD8, 0xFF]), jpeg: () => at([0xFF, 0xD8, 0xFF]), gif: () => str('GIF8'), bmp: () => str('BM'), tif: () => str('II*\x00') || str('MM\x00*'), tiff: () => str('II*\x00') || str('MM\x00*'), docx: () => zip, xlsx: () => zip, pptx: () => zip, zip: () => zip, doc: () => ole || str('{\\rtf'), xls: () => ole, msg: () => ole, eml: text, txt: text, csv: text };
const f = want[ext];
if (f && !f()) return 'is not a real ' + ext.toUpperCase() + ' file: its content does not match the file type. Save it again in the right format';
return '';
}
async fsTake(file, o) {
const O = o || {}; const nm = String((file && file.name) || '');
if (!file) return { err: 'Choose the file.' };
if (O.exts && !O.exts.test(nm)) return { err: nm + ' is not an allowed file type. ' + (O.extTxt || '') };
if (!file.size) return { err: nm + ' is empty.' };
const max = O.max || this.fsMax(); if (file.size > max) return { err: nm + ' is ' + this.atSize(file.size) + '. The limit is ' + this.atSize(max) + ' per file.' };
let buf = null; try { buf = await file.arrayBuffer(); } catch (e) { return { err: nm + ' could not be read.' }; }
const u8 = new Uint8Array(buf); const sg = this.fsSig(nm, u8); if (sg) return { err: nm + ' ' + sg + '.' };
let hash = ''; try { const h = await crypto.subtle.digest('SHA-256', buf); hash = Array.prototype.map.call(new Uint8Array(h), (b) => ('0' + b.toString(16)).slice(-2)).join(''); } catch (e) { hash = ''; }
return { name: nm, size: file.size, type: file.type || '', hash, u8, file };
}
fsB64(u8) { let s = ''; const C = 32768; for (let i = 0; i < u8.length; i += C) s += String.fromCharCode.apply(null, u8.subarray(i, i + C)); return btoa(s); }
// keeps the bytes of the files taken with fsTake; returns the state patch to merge into the same setState as the record that refers to them
fsStore(tks) {
const have = this.state.fsBin || []; const add = []; const P = 196608;
this.fsMem = this.fsMem || {};
(tks || []).forEach((tk) => {
if (!tk || tk.fid) return;
const fid = 'FS-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 7).toUpperCase(); tk.fid = fid;
const n = Math.max(1, Math.ceil(tk.u8.length / P));
for (let i = 0; i < n; i++) add.push({ id: fid + '~' + ('00' + i).slice(-3), f: fid, i, n, h: tk.hash, z: tk.size, s: this.fsB64(tk.u8.subarray(i * P, (i + 1) * P)) });
this.fsMem[fid] = tk.file || new Blob([tk.u8], { type: tk.type || 'application/octet-stream' });
});
return add.length ? { fsBin: have.concat(add) } : {};
}
fsMeta(tk) { return { name: tk.name, size: tk.size, type: tk.type, hash: tk.hash, fid: tk.fid }; }
fsBlob(fid, type) {
const parts = (this.state.fsBin || []).filter((c) => c.f === fid).sort((a, b) => a.i - b.i);
if (!parts.length || parts.length !== parts[0].n) return null;
const arrs = parts.map((c) => { const b = atob(c.s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; });
return new Blob(arrs, { type: type || 'application/octet-stream' });
}
async fsGet(meta) {
if (!meta || !meta.fid) return { err: 'No file content is kept for this entry. It is an example record, or the file was added before the correction of 12 Dec 2026; add the file again.' };
let blob = null; try { blob = (this.fsMem && this.fsMem[meta.fid]) || this.fsBlob(meta.fid, meta.type); } catch (e) { return { err: (meta.name || 'The file') + ' failed the integrity check: its stored content is damaged. Do not use it; inform QA.' }; }
if (!blob) return { err: 'The content of ' + (meta.name || 'the file') + ' is not in this database (yet). If it was just added on another computer, wait a moment and try again.' };
if (meta.hash) { try { const h = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()); const hx = Array.prototype.map.call(new Uint8Array(h), (b) => ('0' + b.toString(16)).slice(-2)).join(''); if (hx !== meta.hash) return { err: (meta.name || 'The file') + ' failed the integrity check: its SHA-256 does not match the record. Do not use it; inform QA.' }; } catch (e) { } }
return { blob };
}
async fsDl(blob, name) {
let d = null; try { if (typeof claude !== 'undefined' && claude.use) d = await claude.use('downloads'); } catch (e) { d = null; }
if (d) { try { const u = new Uint8Array(await blob.arrayBuffer()); await d.save({ filename: name, data: u }); return 'saved'; } catch (e) { return e && e.code === 'declined' ? 'cancelled' : 'failed'; } }
try { const a = document.createElement('a'); const u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); return 'saved'; } catch (e) { return 'failed'; }
}
// download a kept file; answers 'saved', 'cancelled', or the reason it failed
async fsSave(meta, name) { const r = await this.fsGet(meta); if (r.err) return r.err; return this.fsDl(r.blob, name || meta.name); }
// open a kept file in a new tab (the tab is opened at once so the browser does not block it)
fsOpen(meta, say) {
let w = null; try { w = window.open('', '_blank'); } catch (e) { w = null; }
this.fsGet(meta).then((r) => {
if (r.err) { try { if (w) w.close(); } catch (e) { } say(r.err, false); return; }
const u = URL.createObjectURL(r.blob);
if (w) { try { w.location.href = u; return; } catch (e) { } }
this.fsDl(r.blob, meta.name).then((x) => say(x === 'saved' ? (meta.name + ' downloaded. Allow pop-ups for this page to open files in a new tab.') : 'Download of ' + meta.name + ' ' + x + '.', x === 'saved'));
});
}
fsRef(meta) { return meta && meta.hash ? ' · SHA-256 ' + meta.hash.slice(0, 16) + '…' : ''; }
// record numbers carry the year: in 2026 the counters run on; from 2027 each prefix starts again at 1 every year
yrId(p, padded) {
const y = new Date().getFullYear(); const w = String(padded).length;
if (y <= 2026) return p + '-2026-' + padded;
const key = p + '-' + y + '-';
if (this.yrIdxState !== this.state) {
this.yrIdxState = this.state; this.yrIdx = {}; this.yrRes = {}; const re = /^([A-Z]{2,6})-(\d{4})-(\d+)$/;
const see = (id) => { const m = re.exec(String(id || '')); if (!m) return; const k = m[1] + '-' + m[2] + '-'; this.yrIdx[k] = Math.max(this.yrIdx[k] || 0, +m[3]); };
const s = this.state;
Object.keys(s).forEach((k) => { const v = s[k]; if (!Array.isArray(v) || k === 'fsBin') return; v.forEach((r) => { if (!r || typeof r !== 'object') return; see(r.id); Object.keys(r).forEach((f) => { const a = r[f]; if (Array.isArray(a) && a.length && a.length < 500) a.forEach((x) => { if (x && typeof x === 'object') see(x.id); }); }); }); });
}
this.yrRes = this.yrRes || {};
const n = Math.max(this.yrIdx[key] || 0, this.yrRes[key] || 0) + 1; this.yrRes[key] = n;
const s0 = String(n); return key + (s0.length >= w ? s0 : ('0000000000' + s0).slice(-w));
}
