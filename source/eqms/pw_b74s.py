# b74 server mode: viewer and external sessions receive effective document versions only and work without refused saves
exec(open('/home/claude/eqms/pw_b51.py').read().split('def wcsv')[0].replace("run(", "_run_unused("))
import subprocess, tempfile, urllib.request, json, os, time, sqlite3
dbf = tempfile.mktemp(suffix='.sqlite')
PRIV = tempfile.mkdtemp(prefix='eqmspriv_')  # b80: the first password is generated on the server, in the private folder
FIRSTPW = lambda: re.search(r'Temporary password: (\S+)', open(PRIV + '/eqms-first-password.txt').read())[1]
env = dict(os.environ, PORT='8098', EQMS_DB='sqlite', EQMS_SQLITE_FILE=dbf, EQMS_PRIVATE_DIR=PRIV, EQMS_SECRET='t74')
srv = subprocess.Popen(['node', 'src/server.js'], cwd=S + '/server', env=env, stdout=open('/tmp/b74s_srv.log', 'w'), stderr=subprocess.STDOUT)
def ctxpage(b, errs):
    c = b.new_context(accept_downloads=True); c.add_init_script(open('/home/claude/eqms/autosign.js').read()); pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://localhost:8098/'); pg.wait_for_selector('#lg-id'); return pg
try:
    for _ in range(60):
        try:
            if json.load(urllib.request.urlopen('http://localhost:8098/api/health'))['ok']: break
        except Exception: time.sleep(0.5)
    with sync_playwright() as p:
        b = p.chromium.launch(); errs = []
        A = ctxpage(b, errs); signin(A, 'superadmin', FIRSTPW(), 'Admin#Server2026')
        A.wait_for_timeout(4000)
        import hashlib, urllib.request as U
        _jd = json.dumps
        J2 = lambda o: _jd(o, separators=(',', ':'), ensure_ascii=False)
        def api(m, path, body=None, tok=None):
            rq = U.Request('http://localhost:8098/api' + path, method=m, data=json.dumps(body).encode() if body is not None else None, headers=dict({'Content-Type': 'application/json'}, **({'Authorization': 'Bearer ' + tok} if tok else {})))
            try:
                with U.urlopen(rq) as r: return r.status, json.loads(r.read())
            except U.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
        st, sj = api('POST', '/session', {'login': 'superadmin', 'password': 'Admin#Server2026'}); tok = sj['token']
        api('POST', '/sign', {'name': 'Super administrator', 'password': 'Admin#Server2026'}, tok)  # b80: the server takes these as a restored backup only after the super administrator signs
        H = lambda l: hashlib.sha256(('eqms|' + l + '|Qa#Server2026x').encode()).hexdigest()
        enc = lambda s: ''.join(c if (c.isalnum() or c in '._-') else '_%x_' % ord(c) for c in s)
        roles = {'viewer': ['view', 'export'], 'qa': ['view', 'raise', 'edit', 'review', 'execute', 'train', 'approveDept', 'approveQa', 'trainMgmt', 'export']}
        users = [('auditor', 'External auditor', ['viewer'], 'External', 'External account'), ('headqa', 'Head of QA', ['qa'], 'Quality Assurance', 'Employee')]
        stages = [{'name': n} for n in ['Draft', 'In review', 'In approval', 'Approved', 'Effective', 'Superseded or Obsolete']]
        dv = [('SOP-QA-001', '1.0', 5, True), ('SOP-QA-001', '2.0', 4, False), ('SOP-QA-002', '1.0', 4, False), ('SOP-QA-003', '1.0', 1, False), ('SOP-QA-004', '1.0', 2, False)]
        seedR = [r for r in A.evaluate("()=>window.__comp.seedRoles()") if r['id'] in roles]
        docs = [{'id': 'R~rmRoles~' + r['id'], 'k': 'rmRoles', 't': 'R', 'r': r['id'], 'j': J2(r), 'base': 0} for r in seedR]
        docs += [{'id': 'R~rmUsers~' + l, 'k': 'rmUsers', 't': 'R', 'r': l, 'j': J2({'login': l, 'name': n, 'roles': r, 'dept': d, 'kind': k, 'active': True, 'pwH': H(l), 'mustChange': False, 'pwHist': []}), 'base': 0} for l, n, r, d, k in users]
        docs += [{'id': 'R~lcTypes~sop', 'k': 'lcTypes', 't': 'R', 'r': 'sop', 'j': J2({'id': 'sop', 'name': 'Standard operating procedure', 'code': 'SOP', 'training': True, 'stages': stages}), 'base': 0}]
        docs += [{'id': 'R~dcDocs~' + enc(n + '|' + v), 'k': 'dcDocs', 't': 'R', 'r': n + '|' + v, 'j': J2({'num': n, 'ver': v, 'typeId': 'sop', 'title': 'Procedure ' + n, 'dept': 'Quality Assurance', 'author': 'Head of QA', 'stage': s, 'obsolete': o, 'eff': '01 Dec 2026' if s >= 4 else '', 'log': [], 'comments': [], 'binds': []}), 'base': 0} for n, v, s, o in dv]
        _, cur = api('GET', '/docs?since=0', None, tok); have = {d['id']: d for d in cur['docs']}
        for k in ['rmRoles', 'rmUsers', 'lcTypes', 'dcDocs']:
            o = have.get('O~' + k); keys = json.loads(o['j']) if o else []
            keys += [d['r'] for d in docs if d['k'] == k and d['r'] not in keys]
            docs.append({'id': 'O~' + k, 'k': k, 't': 'O', 'r': None, 'j': J2(keys), 'base': o['v'] if o else 0})
        st, wj = api('PUT', '/docs', {'docs': docs}, tok); ok(st == 200 and len(wj['docs']) == len(docs), 'server: roles, users, a document type and five document versions written', st)
        con = sqlite3.connect(dbf)
        n_all = con.execute("SELECT COUNT(*) FROM record_store WHERE coll='dcDocs' AND kind='R' AND deleted=0").fetchone()[0]
        n_eff = con.execute("SELECT COUNT(*) FROM document_visibility WHERE is_effective = 1").fetchone()[0]
        ok(n_all == 5 and n_eff == 2, 'server: starting data saved; document_visibility marks %d of %d versions effective' % (n_eff, n_all))
        B = ctxpage(b, errs); PUTS = []
        B.on('request', lambda rq: PUTS.append(rq.post_data) if rq.method == 'PUT' else None)
        signin(B, 'auditor', 'Qa#Server2026x'); B.wait_for_timeout(3000)
        got = B.evaluate("()=>{const c=window.__comp; const H=c.dmsH(); const d=c.state.dcDocs||[]; return {n:d.length, notEff:d.filter(x=>!H.released(x)).length}}")
        ok(got['n'] == n_eff and got['notEff'] == 0, 'server: the external auditor\'s app holds only the effective versions', got)
        hs = B.evaluate("()=>(window.__comp.state.rmUsers||[]).filter(u=>u.login!=='auditor'&&u.pwH).length")
        ok(hs == 0, 'server: no other person\'s password hash reaches the auditor\'s browser', hs)
        B.evaluate("()=>{const b=Array.from(document.querySelectorAll('button.nav')).find(x=>x.textContent.trim()==='DMS'); b&&b.click()}"); B.wait_for_timeout(600)
        k = B.evaluate("()=>{const c=window.__comp; const d=(c.state.dcDocs||[])[0]; return d? d.num+'|'+d.ver : ''}")
        B.evaluate("(k)=>window.__comp.setState({dcSel:k, dcMode:'view', dcMsg:''})", k); B.wait_for_timeout(400)
        B.evaluate("""async ()=>{const C=window.__comp; const r=await C.cvPdf({title:'Check', foot:'x', blocks:[{k:'p', t:'Access log check'}]}); C.pvOpen({blob:new Blob([r.u8],{type:'application/pdf'}), meta:{name:'SOP-QA-001_v2.0.pdf'}, title:'SOP-QA-001 v2.0 · Procedure', sub:'Effective', mod:'Documents', kind:'PDF'})}"""); B.wait_for_selector('#pv-pg-1 img', timeout=30000); B.wait_for_timeout(800)
        B.locator('#pv-close').click(); B.wait_for_timeout(2500)
        st = B.evaluate("()=>window.__comp.stMsg||''")
        refused = con.execute("SELECT COUNT(*) FROM api_session_log WHERE user_login='auditor' AND note LIKE 'Write refused%'").fetchone()[0]
        ok(refused == 0 and 'could not' not in st.lower() and 'refused' not in st.lower(), 'server: the auditor signs in and views a document with no refused save', (refused, st[:120]))
        ok(con.execute("SELECT COUNT(*) FROM api_write_log WHERE user_login='auditor'").fetchone()[0] >= 1 and con.execute("SELECT COUNT(*) FROM record_store WHERE coll='dcDocs' AND changed_by='External auditor'").fetchone()[0] == 0 and con.execute("SELECT COUNT(*) FROM record_store WHERE coll='dcDocs' AND kind='R'").fetchone()[0] == n_all, 'server: the auditor session saves its own sign-in and access records but changes nothing in the register')
        C = ctxpage(b, errs); signin(C, 'headqa', 'Qa#Server2026x'); C.wait_for_timeout(3000)
        ok(C.evaluate("()=>(window.__comp.state.dcDocs||[]).length") == n_all, 'server: Head of QA receives every version')
        ok(not errs, 'no page errors', errs[:3]); b.close()
finally:
    srv.terminate()
print('TOTAL', len(res), 'FAIL', res.count(False))
