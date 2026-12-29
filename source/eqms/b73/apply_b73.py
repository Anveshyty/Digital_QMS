# b73: fixes for the 26 Dec 2026 tester session defects D1 to D8
import sys
P = '/home/claude/eqms/'
NEW = open(P + 'b73/b73.js').read().strip()
CSS = ".rowbtn:hover{background:#F4F6F4}\n@media (max-width:640px){#pv-main{flex-direction:column !important}#pv-cm{flex:0 0 auto !important;max-width:none !important;width:100% !important;max-height:46% !important;border-left:0 !important;border-top:1px solid #DDE3E0 !important;padding:10px 12px !important}#pv-body{padding:8px !important;gap:10px !important}#pv-panel{padding:0 !important}#pv-panel>div{border-radius:0 !important}#pv-panel .btn,#pv-panel .btnp{height:30px !important;font-size:12px !important;padding:0 9px !important}#pv-panel #pv-pg,#pv-panel #pv-zoom{min-width:0 !important}#pv-title{font-size:14px !important}#pv-how{font-size:11px !important;padding:4px 12px !important}#pv-cm .muted{font-size:11px !important}}"
def patch(m, css):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:160])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + NEW + "\nfsSig(name, u8) {")
    rep("hfHost() {\nconst wrap = document.createElement('div'); wrap.className = 'hf-wrap';", "hfHostPage() {\nconst wrap = document.createElement('div'); wrap.className = 'hf-wrap';")
    # D1: SQL database page
    rep("const who = actor.name; const allowed = can(actor, 'export'); const isSa = can(actor, 'superadmin') || (actor.roles || []).indexOf('superadmin') >= 0;\nout.sbAllowed = allowed; out.sbDenied = !allowed; out.sbDeniedText = who + ' cannot open the SQL database. It needs the Export permission, because every query reads records outside the modules.';",
        "const who = actor.name; const allowed = this.sbMay(actor, can); const isSa = can(actor, 'superadmin') || (actor.roles || []).indexOf('superadmin') >= 0;\nout.sbAllowed = allowed; out.sbDenied = !allowed; out.sbDeniedText = who + ' cannot open the SQL database. It needs the Export permission together with QA approval or administration rights, because every query reads records outside the modules, drafts and versions in review included. Viewer and external accounts never open it.';")
    rep("const exp = (kind) => () => {\nconst blk = (m) => this.setState({ sbMsg: 'Blocked. ' + m, sbOk: false });",
        "const exp = (kind) => () => {\nconst blk = (m) => this.setState({ sbMsg: 'Blocked. ' + m, sbOk: false });\nif (!allowed) { blk(who + ' cannot export the database. It needs the Export permission together with QA approval or administration rights.'); return; }")
    rep("sbRun(sqlText, actor) {\nconst s = this.state; const who = actor ? actor.name : '';",
        "sbRun(sqlText, actor) {\nconst s = this.state; const who = actor ? actor.name : '';\nconst H0 = this.dmsH(); if (!this.sbMay(actor, (a, p) => H0.can(a, p))) { this.sbRes = null; this.setState({ sbMsg: 'Blocked. ' + (who || 'This user') + ' cannot query the SQL database. It needs the Export permission together with QA approval or administration rights.', sbOk: false }); return; }")
    rep("const list = Array.isArray(s[key]) ? s[key].filter((r) => r && typeof r === 'object') : [];\nconst cols = this.sbMergeCols(",
        "const vis = key === 'dcDocs' && !!this.uaCur(); const list = Array.isArray(s[key]) ? s[key].filter((r) => r && typeof r === 'object' && (!vis || this.dcDraftOk(r))) : [];\nconst cols = this.sbMergeCols(")
    # D2: fit wide tables after the Word layout
    rep("im.onerror = r; setTimeout(r, 3000); }))));\nreturn titlePg;", "im.onerror = r; setTimeout(r, 3000); }))));\ntry { this.hfFitTables(host); } catch (e) { }\nreturn titlePg;")
    # D3: smaller page images, lower resolution for long files, progress
    rep("const out = [];\nfor (const pg of pages) {\nconst wpt", "const out = []; const slots = pages.map((p) => { const c = document.createComment('hf'); if (p.parentNode) p.parentNode.replaceChild(c, p); return c; });\nfor (let pi = 0; pi < pages.length; pi++) { const pg = pages[pi]; this.hfProgSet(pi + 1, pages.length); if (slots[pi].parentNode) slots[pi].parentNode.replaceChild(pg, slots[pi]);\nconst wpt")
    rep("out.push({ w: wpt, h: hpt, img, lines }); cv.width = 1; cv.height = 1;", "out.push({ w: wpt, h: hpt, img, lines }); cv.width = 1; cv.height = 1; if (pg.parentNode) pg.parentNode.replaceChild(slots[pi], pg);")
    rep("const q = this.hfQuant(cv);", "const q = this.hfQuant2(cv);")
    rep("img = z ? { k: 'idx', iw: q.w, ih: q.h, data: z, pal: q.pal } : null;", "img = z ? { k: 'idx', iw: q.w, ih: q.h, data: z, pal: q.pal, bpc: q.bpc || 8 } : null;")
    rep("/BitsPerComponent 8 /Filter /FlateDecode", "/BitsPerComponent ' + (im.bpc || 8) + ' /Filter /FlateDecode")
    rep("const cap = await this.hfCapture(L, pages, 1.5);", "const sc = pages.length > 20 ? 1.25 : 1.5; const cap = await this.hfCapture(L, pages, sc);")
    rep("drawn at 144 dpi with a searchable text layer (in the browser, ' + cap.length + ' page' + (cap.length === 1 ? '' : 's') + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s). Fonts not installed on this computer are replaced by similar ones.'",
        "drawn at ' + Math.round(sc * 96) + ' dpi with a searchable text layer (in the browser, ' + cap.length + ' page' + (cap.length === 1 ? '' : 's') + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s). Fonts not installed on this computer are replaced by similar ones.' + (ext === 'docx' && this.hfFitN ? ' ' + this.hfFitN + ' table' + (this.hfFitN === 1 ? ' wider than the page was' : 's wider than the page were') + ' fitted to the text width.' : '') + (cap.length > 20 ? ' Long files are drawn at a lower resolution to keep the PDF small; an eQMS server with LibreOffice makes smaller PDFs with real text.' : '')")
    rep("} finally { H.done(); }\n}\n// eQMS server conversion", "} finally { H.done(); this.hfProg = null; }\n}\n// eQMS server conversion")
    rep("st: ST[it.st][0],", "st: it.st === 'conv' && this.hfProg && this.hfProg.name === it.name && this.hfProg.n > 1 ? 'Converting… page ' + this.hfProg.i + ' of ' + this.hfProg.n : ST[it.st][0],")
    # empty file wording
    rep("const simp = hfErr ? ' Shown in simplified form because the page renderer could not lay it out (' + hfErr + ').' : ' Shown in simplified form.';",
        "const hfEmpty = /has no (cells with content|slides)/.test(hfErr); const simp = hfEmpty ? ' The file has no content to lay out: ' + hfErr.replace(/^the /, 'the ') + '.' : (hfErr ? ' Shown in simplified form because the page renderer could not lay it out (' + hfErr + ').' : ' Shown in simplified form.');")
    # D5: keyboard marker in placing mode; pins carry ids
    rep("pins: cmV.pvPins(im.n)", "pins: cmV.pvPins(im.n).map((q, qi) => Object.assign({ id: 'pv-pin-' + im.n + '-' + qi }, q)).concat(this.pvKbPin(P, im.n))")
    rep('class="pv-pin" aria-label', 'id="{{q.id}}" class="pv-pin" aria-label')
    rep("pvCmPlaceOn: () => { P.cmPlace = true; P.cmMsg = ''; P.cmDraft = null; P.cmTouched = true; tick(); }",
        "pvCmPlaceOn: () => { P.cmPlace = true; P.cmMsg = ''; P.cmDraft = null; P.cmTouched = true; P.cmEsc = 0; P.cmKb = { page: this.pvCurPage(P), x: 0.5, y: 0.3 }; tick(); this.pvKbFocus(true); }")
    rep("pvCmPlaceText: 'Click the place on the page where the comment belongs.', pvCmPlaceOff: () => { P.cmPlace = false; tick(); },",
        "pvCmPlaceText: 'Click the place on the page where the comment belongs, or move the green marker with the arrow keys and press Enter.', pvCmPlaceOff: () => { P.cmPlace = false; P.cmKb = null; tick(); },")
    rep("pvCmCancel: () => { P.cmDraft = null; P.cmPlace = false; P.cmMsg = ''; this.pvCmTxt = ''; tick(); },", "pvCmCancel: () => { P.cmDraft = null; P.cmPlace = false; P.cmKb = null; P.cmMsg = ''; P.cmEsc = 0; this.pvCmTxt = ''; tick(); },")
    # D5/D6: keys
    rep("if (e.key === 'Escape') {\nconst back = () =>", "if (this.pv && this.pv.cmPlace && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].indexOf(e.key) >= 0 && e.target && e.target.id === 'pv-cm-kb') { if (this.pvKbMove(e.key, e.shiftKey)) { e.preventDefault(); return; } }\nif (e.key === 'Escape') {\nconst back = () =>")
    rep("const v = document.getElementById('pv-close'); if (v) { e.preventDefault(); v.click(); back(); }",
        "if (!document.getElementById('es-panel') && this.pvEsc()) { e.preventDefault(); return; }\nconst v = document.getElementById('pv-close'); if (v) { e.preventDefault(); v.click(); back(); }")
    # D7: list page with non-Latin text
    rep("const sum = await this.cvPdf({ title: 'Review comments: ' + nm, foot: ", "const sumIn = { title: 'Review comments: ' + nm, foot: ")
    rep("size: 7 }] });\nconst sd = await L.PDFDocument.load(sum.u8);",
        "size: 7 }] };\nlet sumU8 = null; if (this.cmNonLatin(rows)) { try { sumU8 = await this.cmListPdf(sumIn, rows); } catch (e) { sumU8 = null; } }\nif (!sumU8) sumU8 = (await this.cvPdf(sumIn)).u8;\nconst sd = await L.PDFDocument.load(sumU8);")
    # D4: viewer on a phone, page above the comments
    if css: rep(".rowbtn:hover{background:#F4F6F4}", CSS)
    # D8: Cell banks header row wraps like its rows
    rep('<div style="display:flex;gap:16px;padding:8px 0;font-size:12px;color:#5B6965;font-weight:500"><div style="flex:1 1 200px">Attribute</div><div style="flex:1 1 140px">Acceptance</div>',
        '<div style="display:flex;flex-wrap:wrap;gap:4px 16px;padding:8px 0;font-size:12px;color:#5B6965;font-weight:500"><div style="flex:1 1 200px;min-width:0">Attribute</div><div style="flex:1 1 140px;min-width:0">Acceptance</div>')
    return m
def run(src, dst, css):
    m = patch(open(P + src).read(), css); open(P + dst, 'w').write(m); print(dst, len(m))
run('Main_b72.html', 'Main_b73.html', True)
run('eQMS_full_b72.html', 'eQMS_full_b73.html', False)
sh = open(P + 'eQMS_packed.html').read(); assert sh.count('.rowbtn:hover{background:#F4F6F4}') == 1
open(P + 'b73/shell.html', 'w').write(sh.replace('.rowbtn:hover{background:#F4F6F4}', CSS)); print('shell ok')
