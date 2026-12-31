# b72: PDF rendition laid out like the uploaded file, server conversion, and comments in the document viewer
import sys
P = '/home/claude/eqms/'
rd = lambda f: open(P + f).read().strip()
LIB = '/home/claude/libs/node_modules/'
LIBS = [('eqms-jszip', 'jszip/dist/jszip.min.js'), ('eqms-docx', 'docx-preview/dist/docx-preview.min.js'), ('eqms-h2c', 'html2canvas/dist/html2canvas.min.js')]
NEW = '\n'.join(rd('b72/' + f) for f in ['hf.js', 'hf_xlsx.js', 'hf_pptx.js'] + (['cm.js'] if __import__('os').path.exists(P + 'b72/cm.js') else []))
def patch(m, full):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:160])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + NEW + "\nfsSig(name, u8) {")
    # cvToPdf: server first, then the page renderer, then the simplified rendition
    rep("const T = (blocks, how) => this.cvPdf({ title: name, foot, blocks }).then((r) => Object.assign(r, { how }));\ntry {",
        "const T = (blocks, how) => this.cvPdf({ title: name, foot, blocks }).then((r) => Object.assign(r, { how }));\nif (['docx', 'xlsx', 'pptx', 'doc', 'xls', 'ppt', 'rtf', 'odt', 'ods', 'odp'].indexOf(ext) >= 0) { const sv = await this.hfServer(name, u8); if (sv) return sv; }\nlet hfErr = '';\nif (['docx', 'xlsx', 'pptx'].indexOf(ext) >= 0 && this.hfOn !== false) { try { const r = await this.hfConvert(name, u8, ext, foot); if (r) return r; } catch (e) { hfErr = e && e.message ? e.message : String(e); } }\nconst simp = hfErr ? ' Shown in simplified form because the page renderer could not lay it out (' + hfErr + ').' : ' Shown in simplified form.';\ntry {")
    rep("'Converted from Word (DOCX): text, headings, lists and tables. Fonts, images and page layout are simplified.'", "'Converted from Word (DOCX): text, headings, lists and tables.' + simp")
    rep("'Converted from Excel (XLSX): every sheet as a table of cell values. Formulas show their last saved result.'", "'Converted from Excel (XLSX): every sheet as a table of cell values. Formulas show their last saved result.' + simp")
    rep("'Converted from PowerPoint (PPTX): the text of each slide.'", "'Converted from PowerPoint (PPTX): the text of each slide.' + simp")
    rep("const old = { doc: 'Word 97-2003 (.doc)', xls: 'Excel 97-2003 (.xls)', msg: 'Outlook message (.msg)', zip: 'ZIP archive', tif: 'TIFF image', tiff: 'TIFF image' }[ext];\nreturn { note: (old || ext.toUpperCase() + ' files') + ' cannot be converted to PDF inside the browser. The original is kept; download it to read it, or save it as PDF, DOCX or XLSX and upload it again.' };",
        "const old = { doc: 'Word 97-2003 (.doc)', xls: 'Excel 97-2003 (.xls)', ppt: 'PowerPoint 97-2003 (.ppt)', rtf: 'Rich text (.rtf)', odt: 'OpenDocument text (.odt)', ods: 'OpenDocument spreadsheet (.ods)', odp: 'OpenDocument presentation (.odp)', msg: 'Outlook message (.msg)', zip: 'ZIP archive', tif: 'TIFF image', tiff: 'TIFF image' }[ext];\nreturn { note: (old || ext.toUpperCase() + ' files') + ' cannot be converted to PDF inside the browser' + (['doc', 'xls', 'ppt', 'rtf', 'odt', 'ods', 'odp'].indexOf(ext) >= 0 ? ' (the eQMS server converts them when LibreOffice is set up on it)' : '') + '. The original is kept; download it to read it, or save it as PDF, DOCX, XLSX or PPTX and upload it again.' };")
    if full:
        pre = ''.join('<script type="text/plain" id="%s">%s</script>\n' % (i, open(LIB + f).read()) for i, f in LIBS)
        m = pre + m
    return m
def run(src, dst, full):
    m = patch(open(P + src).read(), full)
    if 'b72cm' in sys.argv or __import__('os').path.exists(P + 'b72/apply_cm.py'):
        exec(open(P + 'b72/apply_cm.py').read(), {'m_in': m, 'out': globals()})
        m = globals()['m_out']
    open(P + dst, 'w').write(m); print(dst, len(m))
run('Main_b71.html', 'Main_b72.html', False)
run('eQMS_full_b71.html', 'eQMS_full_b72.html', True)
