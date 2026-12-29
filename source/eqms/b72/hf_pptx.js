// PowerPoint: each slide with its shapes, text, pictures, tables and background, positioned as in the file (placeholders take their place from the layout or master)
async hfPptxPages(L, u8, H) {
const z = await L.JSZip.loadAsync(u8); const cache = {};
const rd = async (p) => { if (cache[p] !== undefined) return cache[p]; const f = z.file(p); cache[p] = f ? this.hfXml(await f.async('string')) : null; return cache[p]; };
const relsOf = async (p) => { const i = p.lastIndexOf('/'); const r = await rd(p.slice(0, i) + '/_rels/' + p.slice(i + 1) + '.rels'); const m = {}; this.hfEls(r, 'Relationship').forEach((e) => { m[e.getAttribute('Id')] = { t: e.getAttribute('Target'), type: e.getAttribute('Type') || '' }; }); return m; };
const abs = (from, t) => { if (t.charAt(0) === '/') return t.slice(1); const parts = from.split('/'); parts.pop(); t.split('/').forEach((s) => { if (s === '..') parts.pop(); else if (s !== '.') parts.push(s); }); return parts.join('/'); };
const pres = await rd('ppt/presentation.xml'); if (!pres) throw new Error('ppt/presentation.xml is missing');
const sz = this.hfEl(pres, 'sldSz'); const CX = +(sz ? sz.getAttribute('cx') : 12192000); const CY = +(sz ? sz.getAttribute('cy') : 6858000); const E = 9525;
const prel = await relsOf('ppt/presentation.xml');
const sids = this.hfEls(pres, 'sldId').map((s) => s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rid = (e, a) => e.getAttribute('r:' + a) || e.getAttributeNS(R, a);
const media = {}; const dataUri = async (p) => { if (media[p]) return media[p]; const f = z.file(p); if (!f) return null; const ext = (p.split('.').pop() || '').toLowerCase(); const mt = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' }[ext]; if (!mt) return null; media[p] = 'data:' + mt + ';base64,' + (await f.async('base64')); return media[p]; };
const pages = [];
for (const id of sids) {
const sp = prel[id] ? abs('ppt/presentation.xml', prel[id].t) : null; if (!sp) continue; const sx = await rd(sp); if (!sx) continue;
const srel = await relsOf(sp); const lk = Object.values(srel).find((r) => /slideLayout/.test(r.type)); const lp = lk ? abs(sp, lk.t) : null; const lx = lp ? await rd(lp) : null; const lrel = lp ? await relsOf(lp) : {};
const mk = Object.values(lrel).find((r) => /slideMaster/.test(r.type)); const mp = mk && lp ? abs(lp, mk.t) : null; const mx = mp ? await rd(mp) : null; const mrel = mp ? await relsOf(mp) : {};
const tk = Object.values(mrel).find((r) => /theme/.test(r.type)); const tx = tk && mp ? await rd(abs(mp, tk.t)) : null;
const scheme = {}; const cs = this.hfEl(tx, 'clrScheme'); this.hfKids(cs).forEach((e) => { const c = e.children[0]; if (c) scheme[e.localName] = c.localName === 'srgbClr' ? c.getAttribute('val') : (c.getAttribute('lastClr') || '000000'); });
const cmap = this.hfEl(mx, 'clrMap'); const mapc = (n) => { const m = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }; let k = n; if (cmap && cmap.getAttribute(n)) k = cmap.getAttribute(n); else if (m[n]) k = m[n]; return scheme[k] || scheme[n] || null; };
const fontsT = this.hfEl(tx, 'fontScheme'); const majF = fontsT ? (this.hfEl(this.hfEl(fontsT, 'majorFont'), 'latin') || { getAttribute: () => null }).getAttribute('typeface') : null; const minF = fontsT ? (this.hfEl(this.hfEl(fontsT, 'minorFont'), 'latin') || { getAttribute: () => null }).getAttribute('typeface') : null;
const colorOf = (el) => { if (!el) return null; const c = el.localName === 'solidFill' ? el.children[0] : el; if (!c) return null; let hex = null;
if (c.localName === 'srgbClr') hex = c.getAttribute('val'); else if (c.localName === 'schemeClr') hex = mapc(c.getAttribute('val')); else if (c.localName === 'sysClr') hex = c.getAttribute('lastClr') || (c.getAttribute('val') === 'window' ? 'FFFFFF' : '000000'); else if (c.localName === 'prstClr') hex = { black: '000000', white: 'FFFFFF', red: 'FF0000', blue: '0000FF', green: '008000', yellow: 'FFFF00', gray: '808080' }[c.getAttribute('val')] || '000000';
if (!hex) return null; let rgb = [0, 2, 4].map((i) => parseInt(hex.substr(i, 2), 16)); let alpha = 1;
this.hfKids(c).forEach((m) => { const v = +(m.getAttribute('val') || 0) / 100000; if (m.localName === 'lumMod') rgb = rgb.map((x) => x * v); else if (m.localName === 'lumOff') rgb = rgb.map((x) => x + 255 * v); else if (m.localName === 'tint') rgb = rgb.map((x) => x + (255 - x) * (1 - v)); else if (m.localName === 'shade') rgb = rgb.map((x) => x * v); else if (m.localName === 'alpha') alpha = v; });
rgb = rgb.map((x) => Math.max(0, Math.min(255, Math.round(x)))); return alpha < 1 ? 'rgba(' + rgb.join(',') + ',' + alpha.toFixed(2) + ')' : '#' + rgb.map((x) => ('0' + x.toString(16)).slice(-2)).join(''); };
const fillOf = (spPr) => { if (!spPr) return undefined; for (const c of Array.from(spPr.children)) { if (c.localName === 'noFill') return null; if (c.localName === 'solidFill') return colorOf(c); if (c.localName === 'gradFill') { const g = this.hfEls(c, 'gs'); return g.length ? colorOf(g[0].children[0]) : null; } } return undefined; };
// text styles from the master
const lvlSz = (styleEl, lvl) => { const l = styleEl ? this.hfEl(styleEl, 'lvl' + lvl + 'pPr') : null; const d = l ? this.hfEl(l, 'defRPr') : null; return d && d.getAttribute('sz') ? +d.getAttribute('sz') / 100 : null; };
const tSt = this.hfEl(mx, 'titleStyle'); const bSt = this.hfEl(mx, 'bodyStyle'); const oSt = this.hfEl(mx, 'otherStyle');
const phOf = (sp) => { const ph = this.hfEl(this.hfEl(sp, 'nvPr'), 'ph'); return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') } : null; };
const findPh = (tree, ph) => { if (!tree || !ph) return null; const all = this.hfEls(tree, 'sp'); return all.find((s) => { const p = phOf(s); return p && p.idx && ph.idx && p.idx === ph.idx; }) || all.find((s) => { const p = phOf(s); return p && (p.type === ph.type || (ph.type === 'ctrTitle' && p.type === 'title') || (ph.type === 'subTitle' && p.type === 'body')); }) || null; };
const xfrmOf = (sp) => { const pr = this.hfKids(sp, 'spPr')[0] || this.hfKids(sp, 'grpSpPr')[0]; const fx = (pr ? this.hfKids(pr, 'xfrm')[0] : null) || this.hfKids(sp, 'xfrm')[0]; if (!fx) return null; const o = this.hfKids(fx, 'off')[0]; const e = this.hfKids(fx, 'ext')[0]; if (!o || !e) return null; return { x: +o.getAttribute('x'), y: +o.getAttribute('y'), w: +e.getAttribute('cx'), h: +e.getAttribute('cy'), rot: +(fx.getAttribute('rot') || 0) / 60000 }; };
const page = document.createElement('div'); page.style.cssText = 'position:relative;overflow:hidden;background:#ffffff;width:' + Math.round(CX / E) + 'px;height:' + Math.round(CY / E) + 'px;font-family:"' + (minF || 'Calibri') + '",Calibri,Carlito,Arial,sans-serif';
// background: slide, then layout, then master
const bgOf = async (doc, path) => { const bg = this.hfEl(this.hfEl(doc, 'cSld'), 'bg'); if (!bg) return false; const pr = this.hfEl(bg, 'bgPr'); if (pr) { const bl = this.hfEl(pr, 'blip'); if (bl) { const rr = await relsOf(path); const t = rr[rid(bl, 'embed')]; const u = t ? await dataUri(abs(path, t.t)) : null; if (u) { page.style.backgroundImage = 'url(' + u + ')'; page.style.backgroundSize = '100% 100%'; return true; } } const f = fillOf(pr); if (f) { page.style.background = f; return true; } } const ref = this.hfEl(bg, 'bgRef'); if (ref) { const c = colorOf(ref.children[0]); if (c) { page.style.background = c; return true; } } return false; };
if (!(await bgOf(sx, sp))) if (!(lx && await bgOf(lx, lp))) if (mx) await bgOf(mx, mp);
const draw = async (tree, path, rels, inPh, off) => {
if (!tree) return;
for (const el of Array.from(tree.children)) {
const ln = el.localName;
if (ln === 'grpSp') { const g = this.hfKids(el, 'grpSpPr')[0]; const xf = g ? this.hfEl(g, 'xfrm') : null; let o2 = off; if (xf) { const o = this.hfEl(xf, 'off'); const e = this.hfEl(xf, 'ext'); const co = this.hfEl(xf, 'chOff'); const ce = this.hfEl(xf, 'chExt'); if (o && e && co && ce) { const sxx = (+ce.getAttribute('cx')) ? (+e.getAttribute('cx')) / (+ce.getAttribute('cx')) : 1; const syy = (+ce.getAttribute('cy')) ? (+e.getAttribute('cy')) / (+ce.getAttribute('cy')) : 1; const par = off; o2 = { f: (x, y, w, h) => { const a = { x: +o.getAttribute('x') + (x - (+co.getAttribute('x'))) * sxx, y: +o.getAttribute('y') + (y - (+co.getAttribute('y'))) * syy, w: w * sxx, h: h * syy }; return par ? par.f(a.x, a.y, a.w, a.h) : a; } }; } } await draw(el, path, rels, inPh, o2); continue; }
if (ln !== 'sp' && ln !== 'pic' && ln !== 'graphicFrame' && ln !== 'cxnSp') continue;
const ph = phOf(el); if (inPh && ph) continue; // placeholders of the layout and master are prompts, not content
let xf = xfrmOf(el); let phL = null; let phM = null;
if (ph) { phL = findPh(lx ? this.hfEl(lx, 'spTree') : null, ph); phM = findPh(mx ? this.hfEl(mx, 'spTree') : null, ph); if (!xf) xf = (phL && xfrmOf(phL)) || (phM && xfrmOf(phM)); }
if (!xf) continue; let box = { x: xf.x, y: xf.y, w: xf.w, h: xf.h }; if (off) box = off.f(box.x, box.y, box.w, box.h);
const d = document.createElement('div'); d.style.cssText = 'position:absolute;box-sizing:border-box;left:' + (box.x / E) + 'px;top:' + (box.y / E) + 'px;width:' + (box.w / E) + 'px;height:' + (box.h / E) + 'px;' + (xf.rot ? 'transform:rotate(' + xf.rot + 'deg);' : '');
const spPr = this.hfKids(el, 'spPr')[0];
if (ln === 'pic') { const bl = this.hfEl(el, 'blip'); const t = bl ? rels[rid(bl, 'embed')] : null; const u = t ? await dataUri(abs(path, t.t)) : null; if (u) { const im = document.createElement('img'); im.src = u; im.style.cssText = 'width:100%;height:100%;display:block;object-fit:fill'; d.appendChild(im); } else { d.style.border = '1px dashed #9AA5A1'; } page.appendChild(d); continue; }
if (ln === 'graphicFrame') { const tbl = this.hfEl(el, 'tbl'); if (tbl) { const t = document.createElement('table'); t.style.cssText = 'border-collapse:collapse;width:100%;table-layout:fixed;font-size:12pt'; const cgp = document.createElement('colgroup'); this.hfEls(tbl, 'gridCol').forEach((g) => { const c = document.createElement('col'); c.style.width = (+g.getAttribute('w') / E) + 'px'; cgp.appendChild(c); }); t.appendChild(cgp);
this.hfEls(tbl, 'tr').forEach((tr, ri) => { const r = document.createElement('tr'); r.style.height = (+tr.getAttribute('h') / E) + 'px'; this.hfKids(tr, 'tc').forEach((tc) => { if (tc.getAttribute('hMerge') === '1' || tc.getAttribute('vMerge') === '1') return; const td = document.createElement('td'); if (tc.getAttribute('gridSpan')) td.colSpan = +tc.getAttribute('gridSpan'); if (tc.getAttribute('rowSpan')) td.rowSpan = +tc.getAttribute('rowSpan'); const pr = this.hfKids(tc, 'tcPr')[0]; const f = fillOf(pr); td.style.cssText = 'border:1px solid #FFFFFF;padding:4px 6px;vertical-align:top;background:' + (f || (ri === 0 ? (mapc('accent1') ? '#' + mapc('accent1') : '#4472C4') : (ri % 2 ? '#CFD5EA' : '#E9EBF5'))) + ';color:' + (ri === 0 && !f ? '#FFFFFF' : '#000000'); const txb = this.hfEl(tc, 'txBody'); if (txb) this.hfPptxText(txb, td, { colorOf, sz: 12, font: minF }); r.appendChild(td); }); t.appendChild(r); });
d.appendChild(t); } else { d.style.cssText += 'border:1px dashed #9AA5A1;display:flex;align-items:center;justify-content:center;color:#5B6965;font-size:12px'; d.textContent = 'Chart or diagram: open the original file to see it'; }
page.appendChild(d); continue; }
// shape
let fill = fillOf(spPr); if (fill === undefined) { const stl = this.hfEl(el, 'style'); const fr = stl ? this.hfEl(stl, 'fillRef') : null; fill = fr && +fr.getAttribute('idx') > 0 ? colorOf(fr.children[0]) : null; if (fill === undefined) fill = null; }
if (fill) d.style.background = fill;
const lnEl = spPr ? this.hfKids(spPr, 'ln')[0] : null; let lc = null; let lw = 0;
if (lnEl && !this.hfKids(lnEl, 'noFill').length) { lc = colorOf(this.hfKids(lnEl, 'solidFill')[0]); lw = Math.max(1, (+(lnEl.getAttribute('w') || 12700)) / E); }
else if (!lnEl) { const stl = this.hfEl(el, 'style'); const lr = stl ? this.hfEl(stl, 'lnRef') : null; if (lr && +lr.getAttribute('idx') > 0) { lc = colorOf(lr.children[0]); lw = 1; } }
const geo = spPr ? this.hfEl(spPr, 'prstGeom') : null; const g = geo ? geo.getAttribute('prst') : 'rect';
if (ln === 'cxnSp' || g === 'line' || g === 'straightConnector1') { d.style.background = 'transparent'; d.style.borderTop = Math.max(1, lw) + 'px solid ' + (lc || '#000000'); d.style.height = '0px'; page.appendChild(d); continue; }
if (lc) d.style.border = lw + 'px solid ' + lc; if (g === 'ellipse') d.style.borderRadius = '50%'; else if (g === 'roundRect') d.style.borderRadius = Math.min(box.w, box.h) / E * 0.16 + 'px';
const txb = this.hfKids(el, 'txBody')[0];
if (txb) { const type = ph ? ph.type : 'other'; const st = type === 'title' || type === 'ctrTitle' ? tSt : (type === 'body' || type === 'subTitle' || type === 'obj' ? bSt : oSt);
const bp = this.hfEl(txb, 'bodyPr') || (phL && this.hfEl(phL, 'bodyPr')); const ins = (k, dflt) => (bp && bp.getAttribute(k) ? +bp.getAttribute(k) : dflt) / E;
const an = bp ? (bp.getAttribute('anchor') || (type === 'title' || type === 'ctrTitle' ? (type === 'ctrTitle' ? 'b' : 'ctr') : 't')) : 't';
const fs = bp ? this.hfEl(bp, 'normAutofit') : null; const scale = fs && fs.getAttribute('fontScale') ? +fs.getAttribute('fontScale') / 100000 : 1;
const inner = document.createElement('div'); inner.style.cssText = 'position:absolute;inset:0;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;padding:' + ins('tIns', 45720) + 'px ' + ins('rIns', 91440) + 'px ' + ins('bIns', 45720) + 'px ' + ins('lIns', 91440) + 'px;justify-content:' + ({ t: 'flex-start', ctr: 'center', b: 'flex-end' }[an] || 'flex-start');
const lstL = phL ? this.hfEl(phL, 'lstStyle') : null;
this.hfPptxText(txb, inner, { colorOf, scale, st, lst: lstL, title: type === 'title' || type === 'ctrTitle', body: type === 'body' || type === 'obj', font: type === 'title' || type === 'ctrTitle' ? majF : minF, lvlSz, def: type === 'title' || type === 'ctrTitle' ? 44 : (type === 'body' || type === 'obj' ? 28 : (type === 'subTitle' ? 24 : 18)), center: type === 'ctrTitle' || type === 'subTitle' });
d.appendChild(inner); }
page.appendChild(d);
}
};
const showM = !(lx && this.hfEl(lx, 'cSld') && lx.documentElement.getAttribute('showMasterSp') === '0') && !(sx.documentElement.getAttribute('showMasterSp') === '0');
if (mx && showM) await draw(this.hfEl(this.hfEl(mx, 'cSld'), 'spTree'), mp, mrel, true, null);
if (lx) await draw(this.hfEl(this.hfEl(lx, 'cSld'), 'spTree'), lp, lrel, true, null);
await draw(this.hfEl(this.hfEl(sx, 'cSld'), 'spTree'), sp, srel, false, null);
H.host.appendChild(page); pages.push(page);
}
if (!pages.length) throw new Error('the presentation has no slides');
const imgs = Array.from(H.host.querySelectorAll('img')); await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((r) => { im.onload = r; im.onerror = r; setTimeout(r, 3000); }))));
try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { }
return pages;
}
hfPptxText(txb, into, o) {
let auto = {};
const lvlEl = (lvl) => (o.lst && this.hfEl(o.lst, 'lvl' + lvl + 'pPr')) || (o.st && this.hfEl(o.st, 'lvl' + lvl + 'pPr')) || null;
const stEl = (lvl) => (o.st && this.hfEl(o.st, 'lvl' + lvl + 'pPr')) || null;
this.hfKids(txb, 'p').forEach((p) => {
const pPr = this.hfKids(p, 'pPr')[0]; const lvl = pPr && pPr.getAttribute('lvl') ? +pPr.getAttribute('lvl') + 1 : 1; const LE = lvlEl(lvl); const SE = stEl(lvl);
const pick = (k) => (pPr && pPr.getAttribute(k)) || (LE && LE.getAttribute(k)) || (SE && SE.getAttribute(k)) || null;
const algn = pick('algn') || (o.center ? 'ctr' : 'l');
const dR = (LE && this.hfKids(LE, 'defRPr')[0]) || (SE && this.hfKids(SE, 'defRPr')[0]) || null;
const base = ((dR && dR.getAttribute('sz') ? +dR.getAttribute('sz') / 100 : null) || (o.body ? [28, 24, 20, 18, 18, 18, 18, 18, 18][lvl - 1] : o.def) || o.sz || 18) * (o.scale || 1);
const dc = dR ? o.colorOf(this.hfKids(dR, 'solidFill')[0]) : null;
const marL = pick('marL'); const ind = pick('indent');
const div = document.createElement('div'); div.style.cssText = 'margin:0;line-height:1.12;padding-top:' + (o.body && !o.title ? base * 0.2 : 0) + 'pt;text-align:' + ({ l: 'left', ctr: 'center', r: 'right', just: 'justify' }[algn] || 'left') + ';font-size:' + base + 'pt;' + (dc ? 'color:' + dc + ';' : '') + (marL ? 'padding-left:' + (+marL / 9525) + 'px;' : (lvl > 1 ? 'padding-left:' + ((lvl - 1) * 0.5) + 'in;' : '')) + (ind ? 'text-indent:' + (+ind / 9525) + 'px;' : '') + (o.font ? 'font-family:"' + o.font + '",Calibri,Carlito,Arial,sans-serif;' : '');
const runs = this.hfKids(p).filter((c) => c.localName === 'r' || c.localName === 'br' || c.localName === 'fld');
const has = (el, t) => el && this.hfKids(el, t).length;
const noBu = has(pPr, 'buNone') || (!has(pPr, 'buChar') && !has(pPr, 'buAutoNum') && has(LE, 'buNone'));
const buC = (pPr && this.hfKids(pPr, 'buChar')[0]) || (LE && this.hfKids(LE, 'buChar')[0]) || (SE && this.hfKids(SE, 'buChar')[0]); const buA = (pPr && this.hfKids(pPr, 'buAutoNum')[0]) || null;
const hasText = runs.some((r) => (this.hfEl(r, 't') || {}).textContent);
if (hasText && !noBu && (buA || (buC && (o.body || (pPr && this.hfKids(pPr, 'buChar')[0]))))) { const b = document.createElement('span'); if (buA) { auto[lvl] = (auto[lvl] || 0) + 1; b.textContent = auto[lvl] + '.\u00A0'; } else b.textContent = ((buC && buC.getAttribute('char')) || '\u2022').replace(/[\uF000-\uF0FF]/g, '\u2022').replace('§', '\u25AA') + '\u00A0\u00A0'; div.appendChild(b); }
runs.forEach((r) => { if (r.localName === 'br') { div.appendChild(document.createElement('br')); return; } const t = this.hfEl(r, 't'); const s = document.createElement('span'); s.textContent = t ? t.textContent : ''; const rp = this.hfKids(r, 'rPr')[0];
if (rp) { let css = ''; if (rp.getAttribute('sz')) css += 'font-size:' + (+rp.getAttribute('sz') / 100 * (o.scale || 1)) + 'pt;'; if (rp.getAttribute('b') === '1') css += 'font-weight:700;'; if (rp.getAttribute('i') === '1') css += 'font-style:italic;'; if (rp.getAttribute('u') && rp.getAttribute('u') !== 'none') css += 'text-decoration:underline;'; const sf = this.hfKids(rp, 'solidFill')[0]; const c = sf ? o.colorOf(sf) : null; if (c) css += 'color:' + c + ';'; const lt = this.hfKids(rp, 'latin')[0]; if (lt && lt.getAttribute('typeface') && !/^\+/.test(lt.getAttribute('typeface'))) css += 'font-family:"' + lt.getAttribute('typeface') + '",Calibri,Carlito,Arial,sans-serif;'; s.style.cssText = css; }
div.appendChild(s); });
if (!runs.length) div.innerHTML = '&nbsp;';
into.appendChild(div);
});
}
