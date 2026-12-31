# b57: bug fixes. File contents kept and checked, upload rules, year numbering, eBMR checker lock, PDF characters, time window, labels, units
exec(open('/home/claude/eqms/h54.py').read())
import os, datetime, hashlib
D = '/tmp/up57/'; os.makedirs(D, exist_ok=True)
def mk(name, data): open(D + name, 'wb').write(data); return D + name
GOOD = b'%PDF-1.4\n% evidence\n' + os.urandom(300000) + b'\n%%EOF\n'
mk('evidence.pdf', GOOD); mk('evidence2.pdf', b'%PDF-1.7\n' + os.urandom(5000)); mk('evil.exe', b'MZ' + b'\0' * 200); mk('setup.exe.pdf', b'MZ\x90\x00' + b'\1' * 300)
mk('fake.pdf', b'just text, not a pdf'); mk('empty.pdf', b''); mk('scan.png', b'\x89PNG\r\n\x1a\n' + os.urandom(2000)); mk('sop.docx', b'PK\x03\x04' + os.urandom(4000))
with open(D + 'big.pdf', 'wb') as f: f.write(b'%PDF-1.4\n' + os.urandom(21 * 1048576))
SHA = hashlib.sha256(GOOD).hexdigest()
def M(pg, k): return pg.evaluate("(k)=>window.__comp.state[k]||''", k)
def blk(pg, k, part, label): m = M(pg, k); ok(str(m).startswith('Blocked') and part in m, label, m)
def gd(pg, k, part, label): m = M(pg, k); ok((not str(m).startswith('Blocked')) and part in m, label, m)
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def login_of(pg, name): return ev(pg, "(n)=>(window.__comp.state.rmUsers.find(u=>u.name===n)||{}).login", name)
# bytes of a kept file, as the app hands them out (sha checked); also after a simulated reload: state through JSON, memory caches emptied
GET = """async([meta, reload])=>{const c=window.__comp; if(reload){ c.fsMem={}; c.dcBlobs={}; c.supBlobs={}; c.setState({fsBin: JSON.parse(JSON.stringify(c.state.fsBin))}); await new Promise(r=>setTimeout(r,50)); }
 const r=await c.fsGet(meta); if(r.err) return {err:r.err}; const u=new Uint8Array(await r.blob.arrayBuffer()); const h=await crypto.subtle.digest('SHA-256',u); return {n:u.length, h:Array.from(new Uint8Array(h)).map(b=>('0'+b.toString(16)).slice(-2)).join('')}; }"""
def body(pg):
    # ---------------- shared attachments (eBMR step evidence)
    signin(pg, 'arao'); nav(pg, 'eBMR and eBPR')
    bid = ev(pg, "()=>{const c=window.__comp;const b=c.state.bpBatch.find(x=>x.status==='In progress');c.setState({bpSel:b.id});return b.id}"); pg.wait_for_timeout(300)
    def up(name):
        fill(pg, '#bp-fd', 'Evidence of the step'); pg.set_input_files('#bp-f', D + name); pg.wait_for_timeout(600)
    up('evil.exe'); blk(pg, 'bpMsg', 'not an allowed file type', 'attachment: .exe refused')
    up('setup.exe.pdf'); blk(pg, 'bpMsg', 'is a program', 'attachment: program renamed to .pdf refused')
    up('fake.pdf'); blk(pg, 'bpMsg', 'not a real PDF file', 'attachment: text file named .pdf refused')
    up('empty.pdf'); blk(pg, 'bpMsg', 'is empty', 'attachment: empty file refused')
    up('big.pdf'); blk(pg, 'bpMsg', 'The limit is 20.0 MB', 'attachment: file over 20 MB refused')
    up('evidence.pdf'); gd(pg, 'bpMsg', 'attached to ' + bid, 'attachment: real PDF accepted')
    a = ev(pg, "(b)=>JSON.parse(JSON.stringify(window.__comp.state.atFiles.filter(x=>x.rec===b).slice(-1)[0]))", bid)
    ok(a['fid'].startswith('FS-') and a['hash'] == SHA and 'blob' not in a, 'attachment record refers to the kept file', a)
    nparts = ev(pg, "(f)=>window.__comp.state.fsBin.filter(c=>c.f===f).length", a['fid']); ok(nparts == 2, 'file kept in parts', nparts)
    r = ev(pg, GET, [a, False]); ok(r.get('h') == SHA and r.get('n') == len(GOOD), 'download gives the same bytes', r)
    r = ev(pg, GET, [a, True]); ok(r.get('h') == SHA and r.get('n') == len(GOOD), 'after a reload (records through JSON) the same bytes come back', r)
    with pg.expect_download() as dl: ev(pg, "(id)=>{const c=window.__comp;return c.atSave(c.state.atFiles.find(x=>x.id===id))}", a['id'])
    ok(hashlib.sha256(open(dl.value.path(), 'rb').read()).hexdigest() == SHA, 'Download button path saves the original file')
    up('evidence.pdf'); blk(pg, 'bpMsg', 'already attached', 'attachment: same file again refused (SHA-256)')
    t = ev(pg, """async(f)=>{const c=window.__comp; c.fsMem={}; c.setState({fsBin:c.state.fsBin.map(x=>x.f===f&&x.i===1?Object.assign({},x,{s:btoa('tampered')+x.s.slice(12)}):x)}); await new Promise(r=>setTimeout(r,50)); const m=await c.atSave(c.state.atFiles.find(x=>x.fid===f)); return m;}""", a['fid'])
    ok('failed the integrity check' in t, 'tampered content fails the SHA-256 check', t)
    old = ev(pg, "()=>window.__comp.atSave({id:'ATT-OLD',name:'x.pdf',blob:{}})"); ok('no file content is kept' in old, 'old entry without content explains it', old)
    # ---------------- deviations
    did = ev(pg, "()=>{const c=window.__comp;const d=c.state.dvRecs.find(x=>x.status==='Draft'&&x.by==='A. Rao');c.setState({dvSel:d.id});return d.id}"); nav(pg, 'Deviations'); ev(pg, "(i)=>window.__comp.setState({dvSel:i})", did); pg.wait_for_timeout(400)
    pg.set_input_files('#dv-file', D + 'evil.exe'); pg.wait_for_timeout(500); blk(pg, 'dvMsg', 'not an allowed file type', 'deviation: .exe refused')
    ok(pg.input_value('#dv-file') == '', 'deviation: file box cleared after a refusal, so the same file can be chosen again')
    pg.set_input_files('#dv-file', D + 'empty.pdf'); pg.wait_for_timeout(500); blk(pg, 'dvMsg', 'is empty', 'deviation: empty file refused')
    pg.set_input_files('#dv-file', [D + 'evidence.pdf', D + 'scan.png']); pg.wait_for_timeout(700); gd(pg, 'dvMsg', '2 files added', 'deviation: two files added with their content')
    fl = ev(pg, "(i)=>JSON.parse(JSON.stringify(window.__comp.state.dvRecs.find(x=>x.id===i).files.slice(-2)))", did)
    ok(all(x.get('fid') and x.get('hash') for x in fl), 'deviation: files keep size, checksum and content', fl)
    r = ev(pg, GET, [fl[0], True]); ok(r.get('h') == SHA, 'deviation: file comes back unchanged after a reload', r)
    ok(pg.get_by_role('button', name='Download', exact=True).count() >= 2, 'deviation: Download button for each file')
    with pg.expect_download() as dl: pg.get_by_role('button', name='Download', exact=True).nth(pg.get_by_role('button', name='Download', exact=True).count() - 2).click()
    ok(hashlib.sha256(open(dl.value.path(), 'rb').read()).hexdigest() == SHA, 'deviation: Download saves the original')
    pg.set_input_files('#dv-file', D + 'evidence.pdf'); pg.wait_for_timeout(500); blk(pg, 'dvMsg', 'already attached', 'deviation: duplicate refused')
    # ---------------- investigations
    inv = ev(pg, "()=>{const c=window.__comp;const d=c.state.invRecs.find(x=>x.status==='Draft');return d?[d.id,d.by]:null}")
    if inv:
        signin(pg, login_of(pg, inv[1])); nav(pg, 'Investigations'); ev(pg, "(i)=>window.__comp.setState({invSel:i})", inv[0]); pg.wait_for_timeout(400)
        if pg.locator('#iv-file').count():
            pg.set_input_files('#iv-file', D + 'setup.exe.pdf'); pg.wait_for_timeout(500); blk(pg, 'invMsg', 'is a program', 'investigation: program refused')
            pg.set_input_files('#iv-file', D + 'evidence2.pdf'); pg.wait_for_timeout(500); gd(pg, 'invMsg', '1 file added', 'investigation: file added with content')
            f = ev(pg, "(i)=>JSON.parse(JSON.stringify(window.__comp.state.invRecs.find(x=>x.id===i).files.slice(-1)[0]))", inv[0])
            r = ev(pg, GET, [f, True]); ok(r.get('n') == 5009, 'investigation: file comes back after a reload', r)
        else: ok(False, 'investigation file box shown for the compiler', inv)
    else: ok(False, 'a draft investigation exists')
    # ---------------- DMS document
    signin(pg, 'arao'); nav(pg, 'DMS'); click(pg, 'New document'); pg.wait_for_timeout(400)
    fill(pg, '#dc-title', 'Handling of evidence files in eQMS')
    for i in (1, 2):
        sid = 'dc-sub' + str(i)
        if pg.locator('#' + sid).count(): pg.select_option('#' + sid, index=1); pg.wait_for_timeout(150)
    pg.set_input_files('#dc-nfile', D + 'fake.pdf'); pg.wait_for_timeout(400); blk(pg, 'dcMsg', 'not a real PDF', 'DMS new document: fake PDF refused')
    ok(pg.input_value('#dc-nfile') == '', 'DMS: file box cleared after a refusal')
    pg.set_input_files('#dc-nfile', D + 'sop.docx'); pg.wait_for_timeout(400); has(pg, 'sop.docx', 'DMS: chosen file shown')
    click(pg, 'Create draft'); pg.wait_for_timeout(500)
    k = ev(pg, "()=>window.__comp.state.dcSel"); f0 = ev(pg, "(k)=>JSON.parse(JSON.stringify((window.__comp.state.dcDocs.find(d=>d.num+'|'+d.ver===k)||{}).file||null))", k)
    ok(f0 and f0.get('fid') and f0.get('name') == 'sop.docx', 'DMS: new draft created with its file kept', [k, f0, M(pg, 'dcMsg')])
    if f0: r = ev(pg, GET, [f0, True]); ok(r.get('n') == 4004, 'DMS: new document file comes back after a reload', r)
    dd = [k, 'A. Rao']
    if pg.locator('#dc-file').count():
        pg.set_input_files('#dc-file', D + 'fake.pdf'); pg.wait_for_timeout(500); blk(pg, 'dcMsg', 'not a real PDF', 'DMS: fake PDF refused')
        pg.set_input_files('#dc-file', D + 'big.pdf'); pg.wait_for_timeout(800); blk(pg, 'dcMsg', 'The limit is 20.0 MB', 'DMS: file over 20 MB refused')
        pg.set_input_files('#dc-file', D + 'evidence.pdf'); pg.wait_for_timeout(600); gd(pg, 'dcMsg', 'evidence.pdf', 'DMS: file attached')
        f = ev(pg, "(k)=>JSON.parse(JSON.stringify(window.__comp.state.dcDocs.find(d=>d.num+'|'+d.ver===k).file))", dd[0])
        ok(f.get('fid') and f.get('hash') == SHA, 'DMS: document file kept with checksum', f)
        r = ev(pg, GET, [f, True]); ok(r.get('h') == SHA, 'DMS: file still opens after a reload', r)
        has(pg, 'SHA-256 ' + SHA[:16], 'DMS: checksum shown with the file')
        with pg.expect_popup() as pp: click(pg, 'Open file')
        pg.wait_for_timeout(1200); m0 = M(pg, 'dcMsg'); ok(not str(m0).startswith('Blocked'), 'DMS: Open file opens the kept file in a new tab (a PDF the browser cannot show is downloaded there)', m0); pp.value.close()
    else: ok(False, 'DMS file box shown for the author', dd)
    # ---------------- vendor documents
    signin(pg, 'arao'); nav(pg, 'Suppliers')
    sid = ev(pg, "()=>{const c=window.__comp;const v=(c.state.supVen||[]).find(x=>x.status!=='Deleted');c.setState({supSel:v.id});return v.id}"); pg.wait_for_timeout(400)
    if pg.locator('#sv-file').count():
        pg.select_option('#sv-dt', index=1); fill(pg, '#sv-dv', '2028-12-31'); pg.set_input_files('#sv-file', D + 'fake.pdf'); click(pg, 'Upload document'); pg.wait_for_timeout(500); blk(pg, 'supMsg', 'not a real PDF', 'vendor: fake PDF refused')
        pg.select_option('#sv-dt', index=1); pg.set_input_files('#sv-file', D + 'evidence.pdf'); fill(pg, '#sv-dv', '2028-12-31'); click(pg, 'Upload document'); pg.wait_for_timeout(600); gd(pg, 'supMsg', 'uploaded', 'vendor: document uploaded')
        d = ev(pg, "(i)=>{const v=window.__comp.state.supVen.find(x=>x.id===i);return JSON.parse(JSON.stringify(v.docs.slice(-1)[0]))}", sid)
        r = ev(pg, GET, [{'fid': d.get('fid'), 'hash': d.get('hash'), 'name': d['name']}, True]); ok(r.get('h') == SHA, 'vendor: document comes back after a reload', r)
    else: ok(False, 'vendor document upload shown', sid)
    # ---------------- equipment printouts
    nav(pg, 'Equipment printouts'); pg.wait_for_timeout(300)
    if not pg.locator('#ep-file').count():
        for t0 in ['New printout', 'Record a printout', 'New record']:
            if pg.get_by_role('button', name=t0, exact=True).count(): click(pg, t0); break
    if pg.locator('#ep-file').count():
        pg.set_input_files('#ep-file', D + 'evil.exe'); pg.wait_for_timeout(400); blk(pg, 'epMsg', 'not an allowed file type', 'printout: .exe refused')
        pg.set_input_files('#ep-file', D + 'scan.png'); pg.wait_for_timeout(500); gd(pg, 'epMsg', 'read and kept', 'printout: scan kept')
        f = ev(pg, "()=>JSON.parse(JSON.stringify(window.__comp.state.epFile))")
        r = ev(pg, GET, [f, True]); ok(r.get('n') == 2008, 'printout: scan comes back after a reload', r)
    else: ok(False, 'printout file box shown')
    rid = ev(pg, "()=>{const c=window.__comp;const r=c.state.epRecs[0];c.setState({epSel:r.id});return r.id}"); pg.wait_for_timeout(300)
    has(pg, 'Printout file', 'printout: file section in the record')
    # ---------------- record numbers in 2027 (separate page with the clock set)
def year(pg):
    signin(pg, 'arao'); nav(pg, 'Deviations')
    click(pg, 'New deviation'); pg.wait_for_timeout(400); a = ev(pg, "()=>window.__comp.state.dvRecs.slice(-1)[0].id")
    click(pg, 'New deviation'); pg.wait_for_timeout(400); b = ev(pg, "()=>window.__comp.state.dvRecs.slice(-1)[0].id")
    ok(a == 'DEV-2027-0001' and b == 'DEV-2027-0002', 'in 2027 deviations are numbered DEV-2027-0001, 0002', [a, b])
    r = ev(pg, "()=>{const c=window.__comp;return [c.yrId('CAPA','0143'),c.yrId('CAPA','0144'),c.yrId('SCH','014')]}")
    ok(r == ['CAPA-2027-0001', 'CAPA-2027-0002', 'SCH-2027-001'], 'numbers per prefix restart each year and keep their width', r)
def year26(pg):
    signin(pg, 'arao'); nav(pg, 'Deviations'); n = ev(pg, "()=>window.__comp.state.dvNext")
    click(pg, 'New deviation'); pg.wait_for_timeout(400); a = ev(pg, "()=>window.__comp.state.dvRecs.slice(-1)[0].id")
    ok(a == 'DEV-2026-%04d' % n, 'in 2026 numbering continues as before', [a, n])
def ebmr(pg):
    # checker lock: wrong passwords count against the checker, a locked checker cannot sign
    signin(pg, 'arao'); nav(pg, 'eBMR and eBPR')
    bid = ev(pg, """()=>{const c=window.__comp;const b=c.state.bpBatch.find(x=>x.status==='In progress'&&x.steps.some(s=>s.crit&&!s.done));let k=0;
      const st=b.steps.map(s=>s.crit&&!s.done&&k<1?(k++,Object.assign({},s,{done:{v:'1',by:'A. Rao',when:'12 Dec 2026 10:00',ts:Date.now(),flag:'',files:[],ver:null,src:'Manual',manWhy:'test'}})):s);
      c.setState({bpBatch:c.state.bpBatch.map(x=>x.id===b.id?Object.assign({},x,{steps:st}):x),bpSel:b.id});return b.id}"""); pg.wait_for_timeout(300)
    for i in range(3):
        pg.select_option('#bp-vfs', index=1); fill(pg, '#bp-vfl', 'kreddy'); fill(pg, '#bp-vfp', 'Guess#' + str(i)); fill(pg, '#bp-vfc', 'Checked the weight'); click(pg, 'Check and sign as the second person')
    m = M(pg, 'bpMsg'); ok('Attempt 3 of 3' in m and 'K. Reddy is now locked' in m, 'third wrong checker password locks the checker', m)
    ok(ev(pg, "()=>!!(window.__comp.state.alLock||{})['K. Reddy'] && !(window.__comp.state.alLock||{})['A. Rao']", None), 'the operator A. Rao is not locked')
    pg.select_option('#bp-vfs', index=1); fill(pg, '#bp-vfl', 'kreddy'); fill(pg, '#bp-vfp', 'Sign@2026'); fill(pg, '#bp-vfc', 'Checked the weight'); click(pg, 'Check and sign as the second person')
    blk(pg, 'bpMsg', 'is locked', 'locked checker cannot sign even with the right password')
    pg.select_option('#bp-vfs', index=1); fill(pg, '#bp-vfl', 'riyer'); fill(pg, '#bp-vfp', 'Sign@2026'); fill(pg, '#bp-vfc', 'Checked the weight'); click(pg, 'Check and sign as the second person')
    gd(pg, 'bpMsg', 'Signed electronically by', 'another checker signs; the operator could go on working')
    ok(ev(pg, "()=>window.__comp.state.alSigLog.slice(-1)[0].kind") == 'Signed', 'checker signature logged in the signature log')
    # PDF characters
    s = ev(pg, "()=>window.__comp.bpPdfEsc('eBMR · 2–8 °C ≤ 25 µg β-lactam (x) \\\\ ✓')")
    ok(s == 'eBMR \\267 2\\2268 \\260C <= 25 \\265g beta-lactam \\(x\\) \\\\ Yes', 'PDF keeps ·, –, °, µ and spells ≤, β, ✓', s)
    # units
    u = ev(pg, "()=>{const c=window.__comp;return [c.bpConv(500,'mL','L'),c.bpConv(1,'Kg','g'),c.bpConv(1,'kg','mL'),c.bpConv(2,'nos','nos'),c.bpConv(1,'nos','kg')]}")
    import math; ok(u[0] == 0.5 and u[1] == 1000 and math.isnan(u[2]) and u[3] == 2 and math.isnan(u[4]), 'units convert within mass or volume only', u)
    # time window when the reference step was skipped
    r = ev(pg, """(bid)=>{const c=window.__comp;const b=c.state.bpBatch.find(x=>x.id===bid);const i=b.steps.findIndex(s=>!s.done);
      const st=b.steps.map((s,j)=>j===i?Object.assign({},s,{key:'Z9',done:{na:true,auto:true,why:'Condition not met',by:'eQMS (condition)',when:'12 Dec 2026 10:00'}}):(j===i+1?Object.assign({},s,{t:'check',tw:{ref:'Z9',min:30,max:60},cond:'',mat:'',crit:false}):s));
      c.setState({bpBatch:c.state.bpBatch.map(x=>x.id===bid?Object.assign({},x,{steps:st}):x)});return b.steps[i+1].no}""", bid); pg.wait_for_timeout(300)
    has(pg, 'The time window does not apply', 'timed step shows the window does not apply')
    ok(act(pg, 'Sign and record the step'), 'timed step after a skipped reference can be recorded')
    d = ev(pg, "([b,n])=>window.__comp.state.bpBatch.find(x=>x.id===b).steps.find(s=>s.no===n).done", [bid, r]); ok(d and d.get('twNa') and not d.get('flag'), 'recorded without a flag, the reason noted', d)
    # labels escape names
    ev(pg, """(bid)=>{const c=window.__comp;c.setState({bpBatch:c.state.bpBatch.map(x=>x.id===bid?Object.assign({},x,{product:'<img src=x onerror=alert(1)>',steps:x.steps.map((s,j)=>j===0?Object.assign({},s,{t:'material',unit:'kg',done:{v:'1',lot:'L<1>',by:'A. Rao',when:'12 Dec 2026 10:00',code:'DSP|B|1|M|L<1>|1'}}):s)}):x)})}""", bid); pg.wait_for_timeout(300)
    with pg.expect_popup() as pp: click(pg, 'Print the labels')
    w = pp.value; w.wait_for_timeout(300); html = w.content(); ok('&lt;img src=x' in html and '<img src=x' not in html and 'L&lt;1&gt;' in html, 'label print escapes names', html[:200]); w.close()
def run57(fn, clock=None):
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (errs.append('dialog ' + d.message), d.dismiss()))
        ctx.add_init_script('window.EQMS_FIXTURE=true;')
        if clock: pg.clock.install(time=clock)
        pg.goto('file://' + os.environ.get('EQMS_APP', S + '/o57/eQMS.html')); pg.wait_for_selector('#lg-id', timeout=30000)
        try: fn(pg)
        except Exception:
            import traceback; traceback.print_exc(); res.append(False)
        ok(not errs, 'no page errors (' + fn.__name__ + ')', errs[:3])
        b.close()
# real reload in the downloaded file (IndexedDB): attach, reload, download
def local():
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); pg = ctx.new_page()
        pg.goto('file://' + os.environ.get('EQMS_APP', S + '/o57/eQMS.html')); pg.wait_for_selector('#lg-id', timeout=30000); pg.wait_for_timeout(1500)
        ok(pg.evaluate("()=>window.__comp.rsMode()") == 'local', 'local mode')
        pg.evaluate("()=>{const i=document.createElement('input');i.type='file';i.id='tmpf';document.body.appendChild(i)}"); pg.set_input_files('#tmpf', D + 'evidence.pdf')
        r = pg.evaluate("async()=>{const c=window.__comp;const ok=await c.atAdd({files:[document.getElementById('tmpf').files[0]],mod:'Change control',rec:'CC-TEST-1',desc:'Evidence for the test',actor:{name:'Tester'},can:()=>true,msgKey:'x1',okKey:'x2'});return ok}")
        ok(r, 'attached in local mode'); pg.wait_for_timeout(4000)
        pg.reload(); pg.wait_for_selector('#lg-id', timeout=30000); pg.wait_for_timeout(3000)
        with pg.expect_download() as dl: msg = pg.evaluate("()=>{const c=window.__comp;const a=(c.state.atFiles||[]).find(x=>x.rec==='CC-TEST-1');return a?c.atSave(a):'none'}")
        data = open(dl.value.path(), 'rb').read()
        ok(hashlib.sha256(data).hexdigest() == SHA, 'browser database: after a real reload the downloaded file is the original (' + str(len(data)) + ' bytes)')
        b.close()
run57(body)
run57(year, datetime.datetime(2027, 1, 4, 10, 0, 0))
run57(year26)
run57(ebmr)
local()
print('TOTAL', len(res), 'FAIL', res.count(False))
