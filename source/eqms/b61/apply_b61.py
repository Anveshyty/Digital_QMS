# b61: PDF renditions at upload, in-app PDF viewer, comparison of two versions
import re
P = '/home/claude/eqms/'
PV = open(P + 'b61/pv_methods.js').read()
V = '/home/claude/vendor/pdfjs/package/build/'
PDFJS = open(V + 'pdf.min.js').read(); PDFW = open(V + 'pdf.worker.min.js').read()
assert '</script' not in PDFJS and '</script' not in PDFW

SB = 'style="height:34px"'
VIEWER = ('<sc-if value="{{pvShow}}" hint-placeholder-val="{{false}}"><div id="pv-panel" role="dialog" aria-label="Document viewer" style="position:fixed;inset:0;z-index:60;background:rgba(16,33,31,0.55);display:flex;justify-content:center;padding:16px;box-sizing:border-box">'
 '<div style="background:#F4F6F4;border-radius:12px;width:100%;max-width:1120px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.3)">'
 '<div style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;padding:12px 16px;background:#FFFFFF;border-bottom:1px solid #DDE3E0">'
 '<div style="min-width:0;flex:1 1 320px"><div id="pv-title" style="font-weight:600;font-size:15px;overflow-wrap:anywhere">{{pvTitle}}</div><div class="muted" style="font-size:12px;overflow-wrap:anywhere">{{pvSub}}</div>'
 '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px"><sc-for list="{{pvChips}}" as="c" hint-placeholder-count="2"><span class="chip" style="{{c.style}}">{{c.t}}</span></sc-for></div></div>'
 '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">'
 '<button type="button" class="btn" ' + SB + ' onClick="{{pvPrev}}">Previous page</button><span id="pv-pg" class="muted" style="font-size:12px;min-width:84px;text-align:center">{{pvPageText}}</span><button type="button" class="btn" ' + SB + ' onClick="{{pvNext}}">Next page</button>'
 '<button type="button" class="btn" style="height:34px;padding:0 12px" aria-label="Zoom out" onClick="{{pvZoomOut}}">−</button><span id="pv-zoom" class="muted" style="font-size:12px;min-width:40px;text-align:center">{{pvZoomText}}</span><button type="button" class="btn" style="height:34px;padding:0 12px" aria-label="Zoom in" onClick="{{pvZoomIn}}">+</button><button type="button" class="btn" ' + SB + ' onClick="{{pvFit}}">Fit width</button>'
 '<sc-if value="{{pvCanDl}}" hint-placeholder-val="{{false}}"><button id="pv-dl" type="button" class="btn" ' + SB + ' onClick="{{pvDl}}">Download original</button></sc-if>'
 '<button id="pv-close" type="button" class="btnp" ' + SB + ' onClick="{{pvClose}}">Close</button></div></div>'
 '<div id="pv-how" class="muted" style="font-size:12px;padding:6px 16px;background:#EEF3F1;border-bottom:1px solid #DDE3E0">{{pvHow}}</div>'
 '<sc-if value="{{pvHasNote}}" hint-placeholder-val="{{false}}"><div style="font-size:12px;padding:6px 16px;background:#FFF8E6">{{pvNote}}</div></sc-if>'
 '<div id="pv-body" style="flex:1 1 auto;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:18px">'
 '<sc-if value="{{pvLoading}}" hint-placeholder-val="{{false}}"><div id="pv-loading" class="muted" style="text-align:center;padding:24px">{{pvLoadText}}</div></sc-if>'
 '<sc-if value="{{pvHasErr}}" hint-placeholder-val="{{false}}"><div id="pv-err" role="alert" style="padding:12px 16px;border-radius:8px;background:#FBEFEA;color:#8A2D12;font-size:13px">{{pvErr}}</div></sc-if>'
 '<sc-for list="{{pvPages}}" as="p" hint-placeholder-count="1"><div id="{{p.id}}" class="pv-page"><div style="{{p.wrap}}"><img src="{{p.src}}" alt="{{p.alt}}" style="width:100%;display:block;background:#FFFFFF;box-shadow:0 2px 10px rgba(16,48,43,0.18)">'
 '<sc-if value="{{p.hasWm}}" hint-placeholder-val="{{false}}"><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;overflow:hidden"><span style="transform:rotate(-35deg);font-size:64px;font-weight:700;color:rgba(170,40,30,0.15);white-space:nowrap">{{p.wm}}</span></div></sc-if></div>'
 '<div class="muted" style="font-size:11px;text-align:center;margin-top:4px">{{p.label}}</div></div></sc-for>'
 '<sc-if value="{{pvHasMore}}" hint-placeholder-val="{{false}}"><button type="button" class="btn" style="align-self:center" onClick="{{pvMore}}">{{pvMoreText}}</button></sc-if></div>'
 '<div id="pv-stamp" class="muted" style="padding:8px 16px;background:#FFFFFF;border-top:1px solid #DDE3E0;font-size:12px">{{pvStamp}}</div></div></div></sc-if>')

CMP = ('<sc-if value="{{cmpShow}}" hint-placeholder-val="{{false}}"><div id="cmp-panel" role="dialog" aria-label="Compare versions" style="position:fixed;inset:0;z-index:58;background:rgba(16,33,31,0.55);display:flex;justify-content:center;padding:16px;box-sizing:border-box">'
 '<div style="background:#FFFFFF;border-radius:12px;width:100%;max-width:1240px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.3)">'
 '<div style="display:flex;flex-wrap:wrap;gap:10px 16px;align-items:flex-end;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #DDE3E0">'
 '<div style="min-width:0;flex:1 1 260px"><div id="cmp-title" style="font-weight:600;font-size:15px">{{cmpTitle}}</div><div class="muted" style="font-size:12px">Red: removed from A. Green: added in B. Amber rows: changed lines, with the changed words marked.</div></div>'
 '<div style="display:flex;flex-direction:column;gap:2px"><label for="cmp-a" class="lbl">Version A (older)</label><select id="cmp-a" class="inp" style="height:34px;width:220px" onChange="{{cmpSetA}}"><sc-for list="{{cmpAOpts}}" as="o" hint-placeholder-count="2"><option value="{{o.value}}" selected="{{o.selected}}">{{o.label}}</option></sc-for></select></div>'
 '<button type="button" class="btn" ' + SB + ' aria-label="Swap the versions" onClick="{{cmpSwap}}">⇄</button>'
 '<div style="display:flex;flex-direction:column;gap:2px"><label for="cmp-b" class="lbl">Version B (newer)</label><select id="cmp-b" class="inp" style="height:34px;width:220px" onChange="{{cmpSetB}}"><sc-for list="{{cmpBOpts}}" as="o" hint-placeholder-count="2"><option value="{{o.value}}" selected="{{o.selected}}">{{o.label}}</option></sc-for></select></div>'
 '<div style="display:flex;flex-wrap:wrap;gap:6px"><button type="button" class="btn" ' + SB + ' onClick="{{cmpViewA}}">View A</button><button type="button" class="btn" ' + SB + ' onClick="{{cmpViewB}}">View B</button>'
 '<button id="cmp-only" type="button" class="btn" ' + SB + ' onClick="{{cmpToggle}}">{{cmpOnlyLabel}}</button>'
 '<sc-if value="{{cmpReady}}" hint-placeholder-val="{{false}}"><button id="cmp-rep" type="button" class="btn" ' + SB + ' onClick="{{cmpReport}}">Download comparison report (PDF)</button></sc-if>'
 '<button id="cmp-close" type="button" class="btnp" ' + SB + ' onClick="{{cmpClose}}">Close</button></div></div>'
 '<div style="flex:1 1 auto;overflow:auto;padding:12px 16px;display:flex;flex-direction:column;gap:12px">'
 '<sc-if value="{{cmpHasNote}}" hint-placeholder-val="{{false}}"><div style="font-size:12px;padding:6px 10px;border-radius:6px;background:#FFF8E6">{{cmpNote}}</div></sc-if>'
 '<div id="cmp-meta" style="display:grid;grid-template-columns:160px 1fr 1fr;border:1px solid #DDE3E0;border-radius:8px;overflow:hidden;font-size:12px"><div style="padding:6px 8px;background:#E8EEEC;font-weight:600"></div><div style="padding:6px 8px;background:#E8EEEC;font-weight:600">A: {{cmpALabel}}</div><div style="padding:6px 8px;background:#E8EEEC;font-weight:600">B: {{cmpBLabel}}</div>'
 '<sc-for list="{{cmpMeta}}" as="m" hint-placeholder-count="4"><div style="padding:5px 8px;border-top:1px solid #EAEFEC;color:#5B6965">{{m.label}}</div><div style="padding:5px 8px;border-top:1px solid #EAEFEC;overflow-wrap:anywhere;{{m.style}}">{{m.a}}</div><div style="padding:5px 8px;border-top:1px solid #EAEFEC;overflow-wrap:anywhere;{{m.style}}">{{m.b}}</div></sc-for></div>'
 '<sc-if value="{{cmpLoading}}" hint-placeholder-val="{{false}}"><div id="cmp-loading" class="muted" style="padding:16px;text-align:center">Reading both versions and comparing their text…</div></sc-if>'
 '<sc-if value="{{cmpHasErr}}" hint-placeholder-val="{{false}}"><div id="cmp-err" role="alert" style="padding:10px 14px;border-radius:8px;background:#FBEFEA;color:#8A2D12;font-size:13px">{{cmpErr}}</div></sc-if>'
 '<sc-if value="{{cmpReady}}" hint-placeholder-val="{{false}}"><div id="cmp-sum" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><sc-for list="{{cmpSum}}" as="c" hint-placeholder-count="4"><span class="chip" style="{{c.style}}">{{c.t}}</span></sc-for><span class="muted" style="font-size:12px">{{cmpHow}}</span></div>'
 '<sc-if value="{{cmpNone}}" hint-placeholder-val="{{false}}"><div class="muted" style="padding:12px">{{cmpNoneText}}</div></sc-if>'
 '<div id="cmp-rows" style="border:1px solid #DDE3E0;border-radius:8px;overflow:hidden;font-size:13px"><div style="display:grid;grid-template-columns:44px 1fr 22px 44px 1fr;background:#E8EEEC;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.03em"><div style="padding:6px">A</div><div style="padding:6px">{{cmpALabel}}</div><div></div><div style="padding:6px">B</div><div style="padding:6px">{{cmpBLabel}}</div></div>'
 '<sc-for list="{{cmpRows}}" as="r" hint-placeholder-count="4"><div class="cmp-row" style="display:grid;grid-template-columns:44px 1fr 22px 44px 1fr;border-top:1px solid #EAEFEC;{{r.style}}"><div class="mono muted" style="padding:4px 6px;font-size:11px">{{r.la}}</div><div style="padding:4px 6px;white-space:pre-wrap;overflow-wrap:anywhere"><sc-for list="{{r.l}}" as="s" hint-placeholder-count="1"><span style="{{s.style}}">{{s.t}}</span></sc-for></div><div style="padding:4px 0;text-align:center;font-weight:700">{{r.mark}}</div><div class="mono muted" style="padding:4px 6px;font-size:11px">{{r.lb}}</div><div style="padding:4px 6px;white-space:pre-wrap;overflow-wrap:anywhere"><sc-for list="{{r.r}}" as="s" hint-placeholder-count="1"><span style="{{s.style}}">{{s.t}}</span></sc-for></div></div></sc-for></div></sc-if>'
 '</div></div></div></sc-if>')

def patch(m, full):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:100])
        m = m.replace(a, b)
    # 1. methods
    rep("\nfsSig(name, u8) {", "\n" + PV + "\nfsSig(name, u8) {")
    # 2. renditions made at upload and kept with the original
    rep("return { name: nm, size: file.size, type: file.type || '', hash, u8, file };\n}",
        "const tk = { name: nm, size: file.size, type: file.type || '', hash, u8, file };\n"
        "if (O.noPdf !== true) { try { const cv = await this.cvToPdf(nm, u8, (this.uaCur() || {}).name || ''); if (cv && cv.u8) tk.pdf = { u8: cv.u8, pages: cv.pages, how: cv.how, hash: await this.pvHash(cv.u8) }; else if (cv && cv.note) tk.pdfNote = cv.note; } catch (e) { tk.pdfNote = 'No PDF rendition: ' + (e && e.message ? e.message : e); } }\n"
        "return tk;\n}")
    rep("this.fsMem[fid] = tk.file || new Blob([tk.u8], { type: tk.type || 'application/octet-stream' });",
        "this.fsMem[fid] = tk.file || new Blob([tk.u8], { type: tk.type || 'application/octet-stream' });\n"
        "if (tk.pdf && tk.pdf.u8) { const pf = fid + '-PDF'; const pn = Math.max(1, Math.ceil(tk.pdf.u8.length / P)); for (let i = 0; i < pn; i++) add.push({ id: pf + '~' + ('00' + i).slice(-3), f: pf, i, n: pn, h: tk.pdf.hash, z: tk.pdf.u8.length, s: this.fsB64(tk.pdf.u8.subarray(i * P, (i + 1) * P)), src: fid, cv: tk.pdf.how, pg: tk.pdf.pages }); this.fsMem[pf] = new Blob([tk.pdf.u8], { type: 'application/pdf' }); }")
    # 3. audit trail key for comparisons and reports
    rep("auditMap() {\nreturn { rsMsg:", "auditMap() {\nreturn { pvMsg: ['Document viewer', 'pvOk'], rsMsg:")
    # 4. viewer and comparison windows, and their values
    rep("Your name, the meaning, the date and time are recorded with the step and in the audit trail.</div></div></sc-if>",
        "Your name, the meaning, the date and time are recorded with the step and in the audit trail.</div></div></sc-if>" + CMP + VIEWER)
    rep("...(this.esInit(), this.esVals(this.uaCur())),", "...(this.esInit(), this.esVals(this.uaCur())), ...this.pvVals(), ...this.cmpVals(),")
    # page wrappers carry zoom and watermark per page
    rep("pvPages: P.imgs.map((im) => ({ id: 'pv-pg-' + im.n, src: im.src, label: 'Page ' + im.n + ' of ' + P.n, alt: o.title + ', page ' + im.n })),",
        "pvPages: P.imgs.map((im) => ({ id: 'pv-pg-' + im.n, src: im.src, label: 'Page ' + im.n + ' of ' + P.n, alt: o.title + ', page ' + im.n, wrap: 'position:relative;width:' + z + '%;max-width:' + (z > 100 ? 'none' : '100%') + ';margin:0 auto', hasWm: !!o.wm, wm: o.wm || '' })),")
    # 5. Documents page: View, Compare versions and the access log in the Document file card
    rep("dcFileOpenable: !!((dcSelDoc.file && dcSelDoc.file.fid) || this.dcBlobs[dcKey(dcSelDoc)]),",
        "dcFileOpenable: !!((dcSelDoc.file && dcSelDoc.file.fid) || this.dcBlobs[dcKey(dcSelDoc)]), ...this.dcPvHoles(dcSelDoc, dcDocs, dcStatus),")
    rep('<sc-if value="{{dcFileOpenable}}" hint-placeholder-val="{{false}}"><button type="button" class="btn" onClick="{{dcOpenFile}}">Open file</button></sc-if></div>',
        '<div style="display:flex;flex-wrap:wrap;gap:8px"><sc-if value="{{dcCanView}}" hint-placeholder-val="{{false}}"><button id="dc-pv-view" type="button" class="btnp" onClick="{{dcView}}">View</button></sc-if><sc-if value="{{dcCanCmp}}" hint-placeholder-val="{{false}}"><button id="dc-pv-cmp" type="button" class="btn" onClick="{{dcCmp}}">Compare versions</button></sc-if><sc-if value="{{dcFileOpenable}}" hint-placeholder-val="{{false}}"><button type="button" class="btn" onClick="{{dcOpenFile}}">Open file</button></sc-if></div></div>'
        '<sc-if value="{{dcHasRendNote}}" hint-placeholder-val="{{false}}"><div class="muted" style="font-size:12px">{{dcRendNote}}</div></sc-if>'
        '<sc-if value="{{dcHasPvLog}}" hint-placeholder-val="{{false}}"><div id="dc-pvlog" style="display:flex;flex-direction:column;gap:2px"><div class="lbl">Viewed and compared</div><sc-for list="{{dcPvLog}}" as="l" hint-placeholder-count="2"><div style="font-size:12px"><span class="mono muted">{{l.when}}</span> · {{l.who}} · {{l.text}}</div></sc-for></div></sc-if>')
    rep("text: (had ? 'File replaced: ' : 'File attached: ') + f.name + ' (SHA-256 ' + (tk.hash || '').slice(0, 16) + ').' }",
        "text: (had ? 'File replaced: ' : 'File attached: ') + f.name + ' (SHA-256 ' + (tk.hash || '').slice(0, 16) + ').' + (tk.pdf ? ' PDF rendition made on upload: ' + tk.pdf.pages + ' page(s).' : (tk.pdfNote ? ' ' + tk.pdfNote : '')) }")
    rep("dcMsg: f.name + (had ? ' replaced the earlier file' : ' attached') + ' on ' + dcSelDoc.num + ' v' + dcSelDoc.ver + '.', dcOk: true });",
        "dcMsg: f.name + (had ? ' replaced the earlier file' : ' attached') + ' on ' + dcSelDoc.num + ' v' + dcSelDoc.ver + '.' + (tk.pdf ? ' PDF rendition made (' + tk.pdf.pages + ' page' + (tk.pdf.pages === 1 ? '' : 's') + '); select View to read it here.' : (tk.pdfNote ? ' ' + tk.pdfNote : '')), dcOk: true });")
    # 6. Library document viewer: View PDF, Compare versions, Access log pane
    rep("vdTitle: sel.title, vdNum:", "...this.dcPvVault(sel, docs, (d) => H.status(d)), vdTitle: sel.title, vdNum:")
    rep('onClick="{{vdActGo}}">Go</button>', 'onClick="{{vdActGo}}">Go</button><button type="button" id="vl-pdf" class="btn" style="height:34px" onClick="{{vdPdf}}">View PDF</button><sc-if value="{{vdCanCmp}}" hint-placeholder-val="{{false}}"><button type="button" id="vl-cmp" class="btn" style="height:34px" onClick="{{vdCmp}}">Compare versions</button></sc-if>')
    rep("['aud', 'History']].map", "['aud', 'History'], ['acc', 'Access log']].map")
    rep("vdIsAud: pane === 'aud',", "vdIsAud: pane === 'aud', vdIsAcc: pane === 'acc',")
    rep('<sc-if value="{{vdIsAud}}" hint-placeholder-val="{{false}}">', '<sc-if value="{{vdIsAcc}}" hint-placeholder-val="{{false}}"><sc-if value="{{vdNoAcc}}" hint-placeholder-val="{{false}}"><div class="muted" style="font-size:13px">Nobody has viewed or compared this document in the viewer yet.</div></sc-if><sc-for list="{{vdAcc}}" as="l" hint-placeholder-count="3"><div style="padding:8px 0;border-bottom:1px solid #F2F4F7;font-size:13px"><div class="mono muted" style="font-size:11px">{{l.when}} · {{l.who}}</div><div>{{l.text}}</div></div></sc-for></sc-if><sc-if value="{{vdIsAud}}" hint-placeholder-val="{{false}}">')
    # 7. View buttons beside every Download of an attachment
    rep("dl: () => { this.atSave(f).then((res) => say(", "canView: !!f.fid, view: () => { this.pvOpen(this.pvSrc(f, (f.id ? f.id + ' ' : '') + f.name, { sub: (f.desc || '') + this.fsRef(f), mod: 'Attachments' })); }, dl: () => { this.atSave(f).then((res) => say(")
    rep("dl: () => { this.atSave(f).then((res) => this.setState({ vpMsg:", "canView: !!f.fid, view: () => { this.pvOpen(this.pvSrc(f, (f.id ? f.id + ' ' : '') + f.name, { sub: this.fsRef(f), mod: 'Validation' })); }, dl: () => { this.atSave(f).then((res) => this.setState({ vpMsg:")
    rep("canOpen: !!f.fid, open: () => { this.fsSave(f, f.name)", "canOpen: !!f.fid, canView: !!f.fid, view: () => { this.pvOpen(this.pvSrc(f, f.name, { sub: this.fsRef(f), mod: 'Attachments' })); }, open: () => { this.fsSave(f, f.name)")
    rep("canOpen: !!x.fid, open: () => { this.fsSave(x, x.name)", "canOpen: !!x.fid, canView: !!x.fid, view: () => { this.pvOpen(this.pvSrc(x, x.name, { sub: this.fsRef(x), mod: 'Attachments' })); }, open: () => { this.fsSave(x, x.name)", 2)
    rep("dl: () => { if (d.fid) { this.fsSave({ name: d.name, type: d.type2, hash: d.hash, fid: d.fid }, d.name)", "canView: !!d.fid, view: () => { this.pvOpen(this.pvSrc({ name: d.name, type: d.type2, hash: d.hash, fid: d.fid }, d.name, { mod: 'Suppliers' })); }, dl: () => { if (d.fid) { this.fsSave({ name: d.name, type: d.type2, hash: d.hash, fid: d.fid }, d.name)")
    for who in ['a.dl', 'a.open', 'd.dl']:
        obj = who.split('.')[0]
        pat = re.compile(r'<button([^>]*)onClick="\{\{' + re.escape(who) + r'\}\}"([^>]*)>Download</button>')
        n = len(pat.findall(m)); assert n, who
        m = pat.sub(lambda g: '<sc-if value="{{' + obj + '.canView}}" hint-placeholder-val="{{false}}"><button' + g.group(1) + 'onClick="{{' + obj + '.view}}"' + g.group(2) + '>View</button></sc-if><button' + g.group(1) + 'onClick="{{' + who + '}}"' + g.group(2) + '>Download</button>', m)
    # 8. pdf.js for the viewer, embedded in the packed app (the canvas loads it from cdnjs)
    if full:
        m = '<script type="text/plain" id="eqms-pdfjs">' + PDFJS + '</script>\n<script type="text/plain" id="eqms-pdfw">' + PDFW + '</script>\n' + m
    return m

for src, dst, full in [(P + 'Main_b60.html', P + 'Main_b61.html', False), (P + 'eQMS_full_b60.html', P + 'eQMS_full_b61.html', True)]:
    m = open(src).read(); m = patch(m, full); open(dst, 'w').write(m); print('patched', dst, len(m))
