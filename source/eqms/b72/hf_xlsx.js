// Excel: each sheet as printed (cell formats, fills, borders, merged cells, column widths, number formats; landscape and fit to width from the page setup)
hfXml(s) { return new DOMParser().parseFromString(s, 'application/xml'); }
hfEls(n, tag) { return n ? Array.from(n.getElementsByTagNameNS('*', tag)) : []; }
hfEl(n, tag) { return n ? n.getElementsByTagNameNS('*', tag)[0] || null : null; }
hfKids(n, tag) { return n ? Array.from(n.children || []).filter((c) => !tag || c.localName === tag) : []; }
hfTint(hex, t) { const c = [0, 2, 4].map((i) => parseInt(hex.substr(i, 2), 16)); const o = c.map((v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t)); return o.map((v) => ('0' + Math.max(0, Math.min(255, v)).toString(16)).slice(-2)).join(''); }
hfIdxPal() { return ['000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF', '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF', '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080', '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF', '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF', '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99', '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696', '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333']; }
hfXColor(el, theme) {
if (!el) return null; const rgb = el.getAttribute('rgb'); const th = el.getAttribute('theme'); const ix = el.getAttribute('indexed'); const tint = parseFloat(el.getAttribute('tint') || '0');
let hex = null; if (rgb) hex = rgb.slice(-6); else if (th !== null && theme[+th]) hex = theme[+th]; else if (ix !== null) { const i = +ix; if (i === 64 || i === 65) return null; hex = this.hfIdxPal()[i] || null; }
if (!hex) return null; return '#' + (tint ? this.hfTint(hex, tint) : hex);
}
hfNumFmt(v, code, id) {
const BUILT = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 14: 'dd-mm-yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'dd-mm-yyyy h:mm', 37: '#,##0 ;(#,##0)', 38: '#,##0 ;[Red](#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;[Red](#,##0.00)', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mmss.0', 48: '##0.0E+0', 49: '@' };
let f = code || BUILT[id] || 'General'; const n = Number(v); if (isNaN(n)) return String(v);
let secs = f.split(';'); let sec = secs[0]; if (n < 0 && secs[1]) sec = secs[1]; else if (n === 0 && secs[2]) sec = secs[2];
sec = sec.replace(/\[(Red|Black|Blue|Green|White|Yellow|Magenta|Cyan|Color\s*\d+)\]/gi, '').replace(/\[\$([^\]-]*)(-[^\]]*)?\]/g, '$1').replace(/_.|\*./g, '').replace(/"([^"]*)"/g, '$1').replace(/\\(.)/g, '$1');
if (/^general$/i.test(sec.trim()) || sec.trim() === '') { if (Number.isInteger(n)) return String(n); const s = String(parseFloat(n.toPrecision(11))); return s; }
if (sec.trim() === '@') return String(v);
if (/[dmyhs]/i.test(sec.replace(/"[^"]*"/g, '')) && !/[0#]/.test(sec)) {
const ms = Math.round((n - 25569) * 86400000); const d = new Date(ms); const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const p2 = (x) => ('0' + x).slice(-2); const Y = d.getUTCFullYear(); const M = d.getUTCMonth(); const D = d.getUTCDate(); let hh = d.getUTCHours(); const mi = d.getUTCMinutes(); const ss = d.getUTCSeconds(); const ampm = /AM\/PM/i.test(sec);
let out = sec.replace(/AM\/PM/gi, '\u0001'); const tok = out.match(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|[^ymdhs]+/gi) || []; let res = ''; let lastH = false;
tok.forEach((t) => { const l = t.toLowerCase();
if (l === 'yyyy') res += Y; else if (l === 'yy') res += String(Y).slice(-2);
else if (l === 'mmmm') res += MONL[M]; else if (l === 'mmm') res += MON[M];
else if (l === 'mm' || l === 'm') { if (lastH) res += l === 'mm' ? p2(mi) : mi; else res += l === 'mm' ? p2(M + 1) : (M + 1); }
else if (l === 'dddd') res += ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()]; else if (l === 'ddd') res += ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
else if (l === 'dd') res += p2(D); else if (l === 'd') res += D;
else if (l === 'hh' || l === 'h') { const H12 = ampm ? ((hh % 12) || 12) : hh; res += l === 'hh' ? p2(H12) : H12; lastH = true; return; }
else if (l === 'ss') res += p2(ss); else if (l === 's') res += ss;
else res += t.replace('\u0001', hh < 12 ? 'AM' : 'PM');
if (!/^[^a-z]*$/i.test(t)) lastH = false; });
return res;
}
const pct = /%/.test(sec); let x = Math.abs(n) * (pct ? 100 : 1); if (n < 0 && secs[1]) x = Math.abs(n) * (pct ? 100 : 1);
const sci = /E\+/i.test(sec); const m = /([#0,]*)(\.([0#]+))?/.exec(sec.replace(/[^#0,.%E+]/g, '') || '0');
const dec = m && m[3] ? m[3].length : 0; const thou = /#,##|0,0/.test(sec);
let s = sci ? x.toExponential(dec).toUpperCase().replace(/E\+?(-?)(\d)$/, 'E+$10$2') : x.toFixed(dec);
if (thou && !sci) { const [a, b] = s.split('.'); s = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b : ''); }
const pre = sec.split(/[#0]/)[0].replace(/[%,.]/g, ''); const post = sec.slice(Math.max(sec.lastIndexOf('0'), sec.lastIndexOf('#')) + 1).replace(/[,.]/g, '').replace('%', '');
const neg = n < 0 && !secs[1] ? '-' : '';
return neg + pre + s + (pct ? '%' : '') + post.replace(/E\+0+/i, '');
}
async hfXlsxPages(L, u8, H) {
const z = await L.JSZip.loadAsync(u8); const rd = async (p) => { const f = z.file(p); return f ? this.hfXml(await f.async('string')) : null; };
const wb = await rd('xl/workbook.xml'); if (!wb) throw new Error('xl/workbook.xml is missing');
const rels = await rd('xl/_rels/workbook.xml.rels'); const rmap = {}; this.hfEls(rels, 'Relationship').forEach((r) => { rmap[r.getAttribute('Id')] = r.getAttribute('Target'); });
const sst = await rd('xl/sharedStrings.xml'); const strs = this.hfEls(sst, 'si').map((si) => { const rs = this.hfKids(si, 'r'); return (rs.length ? rs.map((r) => (this.hfEl(r, 't') || {}).textContent || '') : [(this.hfKids(si, 't')[0] || {}).textContent || '']).join(''); });
const thx = await rd('xl/theme/theme1.xml'); let theme = [];
if (thx) { const cs = this.hfEl(thx, 'clrScheme'); const ord = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink']; theme = ord.map((k) => { const e = cs ? this.hfKids(cs, k)[0] : null; const c = e ? e.children[0] : null; return c ? (c.getAttribute('val') && c.localName === 'srgbClr' ? c.getAttribute('val') : (c.getAttribute('lastClr') || (k === 'lt1' ? 'FFFFFF' : '000000'))) : null; }); }
const sty = await rd('xl/styles.xml'); const fmts = {}; this.hfEls(sty, 'numFmt').forEach((f) => { fmts[f.getAttribute('numFmtId')] = f.getAttribute('formatCode'); });
const fonts = this.hfKids(this.hfEl(sty, 'fonts'), 'font').map((f) => { const g = (t) => this.hfKids(f, t)[0]; return { b: !!g('b') && g('b').getAttribute('val') !== '0', i: !!g('i') && g('i').getAttribute('val') !== '0', u: !!g('u'), s: g('strike') ? true : false, sz: g('sz') ? parseFloat(g('sz').getAttribute('val')) : 11, c: this.hfXColor(g('color'), theme), n: g('name') ? g('name').getAttribute('val') : 'Calibri' }; });
const fills = this.hfKids(this.hfEl(sty, 'fills'), 'fill').map((f) => { const p = this.hfKids(f, 'patternFill')[0]; if (p && p.getAttribute('patternType') && p.getAttribute('patternType') !== 'none') return this.hfXColor(this.hfKids(p, 'fgColor')[0], theme) || this.hfXColor(this.hfKids(p, 'bgColor')[0], theme); const gr = this.hfKids(f, 'gradientFill')[0]; if (gr) { const st = this.hfEls(gr, 'stop')[0]; return st ? this.hfXColor(this.hfKids(st, 'color')[0], theme) : null; } return null; });
const BW = { thin: 1, hair: 1, dotted: 1, dashed: 1, medium: 2, mediumDashed: 2, mediumDashDot: 2, dashDot: 1, dashDotDot: 1, slantDashDot: 2, thick: 3, double: 3 };
const borders = this.hfKids(this.hfEl(sty, 'borders'), 'border').map((b) => { const o = {}; ['left', 'right', 'top', 'bottom'].forEach((k) => { const e = this.hfKids(b, k)[0]; const st = e && e.getAttribute('style'); if (st) o[k] = (BW[st] || 1) + 'px ' + (st === 'double' ? 'double' : /dot/i.test(st) ? 'dotted' : /dash/i.test(st) ? 'dashed' : 'solid') + ' ' + (this.hfXColor(this.hfKids(e, 'color')[0], theme) || '#000000'); }); return o; });
const xfs = this.hfKids(this.hfEl(sty, 'cellXfs'), 'xf').map((x) => { const al = this.hfKids(x, 'alignment')[0]; return { nf: x.getAttribute('numFmtId') || '0', f: +(x.getAttribute('fontId') || 0), fi: +(x.getAttribute('fillId') || 0), b: +(x.getAttribute('borderId') || 0), ha: al ? al.getAttribute('horizontal') : null, va: al ? al.getAttribute('vertical') : null, wr: al ? al.getAttribute('wrapText') === '1' : false, ind: al ? +(al.getAttribute('indent') || 0) : 0, rot: al ? +(al.getAttribute('textRotation') || 0) : 0 }; });
const col = (ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref || ''); if (!m) return null; let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; return { c: c - 1, r: +m[2] - 1 }; };
const pages = [];
const sheets = this.hfEls(wb, 'sheet').filter((s) => !/hidden/i.test(s.getAttribute('state') || ''));
for (const sh of sheets) {
const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let tgt = rmap[rid] || ''; if (!tgt) continue; tgt = tgt.replace(/^\/?xl\//, ''); tgt = tgt.charAt(0) === '/' ? tgt.slice(1) : 'xl/' + tgt;
const x = await rd(tgt); if (!x) continue;
const cells = {}; let maxR = -1; let maxC = -1; const rowsH = {};
this.hfEls(x, 'row').forEach((row) => { const r = +(row.getAttribute('r') || 0) - 1; if (row.getAttribute('ht') && row.getAttribute('customHeight') === '1') rowsH[r] = parseFloat(row.getAttribute('ht')); if (row.getAttribute('hidden') === '1') rowsH[r] = 0;
this.hfKids(row, 'c').forEach((c) => { const p = col(c.getAttribute('r')); if (!p) return; const t = c.getAttribute('t'); const s = +(c.getAttribute('s') || 0); const v = this.hfKids(c, 'v')[0]; let val = v ? v.textContent : '';
if (t === 's') val = strs[+val] || ''; else if (t === 'inlineStr') val = this.hfEls(c, 't').map((e) => e.textContent).join(''); else if (t === 'b') val = val === '1' ? 'TRUE' : 'FALSE'; else if (t === 'e' || t === 'str') { } else if (val !== '') val = this.hfNumFmt(val, fmts[xfs[s] ? xfs[s].nf : 0], +(xfs[s] ? xfs[s].nf : 0));
const xf = xfs[s] || {}; const styled = (fills[xf.fi] || Object.keys(borders[xf.b] || {}).length);
if (val !== '' || styled) { cells[p.r + ',' + p.c] = { v: val, s, num: !t || t === 'n' }; if (val !== '' || styled) { maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c); } } }); });
if (maxR < 0) continue;
const pa = this.hfEls(wb, 'definedName').find((d) => d.getAttribute('name') === '_xlnm.Print_Area' && d.getAttribute('localSheetId') === String(sheets.indexOf(sh)));
let r0 = 0; let c0 = 0; if (pa) { const m = /\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)/.exec(pa.textContent || ''); if (m) { const a = col(m[1] + m[2]); const b = col(m[3] + m[4]); r0 = a.r; c0 = a.c; maxR = Math.min(maxR, b.r); maxC = b.c; } }
const fmt = this.hfEl(x, 'sheetFormatPr'); const defW = fmt && fmt.getAttribute('defaultColWidth') ? parseFloat(fmt.getAttribute('defaultColWidth')) : 8.43; const defH = fmt && fmt.getAttribute('defaultRowHeight') ? parseFloat(fmt.getAttribute('defaultRowHeight')) : 15;
const cw = []; for (let c = 0; c <= maxC; c++) cw[c] = defW; this.hfEls(x, 'col').forEach((e) => { for (let c = +e.getAttribute('min') - 1; c <= Math.min(maxC, +e.getAttribute('max') - 1); c++) cw[c] = e.getAttribute('hidden') === '1' ? 0 : parseFloat(e.getAttribute('width') || defW); });
const merged = {}; const covered = {}; this.hfEls(x, 'mergeCell').forEach((m) => { const [a, b] = (m.getAttribute('ref') || '').split(':').map(col); if (!a || !b) return; merged[a.r + ',' + a.c] = { rs: b.r - a.r + 1, cs: b.c - a.c + 1 }; for (let r = a.r; r <= b.r; r++) for (let c = a.c; c <= b.c; c++) if (r !== a.r || c !== a.c) covered[r + ',' + c] = 1; });
const ps = this.hfEl(x, 'pageSetup'); const land = ps && ps.getAttribute('orientation') === 'landscape'; const fitW = !!this.hfEl(x, 'pageSetUpPr') && this.hfEl(x, 'pageSetUpPr').getAttribute('fitToPage') === '1'; const sc0 = ps && ps.getAttribute('scale') ? +ps.getAttribute('scale') / 100 : 1;
const paper = ps && ps.getAttribute('paperSize') === '1' ? [612, 792] : [595.28, 841.89]; const [PWp, PHp] = land ? [paper[1], paper[0]] : paper;
const pm = this.hfEl(x, 'pageMargins'); const mg = (k, d) => (pm && pm.getAttribute(k) ? parseFloat(pm.getAttribute(k)) : d) * 72;
const ml = mg('left', 0.7); const mr = mg('right', 0.7); const mt = mg('top', 0.75); const mb = mg('bottom', 0.75);
const grid = !!this.hfEl(x, 'printOptions') && this.hfEl(x, 'printOptions').getAttribute('gridLines') === '1';
const pxW = cw.slice(c0, maxC + 1).map((w) => (w ? Math.round(w * 7 + 5) : 0)); const totW = pxW.reduce((a, b) => a + b, 0) * 0.75;
const avail = PWp - ml - mr; let sc = sc0; if (fitW || totW * sc > avail) sc = Math.min(sc, avail / totW); sc = Math.max(0.3, Math.min(1, sc));
// one table with every row, measured, then split into pages
const tbl = document.createElement('table'); tbl.style.cssText = 'border-collapse:collapse;table-layout:fixed;font-family:Calibri,Carlito,Arial,sans-serif;font-size:11pt;width:' + pxW.reduce((a, b) => a + b, 0) + 'px';
const cg = document.createElement('colgroup'); pxW.forEach((w) => { const c = document.createElement('col'); c.style.width = w + 'px'; cg.appendChild(c); }); tbl.appendChild(cg);
const tb = document.createElement('tbody'); tbl.appendChild(tb); const trs = [];
for (let r = r0; r <= maxR; r++) {
const tr = document.createElement('tr'); const hpt = rowsH[r] !== undefined ? rowsH[r] : defH; tr.style.height = hpt + 'pt'; if (hpt === 0) tr.style.display = 'none';
for (let c = c0; c <= maxC; c++) {
const k = r + ',' + c; if (covered[k]) continue; const td = document.createElement('td'); const ce = cells[k]; const mg2 = merged[k]; if (mg2) { if (mg2.rs > 1) td.rowSpan = mg2.rs; if (mg2.cs > 1) td.colSpan = mg2.cs; }
let css = 'padding:0 3px;overflow:hidden;vertical-align:bottom;white-space:nowrap;' + (grid ? 'border:1px solid #D0D7D3;' : '');
if (ce) { const xf = xfs[ce.s] || {}; const f = fonts[xf.f] || {}; const fill = fills[xf.fi]; const bd = borders[xf.b] || {};
css += 'font-size:' + (f.sz || 11) + 'pt;font-family:"' + (f.n || 'Calibri') + '",Calibri,Carlito,Arial,sans-serif;' + (f.b ? 'font-weight:700;' : '') + (f.i ? 'font-style:italic;' : '') + (f.u || f.s ? 'text-decoration:' + (f.u ? 'underline ' : '') + (f.s ? 'line-through' : '') + ';' : '') + (f.c ? 'color:' + f.c + ';' : '');
if (fill) css += 'background:' + fill + ';'; Object.keys(bd).forEach((s) => { css += 'border-' + s + ':' + bd[s] + ';'; });
const ha = xf.ha || (ce.num && ce.v !== '' && !isNaN(Number(String(ce.v).replace(/[,%₹$€£\s]/g, ''))) ? 'right' : 'left'); css += 'text-align:' + (ha === 'centerContinuous' ? 'center' : ha === 'fill' || ha === 'distributed' || ha === 'justify' ? 'left' : ha) + ';';
css += 'vertical-align:' + ({ top: 'top', center: 'middle', bottom: 'bottom' }[xf.va] || 'bottom') + ';'; if (xf.wr) css += 'white-space:pre-wrap;overflow-wrap:anywhere;'; if (xf.ind) css += 'padding-left:' + (3 + xf.ind * 9) + 'px;';
td.textContent = ce.v; }
td.style.cssText = css; tr.appendChild(td);
}
tb.appendChild(tr); trs.push(tr);
}
const hfx = this.hfEl(x, 'headerFooter'); const hTxt = hfx ? ((this.hfKids(hfx, 'oddHeader')[0] || {}).textContent || '') : ''; const fTxt = hfx ? ((this.hfKids(hfx, 'oddFooter')[0] || {}).textContent || '') : '';
const shName = sh.getAttribute('name') || ''; const fileName = this.hfCurName || '';
const hfParts = (s, p, n) => { const out = { L: '', C: '', R: '' }; let cur = 'C'; const now = new Date(); const t = String(s || '').replace(/&"[^"]*"/g, '').replace(/&\d+/g, '').replace(/&[BIUSEXYKO]/g, '');
for (let i = 0; i < t.length; i++) { const ch = t[i]; if (ch === '&' && i + 1 < t.length) { const k = t[i + 1]; i++; if (k === 'L' || k === 'C' || k === 'R') cur = k; else if (k === 'A') out[cur] += shName; else if (k === 'P') out[cur] += p; else if (k === 'N') out[cur] += n; else if (k === 'D') out[cur] += now.toLocaleDateString('en-GB'); else if (k === 'T') out[cur] += now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); else if (k === 'F') out[cur] += fileName; else if (k === 'Z' || k === 'G') { } else if (k === '&') out[cur] += '&'; continue; } out[cur] += ch; } return out; };
const hm = mg('header', 0.3); const fm = mg('footer', 0.3);
const band = (pg, s, p, n, top) => { if (!s) return; const o = hfParts(s, p, n); ['L', 'C', 'R'].forEach((k) => { if (!o[k].trim()) return; const d = document.createElement('div'); d.textContent = o[k]; d.style.cssText = 'position:absolute;' + (top ? 'top:' + (hm / 0.75) + 'px;' : 'bottom:' + (fm / 0.75) + 'px;') + 'left:' + (ml / 0.75) + 'px;right:' + (mr / 0.75) + 'px;font-family:Calibri,Carlito,Arial,sans-serif;font-size:10pt;white-space:pre;text-align:' + ({ L: 'left', C: 'center', R: 'right' }[k]); pg.appendChild(d); }); };
const pageOf = () => { const pg = document.createElement('div'); pg.style.cssText = 'position:relative;box-sizing:border-box;background:#ffffff;overflow:hidden;width:' + (PWp / 0.75) + 'px;height:' + (PHp / 0.75) + 'px'; const inner = document.createElement('div'); inner.style.cssText = 'position:absolute;left:' + (ml / 0.75) + 'px;top:' + (mt / 0.75) + 'px;transform-origin:0 0;transform:scale(' + sc + ')'; pg.appendChild(inner); H.host.appendChild(pg); return { pg, inner }; };
const meas = pageOf(); meas.inner.appendChild(tbl);
const limit = (PHp - mt - mb) / 0.75 / sc; const top = tbl.getBoundingClientRect().top; const hts = trs.map((tr) => ({ tr, t: (tr.getBoundingClientRect().top - top) / sc, b: (tr.getBoundingClientRect().bottom - top) / sc }));
let start = 0; const groups = []; while (start < hts.length) { let end = start; const base = hts[start].t; while (end < hts.length && hts[end].b - base <= limit + 0.5) end++; if (end === start) end = start + 1; groups.push([start, end]); start = end; }
H.host.removeChild(meas.pg);
groups.forEach(([a, b], gi) => { const P = pageOf(); band(P.pg, hTxt, gi + 1, groups.length, true); band(P.pg, fTxt, gi + 1, groups.length, false); const t2 = tbl.cloneNode(false); t2.appendChild(cg.cloneNode(true)); const b2 = document.createElement('tbody'); t2.appendChild(b2); trs.slice(a, b).forEach((tr) => b2.appendChild(tr)); P.inner.appendChild(t2); pages.push(P.pg); });
}
if (!pages.length) throw new Error('the workbook has no cells with content');
return pages;
}
