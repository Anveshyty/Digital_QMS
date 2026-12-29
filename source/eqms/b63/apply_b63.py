# b63: free PDF converter page, automatic Word-to-PDF, controlled PDF download in the DMS, Download PDF in the viewer
P = '/home/claude/eqms/'
PC = open(P + 'b63/pc_methods.js').read()
LIB = open('/home/claude/vendor/pdflib/package/dist/pdf-lib.min.js').read().replace('//# sourceMappingURL=pdf-lib.min.js.map', '')
assert '</script' not in LIB and '<!--' not in LIB
B = 'type="button" class="btn"'
PAGE = ('<sc-if value="{{isPdfc}}" hint-placeholder-val="{{false}}">\n'
 '<div id="pc-page" style="display:flex;flex-direction:column;gap:20px"><div style="display:flex;flex-direction:column;gap:6px"><h1 class="h1">PDF converter</h1>'
 '<div class="muted">Free conversion to PDF inside this browser. Word, Excel, PowerPoint, CSV, text and image files are converted to PDF automatically as soon as you add them; PDFs can be combined or saved as pictures. Files are not sent to any server and are not stored in eQMS.</div></div>'
 '<sc-if value="{{pcHasMsg}}" hint-placeholder-val="{{false}}"><div id="pc-msg" role="status" style="padding:10px 14px;border-radius:8px;font-size:13px;{{pcMsgStyle}}">{{pcMsg}}</div></sc-if>'
 '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><label for="pc-file" class="lbl">Add files: Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV, text, images or PDF. Up to 20 files, 20 MB each.</label>'
 '<input id="pc-file" type="file" multiple accept=".docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.gif,.bmp,.webp,.pdf" class="inp" style="height:auto;padding:10px" onChange="{{pcPick}}">'
 '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><button id="pc-auto" ' + B + ' aria-pressed="{{pcAutoPressed}}" onClick="{{pcToggleAuto}}">{{pcAutoLabel}}</button>'
 '<sc-if value="{{pcShowConvert}}" hint-placeholder-val="{{false}}"><button id="pc-convert" type="button" class="btnp" onClick="{{pcConvertAll}}">Convert to PDF</button></sc-if>'
 '<sc-if value="{{pcBusy}}" hint-placeholder-val="{{false}}"><span class="muted" style="font-size:12px">Working…</span></sc-if></div></div>'
 '<sc-if value="{{pcNone}}" hint-placeholder-val="{{false}}"><div class="muted">No files yet. Add a Word file and it is converted to PDF at once.</div></sc-if>'
 '<sc-if value="{{pcHas}}" hint-placeholder-val="{{false}}"><div class="card" style="display:flex;flex-direction:column">'
 '<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #EAEFEC"><div id="pc-sum" style="font-weight:600">{{pcSummary}}</div><button id="pc-clear" ' + B + ' onClick="{{pcClear}}">Clear the list</button></div>'
 '<sc-for list="{{pcRows}}" as="r" hint-placeholder-count="2"><div id="{{r.id}}" class="pc-row" style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:12px 16px;border-bottom:1px solid #F2F4F3">'
 '<div style="flex:1 1 280px;min-width:0"><div style="font-weight:500;overflow-wrap:anywhere">{{r.name}}</div><div class="muted" style="font-size:12px">{{r.info}}</div><div class="muted" style="font-size:12px;{{r.howStyle}}">{{r.how}}</div></div>'
 '<span class="chip" style="{{r.stStyle}}">{{r.st}}</span><div style="display:flex;flex-wrap:wrap;gap:6px">'
 '<sc-if value="{{r.canUse}}" hint-placeholder-val="{{false}}"><button ' + B + ' onClick="{{r.view}}">View</button><button type="button" class="btnp" onClick="{{r.dl}}">Download PDF</button><button ' + B + ' onClick="{{r.img}}">Pages as pictures</button></sc-if>'
 '<sc-if value="{{r.canRetry}}" hint-placeholder-val="{{false}}"><button ' + B + ' onClick="{{r.retry}}">Try again</button></sc-if>'
 '<sc-if value="{{r.canUp}}" hint-placeholder-val="{{false}}"><button ' + B + ' aria-label="Move up" onClick="{{r.up}}">↑</button></sc-if><sc-if value="{{r.canDown}}" hint-placeholder-val="{{false}}"><button ' + B + ' aria-label="Move down" onClick="{{r.down}}">↓</button></sc-if>'
 '<button ' + B + ' onClick="{{r.rm}}">Remove</button></div></div></sc-for></div>'
 '<div class="card pad" style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end"><div style="display:flex;flex-direction:column;gap:4px;flex:1 1 240px"><label for="pc-name" class="lbl">Name of the combined PDF</label><input id="pc-name" class="inp" value="{{pcNameVal}}" onChange="{{pcSetName}}"></div>'
 '<sc-if value="{{pcCanCombine}}" hint-placeholder-val="{{false}}"><button id="pc-combine" type="button" class="btnp" onClick="{{pcCombine}}">Combine into one PDF</button></sc-if>'
 '<div class="muted" style="font-size:12px;flex:1 1 100%">Converted files are combined in the order of the list. Use ↑ and ↓ to change the order.</div></div></sc-if>'
 '<sc-if value="{{pcHasLog}}" hint-placeholder-val="{{false}}"><div id="pc-log" class="card pad" style="display:flex;flex-direction:column;gap:4px"><div class="lbl">Conversion log</div><sc-for list="{{pcLogRows}}" as="l" hint-placeholder-count="2"><div style="font-size:12px"><span class="mono muted">{{l.when}}</span> · {{l.who}} · {{l.text}}</div></sc-for></div></sc-if>'
 '</div>\n</sc-if>\n')

def patch(m, full):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:100])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + PC + "\nfsSig(name, u8) {")
    # converter page, navigation and values
    rep('<sc-if value="{{isEpr}}" hint-placeholder-val="{{false}}">', PAGE + '<sc-if value="{{isEpr}}" hint-placeholder-val="{{false}}">')
    rep("navItem('Document library', 'vlib'),", "navItem('Document library', 'vlib'), navItem('PDF converter', 'pdfc'),")
    rep('const NAVIC = {', 'const NAVIC = {"pdfc": "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6M9 8h2",')
    rep('const NAVCOL = {', 'const NAVCOL = {"pdfc": "#B91C1C", ')
    rep("...this.pvVals(), ...this.cmpVals(),", "...this.pvVals(), ...this.cmpVals(), ...this.pcVals(),")
    rep("pcBusy: !!P.busy,", "pcBusy: !!P.busy, pcAutoLabel: P.auto ? 'Automatic conversion: on' : 'Automatic conversion: off', pcAutoPressed: P.auto ? 'true' : 'false', pcToggleAuto: () => { P.auto = !P.auto; tick(); if (P.auto) this.pcConvertAll(); },")
    # viewer: labels for PDFs made in the converter, the PDF kept for download, Download PDF
    rep("if (this.pvIsPdf(u8)) return { u8, how: 'Original PDF, shown as uploaded.', kind: 'Original PDF', verified };",
        "if (this.pvIsPdf(u8)) return { u8, how: o.how || 'Original PDF, shown as uploaded.', kind: o.kind || 'Original PDF', verified };")
    rep("P.how = b.how; P.kind = b.kind; P.verified = b.verified; tick();", "P.how = b.how; P.kind = b.kind; P.verified = b.verified; P.bytes = b.u8.slice(); tick();")
    rep("canDl: !!(o.meta && o.meta.fid) || !!o.blob,", "canDl: !o.noOrig && (!!(o.meta && o.meta.fid) || !!o.blob),")
    rep("pvNote: P.err2 || '', pvHasNote: !!P.err2,",
        "pvNote: P.err2 || '', pvHasNote: !!P.err2,\n"
        "pvCanPdf: !!P.bytes && P.kind !== 'Original PDF' && !o.example, pvPdfDl: () => { const nm = this.pcBase((o.meta && o.meta.name) || o.title) + '.pdf'; this.fsDl(new Blob([P.bytes], { type: 'application/pdf' }), nm).then((r) => { P.err2 = r === 'saved' ? nm + ' downloaded.' : (r === 'cancelled' ? 'Download cancelled.' : 'The download failed.'); const u = {}; if (r === 'saved') { u.pvMsg = o.title + ' downloaded as PDF (' + nm + ') by ' + P.who + '.'; u.pvOk = true; u.pvLog = (this.state.pvLog || []).concat([{ when: this.alStampS() + ' (' + this.alTz() + ')', who: P.who, act: 'Downloaded as PDF', what: o.title, mod: o.mod || '' }]).slice(-2000); } this.setState(Object.assign({ pvTick: (this.state.pvTick || 0) + 1 }, u)); }); },")
    rep('<sc-if value="{{pvCanDl}}" hint-placeholder-val="{{false}}"><button id="pv-dl"',
        '<sc-if value="{{pvCanPdf}}" hint-placeholder-val="{{false}}"><button id="pv-pdf" type="button" class="btnp" style="height:34px" onClick="{{pvPdfDl}}">Download PDF</button></sc-if><sc-if value="{{pvCanDl}}" hint-placeholder-val="{{false}}"><button id="pv-dl"')
    # converter rows open the viewer without a second "original" download
    rep("mod: 'PDF converter' }); },\ndl: () => { this.pcDl(it); }", "mod: 'PDF converter', noOrig: true }); },\ndl: () => { this.pcDl(it); }")
    # DMS: Download PDF (controlled PDF with the approval record page), note on automatic Word-to-PDF
    rep("dcRendNote: rend ? 'A PDF rendition was made at upload and is kept with the original.' :",
        "dcRendNote: rend ? 'Converted to PDF automatically at upload; the PDF is kept with the original. Download PDF adds the approval record page.' :")
    rep("dcCanView: !!src, dcView: () => { if (src) this.pvOpen(src); },",
        "dcCanView: !!src, dcView: () => { if (src) this.pvOpen(src); }, dcPdfDl: () => { this.dcPdfNote = { k: key, t: 'Making the PDF…' }; this.pcTick(); this.dcPdfDl(sel, statusOf).then(() => { if (this.dcPdfNote && !this.dcPdfNote.k) this.dcPdfNote = { k: key, t: this.dcPdfNote }; }); }, dcHasPdfNote: !!(this.dcPdfNote && this.dcPdfNote.k === key), dcPdfNoteText: this.dcPdfNote && this.dcPdfNote.k === key ? this.dcPdfNote.t : '',")
    rep("this.dcPdfNote = 'Blocked. ' + r.err; this.pcTick(); return; }", "this.dcPdfNote = { k: d.num + '|' + d.ver, t: 'Blocked. ' + r.err }; this.pcTick(); return; }")
    rep("this.dcPdfNote = name + ' downloaded (' + r.pages + ' pages, with the approval record page).';", "this.dcPdfNote = { k: d.num + '|' + d.ver, t: name + ' downloaded (' + r.pages + ' pages, with the approval record page).' };")
    rep("else { this.dcPdfNote = res === 'cancelled' ? 'Download cancelled.' : 'The download failed.'; this.pcTick(); }", "else { this.dcPdfNote = { k: d.num + '|' + d.ver, t: res === 'cancelled' ? 'Download cancelled.' : 'The download failed.' }; this.pcTick(); }")
    rep("} catch (e) { this.dcPdfNote = 'Blocked. The PDF could not be made: ' + (e && e.message ? e.message : e); this.pcTick(); }", "} catch (e) { this.dcPdfNote = { k: d.num + '|' + d.ver, t: 'Blocked. The PDF could not be made: ' + (e && e.message ? e.message : e) }; this.pcTick(); }")
    rep("this.dcPdfDl(sel, statusOf).then(() => { if (this.dcPdfNote && !this.dcPdfNote.k) this.dcPdfNote = { k: key, t: this.dcPdfNote }; }); }", "this.dcPdfDl(sel, statusOf); }")
    rep('<sc-if value="{{dcCanView}}" hint-placeholder-val="{{false}}"><button id="dc-pv-view" type="button" class="btnp" onClick="{{dcView}}">View</button></sc-if>',
        '<sc-if value="{{dcCanView}}" hint-placeholder-val="{{false}}"><button id="dc-pv-view" type="button" class="btnp" onClick="{{dcView}}">View</button><button id="dc-pv-pdf" type="button" class="btn" onClick="{{dcPdfDl}}">Download PDF</button></sc-if>')
    rep('<sc-if value="{{dcHasRendNote}}" hint-placeholder-val="{{false}}"><div class="muted" style="font-size:12px">{{dcRendNote}}</div></sc-if>',
        '<sc-if value="{{dcHasRendNote}}" hint-placeholder-val="{{false}}"><div class="muted" style="font-size:12px">{{dcRendNote}}</div></sc-if><sc-if value="{{dcHasPdfNote}}" hint-placeholder-val="{{false}}"><div id="dc-pdf-note" role="status" style="font-size:12px">{{dcPdfNoteText}}</div></sc-if>')
    # PDF stamp: wrap over two lines when long
    rep("p.drawRectangle({ x: 0, y: 0, width, height: 18, color: L.rgb(1, 1, 1), opacity: 0.85 });\np.drawText(stamp, { x: 24, y: 6, size: 6.5, font: H, color: grey, maxWidth: width - 48 });",
        "p.drawRectangle({ x: 0, y: 0, width, height: 24, color: L.rgb(1, 1, 1), opacity: 0.85 });\np.drawText(stamp, { x: 24, y: 14, size: 6.5, font: H, color: grey, maxWidth: width - 48, lineHeight: 8 });")
    rep("pg.drawText(stamp, { x: 24, y: 6, size: 6.5, font: H, color: grey, maxWidth: 547 });", "pg.drawText(stamp, { x: 24, y: 14, size: 6.5, font: H, color: grey, maxWidth: 547, lineHeight: 8 });")
    rep("text: 'File attached: ' + nf.name + ' (SHA-256 ' + (nf.hash || '').slice(0, 16) + ').' }); this.dcNewFile = null;",
        "text: 'File attached: ' + nf.name + ' (SHA-256 ' + (nf.hash || '').slice(0, 16) + ').' + (nf.pdf ? ' Converted to PDF automatically: ' + nf.pdf.pages + ' page(s).' : (nf.pdfNote ? ' ' + nf.pdfNote : '')) }); this.dcNewPdf = nf.pdf ? nf.pdf.pages : 0; this.dcNewFile = null;")
    rep("dcMsg: num + ' created as a draft. Sign each stage to take it to effective.', dcOk: true });",
        "dcMsg: num + ' created as a draft.' + (nf && nf.pdf ? ' ' + nf.name + ' was converted to PDF automatically (' + nf.pdf.pages + ' page' + (nf.pdf.pages === 1 ? '' : 's') + '); select View or Download PDF.' : '') + ' Sign each stage to take it to effective.', dcOk: true });")
    if full:
        m = '<script type="text/plain" id="eqms-pdflib">' + LIB + '</script>\n' + m
    return m

for src, dst, full in [(P + 'Main_b62.html', P + 'Main_b63.html', False), (P + 'eQMS_full_b62.html', P + 'eQMS_full_b63.html', True)]:
    m = open(src).read(); m = patch(m, full); open(dst, 'w').write(m); print('patched', dst, len(m))
