# b56: eBMR MES capabilities. Fixture mode, fake clock, mocked balance (Web Serial, MT-SICS)
exec(open('/home/claude/eqms/h54.py').read())
import os, csv, tempfile
def msg(pg): return pg.evaluate("()=>window.__comp.state.bpMsg||''")
def blocked(pg, part, label): m = msg(pg); ok(m.startswith('Blocked.') and part in m, label, m)
def good(pg, part, label): m = msg(pg); ok((not m.startswith('Blocked.')) and part in m, label, m)
def ST(pg, expr): return pg.evaluate("()=>{const s=window.__comp.state;return JSON.parse(JSON.stringify(" + expr + "))}")
def B(pg, bid): return ST(pg, "(s.bpBatch||[]).find(x=>x.id==='" + bid + "')")
def selc(pg, i, part):
    v = pg.evaluate("([i,p])=>{const o=[...document.querySelectorAll('#'+i+' option')].find(x=>x.textContent.includes(p));return o?o.value:null}", [i, part])
    if v is None: ok(False, 'option ' + part + ' in #' + i, pg.evaluate("(i)=>[...document.querySelectorAll('#'+i+' option')].map(x=>x.textContent).join(' | ')", i)); return
    pg.select_option('#' + i, value=v); pg.wait_for_timeout(150)
def opts(pg, i): return pg.evaluate("(i)=>[...document.querySelectorAll('#'+i+' option')].map(x=>x.textContent)", i)
def bal(pg, *lines): pg.evaluate("(l)=>{window.__balQ=window.__balQ.concat(l)}", list(lines))
def go(pg, login, tab='Batch records'):
    signin(pg, login); nav(pg, 'eBMR and eBPR'); click(pg, tab)
def ff(pg, t): pg.clock.fast_forward(t); pg.wait_for_timeout(300)
def openb(pg, bid):
    pg.evaluate("(i)=>window.__comp.setState({bpSel:i})", bid); pg.wait_for_timeout(300)

SERIAL = """
window.__balQ = [];
(function(){
 const port = { _sent:false, readable:null, writable:null,
  async open(){ const P=this; this.readable={ getReader:()=>({ read: async()=>{ if(P._sent){ P._sent=false; const l=window.__balQ.shift(); return { value:new TextEncoder().encode(l||'ES\\r\\n'), done:false }; } return new Promise(()=>{}); }, releaseLock(){} }) };
   this.writable={ getWriter:()=>({ write: async()=>{ P._sent=true; }, releaseLock(){} }) }; } };
 try { Object.defineProperty(navigator,'serial',{ value:{ getPorts: async()=>[port], requestPort: async()=>port }, configurable:true }); } catch(e) {}
})();
"""

def addstep(pg, typ, title, instr, crit=False, chips=(), **f):
    selc(pg, 'bp-sy', typ); fill(pg, '#bp-st', title); fill(pg, '#bp-si', instr)
    for c in chips: click(pg, c)
    for k, v in f.items():
        if k == 'mat': selc(pg, 'bp-smat', v)
        else: fill(pg, '#bp-' + k, v)
    if crit: click(pg, 'Not a critical step')
    click(pg, 'Add step')

def body(pg):
    # ---------------- ERP process orders
    go(pg, 'arao', 'Process orders (ERP)')
    has(pg, 'Process orders from the ERP', 'process orders tab')
    has(pg, 'Will use eBMR APS-BMR-L2P-003-15 v15.0', 'process order shows the master record it will use')
    click(pg, 'QA release 1000045821'); blocked(pg, 'QA approver role', 'interlock: only QA releases a process order')
    fill(pg, '#bp-pon', '1000045830'); selc(pg, 'bp-popc', 'APS'); selc(pg, 'bp-poln', 'L2P'); fill(pg, '#bp-pob', 'APS-L2P-009-26'); fill(pg, '#bp-pos', '24000'); selc(pg, 'bp-pou', 'syringes'); fill(pg, '#bp-pod', '2026-12-20')
    click(pg, 'Enter the process order'); good(pg, '1000045830 entered', 'process order entered by hand')
    fill(pg, '#bp-pon', '1000045830'); selc(pg, 'bp-popc', 'APS'); fill(pg, '#bp-pob', 'X'); fill(pg, '#bp-pos', '1'); click(pg, 'Enter the process order'); blocked(pg, 'already in eQMS', 'interlock: duplicate process order')
    d = tempfile.mkdtemp(); fp = os.path.join(d, 'sap_export.csv')
    with open(fp, 'w', newline='') as fh:
        w = csv.writer(fh); w.writerow(['Process order', 'Product code', 'Line', 'Batch', 'Quantity', 'Unit', 'Start date'])
        w.writerow(['1000045840', 'APS', 'L2P', 'APS-L2P-010-26', '20000', 'syringes', '2026-12-28']); w.writerow(['1000045830', 'APS', 'L2P', 'APS-L2P-011-26', '1', 'syringes', '']); w.writerow(['1000045841', 'APS', 'L2P', 'APS-L2P-012-26', 'abc', 'syringes', ''])
    pg.set_input_files('#bp-pof', fp); pg.wait_for_timeout(800)
    m = msg(pg); ok('1 process order imported: 1000045840' in m and 'row 3' in m and 'row 4' in m, 'ERP CSV import: valid row in, duplicate and bad quantity rejected', m)
    go(pg, 'headqa', 'Process orders (ERP)')
    click(pg, 'Reject 1000045830'); blocked(pg, 'reason to reject', 'interlock: rejection needs a reason')
    fill(pg, '#bp-porj', 'Batch size does not match the master record.'); ok(act(pg, 'Reject 1000045830', comment='Rejected, size wrong in SAP'), 'process order rejected with signature')
    ok(ST(pg, "s.bpPo.find(x=>x.po==='1000045830').status") == 'Rejected', 'rejected status saved')
    nb0 = len(ST(pg, 's.bpBatch'))
    ok(act(pg, 'QA release 1000045821', comment='Process order checked against the plan'), 'QA release of the SAP process order signed')
    po = ST(pg, "s.bpPo.find(x=>x.po==='1000045821')"); bb = ST(pg, 's.bpBatch')
    ok(po['status'] == 'Batch record created' and len(bb) == nb0 + 1 and bb[-1]['po'] == '1000045821' and bb[-1]['batchNo'] == 'APS-L2P-004-26' and len(bb[-1]['steps']) == 158, 'executable batch record created automatically on QA release', po)
    good(pg, 'created automatically', 'message names the new batch record')
    # ---------------- material lots: receipt, quarantine, QA release with QC report and potency
    go(pg, 'arao', 'Material lots')
    has(pg, 'MCC-2511', 'lot register listed')
    selc(pg, 'bp-lmat', 'Microcrystalline'); selc(pg, 'bp-lven', 'Example Excipients'); fill(pg, '#bp-lnum', 'MCC-2609'); fill(pg, '#bp-lq', '30'); fill(pg, '#bp-lm', '2026-10-01'); fill(pg, '#bp-le', '2026-11-30')
    click(pg, 'Sign the receipt into quarantine'); blocked(pg, 'already expired', 'interlock: expired lot cannot be received')
    fill(pg, '#bp-le', '2028-09-30'); ok(act(pg, 'Sign the receipt into quarantine'), 'lot received into quarantine, signed')
    ok(ST(pg, "s.bpLots.find(x=>x.id==='MCC-2609').status") == 'Quarantine', 'lot in quarantine')
    selc(pg, 'bp-qlot', 'MCC-2609'); selc(pg, 'bp-qdec', 'Release'); fill(pg, '#bp-la', 'AR-26-0950'); click(pg, 'Sign the lot decision'); blocked(pg, 'QA approver role', 'interlock: only QA releases a lot')
    go(pg, 'headqa', 'Material lots')
    selc(pg, 'bp-qlot', 'MCC-2609'); selc(pg, 'bp-qdec', 'Release'); click(pg, 'Sign the lot decision'); blocked(pg, 'analytical report', 'interlock: QC report needed')
    fill(pg, '#bp-la', 'AR-26-0950'); fill(pg, '#bp-lp', '120'); click(pg, 'Sign the lot decision'); blocked(pg, 'potency as a percent', 'interlock: potency range')
    fill(pg, '#bp-lp', '99.4'); ok(act(pg, 'Sign the lot decision', comment='QC results comply'), 'lot released by QA with potency')
    l = ST(pg, "s.bpLots.find(x=>x.id==='MCC-2609')"); ok(l['status'] == 'Released' and l['potency'] == 99.4 and l['ar'] == 'AR-26-0950', 'lot released with QC report and potency', l)
    # ---------------- equipment status and cleaning rule
    click(pg, 'Equipment status')
    has(pg, 'clean hold time is 72 hours', 'equipment past its clean hold time shown blocked')
    selc(pg, 'bp-eqs', 'PF-FVL-2002'); fill(pg, '#bp-eh', '48'); fill(pg, '#bp-ec', '0'); click(pg, 'Sign the cleaning rule'); blocked(pg, 'campaign length', 'interlock: campaign length range')
    fill(pg, '#bp-ec', '4'); ok(act(pg, 'Sign the cleaning rule', comment='Per cleaning validation CV-026'), 'cleaning rule signed')
    e = ST(pg, "s.bpEqSt.find(x=>x.id==='PF-FVL-2002')"); ok(e['hold'] == 48 and e['camp'] == 4, 'rule saved', e)
    # ---------------- no-code master record with the new step types
    go(pg, 'arao', 'Master records')
    click(pg, 'New master record'); selc(pg, 'bp-mk', 'eBMR'); pg.select_option('#bp-mp', index=1); selc(pg, 'bp-mpc', 'APS'); selc(pg, 'bp-mln', 'L2P'); fill(pg, '#bp-mt', 'MES pilot, compounding'); pg.select_option('#bp-md', index=1); fill(pg, '#bp-my', '95')
    click(pg, 'Create draft'); good(pg, 'created as a draft', 'master record draft created')
    mid = ST(pg, 's.bpMsel')
    addstep(pg, 'Acknowledgment', 'Read the GMP instructions', 'Read the gowning and aseptic behaviour instruction.')
    addstep(pg, 'Equipment ID', 'Mixing vessel', 'Record the vessel used.', sop='PF-MVL-2001; PF-MVL-2002')
    ok(opts(pg, 'bp-sy')[-4:] == ['Acknowledgment (GMP instruction, locked)', 'In-process check (timed, repeated)', 'Equipment cleaning record', 'Material check at point of use (barcode)'], 'designer offers the new step types', opts(pg, 'bp-sy'))
    addstep(pg, 'Material weighing', 'Dispense microcrystalline cellulose', 'Weigh the quantity on the dispensing balance.', crit=True, chips=('Not adjusted for potency', 'Weight typed in'), mat='Microcrystalline', su='kg', sh='12', sl='2')
    addstep(pg, 'Material weighing', 'Dispense the soyabean medium', 'Weigh on the dispensing balance.', chips=('Critical step, second person checks it', 'Adjusted for potency of the lot'), mat='Soyabean', su='kg', sh='0.5', sl='5')
    addstep(pg, 'Number with limits', 'pH of the solution', 'Measure the pH.', skey='A3', su='pH', sn='6.5', sx='7.5')
    addstep(pg, 'Number with limits', 'Acid added to adjust the pH', 'Add 1 M HCl to bring the pH to 7.0.', su='mL', sn='0', sx='50', scond='Q9 > 7.2'); blocked(pg, 'no earlier step has as its key', 'designer: condition must use an earlier key')
    addstep(pg, 'Number with limits', 'Acid added to adjust the pH', 'Add 1 M HCl to bring the pH to 7.0.', su='mL', sn='0', sx='50', scond='A3 > Neutral'); blocked(pg, 'Use a number', 'designer: numeric operator needs a number')
    addstep(pg, 'Number with limits', 'Acid added to adjust the pH', 'Add 1 M HCl to bring the pH to 7.0.', su='mL', sn='0', sx='50', scond='A3 > 7.2'); good(pg, 'added', 'conditional step added')
    addstep(pg, 'Confirmation', 'Start the filtration', 'Start the filtration between 30 and 60 minutes after the pH.', twr='A3', twn='60', twx='30'); blocked(pg, 'earliest time must be before', 'designer: time window order')
    addstep(pg, 'Confirmation', 'Start the filtration', 'Start the filtration between 30 and 60 minutes after the pH.', twr='A3', twn='30', twx='60'); good(pg, 'added', 'timed step added')
    selc(pg, 'bp-sy', 'In-process check'); pg.wait_for_timeout(150); fill(pg, '#bp-twr', ''); fill(pg, '#bp-twn', ''); fill(pg, '#bp-twx', '')
    addstep(pg, 'In-process check', 'Filtration pressure', 'Read the pressure upstream of the filter.', su='bar', sn='1', sx='2.5', ipn='3'); blocked(pg, 'how often', 'designer: in-process check needs the interval')
    addstep(pg, 'In-process check', 'Filtration pressure', 'Read the pressure upstream of the filter.', su='bar', sn='1', sx='2.5', ipe='10', ipn='3'); good(pg, 'added', 'in-process check added')
    addstep(pg, 'Material check at point of use', 'Verify the dispensed materials at the vessel', 'Scan each container before adding it.', phold='0'); blocked(pg, 'hold time in hours', 'designer: hold time range')
    addstep(pg, 'Material check at point of use', 'Verify the dispensed materials at the vessel', 'Scan each container before adding it.', phold='24'); good(pg, 'added', 'point-of-use step added')
    addstep(pg, 'Equipment cleaning record', 'Batch-to-batch cleaning of the vessel', 'Clean the vessel after the batch.', sop='PF-MVL-2002'); good(pg, 'added', 'cleaning step added')
    s = ST(pg, "s.bpMbr.find(m=>m.id+'|'+m.ver==='" + mid + "').steps")
    ok([x['t'] for x in s] == ['ack', 'equip', 'material', 'material', 'value', 'value', 'check', 'ipc', 'pou', 'clean'], 'ten steps in order', [x['t'] for x in s])
    ok(s[2]['adj'] and s[2]['bal'] and s[5]['cond'] == 'A3 > 7.2' and s[6]['tw'] == {'ref': 'A3', 'min': 30, 'max': 60} and s[7]['ipc'] == {'every': 10, 'count': 3} and s[8]['hold'] == 24 and s[9]['opts'] == ['PF-MVL-2002'], 'extras saved on the steps')
    has(pg, 'only if A3 > 7.2', 'step list shows the condition')
    ok(act(pg, 'Submit master record for review', comment='MES pilot master record'), 'submitted')
    go(pg, 'kreddy', 'Master records'); pg.evaluate("(k)=>window.__comp.setState({bpMsel:k})", mid); pg.wait_for_timeout(200)
    ok(act(pg, 'Approve master record review', comment='Reviewed the steps'), 'reviewed')
    go(pg, 'headqa', 'Master records'); pg.evaluate("(k)=>window.__comp.setState({bpMsel:k})", mid); pg.wait_for_timeout(200)
    ok(act(pg, 'QA approval of master record', comment='Approved for the pilot'), 'QA approved')
    # issue the batch record
    go(pg, 'kreddy', 'Batch records'); click(pg, 'Issue a batch record'); pg.select_option('#bp-mb', value=mid); fill(pg, '#bp-bs', '1000'); pg.select_option('#bp-bu', index=1); click(pg, 'Issue the record')
    bid = ST(pg, 's.bpSel'); good(pg, 'issued', 'batch record issued ' + bid)
    # ---------------- execution
    go(pg, 'arao'); openb(pg, bid)
    has(pg, 'Pick list (bill of materials, first expiry first out)', 'FEFO pick list shown')
    has(pg, 'MCC-2601 (expiry', 'pick list starts with the first expiring released lot')
    ok(act(pg, 'Sign and record the step'), 'acknowledgment signed')
    b = B(pg, bid); ok(b['steps'][0]['done']['v'] == 'Read and understood' and b['steps'][0]['done']['ack'], 'acknowledgment timestamped and locked', b['steps'][0]['done'])
    # equipment interlock
    selc(pg, 'bp-sel', 'PF-MVL-2001'); has(pg, '100.0 hours ago', 'readiness of the selected vessel shown')
    click(pg, 'Sign and record the step'); blocked(pg, 'clean hold time is 72 hours', 'interlock: clean hold time expired blocks execution')
    selc(pg, 'bp-sel', 'PF-MVL-2002'); ok(act(pg, 'Sign and record the step'), 'equipment step signed')
    ok(bid in ST(pg, "s.bpEqSt.find(x=>x.id==='PF-MVL-2002').used"), 'campaign usage recorded on the vessel')
    # material with FEFO, potency and balance
    o = opts(pg, 'bp-lsel'); ok(any('MCC-2601' in x and 'FEFO' in x for x in o) and not any('MCC-2605' in x or 'MCC-2511' in x for x in o), 'only released, in-date lots offered, FEFO first', o)
    has(pg, 'MCC-2605 quarantine', 'quarantined lot named as not offered'); has(pg, 'MCC-2511 expired', 'expired lot named as not offered')
    selc(pg, 'bp-lsel', 'MCC-2603'); click(pg, 'Sign and record the step'); blocked(pg, 'First expiry, first out', 'interlock: FEFO, a later lot needs a reason')
    selc(pg, 'bp-lsel', 'MCC-2601'); has(pg, 'Target 12.22 kg = theoretical 12 x 100 / potency 98.2', 'assay-based target from the LIMS potency')
    selc(pg, 'bp-bal', 'EQ-QC-011'); click(pg, 'Read the tare from the balance'); blocked(pg, 'calibration was due', 'interlock: overdue balance calibration blocks weighing')
    selc(pg, 'bp-bal', 'MB-BAL-9001')
    click(pg, 'Read the gross from the balance'); blocked(pg, 'Read the tare', 'interlock: tare before gross')
    bal(pg, 'S D 1.250 kg\r\n'); click(pg, 'Read the tare from the balance'); pg.wait_for_timeout(300); blocked(pg, 'not stable', 'unstable balance reading refused')
    bal(pg, 'S S     1.250 kg\r\n'); click(pg, 'Read the tare from the balance'); pg.wait_for_timeout(300); good(pg, 'Tare read from balance MB-BAL-9001: 1.25 kg', 'tare read from the connected balance')
    bal(pg, 'S S    13470.0 g\r\n'); click(pg, 'Read the gross from the balance'); pg.wait_for_timeout(300); good(pg, 'Gross read', 'gross read (grams converted)')
    has(pg, 'net 12.22 kg', 'net shown')
    ok(act(pg, 'Sign and record the step'), 'weighing signed')
    d3 = B(pg, bid)['steps'][2]['done']; ok(d3['src'] == 'Balance' and d3['tare'] == 1.25 and d3['gross'] == 13.47 and d3['v'] == '12.22' and d3['lot'] == 'MCC-2601' and d3['target'] == 12.22 and not d3['flag'], 'weights from the balance, lot and target recorded', d3)
    ok(abs(ST(pg, "s.bpLots.find(x=>x.id==='MCC-2601').left") - 12.78) < 1e-6, 'lot stock reduced')
    has(pg, 'Dispensing labels', 'dispensing label shown'); code3 = d3['code']; ok(code3 == 'DSP|' + B(pg, bid)['batchNo'] + '|3|MAT-0001|MCC-2601|12.22', 'label code', code3)
    svg = pg.evaluate("(c)=>window.__comp.bpC128(c)", code3); ok(svg.startswith('<svg') and svg.count('<rect') > 60, 'Code 128 barcode drawn for the label')
    # second material: balance unreachable, typed weights with reason
    selc(pg, 'bp-lsel', 'SHV-2604'); selc(pg, 'bp-bal', 'MB-BAL-9001'); fill(pg, '#bp-wt', '0.100'); fill(pg, '#bp-wg', '0.605')
    click(pg, 'Sign and record the step'); blocked(pg, 'Typed weights are not from the balance', 'interlock: typed weights need a reason')
    fill(pg, '#bp-wr', 'Balance interface down, ticket IT-4411'); ok(act(pg, 'Sign and record the step'), 'typed weights signed')
    d4 = B(pg, bid)['steps'][3]['done']; ok(d4['src'] == 'Manual' and d4['v'] == '0.505', 'typed weights recorded as an exception', d4)
    good(pg, 'A second person must check this step', 'second check asked for')
    # condition: pH 7.0, the acid step is skipped automatically
    fill(pg, '#bp-val', '7.0'); ok(act(pg, 'Sign and record the step'), 'pH recorded')
    st = B(pg, bid)['steps']; ok(st[5]['done']['auto'] and st[5]['done']['by'] == 'eQMS (condition)', 'conditional step skipped automatically', st[5]['done'])
    # timed step
    has(pg, 'Not before', 'countdown shown'); click(pg, 'Sign and record the step'); blocked(pg, 'Not before', 'interlock: before the time window opens')
    ff(pg, '01:10:00'); openb(pg, bid); has(pg, 'The window closed', 'time window shown as closed')
    click(pg, 'Sign and record the step'); blocked(pg, 'Enter a remark', 'late step needs a remark')
    ndev = len(ST(pg, 's.dvRecs')); fill(pg, '#bp-rm', 'Filter integrity test took longer.'); ok(act(pg, 'Sign and record the step'), 'late step signed')
    d7 = B(pg, bid)['steps'][6]['done']; dv = ST(pg, 's.dvRecs')
    ok(d7['twFlag'] and d7['dev'] and len(dv) == ndev + 1 and dv[-1]['id'] == d7['dev'] and dv[-1]['bp'] == bid, 'deviation raised automatically for the missed window', d7)
    good(pg, 'raised automatically', 'supervisors alerted in the message')
    # in-process checks every 10 minutes, 3 readings
    has(pg, 'Next check due in', 'next check countdown')
    fill(pg, '#bp-val', '1.8'); ok(act(pg, 'Sign and record the step'), 'reading 1')
    ff(pg, '00:10:00'); openb(pg, bid); fill(pg, '#bp-val', '2.0'); ok(act(pg, 'Sign and record the step'), 'reading 2 on time')
    ff(pg, '00:25:00'); openb(pg, bid); has(pg, 'Check overdue', 'missed check flagged before reading')
    fill(pg, '#bp-val', '2.7'); click(pg, 'Sign and record the step'); blocked(pg, 'check missed', 'missed and out-of-limit reading needs a remark')
    fill(pg, '#bp-rm', 'Operator on break; filter changed.'); ok(act(pg, 'Sign and record the step'), 'reading 3 signed')
    d8 = B(pg, bid)['steps'][7]['done']; ok(len(d8['ipc']) == 3 and d8['ipc'][2]['flag'] and d8['ipc'][2]['dev'], 'three readings, the late one flagged with a deviation', d8)
    # point-of-use verification
    fill(pg, '#bp-scan', 'DSP|OTHER-01|3|MAT-0001|MCC-2601|12.22'); pg.locator('#bp-scan').press('Enter'); blocked(pg, 'Wrong batch', 'scan: wrong batch refused')
    bad = code3.replace('|12.22', '|12.5'); fill(pg, '#bp-scan', bad); blocked(pg, 'quantity or lot differs', 'scan: quantity mismatch refused')
    fill(pg, '#bp-scan', code3); good(pg, 'Verified', 'scan: container verified within the hold time')
    click(pg, 'Sign and record the step'); blocked(pg, 'Not verified: step 4', 'interlock: every dispensed container scanned')
    fill(pg, '#bp-scan', d4['code']); ok(act(pg, 'Sign and record the step'), 'point-of-use check signed')
    old = pg.evaluate("(c)=>{const k=window.__comp;const b={id:'T',batchNo:'X1',steps:[{no:1,t:'material',title:'M',unit:'kg',done:{code:c,ts:Date.now()-30*3600000,lot:'L',v:'1'}}]};k.bpScan(c,b,{no:2,hold:24});return k.state.bpMsg}", 'DSP|X1|1|M|L|1')
    ok('hold time is 24 hours' in old, 'scan: dispensing hold time exceeded refused', old)
    # cleaning
    selc(pg, 'bp-sel', 'PF-MVL-2002'); click(pg, 'Sign and record the step'); blocked(pg, 'type of cleaning', 'cleaning type needed')
    selc(pg, 'bp-ctype', 'Batch-to-batch'); ok(act(pg, 'Sign and record the step'), 'cleaning signed')
    e = ST(pg, "s.bpEqSt.find(x=>x.id==='PF-MVL-2002')"); ok(e['type'] == 'Batch-to-batch cleaning' and e['by'] == 'A. Rao', 'cleaning status updated', e)
    # correction interlocks
    pg.evaluate("()=>window.__comp.setState({bpCs:'1'})"); pg.wait_for_timeout(200); click(pg, 'Sign the correction'); blocked(pg, 'locked acknowledgment', 'acknowledgment cannot be corrected')
    pg.evaluate("()=>window.__comp.setState({bpCs:'3'})"); pg.wait_for_timeout(200); click(pg, 'Sign the correction'); blocked(pg, 'weighed on balance', 'balance weight cannot be typed over')
    pg.evaluate("()=>window.__comp.setState({bpCs:'5'})"); pg.wait_for_timeout(200); click(pg, 'Sign the correction'); blocked(pg, 'depends on step 5', 'value used by a later condition cannot be corrected')
    # same-session second person
    has(pg, 'Second-person check in this session', '4-eye card shown')
    selc(pg, 'bp-vfs', 'Step 3'); fill(pg, '#bp-vfl', 'arao'); fill(pg, '#bp-vfp', 'Sign@2026'); fill(pg, '#bp-vfc', 'Checked against label'); click(pg, 'Check and sign as the second person'); blocked(pg, 'cannot check it', 'checker must be another person')
    selc(pg, 'bp-vfs', 'Step 3'); fill(pg, '#bp-vfl', 'pnair'); fill(pg, '#bp-vfp', 'Sign@2026'); fill(pg, '#bp-vfc', 'Checked against label'); click(pg, 'Check and sign as the second person'); blocked(pg, 'Review permission', 'checker needs the Review permission')
    selc(pg, 'bp-vfs', 'Step 3'); fill(pg, '#bp-vfl', 'kreddy'); fill(pg, '#bp-vfp', 'wrong'); fill(pg, '#bp-vfc', 'Checked against label'); click(pg, 'Check and sign as the second person'); blocked(pg, 'is not correct', 'wrong checker password refused')
    ok(pg.input_value('#bp-vfp') == '', 'checker password cleared')
    pg.evaluate('()=>{window.__noAutosign=true}'); selc(pg, 'bp-vfs', 'Step 3'); fill(pg, '#bp-vfl', 'kreddy'); fill(pg, '#bp-vfp', 'Sign@2026'); fill(pg, '#bp-vfc', 'Weight and lot checked'); click(pg, 'Check and sign as the second person'); good(pg, 'without signing out', 'step 3 checked in the same session')
    ok(pg.locator('#es-panel').count() == 0 and 'Signed electronically by K. Reddy' in ST(pg, 's.bpMsg') and not any(x['who'] == 'A. Rao' and 'Checked' in x.get('text', '') + x.get('kind', '') for x in ST(pg, 's.alSigLog')[-3:]), 'b67: the performer is not asked to sign the second-person check', ST(pg, 's.bpMsg')); pg.evaluate('()=>{window.__noAutosign=false}')
    selc(pg, 'bp-vfs', 'Step 4'); fill(pg, '#bp-vfl', 'kreddy'); fill(pg, '#bp-vfp', 'Sign@2026'); fill(pg, '#bp-vfc', 'Typed weights checked'); click(pg, 'Check and sign as the second person'); good(pg, 'checked by K. Reddy', 'step 4 checked')
    v = B(pg, bid)['steps'][2]['done']['ver']; ok(v['by'] == 'K. Reddy' and v['session'] == 'A. Rao', 'check recorded with the session', v)
    has(pg, 'A. Rao', 'performer still signed in')
    # reconciliation with automatic deviation, submit
    fill(pg, '#bp-r0', '1000'); fill(pg, '#bp-r1', '900'); fill(pg, '#bp-r2', '100'); fill(pg, '#bp-r3', '0'); fill(pg, '#bp-rdev', '')
    ndev = len(ST(pg, 's.dvRecs')); click(pg, 'Save the reconciliation')
    r = B(pg, bid)['recon']; ok(r['auto'] and r['dev'] and len(ST(pg, 's.dvRecs')) == ndev + 1, 'yield below the minimum raised a deviation automatically', r)
    ok(act(pg, 'Submit for QA review'), 'submitted for QA review')
    click(pg, 'Dashboard'); has(pg, 'Yield out of range: deviation', 'supervisor alert on the dashboard')
    # QA: review by exception, then disposition
    go(pg, 'headqa'); openb(pg, bid)
    has(pg, 'Review by exception', 'exceptions card')
    ex = pg.evaluate("(i)=>window.__comp.bpExceptions(window.__comp.state.bpBatch.find(b=>b.id===i)).map(x=>x.kind)", bid)
    ok(set(['Manual weight', 'Skipped by condition', 'Time window', 'In-process check', 'Yield']) <= set(ex), 'exceptions found', ex)
    click(pg, 'Show exceptions only (' + str(len(ex)) + ')'); n = pg.evaluate("()=>window.__comp.state.bpExcOnly"); ok(n, 'exceptions-only view')
    pg.select_option('#bp-dp', label='Released'); click(pg, 'Sign the decision'); blocked(pg, 'review by exception', 'interlock: exceptions reviewed before disposition')
    ok(act(pg, 'Sign the review of the exceptions', comment='All exceptions assessed'), 'exception review signed', [msg(pg), pg.locator('#es-panel').count(), txt(pg,'#es-panel')[:300] if pg.locator('#es-panel').count() else ''])
    ok(B(pg, bid)['excRev']['n'] == len(ex), 'review saved with the count')
    pg.select_option('#bp-dp', label='Released'); click(pg, 'Sign the decision'); m = msg(pg); ok(m.startswith('Blocked.') and 'cannot be released' in m, 'release still blocked by the open deviations', m)
    # PDF reports
    for btn, key in [('Full record (PDF)', 'Executed batch record'), ('Critical parameters (PDF)', 'Critical process parameters'), ('Exceptions (PDF)', 'Exceptions'), ('Yield summary (PDF)', 'Yield summary')]:
        with pg.expect_download() as dl: click(pg, btn)
        p = dl.value.path(); data = open(p, 'rb').read(); ok(data.startswith(b'%PDF-1.4') and key.encode() in data and data.rstrip().endswith(b'%%EOF'), 'PDF: ' + btn, data[:60])
    has(pg, 'Audit trail of this batch record', 'per-batch audit trail card')
    ok(pg.evaluate("(i)=>(window.__comp.auditLive||[]).some(a=>a.record===i)", bid), 'audit entries recorded for the batch')
    # reports
    rp = pg.evaluate("()=>{const c=window.__comp;return c.rptDefs(c.state,new Date()).filter(d=>['bp11','bp12','bp13','bp14'].includes(d.id)).map(d=>[d.id,d.rows.length])}")
    ok(len(rp) == 4 and all(n > 0 for _, n in rp), 'reports: lots, process orders, exceptions, cleaning', rp)

def run56(body):
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ctx.add_init_script('window.EQMS_FIXTURE=true;'); ctx.add_init_script(SERIAL)
        pg.clock.install()
        pg.goto('file://' + os.environ.get('EQMS_APP', S + '/o56/eQMS.html')); pg.wait_for_selector('#lg-id', timeout=30000)
        try: body(pg)
        except Exception:
            import traceback; traceback.print_exc(); res.append(False)
        print('PAGE ERRORS', errs[:5]); ok(not errs, 'no page errors')
        b.close()
    print('TOTAL', len(res), 'FAIL', res.count(False))
run56(body)
