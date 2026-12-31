# b78: upload a draft BMR or BPR, or push it from DMS; AI designs the eBMR or eBPR; BOM mapped from approved records and linked automatically on approval
exec(open('/home/claude/eqms/h54.py').read())
import hashlib, json, os
SM = '/home/claude/eqms/samples78/'
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def st(pg, k): return ev(pg, "(k)=>JSON.parse(JSON.stringify(window.__comp.state[k]===undefined?null:window.__comp.state[k]))", k)
def M(pg): return ev(pg, "()=>window.__comp.state.bpMsg||''")
def D(pg, id): return ev(pg, "(id)=>JSON.parse(JSON.stringify((window.__comp.state.bdRecs||[]).find(d=>d.id===id)||null))", id)
def MB(pg, id): return ev(pg, "(id)=>JSON.parse(JSON.stringify((window.__comp.state.bpMbr||[]).filter(m=>m.id===id).slice(-1)[0]||null))", id)
def ai(pg):
    ev(pg, "()=>window.__comp.setState({view:'bpr', bpMsg:''})"); pg.wait_for_timeout(300)
    pg.locator('button', has_text='Design from draft (AI)').first.click(); pg.wait_for_timeout(300)
def wait_n(pg, n, ms=20000):
    t = 0
    while t < ms:
        if len(st(pg, 'bdRecs') or []) >= n and not ev(pg, "()=>!!window.__comp.bdBusy"): return True
        pg.wait_for_timeout(200); t += 200
    return False
def upload(pg, f, n, kind=None):
    if kind: sel(pg, '#bd-kind', kind)
    pg.set_input_files('#bd-file', SM + f); pg.wait_for_timeout(200); pg.locator('#bd-go').click()
    ok_ = wait_n(pg, n)
    if pg.locator('#es-panel').count(): sign(pg, 'Draft uploaded for design', meaning='Performed and recorded'); ok_ = wait_n(pg, n)
    return ok_
def sha(f): return hashlib.sha256(open(SM + f, 'rb').read()).hexdigest()
def body(pg):
    signin(pg, 'smenon'); ai(pg)
    t = txt(pg)
    ok('Design an eBMR or eBPR from a draft document' in t and pg.locator('#bd-file').count() == 1, 'eBMR and eBPR has the tab Design from draft (AI) with the upload')
    ok('built-in designer' in t.lower(), 'the page says which AI designs the record (built-in designer in the downloaded file)')
    # ---- interlocks before a file is chosen
    pg.locator('#bd-go').click(); pg.wait_for_timeout(300); ok(M(pg).startswith('Blocked. Choose the draft'), 'Design with AI is blocked until a file is chosen', M(pg))
    open('/tmp/bad.xlsx', 'wb').write(b'PK\x03\x04' + b'0' * 200)
    pg.set_input_files('#bd-file', '/tmp/bad.xlsx'); pg.wait_for_timeout(200); pg.locator('#bd-go').click(); pg.wait_for_timeout(600)
    ok(M(pg).startswith('Blocked.') and 'not an allowed file type' in M(pg), 'other file types are refused (Word, PDF or text only)', M(pg))
    # ---- upload the Word draft of a BMR
    f1 = 'Draft_BMR_Liquid_injectable_LIQ_L1V.docx'
    ok(upload(pg, f1, 1), 'the Word draft is designed', M(pg))
    d = D(pg, 'BRD-2026-0001') or {}
    ok(d.get('kind') == 'eBMR' and d.get('engine') == 'Built-in designer' and d.get('status') == 'Proposed', 'BRD-2026-0001 is a proposed eBMR made by the built-in designer', {k: d.get(k) for k in ['kind', 'engine', 'status']})
    ok(d.get('product') == 'Liquid injectable, vial' and d.get('pcode') == 'LIQ' and d.get('line') == 'L1V' and d.get('minY') == 95 and d.get('std') == 100, 'header fields read: product, product code LIQ, line L1V, minimum yield 95, batch 100', {k: d.get(k) for k in ['product', 'pcode', 'line', 'minY', 'std']})
    ok(d.get('title') == 'Batch manufacturing record for Liquid injectable, vial', 'the title drops DRAFT and names the product', d.get('title'))
    S = d.get('steps') or []
    ok(len(S) == 13, '13 steps proposed from the tables and the numbered paragraphs', len(S))
    by = {x['title'][:30]: x for x in S}
    lc = S[0]; ok(lc['t'] == 'check' and lc['crit'] and lc['sec'] == '01 Line clearance' and lc['chk'] == 'IPQA', 'line clearance: confirmation, critical, checked by IPQA, in section 01', lc)
    w = next((x for x in S if x['t'] == 'material'), {}); ok(w.get('mat') == 'MAT-0002' and w.get('theo') == 0.9 and w.get('tol') == 2 and w.get('unit') == 'kg' and w.get('who') == 'WH', 'dispensing: material weighing of sodium chloride MAT-0002, 0.9 kg ± 2 percent, done by the warehouse', w)
    ph = next((x for x in S if 'pH' in x['title']), {}); ok(ph.get('t') == 'value' and ph.get('min') == 6.8 and ph.get('max') == 7.2 and ph.get('unit') == 'pH', 'pH check: number with limits 6.8 to 7.2', ph)
    eq = next((x for x in S if x['t'] == 'equip'), {}); ok(eq.get('opts') == ['PF-MVL-2002'], 'equipment step allows only the registered vessel PF-MVL-2002', eq)
    fi = next((x for x in S if 'integrity' in x['title']), {}); ok(fi.get('t') == 'value' and fi.get('min') == 3.2 and fi.get('crit') and fi.get('chk') == 'IPQA', 'filter integrity from a numbered paragraph: NLT 3.2 bar, critical, checked by IPQA', fi)
    yl = next((x for x in S if 'yield' in x['title'].lower()), {}); ok(yl.get('min') == 95 and yl.get('max') == 100 and yl.get('unit') == 'percent' and yl.get('crit'), 'yield: 95 to 100 percent, critical', yl)
    mp = d.get('map') or {}; ok(mp.get('bomId') == '' and (mp.get('bomAuto') or {}).get('id') == 'BOM-LIQ-L1V-001' and 'linked to the master record automatically when QA approves it' in mp.get('text', ''), 'BOM-LIQ-L1V-001 is still a draft: materials matched to it, linked automatically on its approval', mp.get('text'))
    rows = mp.get('rows') or []; ok(len(rows) == 3 and rows[0]['state'] == 'Mapped to a step', 'BOM lines listed with their mapping (sodium chloride mapped to the weighing step)', rows)
    ok(all(r['state'] == 'In the bill of materials' for r in mp.get('docRows', [])), 'every material listed in the draft is in the bill of materials', mp.get('docRows'))
    src = d.get('src') or {}; fb = [c for c in (st(pg, 'fsBin') or []) if c.get('f') == src.get('fid')]
    ok(src.get('hash') == sha(f1) and fb and fb[0].get('h') == sha(f1), 'the draft is kept in the file store with its SHA-256', src)
    ok('AI design from uploaded file ' + f1 in d['hist'][0]['text'] and 'Signed electronically by S. Menon' in M(pg), 'history and the signed message record the source, the AI and the result', M(pg))
    ok(pg.locator('.bd-step').count() == 13 and 'Points to check' not in txt(pg), 'the 13 proposed steps are shown for review, with no points to check', pg.locator('.bd-step').count())
    ok('What the AI read from the document' in txt(pg) and 'How the AI worked' in txt(pg), 'what the AI read and how it worked are shown (traceability)')
    # ---- review: edit step 11, leave out step 13
    pg.locator('.bd-step').nth(10).locator('button', has_text='Step 11').click(); pg.wait_for_timeout(300)
    sel(pg, '#bd-s-t', 'Number with limits'); fill(pg, '#bd-s-mi', '9000'); fill(pg, '#bd-s-ma', '8000'); fill(pg, '#bd-s-un', 'vials'); pg.locator('#bd-apply').click(); pg.wait_for_timeout(300)
    ok(M(pg) == 'Blocked. The lower limit is higher than the upper limit.', 'an edited step is checked: lower limit above the upper limit is refused', M(pg))
    fill(pg, '#bd-s-mi', '8000'); fill(pg, '#bd-s-ma', '9000'); pg.locator('#bd-apply').click(); pg.wait_for_timeout(300)
    W = st(pg, 'bdW') or {}; s11 = (W.get('steps') or [{}] * 11)[10]
    ok(s11.get('t') == 'value' and s11.get('min') == 8000 and s11.get('max') == 9000 and 'Edited by S. Menon.' in s11.get('notes', []), 'step 11 edited to 8000 to 9000 vials, marked as edited by S. Menon', s11)
    pg.locator('.bd-step').nth(12).locator('button.chip').click(); pg.wait_for_timeout(300)
    W = st(pg, 'bdW') or {}; ok(sum(1 for x in W['steps'] if x['inc']) == 12, 'step 13 left out: 12 steps included', [x['inc'] for x in W['steps']])
    # ---- create the draft master record: interlocks and the signature
    fill(pg, '#bd-miny', ''); pg.locator('#bd-create').click(); pg.wait_for_timeout(300); ok(M(pg).startswith('Blocked. Enter the minimum yield'), 'the minimum yield must be set', M(pg)); fill(pg, '#bd-miny', '95')
    pg.locator('#bd-create').click(); settle(pg, ['#es-panel'], 3000); mo = ev(pg, "()=>Array.from(document.querySelectorAll('#es-m option')).map(o=>o.textContent.trim()).filter(t=>t&&!/^Select/.test(t))")
    ok(mo == ['Reviewed and found suitable'], 'the signature panel offers only the meaning Reviewed and found suitable', mo)
    fill(pg, '#es-c', 'ok'); fill(pg, '#es-p', 'Sign@2026'); pg.locator('#es-sign').click(); pg.wait_for_timeout(400)
    ok(pg.locator('#es-panel').count() == 1 and len(st(pg, 'bpMbr')) == 5, 'a comment of at least five characters is required', ev(pg, "()=>window.__comp.state.esErr||''") or M(pg))
    ok(sign(pg, 'Checked every step against the draft', meaning='Reviewed and found suitable'), 'S. Menon signs: Reviewed and found suitable', M(pg))
    m = (st(pg, 'bpMbr') or [])[-1]
    ok(m['id'].startswith('LIQ-BMR-L1V-') and m['ver'] == '1.0' and m['status'] == 'Draft' and m['by'] == 'S. Menon' and m['aiDesign'] == 'BRD-2026-0001' and len(m['steps']) == 12, 'draft master record ' + m['id'] + ' created with the 12 included steps', {k: m.get(k) for k in ['id', 'status', 'by', 'aiDesign']})
    ok(m['bomId'] == '' and (m.get('bomAuto') or {}).get('id') == 'BOM-LIQ-L1V-001' and m['srcDoc']['hash'] == sha(f1), 'the master record keeps the source file and waits for BOM-LIQ-L1V-001', m.get('bomAuto'))
    ok(m['sigs'][0]['meaning'] == 'Reviewed and found suitable' and [x['mat'] for x in m['steps'] if x['t'] == 'material'] == ['MAT-0002'], 'the signature and the mapped weighing step are in the master record', m['sigs'][0])
    d = D(pg, 'BRD-2026-0001'); ok(d['status'] == 'Master record created' and d['mbr'] == m['id'] + ' v1.0', 'the design is closed as Master record created', d['status'])
    pg.locator('#bd-title').count() and ok(pg.locator('#bd-create').count() == 0, 'a closed design cannot be changed or used again')
    mid = m['id']
    # ---- push a batch record from DMS
    ev(pg, "()=>window.__comp.setState({view:'dreg', dcSel:'SOP-QA-GEN-014|4.0', dcMsg:''})"); pg.wait_for_timeout(400)
    ok(pg.locator('#bd-push').count() == 0, 'an SOP has no Push to eBMR / eBPR button')
    ev(pg, "()=>window.__comp.setState({dcSel:'QA-BMR-007|5.0'})"); pg.wait_for_timeout(400)
    ok(pg.locator('#bd-push').count() == 1, 'a batch record in DMS has Push to eBMR / eBPR')
    pg.locator('#bd-push').click(); ok_ = wait_n(pg, 2)
    if pg.locator('#es-panel').count(): sign(pg, 'Pushed from DMS', meaning='Performed and recorded'); ok_ = wait_n(pg, 2)
    d2 = D(pg, 'BRD-2026-0002') or {}
    ok(ok_ and d2.get('src', {}).get('dms', {}).get('num') == 'QA-BMR-007' and d2.get('src', {}).get('how') == 'DMS' and d2.get('kind') == 'eBMR' and len(d2.get('steps', [])) >= 9, 'QA-BMR-007 v5.0 pushed from DMS and designed as BRD-2026-0002', d2.get('src'))
    ok(st(pg, 'view') == 'bpr' and st(pg, 'bpTab') == 'ai' and st(pg, 'bdSel') == 'BRD-2026-0002', 'the push opens the design in eBMR and eBPR')
    doc = ev(pg, "()=>JSON.parse(JSON.stringify(window.__comp.state.dcDocs.find(d=>d.num==='QA-BMR-007'&&d.ver==='5.0')))")
    ok(any('Pushed to eBMR and eBPR: AI design BRD-2026-0002' in l['text'] for l in doc['log']), 'the DMS document log records the push', doc['log'][-1])
    ev(pg, "()=>window.__comp.setState({view:'dreg', dcSel:'QA-BMR-007|5.0'})"); pg.wait_for_timeout(300); ok('BRD-2026-0002 (Proposed)' in txt(pg), 'the DMS document shows the design made from it')
    # ---- the PDF draft: effective BOM, missing dispensing line added from the BOM
    ai(pg); f3 = 'Draft_BMR_Media_fill_APS_L2P.pdf'; ok(upload(pg, f3, 3), 'the PDF draft is designed', M(pg))
    d3 = D(pg, 'BRD-2026-0003') or {}; m3 = d3.get('map') or {}
    ok(d3.get('pcode') == 'APS' and d3.get('line') == 'L2P' and m3.get('bomId') == 'BOM-APS-L2P-001' and m3.get('bomVer') == '1.0', 'mapped to BOM-APS-L2P-001 v1.0, the effective bill of materials for APS on L2P', m3.get('text'))
    S3 = d3.get('steps') or []; mats = {x['mat']: x for x in S3 if x['t'] == 'material'}
    ph3 = next((x for x in S3 if 'pH' in x['title']), {}); ok(len(S3) == 7 and S3[0]['title'] == 'Line clearance of the dispensing area and booth' and ph3.get('min') == 7.1 and ph3.get('max') == 7.5 and mats.get('MAT-0006', {}).get('tol') == 1, 'PDF tables read column by column: 7 steps, pH 7.1 to 7.5, tolerance 1 percent from the draft', [(x['title'], x['t']) for x in S3])
    ok(mats.get('MAT-0006', {}).get('theo') == 0.6 and mats.get('MAT-0008', {}).get('theo') == 4 and mats.get('MAT-0008', {}).get('unit') == 'g', 'Soyabean HiVeg medium (MAT-0006) and sodium hydroxide (MAT-0008) mapped to their BOM lines', list(mats))
    hc = mats.get('MAT-0007', {}); ok(hc.get('added') and hc.get('conf') == 'BOM' and hc.get('theo') == 8.5 and 'Added from BOM line 2' in ' '.join(hc.get('notes', [])), 'hydrochloric acid, a dispensing line of the approved BOM not weighed in the draft, is added as a step and marked', hc)
    ok(sum(1 for r in m3.get('rows', []) if r['state'] in ('Mapped to a step', 'Added as a step')) == 3, 'the three dispensing lines of the BOM are covered', m3.get('rows'))
    # ---- the BPR: no BOM for LIQ on PK1
    f4 = 'Draft_BPR_Vial_packaging_LIQ_PK1.docx'; ok(upload(pg, f4, 4), 'the Word draft of a BPR is designed', M(pg))
    d4 = D(pg, 'BRD-2026-0004') or {}; S4 = d4.get('steps') or []
    ok(d4.get('kind') == 'eBPR' and d4.get('line') == 'PK1' and (d4.get('map') or {}).get('bomAuto', {}).get('id') == '' and 'linked automatically' in (d4.get('map') or {}).get('text', ''), 'eBPR on PK1: no bill of materials yet, one is linked automatically when approved', (d4.get('map') or {}).get('text'))
    ok([x['t'] for x in S4] == ['check', 'select', 'value', 'select', 'value', 'value', 'text'] and S4[1]['opts'] == ['Complies', 'Does not comply'] and S4[3]['opts'] == ['Yes', 'No'] and S4[2]['min'] == 118 and S4[2]['max'] == 126, 'BPR steps: line clearance, Complies dropdown, carton weight 118 to 126 g, Yes / No, cartons, yield, observations', [(x['t'], x.get('opts')) for x in S4])
    # discard, signed
    pg.locator('#bd-discard').click(); ok(sign(pg, 'Wrong packing line in the draft', meaning='Reviewed and returned'), 'the design is discarded with a signature and a reason', M(pg))
    ok(D(pg, 'BRD-2026-0004')['status'] == 'Discarded' and pg.locator('#bd-create').count() == 0, 'a discarded design cannot be used')
    # ---- Claude: the proposal is checked by the same rules; a broken reply falls back to the built-in designer
    ev(pg, """()=>{const C=window.__comp; C.__b=C.agBrainOf; C.__l=C.tzAiLlm; C.agBrainOf=()=> 'claude'; C.tzAiLlm=async()=>({model:'Claude (test stub)', text: JSON.stringify({kind:'eBMR',title:'Bulk solution',product:'Liquid injectable, vial',productCode:'LIQ',line:'L1V',stdBatch:'100',minYield:'95',sections:[{name:'01 Line clearance',steps:[{title:'Line clearance',instruction:'Confirm the room is clean.',type:'check',critical:true,doneBy:'PF',checkedBy:'IPQA'}]},{name:'02 Dispensing',steps:[{title:'Weigh sodium chloride',instruction:'Weigh sodium chloride.',type:'material',material:'Sodium chloride',theo:'0.9',unit:'kg',critical:true,doneBy:'WH'}]},{name:'03 Compounding',steps:[{title:'pH',instruction:'Check the pH.',type:'value',min:'7.2',max:'6.8',unit:'pH'},{title:'Yield',instruction:'Calculate the yield.',type:'value',min:'95',max:'100',unit:'percent',critical:true}]}],bom:[],equipment:[],warnings:['Fill volume not stated']})});}""")
    pg.set_input_files('#bd-file', SM + f1); pg.wait_for_timeout(200); pg.locator('#bd-go').click(); ok_ = wait_n(pg, 5)
    if pg.locator('#es-panel').count(): sign(pg, 'Draft uploaded for design', meaning='Performed and recorded'); ok_ = wait_n(pg, 5)
    d5 = D(pg, 'BRD-2026-0005') or {}; S5 = d5.get('steps') or []
    ok(d5.get('engine') == 'Claude' and d5.get('model') == 'Claude (test stub)' and len(S5) == 4, 'with Claude available, Claude proposes the record', {k: d5.get(k) for k in ['engine', 'model']})
    ok(S5[2]['min'] == 6.8 and S5[2]['max'] == 7.2 and 'swapped' in ' '.join(S5[2]['notes']) and S5[1]['mat'] == 'MAT-0002' and S5[1]['tol'] == 2, 'Claude output is checked: limits put in order, material mapped to the BOM, missing tolerance proposed', S5[1:3])
    ok('Fill volume not stated' in d5.get('warn', []), 'warnings from Claude are shown to the reviewer')
    ev(pg, "()=>{const C=window.__comp; C.tzAiLlm=async()=>({model:'Claude (test stub)', text:'Sorry, I cannot help with that.'});}")
    pg.set_input_files('#bd-file', SM + f1); pg.wait_for_timeout(200); pg.locator('#bd-go').click(); ok_ = wait_n(pg, 6)
    if pg.locator('#es-panel').count(): sign(pg, 'Draft uploaded for design', meaning='Performed and recorded'); ok_ = wait_n(pg, 6)
    d6 = D(pg, 'BRD-2026-0006') or {}; ok(d6.get('engine') == 'Built-in designer' and any('did not return a usable proposal' in t for t in d6.get('trace', [])), 'an unusable Claude reply falls back to the built-in designer, and the trace says so', d6.get('trace'))
    ev(pg, "()=>{const C=window.__comp; C.agBrainOf=C.__b; C.tzAiLlm=C.__l;}")
    # ---- master record workflow: QA approval waits for the BOM, which is linked automatically on its approval
    ev(pg, "(k)=>window.__comp.setState({bpTab:'mbr', bpMsel:k, bpMsg:''})", mid + '|1.0'); pg.wait_for_timeout(300)
    ok('Waiting for QA approval of BOM-LIQ-L1V-001' in txt(pg) and 'Designed from' in txt(pg), 'the master record shows where it came from and that it waits for the BOM')
    click(pg, 'Submit master record for review'); sign(pg, 'Designed from the draft, checked', meaning='Authored and submitted')
    signin(pg, 'kreddy'); ev(pg, "(k)=>window.__comp.setState({view:'bpr', bpTab:'mbr', bpMsel:k, bpMsg:''})", mid + '|1.0'); pg.wait_for_timeout(300)
    click(pg, 'Approve master record review'); sign(pg, 'Reviewed against the draft', meaning='Reviewed and found suitable')
    ok(MB(pg, mid)['status'] == 'QA approval', mid + ' reviewed by K. Reddy, waiting for QA approval', M(pg))
    signin(pg, 'headqa'); ev(pg, "(k)=>window.__comp.setState({view:'bpr', bpTab:'mbr', bpMsel:k, bpMsg:''})", mid + '|1.0'); pg.wait_for_timeout(300)
    click(pg, 'QA approval of master record'); pg.wait_for_timeout(300)
    if pg.locator('#es-panel').count(): sign(pg, 'QA approval', meaning='Approved for use')
    ok('is not approved yet: BOM-LIQ-L1V-001 v1.0 is in Draft' in M(pg) and MB(pg, mid)['status'] == 'QA approval', 'QA approval of the master record is blocked while its bill of materials is not approved', M(pg))
    # the BOM goes through its own approval
    signin(pg, 'smenon'); ev(pg, "()=>window.__comp.setState({view:'md', mdTab:'bom', mdBomSel:'BOM-LIQ-L1V-001|1.0', mdMsg:''})"); pg.wait_for_timeout(300)
    ev(pg, "()=>window.__comp.renderVals().mdBSubmit()"); pg.wait_for_timeout(300)
    if pg.locator('#es-panel').count(): sign(pg, 'BOM submitted', meaning='Authored and submitted')
    signin(pg, 'kreddy'); ev(pg, "()=>window.__comp.setState({view:'md', mdTab:'bom', mdBomSel:'BOM-LIQ-L1V-001|1.0', mdMsg:''})"); ev(pg, "()=>window.__comp.renderVals().mdBReview()"); pg.wait_for_timeout(300)
    if pg.locator('#es-panel').count(): sign(pg, 'BOM reviewed', meaning='Reviewed and found suitable')
    signin(pg, 'headqa'); ev(pg, "()=>window.__comp.setState({view:'md', mdTab:'bom', mdBomSel:'BOM-LIQ-L1V-001|1.0', mdMsg:''})"); ev(pg, "()=>window.__comp.renderVals().mdBApprove()"); pg.wait_for_timeout(300)
    if pg.locator('#es-panel').count(): sign(pg, 'BOM approved', meaning='Approved for use')
    mm = ev(pg, "()=>window.__comp.state.mdMsg||''"); m2 = MB(pg, mid)
    ok('approved by Head of QA and is now effective' in mm and 'Linked automatically to master record ' + mid in mm, 'QA approval of BOM-LIQ-L1V-001 links it automatically to ' + mid, mm)
    ok(m2['bomId'] == 'BOM-LIQ-L1V-001' and m2['bomAuto']['status'] == 'Mapped' and 'linked automatically on its QA approval' in m2['hist'][-1]['text'], 'the master record now has the BOM, with a history entry', m2['hist'][-1])
    ev(pg, "(k)=>window.__comp.setState({view:'bpr', bpTab:'mbr', bpMsel:k, bpMsg:''})", mid + '|1.0'); pg.wait_for_timeout(300)
    click(pg, 'QA approval of master record'); sign(pg, 'Approved, BOM linked', meaning='Approved for use')
    ok(MB(pg, mid)['status'] == 'Effective', mid + ' approved by QA and effective once its BOM is approved', M(pg))
    # ---- permission and reports
    signin(pg, 'auditor'); ai(pg)
    if pg.locator('#bd-file').count():
        pg.set_input_files('#bd-file', SM + f1); pg.locator('#bd-go').click(); pg.wait_for_timeout(500)
        ok('cannot design a master record' in M(pg) and len(st(pg, 'bdRecs')) == 6, 'the external auditor cannot design a master record', M(pg))
    else: ok(True, 'the external auditor cannot open eBMR and eBPR designs')
    rp = ev(pg, "()=>{const C=window.__comp; const r=(C.rptAll?C.rptAll():[]); return null}")
    sp = ev(pg, "()=>{const C=window.__comp; const s=C.sbSpec(); const t=C.sbStd78(C.state); return {bd:(s.bdRecs||[]).map(c=>c.name), mb:(s.bpMbr||[]).map(c=>c.name), rows:t[0].rows.length, table:t[0].table}}")
    ok('source_sha256' in sp['bd'] and 'bom_auto_mapping' in sp['bd'] and 'ai_design_id' in sp['mb'] and sp['table'] == 'batch_record_design_steps' and sp['rows'] >= 40, 'SQL: batch_record_designs, batch_record_design_steps and the new master record columns', sp)
def run2(body):
    run(body)
os.environ.setdefault('EQMS_APP', '/home/claude/eqms/o78/eQMS.html')
run2(body)
