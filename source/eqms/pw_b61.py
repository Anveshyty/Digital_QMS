# b61: PDF renditions at upload, in-app PDF viewer, comparison of two versions
exec(open('/home/claude/eqms/h54.py').read())
import os, hashlib, re as _re
D = '/tmp/up61/'; os.makedirs(D, exist_ok=True)
import docx, openpyxl
from PIL import Image
def mkdocx(path, v2=False):
    d = docx.Document(); d.add_heading('Cleaning of the granulator GR-01', 1)
    d.add_paragraph('Purpose: to clean the granulator after each batch so that no residue of the earlier product remains.')
    d.add_heading('Procedure', 2)
    steps = ['Switch off and isolate the granulator.', 'Remove the product residue with a vacuum cleaner.', 'Wash with purified water at 60 °C for 10 minutes.', 'Dry with filtered compressed air.']
    if v2: steps[2] = 'Wash with purified water at 70 °C for 15 minutes.'; steps.append('Record the cleaning in the equipment logbook and attach the swab result.')
    for s in steps: d.add_paragraph(s, style='List Number')
    t = d.add_table(rows=1, cols=3); t.rows[0].cells[0].text = 'Parameter'; t.rows[0].cells[1].text = 'Limit'; t.rows[0].cells[2].text = 'Method'
    for r in [('Visual', 'Clean, no residue', 'Inspection'), ('Swab', '≤ 10 ppm' if not v2 else '≤ 5 ppm', 'HPLC')]:
        c = t.add_row().cells; c[0].text, c[1].text, c[2].text = r
    d.save(path)
mkdocx(D + 'gr01.docx'); mkdocx(D + 'gr01_v2.docx', True)
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Results'; ws.append(['Sample', 'Assay %', 'Result'])
for i in range(1, 6): ws.append(['S-%03d' % i, 98.5 + i / 10, 'Complies'])
ws2 = wb.create_sheet('Limits'); ws2.append(['Test', 'Limit']); ws2.append(['Assay', '95.0 to 105.0 %']); wb.save(D + 'results.xlsx')
im = Image.new('RGB', (800, 500), (240, 245, 240))
from PIL import ImageDraw; dr = ImageDraw.Draw(im); dr.rectangle([50, 50, 750, 450], outline=(14, 107, 91), width=8); dr.text((100, 100), 'Balance printout 12.345 g', fill=(0, 0, 0)); im.save(D + 'printout.png')
open(D + 'note.txt', 'w').write('Line one of the note\nLine two: temperature 21.5 °C\n')
open(D + 'old.doc', 'wb').write(bytes([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]) + os.urandom(3000))
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def M(pg, k): return pg.evaluate("(k)=>window.__comp.state[k]||''", k)
def wait(pg, sel, t=30000):
    try: pg.wait_for_selector(sel, timeout=t); return True
    except Exception: return False
def closepv(pg):
    if pg.locator('#pv-close').count(): pg.locator('#pv-close').click(); pg.wait_for_timeout(200)
def body(pg):
    # ---------- converter unit checks
    r = ev(pg, """async()=>{const c=window.__comp; const p=await c.cvPdf({title:'T', foot:'F', blocks:[{k:'h',t:'Heading ≤ β',lvl:1},{k:'p',t:'Hello (world) \\\\ 21.5 °C'},{k:'tbl',rows:[['a','b'],['1','2']]}]});
      const s=new TextDecoder('latin1').decode(p.u8); const d=c.cvCompare(['Step one','Wash at 60 C for 10 minutes','Dry','Record'],['Step one','Wash at 70 C for 15 minutes','Dry','Record','Sign']);
      return {head:s.slice(0,8), eof:s.trim().endsWith('%%EOF'), pages:p.pages, d:[d.add,d.del,d.chg,d.same]}}""")
    ok(r['head'] == '%PDF-1.4' and r['eof'] and r['pages'] == 1, 'PDF writer makes a valid one-page PDF', r)
    ok(r['d'] == [1, 0, 1, 3], 'line comparison: 1 added, 1 changed, 3 unchanged', r['d'])
    # ---------- example document: view and compare (DMS)
    signin(pg, 'headqa'); nav(pg, 'DMS'); ev(pg, "()=>window.__comp.setState({dcSel:'SOP-QA-GEN-014|4.0', dcMode:'view'})"); pg.wait_for_timeout(500)
    ok(pg.locator('#dc-pv-view').count() == 1 and pg.locator('#dc-pv-cmp').count() == 1, 'Documents: View and Compare versions offered for a document with two versions')
    pg.locator('#dc-pv-view').click(); ok(wait(pg, '#pv-pg-1 img'), 'viewer opens and shows page 1 inside the app')
    pg.wait_for_timeout(500)
    t = txt(pg, '#pv-panel'); ok('Example content' in t and 'SOP-QA-GEN-014 v4.0' in t, 'viewer: title and how the PDF was made are shown', t[:300])
    ok('Viewed on screen by Head of QA' in txt(pg, '#pv-stamp'), 'viewer: on-screen stamp with name, date and time')
    src = pg.locator('#pv-pg-1 img').get_attribute('src'); ok(src.startswith('data:image/jpeg') and len(src) > 20000, 'viewer: page rendered by the embedded PDF engine', len(src))
    z0 = txt(pg, '#pv-zoom'); pg.get_by_role('button', name='Zoom in').click(); pg.wait_for_timeout(200); ok(txt(pg, '#pv-zoom') == '125%' and z0 == '100%', 'viewer: zoom in')
    ok(pg.locator('#pv-dl').count() == 0, 'viewer: no download of an example record (no file stored)')
    closepv(pg); ok(pg.locator('#pv-panel').count() == 0, 'viewer closes')
    n0 = ev(pg, "()=>(window.__comp.state.pvLog||[]).length"); ok(n0 >= 1, 'view recorded in the access log', n0)
    pg.locator('#dc-pv-cmp').click(); ok(wait(pg, '#cmp-sum'), 'comparison window opens and compares')
    t = txt(pg, '#cmp-panel'); m = _re.search(r'(\d+) added.*?(\d+) removed.*?(\d+) changed.*?(\d+) unchanged', t.replace('\n', ' '))
    ok(m and int(m.group(1)) >= 1 and int(m.group(3)) >= 2 and int(m.group(4)) >= 10, 'v3.0 against v4.0: lines added, changed and unchanged counted', m.groups() if m else t[:500])
    ok('v3.0' in txt(pg, '#cmp-meta') and 'v4.0' in txt(pg, '#cmp-meta'), 'version details side by side')
    ok('within one working day of identifying the event' in t, 'the changed procedure step is listed')
    ok(pg.locator('#cmp-rows span[style*="line-through"]').count() >= 1 and pg.locator('#cmp-rows span[style*="D9F0E1"]').count() >= 1, 'changed words marked (removed and added)')
    rows_only = pg.locator('.cmp-row').count(); pg.locator('#cmp-only').click(); pg.wait_for_timeout(300); rows_all = pg.locator('.cmp-row').count()
    ok(rows_all > rows_only, 'Show the whole text shows the unchanged lines too', [rows_only, rows_all])
    a = ev(pg, "()=>(window.__comp.auditLive||[]).filter(x=>/compared with/.test(x.text||x.msg||JSON.stringify(x))).length"); ok(a >= 1, 'comparison recorded in the audit trail', a)
    with pg.expect_download() as dl: pg.locator('#cmp-rep').click()
    b = open(dl.value.path(), 'rb').read(); ok(b[:5] == b'%PDF-' and dl.value.suggested_filename.endswith('.pdf'), 'comparison report downloaded as PDF', dl.value.suggested_filename)
    pg.select_option('#cmp-a', index=0); pg.wait_for_timeout(300); ok('Select two different versions' in txt(pg, '#cmp-panel') or pg.locator('#cmp-err').count() == 1, 'same version twice: refused')
    pg.locator('#cmp-close').click(); pg.wait_for_timeout(200)
    # ---------- Library viewer
    ev(pg, "()=>window.__comp.vsOpen('SOP-QA-GEN-014-A01|2.0')"); pg.wait_for_timeout(500)
    ok(pg.locator('#vl-pdf').count() == 1 and pg.locator('#vl-cmp').count() == 1, 'Library: View PDF and Compare versions')
    pg.locator('#vl-cmp').click(); ok(wait(pg, '#cmp-sum'), 'Library: format v1.0 and v2.0 compared'); t = txt(pg, '#cmp-panel'); ok('Checked by (second person)' in t, 'added row of the format shown', t[:300]); pg.locator('#cmp-close').click(); pg.wait_for_timeout(200)
    pg.locator('#vl-pdf').click(); ok(wait(pg, '#pv-pg-1 img'), 'Library: View PDF opens'); closepv(pg)
    pg.locator('#vd-panel').get_by_role('button', name='Access log').click(); pg.wait_for_timeout(200); ok('Viewed' in txt(pg, '#vd-panel') and 'Compared v1.0' in txt(pg, '#vd-panel'), 'Library: Access log lists views and comparisons', txt(pg, '#vd-panel')[:300])
    # ---------- upload: Word converted to PDF at upload, viewed in the app
    signin(pg, 'arao'); nav(pg, 'DMS'); click(pg, 'New document'); pg.wait_for_timeout(400)
    fill(pg, '#dc-title', 'Cleaning of the granulator')
    for i in (1, 2):
        sid = 'dc-sub' + str(i)
        if pg.locator('#' + sid).count(): pg.select_option('#' + sid, index=1); pg.wait_for_timeout(150)
    pg.set_input_files('#dc-nfile', D + 'gr01.docx'); pg.wait_for_timeout(1500); click(pg, 'Create draft'); pg.wait_for_timeout(700)
    k = ev(pg, "()=>window.__comp.state.dcSel"); f = ev(pg, "(k)=>JSON.parse(JSON.stringify((window.__comp.state.dcDocs.find(d=>d.num+'|'+d.ver===k)||{}).file||null))", k)
    rp = ev(pg, "(f)=>window.__comp.state.fsBin.filter(c=>c.f===f+'-PDF').map(c=>({h:c.h,cv:c.cv,pg:c.pg,src:c.src}))", f['fid'])
    ok(len(rp) >= 1 and rp[0]['src'] == f['fid'] and 'Word' in rp[0]['cv'], 'Word file: PDF rendition made at upload and kept with the original', rp[:1])
    ok(ev(pg, "(f)=>window.__comp.state.fsBin.filter(c=>c.f===f).length", f['fid']) >= 1, 'original Word file kept unchanged beside it')
    pg.locator('#dc-pv-view').click(); ok(wait(pg, '#pv-pg-1 img'), 'Word file opens in the viewer as PDF'); pg.wait_for_timeout(300)
    t = txt(pg, '#pv-panel'); ok('Converted from Word' in t and 'rendition SHA-256 verified' in t and 'DRAFT' in t, 'viewer: rendition kind, checksums verified, draft watermark', t[:400])
    ok(pg.locator('#pv-dl').count() == 1, 'viewer: Download original offered for a stored file')
    closepv(pg)
    tx = ev(pg, "async(k)=>{const c=window.__comp;const d=c.state.dcDocs.find(x=>x.num+'|'+x.ver===k);const r=await c.pvTextOf(c.dcPvSrc(d));return r.lines}", k)
    ok(any('Cleaning of the granulator GR-01' in l for l in tx) and any('60' in l and 'purified water' in l for l in tx) and any('10 ppm' in l for l in tx), 'rendition keeps the heading, the steps and the table', tx[:12])
    # compare two uploaded Word versions through the same engine
    r = ev(pg, """async(k)=>{const c=window.__comp; const inp=document.createElement('input'); return true}""", k)
    # ---------- attachments: View beside Download (deviation)
    did = ev(pg, "()=>{const c=window.__comp;const d=c.state.dvRecs.find(x=>x.status==='Draft'&&x.by==='A. Rao');return d.id}"); nav(pg, 'Deviations'); ev(pg, "(i)=>window.__comp.setState({dvSel:i})", did); pg.wait_for_timeout(400)
    pg.set_input_files('#dv-file', [D + 'results.xlsx', D + 'printout.png', D + 'note.txt', D + 'old.doc']); pg.wait_for_timeout(2500)
    m0 = M(pg, 'dvMsg'); ok('files added' in m0 or 'file' in m0, 'deviation: Excel, image, text and old Word files added', m0)
    nv = pg.get_by_role('button', name='View', exact=True).count(); ok(nv >= 4, 'View button beside each attached file', nv)
    fl = ev(pg, "(i)=>JSON.parse(JSON.stringify(window.__comp.state.dvRecs.find(x=>x.id===i).files.slice(-4)))", did)
    def viewf(name):
        ev(pg, "([i,n])=>{const c=window.__comp;const f=c.state.dvRecs.find(x=>x.id===i).files.find(x=>x.name===n);c.pvOpen(c.pvSrc(f,f.name,{mod:'Attachments'}))}", [did, name])
    viewf('results.xlsx'); ok(wait(pg, '#pv-pg-1 img'), 'Excel workbook shown as PDF'); ok('Converted from Excel' in txt(pg, '#pv-how'), 'Excel: how it was converted'); closepv(pg)
    tx = ev(pg, "async([i])=>{const c=window.__comp;const f=c.state.dvRecs.find(x=>x.id===i).files.find(x=>x.name==='results.xlsx');return (await c.pvTextOf(c.pvSrc(f))).lines}", [did])
    ok(any('S-003' in l for l in tx) and any('Assay 95.0 to 105.0' in l for l in tx), 'Excel: every sheet with its cells (b72: printed as Excel prints it, sheet names only when the sheet header asks)', tx[:10])
    viewf('printout.png'); ok(wait(pg, '#pv-pg-1 img'), 'image shown as PDF'); ok('PNG image' in txt(pg, '#pv-how'), 'image: converted from PNG'); closepv(pg)
    viewf('note.txt'); ok(wait(pg, '#pv-pg-1 img'), 'text file shown as PDF'); closepv(pg)
    viewf('old.doc'); ok(wait(pg, '#pv-err'), 'old .doc: no rendition, reason shown'); ok('cannot be converted' in txt(pg, '#pv-err') and pg.locator('#pv-dl').count() == 1, 'old .doc: Download original still offered', txt(pg, '#pv-err')); closepv(pg)
    # integrity: tampered rendition refused
    x = [z for z in fl if z['name'] == 'results.xlsx'][0]
    ev(pg, "(f)=>{const c=window.__comp; c.fsMem={}; c.setState({fsBin:c.state.fsBin.map(p=>p.f===f+'-PDF'&&p.i===0?Object.assign({},p,{s:btoa('tampered!')+p.s.slice(12)}):p)})}", x['fid']); pg.wait_for_timeout(200)
    viewf('results.xlsx'); ok(wait(pg, '#pv-err'), 'tampered rendition: not shown'); ok('integrity check' in txt(pg, '#pv-err'), 'tampered rendition: integrity message', txt(pg, '#pv-err')); closepv(pg)
    # ---------- original PDF shown as uploaded; renditions survive a reload (records through JSON)
    ev(pg, "()=>{const c=window.__comp;c.fsMem={};c.setState({fsBin:JSON.parse(JSON.stringify(c.state.fsBin))})}")
    viewf('printout.png'); ok(wait(pg, '#pv-pg-1 img'), 'after a reload the kept rendition still opens'); closepv(pg)
    logs = ev(pg, "()=>(window.__comp.state.pvLog||[]).map(l=>l.act)"); ok(logs.count('Viewed') >= 6, 'access log keeps each view', len(logs))
run(body)
