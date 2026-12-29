# b74: database side of the b73 fixes, in the app: SQL tables, rendition details, how comments were placed, SQL Server export
exec(open('/home/claude/eqms/h54.py').read())
import base64, re as _re, json
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def doc(pg, k): return ev(pg, "(k)=>{const d=window.__comp.state.dcDocs.find(x=>x.num+'|'+x.ver===k); return JSON.parse(JSON.stringify(d))}", k)
def tbl(pg, name): return ev(pg, "(n)=>{const C=window.__comp; const M=C.sbModel(C.state); const t=M.tables.find(x=>x.table===n); return t? {cols:t.cols.map(c=>c.name), rows:t.rows} : null}", name)
def body(pg):
    signin(pg, 'headqa')
    # rendition details stored with the rendition parts
    u = base64.b64encode(open('/tmp/tst/f/wide_table.docx', 'rb').read()).decode()
    r = ev(pg, """async (u)=>{const C=window.__comp; const b=Uint8Array.from(atob(u),c=>c.charCodeAt(0)); const f=new File([b],'wide_table.docx',{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}); const tk=await C.fsTake(f,{}); const p=C.fsStore([tk]); C.setState(p); const part=(p.fsBin||[]).find(x=>/-PDF$/.test(x.f)&&x.i===0); return {eng:part.eng, dpi:part.dpi, fit:part.fit, ms:part.ms, by:part.by, at:part.at, pg:part.pg, src:part.src, f:part.f}}""", u)
    ok(r['eng'] == 'browser' and r['dpi'] == 144 and r['fit'] == 1 and r['pg'] == 1 and r['by'] == 'Head of QA' and r['ms'] > 0 and r['at'], 'b74: rendition part keeps engine, resolution, tables fitted, time, who and when', r)
    t = tbl(pg, 'document_renditions'); row = [x for x in t['rows'] if x[0] == r['f']]
    ok(t and row and row[0][4] == 'browser' and row[0][5] == 144 and row[0][9] == 1 and row[0][1] == r['src'], 'b74: SQL table document_renditions lists the rendition', row[:1])
    t = tbl(pg, 'file_store')
    ok(t and all(c in t['cols'] for c in ['source_file_id', 'rendition_engine', 'rendition_dpi', 'tables_fitted', 'convert_ms', 'rendition_note']), 'b74: file_store has the rendition columns', t['cols'][-9:] if t else None)
    # visibility table
    t = tbl(pg, 'document_visibility'); n_all = ev(pg, "()=>window.__comp.state.dcDocs.length")
    eff = ev(pg, "()=>{const C=window.__comp; const H=C.dmsH(); return C.state.dcDocs.filter(d=>H.released(d)).map(d=>d.num+'|'+d.ver).sort()}")
    ok(t and len(t['rows']) == n_all and sorted(x[0] for x in t['rows'] if x[7] == 1) == eff, 'b74: document_visibility marks the effective versions as the DMS does (%d of %d)' % (len(eff), n_all))
    # keyboard comment recorded as keyboard
    K = 'SOP-QA-GEN-014-A01|2.0'; nav(pg, 'DMS'); ev(pg, "(k)=>window.__comp.setState({dcSel:k, dcMode:'view', dcMsg:''})", K); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='View', exact=True).first.click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000); pg.wait_for_timeout(500)
    pg.locator('#pv-cm-place').focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(300); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(100); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    pg.locator('#pv-cm-text').fill('Placed with the keyboard for the database check'); pg.locator('#pv-cm-text').dispatch_event('change'); pg.locator('#pv-cm-add').click(); pg.wait_for_timeout(500)
    if pg.locator('#es-panel').count(): sign(pg, meaning='Authored and submitted', comment='Keyboard comment')
    pg.wait_for_timeout(500)
    b = pg.locator('#pv-pg-1 img').bounding_box(); pg.locator('#pv-cm-place').click(); pg.wait_for_timeout(200); pg.mouse.click(b['x'] + b['width'] * 0.3, b['y'] + b['height'] * 0.6); pg.wait_for_timeout(600)
    pg.locator('#pv-cm-text').fill('Placed with the pointer for the database check'); pg.locator('#pv-cm-text').dispatch_event('change'); pg.locator('#pv-cm-add').click(); pg.wait_for_timeout(500)
    if pg.locator('#es-panel').count(): sign(pg, meaning='Authored and submitted', comment='Pointer comment')
    pg.locator('#pv-cm-gen').click(); pg.wait_for_timeout(200); pg.locator('#pv-cm-text').fill('General comment for the database check'); pg.locator('#pv-cm-text').dispatch_event('change'); pg.locator('#pv-cm-add').click(); pg.wait_for_timeout(500)
    if pg.locator('#es-panel').count(): sign(pg, meaning='Authored and submitted', comment='General comment')
    pg.wait_for_timeout(500); pg.locator('#pv-close').click(); pg.wait_for_timeout(300)
    c = doc(pg, K)['comments']; via = {x['text'].split(' for')[0]: x.get('via') for x in c}
    ok(via.get('Placed with the keyboard') == 'keyboard' and via.get('Placed with the pointer') == 'pointer' and via.get('General comment') == 'general', 'b74: each comment records how it was placed', via)
    t = tbl(pg, 'document_comments'); pw = {x[11].split(' for')[0]: x[9] for x in t['rows'] if x[1] + '|' + x[2] == K}
    ok(pw.get('Placed with the keyboard') == 'keyboard' and pw.get('General comment') == 'general', 'b74: SQL table document_comments has placed_with', pw)
    # SQL Server export carries the auditor rule
    M = ev(pg, "()=>{const C=window.__comp; const M=C.sbModel(C.state); return C.sbTsql('ddl', M, 'Head of QA')}")
    ok('CREATE VIEW [eqms].[documents_effective]' in M and 'DENY SELECT ON [eqms].[documents] TO [eqms_auditor];' in M and 'GRANT SELECT ON [eqms].[document_comments_effective] TO [eqms_auditor];' in M and 'DENY SELECT ON [eqms].[users] TO [eqms_auditor];' in M, 'b74: the SQL Server export lets auditors read effective documents only')
    ok('[document_renditions]' in M and '[document_visibility]' in M and '[placed_with]' in M, 'b74: the export creates document_visibility, document_comments and document_renditions')
    D = ev(pg, "()=>{const C=window.__comp; const M=C.sbModel(C.state); return C.sbTsql('data', M, 'Head of QA')}")
    ok("INSERT INTO [eqms].[document_visibility]" in D and "INSERT INTO [eqms].[document_renditions]" in D, 'b74: the data script fills the new tables')
    # the auditor's SQL model (not openable on the page) follows the rule
    signin(pg, 'auditor')
    t = tbl(pg, 'document_visibility'); ok(t and all(x[7] == 1 for x in t['rows']) and len(t['rows']) == len(eff), 'b74: for the auditor document_visibility lists effective versions only')
    t = tbl(pg, 'document_comments'); ok(t is not None and all(x[1] + '|' + x[2] in eff for x in t['rows']), 'b74: and document_comments only comments of effective versions')
run(body)
