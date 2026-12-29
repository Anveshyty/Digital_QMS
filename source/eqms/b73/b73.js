// ---- b73: fixes from the 26 Dec 2026 tester session (D1 to D8)
// D1: the SQL database page and its exports need the Export permission and QA approval or administration rights; viewer and external accounts never open it
sbMay(actor, can) {
if (!actor) return false; const isSa = can(actor, 'superadmin') || (actor.roles || []).indexOf('superadmin') >= 0;
if (/external/i.test(actor.kind || '') || actor.dept === 'External') return isSa;
return can(actor, 'export') && (can(actor, 'approveQa') || can(actor, 'admin') || isSa);
}
// D2: a Word table wider than the page (docx-preview lets cells grow to their text) is fitted to the text width, keeping its column proportions
hfFitTables(host) {
let n = 0;
Array.from(host.querySelectorAll(':scope > section.docx')).forEach((sec) => {
const cs = (sec.ownerDocument.defaultView || window).getComputedStyle(sec); const R = sec.getBoundingClientRect(); const left = R.left + (parseFloat(cs.paddingLeft) || 0); const right = R.right - (parseFloat(cs.paddingRight) || 0);
Array.from(sec.querySelectorAll('table')).forEach((tb) => {
if (tb.parentElement && tb.parentElement.closest('table')) return;
const r = tb.getBoundingClientRect(); if (r.right <= right + 2) return;
const x0 = Math.max(left - 8, Math.min(r.left, right - 40)); const avail = Math.max(40, right - x0);
const cols = Array.from(tb.querySelectorAll(':scope > colgroup > col')); let ws = cols.map((c) => parseFloat(c.style.width) || 0);
const row = tb.querySelector('tr');
if (!ws.length || ws.some((w) => !(w > 0))) { ws = row ? Array.from(row.children).map((c) => Math.max(1, c.getBoundingClientRect().width / Math.max(1, c.colSpan || 1))) : []; }
const tot = ws.reduce((a, b) => a + b, 0);
if (cols.length && tot > 0) cols.forEach((c, i) => { c.style.width = (ws[i] / tot * 100).toFixed(3) + '%'; });
tb.style.tableLayout = 'fixed'; tb.style.width = avail.toFixed(1) + 'px'; tb.style.maxWidth = avail.toFixed(1) + 'px';
if (r.left > x0 + 1) tb.style.marginLeft = (parseFloat(tb.style.marginLeft) || 0) - (r.left - x0) + 'px';
Array.from(tb.querySelectorAll('td, th')).forEach((c) => { c.style.overflowWrap = 'anywhere'; c.style.wordBreak = 'break-word'; c.style.minWidth = '0'; if (cols.length) c.style.width = ''; let pb = 0; try { pb = parseFloat(c.ownerDocument.defaultView.getComputedStyle(c).paddingBottom) || 0; } catch (e) { pb = 0; } if (pb < 3) c.style.paddingBottom = '3px'; });
n++;
});
});
this.hfFitN = n; return n;
}
// D3: text pages as 16-colour images packed 4 bits a pixel (about half the size); richer pages 64 colours; photo-like pages JPEG
hfQuant2(cv) {
const w = cv.width; const h = cv.height; const d = cv.getContext('2d').getImageData(0, 0, w, h).data; const N = w * h;
const hist = new Uint32Array(32768); for (let i = 0, p = 0; i < N; i++, p += 4) hist[((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3)]++;
const bins = []; for (let b = 0; b < 32768; b++) if (hist[b]) bins.push(b);
if (bins.length > 7000) return null;
bins.sort((a, b) => hist[b] - hist[a]);
const rgb = (b) => [((b >> 10) & 31) * 8 + 4, ((b >> 5) & 31) * 8 + 4, (b & 31) * 8 + 4];
const fit = (K0, maxErr) => {
const K = Math.min(K0, bins.length); let cen = bins.slice(0, K).map(rgb);
const near = (r, g, bl) => { let bi = 0; let bd = 1e9; for (let k = 0; k < cen.length; k++) { const c = cen[k]; const dd = (c[0] - r) * (c[0] - r) + (c[1] - g) * (c[1] - g) + (c[2] - bl) * (c[2] - bl); if (dd < bd) { bd = dd; bi = k; } } return bi; };
for (let it = 0; it < 4; it++) { const acc = cen.map(() => [0, 0, 0, 0]); bins.forEach((b) => { const c = rgb(b); const k = near(c[0], c[1], c[2]); const wt = hist[b]; acc[k][0] += c[0] * wt; acc[k][1] += c[1] * wt; acc[k][2] += c[2] * wt; acc[k][3] += wt; }); cen = acc.map((a, k) => (a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : cen[k])); }
cen = cen.map((c) => (c[0] > 246 && c[1] > 246 && c[2] > 246 ? [255, 255, 255] : (c[0] < 12 && c[1] < 12 && c[2] < 12 ? [0, 0, 0] : c.map((v) => Math.round(v)))));
const lut = new Uint8Array(32768); let err = 0; bins.forEach((b) => { const c = rgb(b); const k = near(c[0], c[1], c[2]); lut[b] = k; const q = cen[k]; err += ((q[0] - c[0]) * (q[0] - c[0]) + (q[1] - c[1]) * (q[1] - c[1]) + (q[2] - c[2]) * (q[2] - c[2])) * hist[b]; });
if (err / N > maxErr) return null;
const pal = new Uint8Array(cen.length * 3); cen.forEach((c, k) => { pal[k * 3] = c[0]; pal[k * 3 + 1] = c[1]; pal[k * 3 + 2] = c[2]; });
return { lut, pal, n: cen.length };
};
const q = fit(16, 90) || fit(64, 140); if (!q) return null;
if (q.n <= 16) { const rb = (w + 1) >> 1; const out = new Uint8Array(rb * h);
for (let y = 0, p = 0; y < h; y++) { const o = y * rb; for (let x = 0; x < w; x++, p += 4) { const k = q.lut[((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3)]; if (x & 1) out[o + (x >> 1)] |= k; else out[o + (x >> 1)] = k << 4; } }
return { w, h, idx: out, pal: q.pal, bpc: 4 }; }
const idx = new Uint8Array(N); for (let i = 0, p = 0; i < N; i++, p += 4) idx[i] = q.lut[((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3)];
return { w, h, idx, pal: q.pal, bpc: 8 };
}
// progress for the PDF converter row: page i of n
hfProgSet(i, n) { this.hfProg = { name: this.hfCurName || '', i, n }; if (n > 3 && (i === 1 || i % 3 === 0 || i === n) && this.pcTick) { try { this.pcTick(); } catch (e) { } } }
// D5: the page in placing mode has a marker the keyboard can move; Enter places the comment there
pvCurPage(P) {
const n = (P.imgs || []).length; if (!n) return 1; if (P.cur && P.cur <= n) return P.cur;
try { const b = document.getElementById('pv-body'); const top = b ? b.getBoundingClientRect().top : 0; const hit = P.imgs.find((im) => { const el = document.getElementById('pv-pg-' + im.n); return el && el.getBoundingClientRect().bottom > top + 60; }); if (hit) return hit.n; } catch (e) { }
return P.imgs[0].n;
}
pvKbFocus(scroll) { setTimeout(() => { try { const el = document.getElementById('pv-cm-kb'); if (el) { el.focus({ preventScroll: true }); if (scroll) el.scrollIntoView({ block: 'center' }); } } catch (e) { } }, 60); }
pvKbPin(P, n) {
const K = P && P.cmPlace ? P.cmKb : null; if (!K || K.page !== n) return [];
const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 });
const go = (e) => { try { if (e && e.stopPropagation) e.stopPropagation(); } catch (er) { } const x = K.x; const y = K.y; P.cmPlace = false; P.cmKb = null; P.cmDraft = { page: n, x, y, quote: '' }; P.cmEsc = 0; tick();
this.pvQuote(n, x, y).then((q) => { if (P.cmDraft && P.cmDraft.page === n) { P.cmDraft.quote = q; tick(); } }); setTimeout(() => { try { const el = document.getElementById('pv-cm-text'); if (el) el.focus(); } catch (er) { } }, 60); };
return [{ id: 'pv-cm-kb', n: '+', label: 'Comment position on page ' + n + ', ' + Math.round(K.x * 100) + '% across and ' + Math.round(K.y * 100) + '% down. Arrow keys move it (Shift for larger steps), Page Up and Page Down change the page, Enter places the comment here, Escape cancels.', go,
style: 'position:absolute;left:calc(' + (K.x * 100).toFixed(2) + '% - 14px);top:calc(' + (K.y * 100).toFixed(2) + '% - 14px);width:28px;height:28px;border-radius:50%;border:3px solid #FFFFFF;outline:3px dashed #0E6B5B;outline-offset:1px;box-shadow:0 1px 6px rgba(0,0,0,0.45);font-size:16px;font-weight:700;line-height:1;padding:0;cursor:pointer;color:#FFFFFF;background:#0E6B5B;z-index:3' }];
}
pvKbMove(key, shift) {
const P = this.pv; if (!P || !P.cmPlace || !P.cmKb) return false; const K = P.cmKb; const st = shift ? 0.1 : 0.02; const cl = (v) => Math.max(0.01, Math.min(0.99, v));
const pages = (P.imgs || []).map((im) => im.n); const ix = pages.indexOf(K.page); let pageMove = false;
if (key === 'ArrowLeft') K.x = cl(K.x - st); else if (key === 'ArrowRight') K.x = cl(K.x + st); else if (key === 'ArrowUp') K.y = cl(K.y - st); else if (key === 'ArrowDown') K.y = cl(K.y + st);
else if (key === 'PageDown' && ix >= 0 && ix < pages.length - 1) { K.page = pages[ix + 1]; pageMove = true; } else if (key === 'PageUp' && ix > 0) { K.page = pages[ix - 1]; pageMove = true; }
else if (key !== 'PageDown' && key !== 'PageUp') return false;
if (pageMove) P.cur = K.page;
this.setState({ pvTick: (this.state.pvTick || 0) + 1 }); this.pvKbFocus(true); return true;
}
// D6: Escape cancels placing first, then an empty draft; a typed draft needs a second Escape to close the viewer
pvEsc() {
const P = this.pv; if (!P || P.st === undefined) return false; let open = false; try { open = !!document.getElementById('pv-close'); } catch (e) { open = false; } if (!open) return false;
const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 });
const back = (id) => setTimeout(() => { try { const el = document.getElementById(id); if (el) el.focus(); } catch (e) { } }, 80);
if (P.cmPlace) { P.cmPlace = false; P.cmKb = null; P.cmMsg = 'Placing the comment was cancelled.'; P.cmEsc = 0; tick(); back('pv-cm-place'); return true; }
const live = (id, v) => { try { const el = document.getElementById(id); if (el) return String(el.value || ''); } catch (e) { } return String(v || ''); };
const txt = P.cmDraft ? live('pv-cm-text', this.pvCmTxt) : (P.cmAct ? live('pv-cm-in', this.pvCmIn) : '');
if ((P.cmDraft || P.cmAct) && !txt.trim()) { P.cmDraft = null; P.cmAct = null; P.cmMsg = ''; P.cmEsc = 0; this.pvCmTxt = ''; this.pvCmIn = ''; tick(); back('pv-cm-tog'); return true; }
if (txt.trim()) { if (P.cmEsc && Date.now() - P.cmEsc < 8000) return false; P.cmEsc = Date.now(); if (P.cmDraft) this.pvCmTxt = txt; else this.pvCmIn = txt;
P.cmMsg = 'This comment is not saved yet. Press Escape again to close the viewer and discard it, or choose ' + (P.cmDraft ? 'Add comment' : 'the button under it') + ' to save it.'; tick(); return true; }
return false;
}
// D7: the list page of the PDF with comments keeps non-Latin text (Telugu, Hindi, Chinese): drawn in the browser with a searchable text layer
cmNonLatin(rows) { return rows.some((r) => r.some((v) => /[^\u0000-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC\u2122]/.test(String(v || '')))); }
async cmListPdf(S, rows) {
if (typeof document === 'undefined') return null;
const L = await this.hfLibs(); const H = this.hfHost();
try {
const W = 1123; const HT = 794; const ws = (S.blocks[2] && S.blocks[2].ws) || rows[0].map(() => 1 / rows[0].length);
const font = "'Segoe UI','Nirmala UI','Gautami','Mangal','Noto Sans','Noto Sans Telugu','Noto Sans Devanagari','Microsoft YaHei','Noto Sans CJK SC',Arial,sans-serif";
const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
const pages = []; const mk = () => { const pg = el('div', 'position:relative;width:' + W + 'px;height:' + HT + 'px;box-sizing:border-box;padding:36px 40px 56px;background:#FFFFFF;color:#111111;font-family:' + font + ';font-size:10px;line-height:1.35;overflow:hidden'); H.host.appendChild(pg); pages.push(pg); return pg; };
const table = (pg) => { const t = el('table', 'width:100%;border-collapse:collapse;table-layout:fixed'); const cg = el('colgroup'); ws.forEach((w) => cg.appendChild(el('col', 'width:' + (w * 100).toFixed(2) + '%'))); t.appendChild(cg); const tr = el('tr'); rows[0].forEach((h) => tr.appendChild(el('th', 'border:1px solid #8C9A95;background:#E3ECE8;padding:4px 5px;text-align:left;vertical-align:top;font-weight:700', h))); t.appendChild(tr); pg.appendChild(t); return t; };
let pg = mk(); pg.appendChild(el('div', 'font-size:17px;font-weight:700;margin-bottom:6px', S.title));
const intro = (S.blocks.find((b) => b.k === 'p') || {}).t; if (intro) pg.appendChild(el('div', 'margin-bottom:10px;color:#333333', intro));
let t = table(pg); const over = () => pg.scrollHeight > pg.clientHeight + 1;
rows.slice(1).forEach((r) => { const tr = el('tr'); r.forEach((v) => tr.appendChild(el('td', 'border:1px solid #8C9A95;padding:4px 5px;vertical-align:top;overflow-wrap:anywhere;word-break:break-word', String(v === null || v === undefined ? '' : v)))); t.appendChild(tr);
if (over() && t.rows.length > 2) { t.removeChild(tr); pg = mk(); t = table(pg); t.appendChild(tr); } });
await new Promise((r) => setTimeout(r, 30)); try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { }
pages.forEach((p, i) => p.appendChild(el('div', 'position:absolute;left:40px;right:40px;bottom:20px;font-size:9px;color:#555555;display:flex;justify-content:space-between;gap:16px', undefined)).append(el('span', '', S.foot), el('span', 'white-space:nowrap', 'Page ' + (i + 1) + ' of ' + pages.length)));
const capL = await this.hfCapture(L, pages, 1.5); this.hfProg = null;
return this.hfPdf(capL, { title: S.title, subject: S.foot, producer: 'eQMS review comment list' });
} finally { H.done(); }
}
// D3: pages are laid out in a separate, empty document, so each page picture copies only that document (about 6 times faster than copying the whole app)
hfHost() {
let ifr = null; let doc = null;
try { ifr = document.createElement('iframe'); ifr.setAttribute('aria-hidden', 'true'); ifr.tabIndex = -1; ifr.title = 'PDF rendition workspace';
ifr.style.cssText = 'position:fixed;left:-12000px;top:0;width:4200px;height:3000px;border:0;pointer-events:none;z-index:-1';
document.body.appendChild(ifr); doc = ifr.contentDocument; doc.open(); doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>PDF rendition</title></head><body style="margin:0;background:#ffffff"></body></html>'); doc.close(); } catch (e) { doc = null; }
if (!doc || !doc.body || this.hfNoFrame) { try { if (ifr) ifr.remove(); } catch (e) { } return this.hfHostPage(); }
const host = doc.createElement('div'); host.style.cssText = 'position:absolute;left:0;top:0;width:4000px;background:#ffffff;color:#000000'; doc.body.appendChild(host);
return { wrap: ifr, host, done: () => { try { ifr.remove(); } catch (e) { } } };
}
