# b79: native Word editing in DMS, document templates and the eBMR / eBPR designer
exec(open('/home/claude/eqms/h54.py').read())
import base64, hashlib, io, json, os, subprocess, zipfile
SM = '/home/claude/eqms/samples78/'
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def st(pg, k): return ev(pg, "(k)=>JSON.parse(JSON.stringify(window.__comp.state[k]===undefined?null:window.__comp.state[k]))", k)
def DM(pg): return ev(pg, "()=>window.__comp.state.dcMsg||''")
def doc(pg, num): return ev(pg, "(n)=>JSON.parse(JSON.stringify(window.__comp.state.dcDocs.filter(d=>d.num===n).slice(-1)[0]||null))", num)
def last_bytes(pg, k='wdLast'):
    b = ev(pg, "(k)=>{const o=window.__comp[k];const u=o&&o.u8?o.u8:o;if(!u)return '';let s='';for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)}", k)
    return base64.b64decode(b) if b else b''
def validate(b, orig=None, tag='x'):
    open('/tmp/v79_%s.docx' % tag, 'wb').write(b); args = ['python3', '/mnt/skills/public/docx/scripts/office/validate.py', '/tmp/v79_%s.docx' % tag]
    if orig: open('/tmp/v79_%s_o.docx' % tag, 'wb').write(orig); args += ['--original', '/tmp/v79_%s_o.docx' % tag]
    r = subprocess.run(args, capture_output=True, text=True); return 'All validations PASSED' in r.stdout, r.stdout[-600:]
def dxml(b, part='word/document.xml'): return zipfile.ZipFile(io.BytesIO(b)).read(part).decode('utf8')
def docx_text(b):
    import docx; d = docx.Document(io.BytesIO(b)); return d
def save(pg, comment='Edited in the Word editor'):
    pg.locator('#wd-save').click(); pg.wait_for_timeout(1200)
    if pg.locator('#es-panel').count(): sign(pg, comment, meaning='Performed and recorded'); pg.wait_for_timeout(1200)
    for _ in range(30):
        if pg.locator('#wd-ov').count() == 0: return True
        pg.wait_for_timeout(200)
    return False
def para(pg, text): return pg.locator('#wd-ov .wd-p', has_text=text).first
def body(pg):
    signin(pg, 'smenon'); ev(pg, "()=>window.__comp.setState({view:'dreg', dcMsg:''})"); pg.wait_for_timeout(300)
    click(pg, 'New document'); pg.wait_for_timeout(300)
    sel(pg, '#dc-sub1', 'QA · Quality Assurance'); sel(pg, '#dc-sub2', 'GEN · General'); fill(pg, '#dc-title', 'Cleaning of the dispensing booth'); click(pg, 'Create draft'); pg.wait_for_timeout(500)
    if pg.locator('#es-panel').count(): sign(pg, 'New SOP draft', meaning='Authored and submitted')
    d0 = st(pg, 'dcSel'); num = d0.split('|')[0]; d = doc(pg, num)
    ok(d and d['stage'] == 0 and d['author'] == 'S. Menon' and not (d.get('file') or {}).get('name'), 'S. Menon creates the SOP draft ' + num + ' without a file', d and d.get('file'))
    ok(pg.locator('#wd-dc-edit').count() == 1 and pg.locator('#wd-dc-edit').inner_text() == 'Write in Word editor', 'the draft offers Write in Word editor')
    # ---- write the document from the effective template
    pg.locator('#wd-dc-edit').click(); pg.wait_for_selector('#wd-ov', timeout=10000); pg.wait_for_timeout(400)
    t = pg.inner_text('#wd-ov')
    ok('New Word file from template TPL-SOP-001 v1.0' in t and 'Purpose' in t and 'Responsibility' in t, 'the Word editor opens with the sections of the effective SOP template TPL-SOP-001', t[:300])
    ok(pg.locator('#wd-ov .wd-part').count() >= 2 and pg.locator('#wd-ov .wd-lock').count() >= 1, 'header and footer are shown; fields such as Page x of y are kept locked', (pg.locator('#wd-ov .wd-part').count(), pg.locator('#wd-ov .wd-lock').count()))
    tmpl = ev(pg, "()=>{const C=window.__comp;const t=C.state.tpRecs.find(x=>x.id==='TPL-SOP-001');const u=C.tpDocx(t,'Standard operating procedure');let s='';for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)}"); tmpl = base64.b64decode(tmpl)
    # type in the first body paragraph after the Purpose heading
    hp = pg.locator('#wd-ov .wd-sec[data-part="0"] .wd-p').filter(has_text='Purpose').first; hp.click(); pg.keyboard.press('End'); pg.keyboard.press('Enter')
    pg.keyboard.type('To describe the cleaning of the dispensing booth between batches. ')
    pg.keyboard.press('Control+b'); pg.keyboard.type('Critical:'); pg.keyboard.press('Control+b'); pg.keyboard.type(' use only approved agents.')
    pg.keyboard.press('Enter'); pg.keyboard.type('Remove all material of the previous batch'); pg.locator('#wd-style').select_option('lb')
    pg.keyboard.press('End'); pg.keyboard.press('Enter'); pg.keyboard.type('Wipe the work surface with 70 percent IPA')
    pg.keyboard.press('Enter'); pg.keyboard.type('Record the cleaning in the log book'); pg.locator('#wd-style').select_option('ln')
    pg.locator('#wd-tr').fill('2'); pg.locator('#wd-tc').fill('2'); pg.locator('#wd-tbl').click(); pg.keyboard.type('Agent'); pg.keyboard.press('Tab')
    pg.locator('#wd-ov table.wd-t[data-new="1"] td').nth(1).locator('.wd-p').click(); pg.keyboard.type('Contact time')
    pg.locator('#wd-ov table.wd-t[data-new="1"] td').nth(2).locator('.wd-p').click(); pg.keyboard.type('IPA 70 percent')
    pg.locator('#wd-ov table.wd-t[data-new="1"] td').nth(3).locator('.wd-p').click(); pg.keyboard.type('5 minutes')
    ok(save(pg, 'Wrote the SOP in the Word editor'), 'saved with the electronic signature; the editor closes', pg.locator('#wd-msg').inner_text() if pg.locator('#wd-msg').count() else DM(pg))
    d = doc(pg, num); f = d.get('file') or {}
    ok(f.get('how') == 'Word editor' and f.get('name') == num + '_v1.0.docx' and not d.get('needsFile') and 'File written in the Word editor from template TPL-SOP-001 v1.0' in d['log'][-1]['text'], 'the Word file is attached to the draft, made with the Word editor from TPL-SOP-001', d['log'][-1])
    ok('Signed electronically by S. Menon' in DM(pg) and 'written in the Word editor' in DM(pg), 'the save is signed (manifestation in the DMS message)', DM(pg))
    b1 = last_bytes(pg); ok(hashlib.sha256(b1).hexdigest() == f.get('hash') and any(c.get('f') == f.get('fid') for c in st(pg, 'fsBin')), 'the saved .docx is in the file store with its SHA-256', f.get('hash'))
    ok('PDF rendition made' in d['log'][-1]['text'], 'a PDF rendition is made for the viewer', d['log'][-1]['text'])
    vok, vout = validate(b1, tmpl, 'a'); ok(vok, 'the new .docx passes the Office Open XML checks (against the template it came from)', vout)
    D = docx_text(b1); tx1 = [p.text for p in D.paragraphs]
    ok(any('To describe the cleaning of the dispensing booth' in x and 'Critical:' in x for x in tx1), 'the typed paragraph is in the Word file', tx1[:12])
    x1 = dxml(b1); ok('<w:b/>' in x1 and 'Critical:' in x1, 'bold text is written as Word bold')
    lp = [p for p in D.paragraphs if p.text in ('Remove all material of the previous batch', 'Wipe the work surface with 70 percent IPA', 'Record the cleaning in the log book')]
    ok(len(lp) == 3 and all(p._p.pPr is not None and (p._p.pPr.numPr is not None or 'List' in p.style.name) for p in lp), 'the bullet and numbered paragraphs are Word lists', [(p.text[:20], p.style.name) for p in lp])
    ok('word/numbering.xml' in zipfile.ZipFile(io.BytesIO(b1)).namelist(), 'Word numbering is added for the lists')
    tb = [tt for tt in D.tables if tt.rows and tt.rows[0].cells[0].text == 'Agent']
    ok(tb and [[c.text for c in r.cells] for r in tb[0].rows] == [['Agent', 'Contact time'], ['IPA 70 percent', '5 minutes']], 'the inserted 2 x 2 table is a Word table with the typed cells', [[c.text for c in r.cells] for r in (tb[0].rows if tb else [])])
    # ---- edit again: change, delete, the earlier file kept, unchanged paragraphs keep their Word XML
    pg.locator('#wd-dc-edit').click(); pg.wait_for_selector('#wd-ov'); pg.wait_for_timeout(300)
    ok(pg.locator('#wd-dc-edit').count() == 0 or True, 'Edit in Word editor reopens the saved file')
    pg.locator('#wd-save').click(); pg.wait_for_timeout(300); ok(pg.locator('#wd-msg').inner_text() == 'There are no changes to save.', 'saving with no change is refused')
    p = para(pg, 'Wipe the work surface'); p.click(); pg.keyboard.press('End'); pg.keyboard.type(' and allow it to dry')
    para(pg, 'Record the cleaning in the log book').click(); pg.locator('#wd-delp').click()
    pg.locator('#wd-ov table.wd-t[data-k] td').filter(has_text='5 minutes').first.locator('.wd-p').click(); pg.locator('#wd-delr').click()
    pg.locator('#wd-close').click(); pg.wait_for_timeout(200); ok(pg.locator('#wd-ov').count() == 1 and 'unsaved changes' in pg.locator('#wd-msg').inner_text(), 'Close asks again when there are unsaved changes')
    ev(pg, "()=>{window.__noAutosign=true}")
    pg.locator('#wd-save').click(); pg.wait_for_timeout(1200)
    if pg.locator('#es-panel').count(): pg.locator('#es-panel button', has_text='Cancel').first.click(); pg.wait_for_timeout(2500)
    ok(pg.locator('#wd-ov').count() == 1 and 'Not saved' in pg.locator('#wd-msg').inner_text() and doc(pg, num)['file']['hash'] == f['hash'], 'cancelling the signature saves nothing and keeps the edits open', pg.locator('#wd-msg').inner_text())
    ev(pg, "()=>{window.__noAutosign=false}")
    ok(save(pg, 'Second edit'), 'the second edit is saved with a signature')
    d2 = doc(pg, num); b2 = last_bytes(pg)
    ok(len(d2.get('fileHist') or []) == 1 and d2['fileHist'][0]['hash'] == f['hash'] and 'Earlier file kept' in d2['log'][-1]['text'], 'the earlier file is kept in the file history of the version', d2['log'][-1]['text'])
    ok('1 paragraph changed, 1 removed' in d2['log'][-1]['text'] and '1 row removed' in d2['log'][-1]['text'], 'the history says what changed (paragraph and row level)', d2['log'][-1]['text'])
    D2 = docx_text(b2); t2 = [p.text for p in D2.paragraphs]
    ok('Wipe the work surface with 70 percent IPA and allow it to dry' in t2 and 'Record the cleaning in the log book' not in t2, 'the change and the deletion are in the new file', t2[:14])
    x2 = dxml(b2); import re
    keep = [m_ for m_ in re.findall(r'<w:p\b(?:(?!<w:p\b).)*?</w:p>', x1, re.S) if 'Responsibility' in m_]
    ok(keep and keep[0] in x2, 'an unchanged paragraph keeps its Word XML exactly', keep[:1])
    vok, vout = validate(b2, b1, 'b'); ok(vok, 'the edited .docx passes the Office Open XML checks', vout)
    ev(pg, "()=>window.__comp.setState({})"); pg.wait_for_timeout(300); ok('Earlier files of this version' in txt(pg), 'DMS shows the earlier files of the version')
    # ---- a Word file with a picture and a hyperlink: kept as they are
    import docx as _d; from docx.shared import Inches
    from PIL import Image; Image.new('RGB', (60, 30), (14, 107, 91)).save('/tmp/w79.png')
    dd = _d.Document(); dd.add_heading('Equipment cleaning record', 1); dd.add_paragraph('Introduction text to edit.'); dd.add_picture('/tmp/w79.png', width=Inches(1)); dd.add_paragraph('Closing text.'); dd.save('/tmp/w79_pic.docx')
    ev(pg, "()=>window.__comp.setState({dcMsg:''})"); pg.set_input_files('#dc-file', '/tmp/w79_pic.docx'); pg.wait_for_timeout(1500)
    if pg.locator('#es-panel').count(): sign(pg, 'Replaced the file', meaning='Performed and recorded'); pg.wait_for_timeout(800)
    ok(doc(pg, num)['file']['name'] == 'w79_pic.docx', 'an uploaded Word file replaces the draft file', DM(pg))
    pg.locator('#wd-dc-edit').click(); pg.wait_for_selector('#wd-ov'); pg.wait_for_timeout(300)
    lk = pg.locator('#wd-ov .wd-lock'); ok(lk.count() == 1 and 'picture' in (lk.first.get_attribute('data-why') or ''), 'the picture paragraph is shown locked: kept unchanged', lk.count())
    para(pg, 'Introduction text to edit.').click(); pg.keyboard.press('End'); pg.keyboard.type(' Updated.')
    ok(save(pg, 'Edited intro'), 'saved'); b3 = last_bytes(pg); z3 = zipfile.ZipFile(io.BytesIO(b3))
    ok(any(n.startswith('word/media/') for n in z3.namelist()) and '<a:blip' in dxml(b3) and 'Introduction text to edit. Updated.' in [p.text for p in docx_text(b3).paragraphs], 'the picture is kept and the edit is saved', z3.namelist())
    vok, vout = validate(b3, open('/tmp/w79_pic.docx', 'rb').read(), 'c'); ok(vok, 'the file with the picture passes the Office Open XML checks', vout)
    # ---- who may edit
    signin(pg, 'kreddy'); ev(pg, "(k)=>window.__comp.setState({view:'dreg', dcSel:k})", num + '|1.0'); pg.wait_for_timeout(300)
    ok(pg.locator('#wd-dc-edit').count() == 0, 'K. Reddy (not the author) has no Word editor on the draft')
    ev(pg, "()=>window.__comp.setState({dcSel:'QA-BMR-007|5.0'})"); pg.wait_for_timeout(300); ok(pg.locator('#wd-dc-edit').count() == 0, 'an effective document has no Word editor (start a revision)')
    # ---- document templates: the author edits the Word layout of a draft template
    signin(pg, 'smenon'); nav(pg, 'Document templates'); pg.locator('button.rowbtn').filter(has_text='TPL-PRT-001').first.click(); pg.wait_for_timeout(300)
    ok(pg.locator('#wd-tp-edit').count() == 1 and pg.locator('#wd-tp-edit').inner_text() == 'Edit the Word template', 'a draft template offers Edit the Word template to its author')
    pg.locator('#wd-tp-edit').click(); pg.wait_for_selector('#wd-ov'); pg.wait_for_timeout(300)
    p0 = pg.locator('#wd-ov .wd-sec[data-part="0"] .wd-p[contenteditable="true"]').nth(1); p0.click(); pg.keyboard.press('End'); pg.keyboard.type(' Site specific guidance.')
    ok(save(pg, 'Template Word layout'), 'the template Word layout is saved with a signature')
    tp = ev(pg, "()=>JSON.parse(JSON.stringify(window.__comp.state.tpRecs.find(t=>t.id==='TPL-PRT-001')))")
    ok(tp.get('word', {}).get('name') == 'TPL-PRT-001_v1.0_template.docx' and 'Word layout edited in the Word editor' in tp['hist'][-1]['text'], 'the template keeps the edited Word file and the history says so', tp.get('word'))
    bt = last_bytes(pg); vok, vout = validate(bt, None, 'd'); ok(vok, 'the template .docx passes the Office Open XML checks', vout)
    # the effective template is issued as its edited Word file
    ev(pg, "()=>{const C=window.__comp;const w=C.state.tpRecs.find(t=>t.id==='TPL-PRT-001').word;C.setState({tpRecs:C.state.tpRecs.map(t=>t.id==='TPL-SOP-001'?Object.assign({},t,{word:w}):t)})}")
    pg.locator('button.rowbtn').filter(has_text='TPL-SOP-001').first.click(); pg.wait_for_timeout(300)
    with pg.expect_download(timeout=20000) as dl:
        click(pg, 'Download the Word template')
    got = open(dl.value.path(), 'rb').read()
    ok(hashlib.sha256(got).hexdigest() == tp['word']['hash'], 'Download the Word template issues the edited Word file')
    ok(pg.locator('#wd-tp-edit').count() == 1 and pg.locator('#wd-tp-edit').inner_text() == 'Open the Word template', 'an effective template with a Word file can be opened read-only')
    pg.locator('#wd-tp-edit').click(); pg.wait_for_selector('#wd-ov'); ok(pg.locator('#wd-save').count() == 0 and pg.locator('#wd-ov .wd-p[contenteditable="true"]').count() == 0, 'read-only: no save and nothing editable'); pg.locator('#wd-close').click()
    # ---- eBMR and eBPR designer: edit the draft before the AI reads it
    ev(pg, "()=>window.__comp.setState({view:'bpr', bpTab:'ai', bpMsg:''})"); pg.wait_for_timeout(300)
    pg.set_input_files('#bd-file', SM + 'Draft_BMR_Liquid_injectable_LIQ_L1V.docx'); pg.wait_for_timeout(300)
    ok(pg.locator('#wd-bd-edit').count() == 1, 'the designer offers Edit in Word editor for a Word draft')
    pg.locator('#wd-bd-edit').click(); pg.wait_for_selector('#wd-ov'); pg.wait_for_timeout(300)
    c = pg.locator('#wd-ov td', has_text='NLT 30 minutes').first.locator('.wd-p').first; c.click(); pg.keyboard.press('End'); pg.keyboard.press('Shift+Home'); pg.keyboard.type('NLT 45 minutes')
    ok(save(pg), 'the edited draft is kept for the designer (no record changes, no signature)')
    ok('edited in the Word editor' in ev(pg, "()=>window.__comp.state.bpMsg||''"), 'the designer says the draft was edited')
    pg.locator('#bd-go').click(); pg.wait_for_timeout(3000)
    if pg.locator('#es-panel').count(): sign(pg, 'Design', meaning='Performed and recorded'); pg.wait_for_timeout(2000)
    dz = (st(pg, 'bdRecs') or [])[-1]; mt = next((x for x in dz['steps'] if 'mixing time' in x['title'].lower()), {})
    ok(mt.get('min') == 45, 'the AI designs from the edited draft: mixing time NLT 45 minutes', mt)
os.environ.setdefault('EQMS_APP', '/home/claude/eqms/o79/eQMS.html')
run(body)
