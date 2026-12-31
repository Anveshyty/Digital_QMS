# b72: PDF rendition laid out like the uploaded file (Word, Excel, PowerPoint) and comments in the document viewer
exec(open('/home/claude/eqms/h54.py').read())
import base64, io, os, re as _re, subprocess, json
from pypdf import PdfReader
D = '/tmp/b72/'; os.makedirs(D, exist_ok=True)
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def M(pg, k='dcMsg'): return pg.evaluate("(k)=>window.__comp.state[k]||''", k)
def doc(pg, k): return ev(pg, "(k)=>{const d=window.__comp.state.dcDocs.find(x=>x.num+'|'+x.ver===k); return JSON.parse(JSON.stringify(d))}", k)
def open_doc(pg, k):
    nav(pg, 'DMS'); ev(pg, "(k)=>window.__comp.setState({dcSel:k, dcMode:'view', dcMsg:''})", k); pg.wait_for_timeout(400)
def view(pg):
    pg.get_by_role('button', name='View', exact=True).first.click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000); pg.wait_for_timeout(400)
def close_view(pg):
    if pg.locator('#pv-close').count(): pg.locator('#pv-close').click(); pg.wait_for_timeout(300)
def place(pg, fx, fy, text, kind=None, page=1):
    pg.locator('#pv-cm-place').click(); pg.wait_for_timeout(150)
    b = pg.locator('#pv-pg-%d img' % page).bounding_box(); pg.mouse.click(b['x'] + b['width'] * fx, b['y'] + b['height'] * fy); pg.wait_for_timeout(700)
    if kind: pg.select_option('#pv-cm-kind', label=kind)
    pg.locator('#pv-cm-text').fill(text); pg.locator('#pv-cm-text').dispatch_event('change'); pg.locator('#pv-cm-add').click(); pg.wait_for_timeout(900)
def item_act(pg, scope, idx, act, text, inp, go):
    pg.locator(scope).nth(idx).get_by_role('button', name=act, exact=True).click(); pg.wait_for_timeout(250)
    pg.locator(inp).fill(text); pg.locator(inp).dispatch_event('change'); pg.locator(go).click(); pg.wait_for_timeout(900)
def step(pg, meaning):
    pg.get_by_role('button', name=_re.compile('^Sign and move to')).first.click(); pg.wait_for_timeout(400)
    if pg.locator('#es-panel').count(): sign(pg, meaning=meaning, comment='Checked'); pg.wait_for_timeout(400)
def conv(pg, path):
    u = base64.b64encode(open(path, 'rb').read()).decode()
    r = ev(pg, """async ([u,n])=>{const b=Uint8Array.from(atob(u),c=>c.charCodeAt(0)); const r=await window.__comp.cvToPdf(n,b,'Head of QA'); let s=''; if(r.u8){for(let i=0;i<r.u8.length;i++)s+=String.fromCharCode(r.u8[i]);} return {how:r.how||'',note:r.note||'',pages:r.pages||0,b:r.u8?btoa(s):''}}""", [u, os.path.basename(path)])
    if r['b']: r['pdf'] = base64.b64decode(r['b']); r['rd'] = PdfReader(io.BytesIO(r['pdf']))
    return r
# ---------- files
import docx as _docx
from docx.shared import Pt, Cm, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.section import WD_ORIENT
def field(par, instr):
    for t, v in [('begin', None), ('instr', instr), ('separate', None), ('text', '9'), ('end', None)]:
        r = par.add_run()
        if t == 'instr': e = OxmlElement('w:instrText'); e.set(qn('xml:space'), 'preserve'); e.text = ' ' + v + ' '; r._r.append(e)
        elif t == 'text': r.text = v
        else: e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), t); r._r.append(e)
d = _docx.Document(); s0 = d.sections[0]; s0.different_first_page_header_footer = True
s0.first_page_header.paragraphs[0].text = 'COVER HEADER QA-SOP-021'; s0.header.paragraphs[0].text = 'RUNNING HEADER QA-SOP-021'
for ft in (s0.footer, s0.first_page_footer):
    p = ft.paragraphs[0]; p.add_run('Page '); field(p, 'PAGE'); p.add_run(' of '); field(p, 'NUMPAGES')
d.add_heading('Cleaning of the granulator', 1)
for i in range(1, 46): d.add_paragraph('Step %d: dismantle, wash with purified water at 60 °C, rinse and dry the part before visual inspection. ' % i * 2, style='List Bullet')
t = d.add_table(rows=1, cols=3); t.style = 'Table Grid'
for i, h in enumerate(['Part', 'Agent', 'Check']): t.rows[0].cells[i].text = h
for k in range(40):
    r = t.add_row().cells; r[0].text = 'Part %d' % k; r[1].text = 'Purified water'; r[2].text = 'Visual, swab'
ns = d.add_section(); ns.orientation = WD_ORIENT.LANDSCAPE; ns.page_width, ns.page_height = ns.page_height, ns.page_width
d.add_paragraph('Annexure in landscape with the cleaning log.')
d.save(D + 'sop_fields.docx')
import openpyxl
from openpyxl.styles import Font, PatternFill, Border, Side, Alignment
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Summary'; ws.page_setup.orientation = 'landscape'
thin = Side(style='thin', color='7F7F7F'); B = Border(left=thin, right=thin, top=thin, bottom=thin)
ws.merge_cells('A1:H1'); ws['A1'] = 'Deviation summary FY 2026-27'; ws['A1'].font = Font(bold=True, size=14, color='FFFFFF'); ws['A1'].fill = PatternFill('solid', fgColor='0E6B5B'); ws['A1'].alignment = Alignment(horizontal='center')
for i, h in enumerate(['Month', 'Raised', 'Closed', 'Open', 'On time', 'Cost (₹)', 'Area', 'Owner'], 1):
    c = ws.cell(row=3, column=i, value=h); c.font = Font(bold=True); c.border = B
import datetime
for r in range(12):
    for i, v in enumerate([datetime.date(2026, 4 + r if r < 9 else r - 8, 1), 5 + r % 4, 4 + r % 3, 3 + r % 5, 0.7 + 0.02 * r, 125000.5 + r * 1000, 'Granulation', 'R. Iyer'], 1):
        c = ws.cell(row=4 + r, column=i, value=v); c.border = B
        if i == 1: c.number_format = 'mmm-yy'
        if i == 5: c.number_format = '0%'
        if i == 6: c.number_format = '#,##0.00'
ws.oddHeader.center.text = '&A'; ws.oddFooter.right.text = 'Page &P of &N'
ws2 = wb.create_sheet('List')
for r in range(1, 151): ws2.cell(row=r, column=1, value='DEV-2026-%04d' % r); ws2.cell(row=r, column=2, value='Observation %d' % r)
wb.create_sheet('Hidden sheet').sheet_state = 'hidden'
wb.save(D + 'trend.xlsx')
from pptx import Presentation
from pptx.util import Inches, Pt as PPt
pr = Presentation(); pr.slide_width = Inches(13.333); pr.slide_height = Inches(7.5)
s = pr.slides.add_slide(pr.slide_layouts[0]); s.shapes.title.text = 'QA Management Review Q3'; s.placeholders[1].text = 'BE Biosol'
s = pr.slides.add_slide(pr.slide_layouts[1]); s.shapes.title.text = 'Key indicators'; s.placeholders[1].text_frame.text = 'Deviations raised: 42'
s = pr.slides.add_slide(pr.slide_layouts[5]); s.shapes.title.text = 'By module'
tb = s.shapes.add_table(3, 2, Inches(1), Inches(2), Inches(6), Inches(1.5)).table
for rr in range(3):
    for cc in range(2): tb.cell(rr, cc).text = [['Module', 'Raised'], ['Change control', '31'], ['CAPA', '12']][rr][cc]
pr.save(D + 'review.pptx')
open(D + 'old.doc', 'wb').write(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1' + b'\0' * 2000)
TXT = lambda rd, i: (rd.pages[i].extract_text() or '')
def body(pg):
    signin(pg, 'headqa')
    # ---------- 1. Word: laid out like the file
    r = conv(pg, D + 'sop_fields.docx'); rd = r.get('rd')
    ok(rd is not None and 'as it is laid out' in r['how'] and 'searchable text layer' in r['how'], 'Word converted as it is laid out, with a text layer', r['how'] or r['note'])
    n = len(rd.pages); sizes = [(round(float(p.mediabox.width)), round(float(p.mediabox.height))) for p in rd.pages]
    ok(n >= 4 and sizes[0] == (612, 792) and sizes[-1] == (792, 612), 'page size of the file (Letter) and the landscape section kept', sizes)
    ok('COVER HEADER' in TXT(rd, 0) and 'RUNNING HEADER' not in TXT(rd, 0) and all('RUNNING HEADER' in TXT(rd, i) and 'COVER HEADER' not in TXT(rd, i) for i in range(1, n - 1)), 'different first-page header: cover on page 1, running header on the next pages', [TXT(rd, i)[:40] for i in range(n)])
    ok(all(('Page %d of %d' % (i + 1, n)) in TXT(rd, i) for i in range(n - 1)), 'page number fields filled: Page x of N on every page', [_re.findall(r'Page \d+ of \d+', TXT(rd, i)) for i in range(n)])
    ok('Step 45' in ''.join(TXT(rd, i) for i in range(n)) and 'Part 39' in ''.join(TXT(rd, i) for i in range(n)), 'all the text is on the pages: long lists and tables split across pages', '')
    ok('60 °C' in TXT(rd, 0), 'special characters kept in the text layer', TXT(rd, 0)[:300])
    open(D + 'w.pdf', 'wb').write(r['pdf']); imgs = subprocess.run(['pdfimages', '-list', D + 'w.pdf'], capture_output=True).stdout.decode()
    ok(imgs.count(' index ') >= n - 1 and len(r['pdf']) / n < 200000, 'pages stored as indexed-colour images, under 200 kB a page', (imgs.count(' index '), len(r['pdf']) // n))
    info = rd.metadata or {}; ok('made by eQMS on upload' in str(info.get('/Subject', '')) and 'laid out in the browser' in str(info.get('/Producer', '')), 'rendition note kept in the PDF properties, not printed on the pages', info)
    # ---------- 2. Excel and PowerPoint
    r = conv(pg, D + 'trend.xlsx'); rd = r.get('rd'); t0 = TXT(rd, 0) if rd else ''
    ok(rd is not None and 'each sheet as printed' in r['how'] and float(rd.pages[0].mediabox.width) > float(rd.pages[0].mediabox.height), 'Excel sheet as printed, in landscape from its page setup', r['how'] or r['note'])
    ok('Apr-26' in t0 and '125,000.50' in t0 and '70%' in t0 and 'Deviation summary FY 2026-27' in t0, 'number, date and percentage formats as in Excel', t0[:300])
    ok('Summary' in t0 and 'Page 1 of 1' in t0 and 'Summary' not in TXT(rd, 1), 'Excel header and footer codes printed (&A sheet name, Page &P of &N) only where the sheet sets them', t0[-200:])
    al = ''.join(TXT(rd, i) for i in range(len(rd.pages)))
    ok('DEV-2026-0150' in al and 'Hidden sheet' not in al and len(rd.pages) >= 3, 'every visible sheet, long sheets split into pages, hidden sheets left out', len(rd.pages))
    r = conv(pg, D + 'review.pptx'); rd = r.get('rd')
    ok(rd is not None and len(rd.pages) == 3 and [round(float(rd.pages[0].mediabox.width)), round(float(rd.pages[0].mediabox.height))] == [960, 540], 'PowerPoint: one page per slide at the slide size (16:9)', r['how'] or r['note'])
    ok('QA Management Review Q3' in TXT(rd, 0) and 'Change control' in TXT(rd, 2) and 'Deviations raised: 42' in TXT(rd, 1), 'slide text and tables in the text layer')
    # ---------- 3. fallbacks
    ev(pg, "()=>{const c=window.__comp; c.__hf=c.hfConvert; c.hfConvert=async()=>{throw new Error('renderer test failure')};}")
    r = conv(pg, D + 'sop_fields.docx'); ev(pg, "()=>{const c=window.__comp; c.hfConvert=c.__hf;}")
    ok(r.get('rd') is not None and 'simplified form because the page renderer could not lay it out (renderer test failure)' in r['how'], 'if the page renderer fails, the simplified rendition is made and the reason given', r['how'])
    r = conv(pg, D + 'old.doc'); ok('eQMS server converts them when LibreOffice is set up' in r['note'], 'old .doc: converted by the server when LibreOffice is set up there', r['note'])
    # ---------- 4. PDF converter page uses the new rendition; comments for the session only
    ev(pg, "()=>{window.__noAutosign=true}")
    nav(pg, 'PDF converter') if pg.locator('button.nav', has_text='PDF converter').count() else ev(pg, "()=>window.__comp.setState({view:'pc'})"); pg.wait_for_timeout(400)
    pg.set_input_files('#pc-file', [D + 'review.pptx']); pg.wait_for_timeout(4000)
    ok('as it is laid out' in txt(pg, '#pc-page'), 'PDF converter shows the laid-out conversion', txt(pg, '#pc-page')[:300])
    pg.locator('#pc-row-1').get_by_role('button', name='View').click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000); pg.wait_for_timeout(400)
    ok(pg.locator('#pv-cm').count() == 0 and 'Comments (0 open)' in txt(pg, '#pv-cm-tog'), 'comments panel closed for a file not stored in eQMS; button shows the count')
    pg.locator('#pv-cm-tog').click(); pg.wait_for_timeout(200)
    ok('kept while the viewer is open' in txt(pg, '#pv-cm'), 'session comments explained')
    place(pg, 0.5, 0.2, 'Use the site logo on the title slide.', 'Suggestion')
    ok(pg.locator('#es-panel').count() == 0 and pg.locator('.pv-cm-item').count() == 1 and 'S-1' in txt(pg, '#pv-cm'), 'session comment added without a signature (no record changes)')
    with pg.expect_download() as dl: pg.locator('#pv-cm-pdf').click()
    p = dl.value.path(); rd = PdfReader(p); an = [a.get_object() for a in (rd.pages[0].get('/Annots') or [])]
    ok(dl.value.suggested_filename.endswith('_with_comments.pdf') and len(an) == 1 and an[0]['/Subtype'] == '/Text' and 'Use the site logo' in an[0]['/Contents'], 'PDF with comments: the comment is a note on its page', dl.value.suggested_filename)
    ok('Review comments' in (rd.pages[-1].extract_text() or '') and len(rd.pages) == 4, 'list of comments added at the end', len(rd.pages))
    close_view(pg)
    # ---------- 5. DMS: review comments on the page, signed
    K = 'SOP-QA-GEN-014-A01|2.0'; open_doc(pg, K); view(pg)
    ok(pg.locator('#pv-cm').count() == 1 and 'kept with the version, signed' in txt(pg, '#pv-cm'), 'DMS document: comments panel open, stored and signed')
    place(pg, 0.3, 0.25, 'Add the reference to SOP-QA-GEN-001 in this table.')
    es = pg.locator('#es-panel'); pos = es.evaluate("e=>{const s=getComputedStyle(e); return s.position+' '+s.zIndex}") if es.count() else ''
    ok(es.count() == 1 and pos == 'fixed 80', 'signature panel opens above the viewer', pos)
    opts = [o for o in pg.locator('#es-m option').all_inner_texts() if o != 'Select the meaning']; ok(opts == ['Authored and submitted'], 'adding a comment is signed Authored and submitted', opts)
    pg.locator('#es-p').fill('Sign@2026'); pg.locator('#es-p').press('Enter'); pg.wait_for_timeout(800)
    c = doc(pg, K)['comments']
    ok(len(c) == 1 and c[0]['id'] == 'CMT-2026-0001' and c[0]['page'] == 1 and c[0]['kind'] == 'Must fix' and c[0]['status'] == 'Open' and c[0]['quote'] and 0.25 < c[0]['x'] < 0.35, 'comment stored with its number, page, place and the text near it', c)
    ok('Signed electronically by Head of QA' in M(pg) and 'Comment CMT-2026-0001 recorded' in M(pg) and pg.locator('#pv-cm-new').count() == 0, 'signed; the form closes', M(pg)[:200])
    ok(pg.locator('.pv-pin').count() == 1 and 'Review comment CMT-2026-0001 recorded' in json.dumps(doc(pg, K)['log']), 'pin on the page; history of the version')
    ok(ev(pg, "()=>window.__comp.auditLive.filter(a=>/Comment CMT-2026-0001 recorded/.test(a.change||'')).length") >= 1, 'comment in the audit trail')
    ev(pg, "()=>{window.__noAutosign=false}")
    pg.locator('#pv-cm-gen').click(); pg.wait_for_timeout(150); pg.locator('#pv-cm-text').fill('abc'); pg.locator('#pv-cm-text').dispatch_event('change'); pg.locator('#pv-cm-add').click(); pg.wait_for_timeout(300)
    ok('at least five characters' in txt(pg, '#pv-cm-msg') and len(doc(pg, K)['comments']) == 1, 'a comment of fewer than five characters is refused')
    pg.locator('#pv-cm-new').get_by_role('button', name='Cancel').click(); close_view(pg)
    # general comment from the card
    pg.get_by_role('button', name='Must fix', exact=True).first.click(); pg.wait_for_timeout(150)
    fill(pg, '#dc-cm', 'Consider a flow chart for the classification.'); click(pg, 'Add comment'); pg.wait_for_timeout(700)
    c = doc(pg, K)['comments']; ok(len(c) == 2 and c[1]['id'] == 'CMT-2026-0002' and c[1]['page'] == 0 and c[1]['kind'] == 'Suggestion', 'general comment added from the document card', c[-1])
    ok(pg.locator('.dc-cm').count() == 2 and 'CMT-2026-0001 · page 1' in txt(pg) and '“' in txt(pg), 'card lists the comments with place and quote')
    pg.get_by_role('button', name=_re.compile('^Sign and move to')).first.click(); pg.wait_for_timeout(400)
    ok('must-fix comment(s) are still open' in M(pg) and doc(pg, K)['stage'] == 1, 'review cannot be signed with an open must-fix comment')
    # ---------- 6. the author answers
    signin(pg, 'smenon'); open_doc(pg, K)
    ok(pg.locator('#dc-cm').count() == 0, 'the author cannot add review comments to own version')
    view(pg); ok('wrote this version: the author answers comments' in txt(pg, '#pv-cm-why') and pg.locator('#pv-cm-place').count() == 0, 'viewer explains why the author cannot add comments'); close_view(pg)
    ok(pg.locator('.dc-cm').nth(1).get_by_role('button', name='Withdraw', exact=True).count() == 0, 'only the person who wrote a comment can withdraw it')
    item_act(pg, '.dc-cm', 0, 'Reply', 'Reference added in row 6.', '#dc-cm-in', '#dc-cm-go')
    c = doc(pg, K)['comments'][0]; ok(len(c['rep']) == 1 and c['rep'][0]['who'] == 'S. Menon', 'author replied (signed)', c['rep'])
    item_act(pg, '.dc-cm', 0, 'Resolve', 'short', '#dc-cm-in', '#dc-cm-go')
    ok('at least ten characters' in M(pg) and doc(pg, K)['comments'][0]['status'] == 'Open', 'resolving needs how it was addressed, at least ten characters')
    pg.locator('#dc-cm-in').fill('Reference to SOP-QA-GEN-001 added in row 6.'); pg.locator('#dc-cm-in').dispatch_event('change'); pg.locator('#dc-cm-go').click(); pg.wait_for_timeout(800)
    c = doc(pg, K)['comments'][0]; ok(c['status'] == 'Resolved' and c['res']['who'] == 'S. Menon' and 'Performed and recorded' in M(pg), 'author resolved the comment, signed Performed and recorded', M(pg)[:200])
    # ---------- 7. reviewer withdraws, reopens, resolves; review signed; comments kept
    signin(pg, 'headqa'); open_doc(pg, K)
    item_act(pg, '.dc-cm', 1, 'Withdraw', 'Covered by the SOP flow chart.', '#dc-cm-in', '#dc-cm-go')
    ok(doc(pg, K)['comments'][1]['status'] == 'Withdrawn', 'reviewer withdrew own comment with a reason')
    item_act(pg, '.dc-cm', 0, 'Reopen', 'Row 6 cites the wrong version.', '#dc-cm-in', '#dc-cm-go')
    ok(doc(pg, K)['comments'][0]['status'] == 'Open' and 'Reviewed and returned' in M(pg), 'comment reopened, signed Reviewed and returned')
    item_act(pg, '.dc-cm', 0, 'Resolve', 'Checked: version 3 is cited now.', '#dc-cm-in', '#dc-cm-go')
    step(pg, 'Reviewed and found suitable')
    d0 = doc(pg, K); ok(d0['stage'] == 2 and len(d0['comments']) == 2 and 'kept with the version' in json.dumps(d0['log']), 'review signed once no must-fix is open; comments kept with the version', d0['stage'])
    # ---------- 8. approval blocked by an open must-fix comment
    view(pg); place(pg, 0.6, 0.4, 'Signature block missing for the approver.'); close_view(pg)
    pg.get_by_role('button', name=_re.compile('^Sign and move to')).first.click(); pg.wait_for_timeout(500)
    ok('before approval' in M(pg) and 'CMT-2026-0003' in M(pg) and doc(pg, K)['stage'] == 2 and not doc(pg, K).get('held'), 'approval refused while a must-fix comment is open', M(pg)[:200])
    item_act(pg, '.dc-cm', 2, 'Resolve', 'Done: signature block added at the end.', '#dc-cm-in', '#dc-cm-go')
    ok(doc(pg, K)['comments'][2]['status'] == 'Resolved', 'QA approver resolved the approval comment', M(pg)[:160])
    step(pg, 'Approved for use')
    d0 = doc(pg, K); ok(d0.get('held') and len(d0['comments']) == 3, 'approved (held for joint release with its SOP); comments kept')
    view(pg); ok('approved; comments are closed' in txt(pg, '#pv-cm-why') and pg.locator('#pv-cm-place').count() == 0, 'after approval no comments can be added'); close_view(pg)
    # ---------- 9. Make effective blocked by an open must-fix comment
    K2 = 'SPC-QC-FP-USP-001|1.0'; open_doc(pg, K2); step(pg, 'Approved for use'); ok(bool(doc(pg, K2).get('apv')), 'second document approved for the Make effective check', M(pg)[:160])
    ev(pg, "(k)=>{const c=window.__comp; c.setState({dcDocs:c.state.dcDocs.map(d=>d.num+'|'+d.ver===k?Object.assign({},d,{comments:[{id:'CMT-2026-0099',who:'R. Iyer',when:'20 Dec 2026 10:00',kind:'Must fix',text:'Old open point',status:'Open',done:false,page:0,rep:[]}]}):d)})}", K2)
    signin(pg, 'mdas'); open_doc(pg, K2)
    b = pg.get_by_role('button', name=_re.compile('^Make (it )?effective'))
    if b.count(): b.first.click(); pg.wait_for_timeout(500)
    ok('CMT-2026-0099' in M(pg) and 'before the version is made effective' in M(pg), 'Make effective refused while a must-fix comment is open', M(pg)[:200])
    # ---------- 10. effective versions and viewers
    open_doc(pg, 'SOP-QA-GEN-014|3.0'); view(pg); ok('effective; comments are closed' in txt(pg, '#pv-cm-why'), 'effective version: comments closed'); close_view(pg)
    signin(pg, 'auditor'); open_doc(pg, 'STP-QC-CHM-RM-001|1.0')
    if pg.get_by_role('button', name='View', exact=True).count():
        view(pg); ok('cannot add review comments' in txt(pg, '#pv-cm-why') and pg.locator('#pv-cm-place').count() == 0, 'viewer-only account cannot add comments'); close_view(pg)
    else: ok(True, 'viewer-only account does not see the draft (visibility rule)')
    # ---------- 11. Show in the document; PDF with comments for a DMS version
    signin(pg, 'headqa'); open_doc(pg, K)
    pg.locator('.dc-cm').nth(0).get_by_role('button', name='Show in the document').click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000); pg.wait_for_timeout(500)
    ok(ev(pg, "()=>window.__comp.pv&&window.__comp.pv.cmSel") == 'CMT-2026-0001' and 'All comments (3)' in txt(pg, '#pv-cm-filter'), 'Show in the document opens the viewer at the comment, with all comments listed')
    with pg.expect_download() as dl: pg.locator('#pv-cm-pdf').click()
    rd = PdfReader(dl.value.path()); an = [a.get_object() for a in (rd.pages[0].get('/Annots') or [])]
    last = rd.pages[-1].extract_text() or ''
    ok(len(an) == 2 and all(a['/Subtype'] == '/Text' for a in an) and any('CMT-2026-0001' in a['/Contents'] for a in an), 'PDF with comments: placed comments as notes (withdrawn left out)', len(an))
    ok('CMT-2026-0001' in last and 'CMT-2026-0002' in last and 'Withdrawn' in last, 'comment list at the end includes every comment and its outcome')
    close_view(pg)
run(body)
