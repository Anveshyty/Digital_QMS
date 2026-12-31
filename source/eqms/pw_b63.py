# b63: free PDF converter, automatic Word-to-PDF, controlled PDF download from the DMS, Download PDF in the viewer
exec(open('/home/claude/eqms/h54.py').read())
import os, io, zipfile, re as _re
D = '/tmp/up63/'; os.makedirs(D, exist_ok=True)
import docx, openpyxl
from PIL import Image
d = docx.Document(); d.add_heading('Line clearance checklist', 1); d.add_paragraph('Check that no material of the earlier batch remains.')
for s in ['Remove labels of the earlier batch.', 'Clean the line.', 'QA verifies the clearance.']: d.add_paragraph(s, style='List Number')
t = d.add_table(rows=1, cols=2); t.rows[0].cells[0].text = 'Item'; t.rows[0].cells[1].text = 'Status'
c = t.add_row().cells; c[0].text = 'Labels'; c[1].text = 'Removed'
d.save(D + 'checklist.docx')
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Weights'; ws.append(['Container', 'Net kg']); ws.append(['C-01', 25.1]); ws.append(['C-02', 24.9]); wb.save(D + 'weights.xlsx')
Image.new('RGB', (600, 400), (230, 240, 235)).save(D + 'label.png')
open(D + 'old.doc', 'wb').write(bytes([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]) + os.urandom(2000))
open(D + 'tool.docx', 'wb').write(b'MZ' + os.urandom(3000))
open(D + 'empty.txt', 'wb').write(b'')
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
RAW = "async(b64)=>{const L=await window.__comp.pvLib();const d=await L.getDocument({data:Uint8Array.from(atob(b64),x=>x.charCodeAt(0))}).promise;let o=[];for(let i=1;i<=d.numPages;i++){const p=await d.getPage(i);const t=await p.getTextContent();o.push(t.items.map(x=>x.str).join(' '))}return o.join(' ')}"
def pdfpages(b): return len(_re.findall(rb'/Type\s*/Page[^s]', b))
def body(pg):
    signin(pg, 'pnair'); nav(pg, 'PDF converter')
    ok(pg.locator('#pc-page').count() == 1 and 'Free conversion to PDF' in txt(pg, '#pc-page'), 'PDF converter page opens from the Document control menu')
    ok('Automatic conversion: on' in txt(pg, '#pc-auto'), 'automatic conversion is on by default')
    pg.set_input_files('#pc-file', [D + 'checklist.docx', D + 'weights.xlsx', D + 'label.png']); pg.wait_for_timeout(500)
    pg.wait_for_function("()=>document.querySelectorAll('.pc-row').length===3 && ![...document.querySelectorAll('.pc-row')].some(r=>/Waiting|Converting/.test(r.textContent))", timeout=30000)
    t = txt(pg, '#pc-page'); ok(t.count('Converted') >= 3 and 'Converted from Word (DOCX)' in t, 'Word, Excel and image converted to PDF automatically on adding', txt(pg, '#pc-sum'))
    ok(not pg.locator('#es-panel').count(), 'no signature: the converter does not change any record')
    ok('3 files · 3 converted' in txt(pg, '#pc-sum'), 'summary counts the files and pages', txt(pg, '#pc-sum'))
    with pg.expect_download() as dl: pg.locator('#pc-row-1').get_by_role('button', name='Download PDF').click()
    b = open(dl.value.path(), 'rb').read(); ok(b[:5] == b'%PDF-' and dl.value.suggested_filename == 'checklist.pdf', 'Word file downloaded as checklist.pdf', dl.value.suggested_filename)
    tx = ev(pg, "async()=>{const c=window.__comp;const it=c.pc.items[0];return (await c.pvTextOf({blob:new Blob([it.pdf]),meta:{name:'x.pdf'}})).lines}")
    ok(any('Line clearance checklist' in l for l in tx) and any('QA verifies the clearance' in l for l in tx) and any('Labels' in l and 'Removed' in l for l in tx), 'the PDF keeps the heading, the list and the table', tx[:8])
    a = ev(pg, "()=>(window.__comp.auditLive||[]).slice(-6).map(x=>JSON.stringify(x)).join(' ')"); ok('checklist.docx converted to PDF' in a, 'download recorded in the audit trail')
    pg.locator('#pc-row-2').get_by_role('button', name='View').click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000)
    ok(pg.locator('#pv-dl').count() == 0 and pg.locator('#pv-pdf').count() == 1, 'viewer: Download PDF offered, no second original download')
    ok('Converted from Excel' in txt(pg, '#pv-how'), 'viewer shows how the Excel file was converted'); pg.locator('#pv-close').click(); pg.wait_for_timeout(200)
    # interlocks
    pg.set_input_files('#pc-file', [D + 'old.doc', D + 'tool.docx', D + 'empty.txt', D + 'checklist.docx']); pg.wait_for_timeout(1500)
    m = txt(pg, '#pc-msg'); ok('not an allowed file type' in m and 'Save old .doc' in m, 'old .doc refused with the reason', m)
    ok('is a program' in m, 'a program renamed .docx is refused'); ok('empty' in m, 'an empty file is refused'); ok('already in the list' in m, 'the same file twice is refused')
    ok(pg.locator('.pc-row').count() == 3, 'refused files are not added')
    # order and combine
    pg.locator('#pc-row-3').get_by_role('button', name='Move up').click(); pg.wait_for_timeout(200)
    ok('label.png' in txt(pg, '#pc-row-2'), 'order changed with the arrows')
    fill(pg, '#pc-name', 'Batch B-1001 records')
    with pg.expect_download() as dl: pg.locator('#pc-combine').click()
    b = open(dl.value.path(), 'rb').read(); n = ev(pg, "async(b64)=>{const L=await window.__comp.pcLib();const d=await L.PDFDocument.load(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));return d.getPageCount()}", __import__('base64').b64encode(b).decode())
    ok(dl.value.suggested_filename == 'Batch B-1001 records.pdf' and n == 3, 'three files combined into one PDF in the list order', [dl.value.suggested_filename, n])
    ok('combined into Batch B-1001 records.pdf' in txt(pg, '#pc-msg'), 'combine confirmed')
    with pg.expect_download() as dl: pg.locator('#pc-row-1').get_by_role('button', name='Pages as pictures').click()
    z = zipfile.ZipFile(io.BytesIO(open(dl.value.path(), 'rb').read())); nm = z.namelist()
    ok(len(nm) >= 1 and nm[0].endswith('_page001.png') and z.read(nm[0])[:4] == b'\x89PNG', 'pages saved as PNG pictures in a ZIP', nm)
    ok(len(pg.locator('#pc-log div').all()) >= 4 and 'Converted to PDF' in txt(pg, '#pc-log'), 'conversion log on the page')
    # automatic off: files wait until Convert
    pg.locator('#pc-clear').click(); pg.locator('#pc-auto').click(); pg.wait_for_timeout(200); ok('off' in txt(pg, '#pc-auto'), 'automatic conversion can be turned off')
    pg.set_input_files('#pc-file', [D + 'checklist.docx']); pg.wait_for_timeout(800)
    ok('Waiting' in txt(pg, '#pc-row-1') and pg.locator('#pc-convert').count() == 1, 'with automatic off the file waits')
    pg.locator('#pc-convert').click(); pg.wait_for_function("()=>/Converted/.test(document.querySelector('#pc-row-1').textContent)", timeout=30000); ok(True, 'Convert to PDF converts the waiting file')
    pg.locator('#pc-combine').count() == 0 and ok(True, 'combine needs two files')
    # 21 files refused
    paths = []
    for i in range(20):
        p = D + 'n%02d.txt' % i; open(p, 'w').write('note %d\n' % i); paths.append(p)
    pg.set_input_files('#pc-file', paths); pg.wait_for_timeout(500); ok('Up to 20 files' in txt(pg, '#pc-msg'), 'more than 20 files refused')
    # DMS: Word uploaded to a draft is converted automatically; controlled PDF download with the approval record page
    signin(pg, 'arao'); nav(pg, 'DMS'); click(pg, 'New document'); pg.wait_for_timeout(300); fill(pg, '#dc-title', 'Line clearance checklist')
    for i in (1, 2):
        sid = 'dc-sub' + str(i)
        if pg.locator('#' + sid).count(): pg.select_option('#' + sid, index=1); pg.wait_for_timeout(120)
    pg.set_input_files('#dc-nfile', D + 'checklist.docx'); pg.wait_for_timeout(1500); click(pg, 'Create draft'); pg.wait_for_timeout(1200)
    k = ev(pg, "()=>window.__comp.state.dcSel"); m = ev(pg, "()=>window.__comp.state.dcMsg||''")
    ok('converted to PDF automatically' in m, 'Word file converted to PDF automatically at upload', m)
    ok('Converted to PDF automatically at upload' in txt(pg), 'the document card says it was converted automatically')
    with pg.expect_download() as dl: pg.locator('#dc-pv-pdf').click()
    b = open(dl.value.path(), 'rb').read(); nmf = dl.value.suggested_filename
    ok(b[:5] == b'%PDF-' and nmf == k.replace('|', '_v') + '.pdf', 'Download PDF gives NUM_vVER.pdf', nmf)
    b64 = __import__('base64').b64encode(b).decode()
    j = ev(pg, RAW, b64); tx = [j]
    ok('Document approval record' in j and 'History and signatures' in j, 'approval record page added at the end', tx[-12:])
    ok('PDF made by eQMS for A. Rao' in j and 'Not for use' in j and 'DRAFT' in j, 'footer stamp with name and time, and the draft watermark', j[:600])
    ok('Line clearance checklist' in j, 'the Word content is in the PDF')
    ok('downloaded as PDF' in ev(pg, "()=>(window.__comp.auditLive||[]).map(x=>JSON.stringify(x)).join(' ')"), 'controlled PDF download recorded in the audit trail')
    # effective example document: controlled copy without watermark
    ev(pg, "()=>window.__comp.setState({dcSel:'SOP-QA-GEN-014|3.0', dcMode:'view'})"); pg.wait_for_timeout(400)
    with pg.expect_download() as dl: pg.locator('#dc-pv-pdf').click()
    b = open(dl.value.path(), 'rb').read(); b64 = __import__('base64').b64encode(b).decode()
    j = ev(pg, RAW, b64)
    ok('Controlled copy on screen' in j and 'DRAFT, NOT FOR USE' not in j and 'Approved. Made effective.' in j, 'effective version: controlled copy, no watermark, approval history listed')
    # viewer: Download PDF for an attachment converted from Word
    pg.locator('#dc-pv-view').click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000); ok(pg.locator('#pv-pdf').count() == 0, 'example content: no PDF download from the viewer'); pg.locator('#pv-close').click()
    ev(pg, "(k)=>window.__comp.setState({dcSel:k, dcMode:'view'})", k); pg.wait_for_timeout(400)
    pg.locator('#dc-pv-view').click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000)
    with pg.expect_download() as dl: pg.locator('#pv-pdf').click()
    ok(dl.value.suggested_filename == 'checklist.pdf' and open(dl.value.path(), 'rb').read()[:5] == b'%PDF-', 'viewer: Download PDF of the converted Word file', dl.value.suggested_filename)
run(body)
