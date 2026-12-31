# b80: server-side security with the app, the Node.js server and its database together (SQLite here; the same API on SQL Server):
# the first password from the private file, passwords and signatures checked by the server, refusals explained, the clock check,
# Sign in with Microsoft (with a stand-in for Entra ID), and the Server audit trail tab (rows, hash chain, signature register, CSV).
exec(open('/home/claude/eqms/pw_b51.py').read().split('def wcsv')[0].replace("run(", "_run_unused("))
exec('def wcsv' + open('/home/claude/eqms/pw_b51.py').read().split('def wcsv')[1].split('\ndef ')[0])
exec('def adm' + open('/home/claude/eqms/pw_b51.py').read().split('def adm')[1].split('\ndef ')[0])
exec('def import_master' + open('/home/claude/eqms/pw_b51.py').read().split('def import_master')[1].split('\ndef ')[0])
import subprocess, tempfile, urllib.request as U, json, os, time, sqlite3, hashlib
TMP = tempfile.mkdtemp(prefix='pw80_')
DBF = TMP + '/eqms.sqlite'
env = dict(os.environ, PORT='8096', EQMS_SQLITE_FILE=DBF, EQMS_PRIVATE_DIR=TMP, EQMS_SECRET='t80', EQMS_APP_FILE=S + '/o80/eQMS.html',
           EQMS_OIDC_ISSUER='http://localhost:8091', EQMS_OIDC_CLIENT_ID='eqms-app', EQMS_OIDC_CLIENT_SECRET='shh', EQMS_IDLE_MINUTES='15')
idp = subprocess.Popen(['node', S + '/b80/mock_idp.js'], env=dict(os.environ, MOCK_IDP_PORT='8091'), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
srv = subprocess.Popen(['node', 'src/server.js'], cwd=S + '/server', env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
BASE = 'http://localhost:8096'
def api(m, path, body=None, tok=None, hdr=None):
    rq = U.Request(BASE + '/api' + path, method=m, data=json.dumps(body).encode() if body is not None else None, headers=dict({'Content-Type': 'application/json'}, **({'Authorization': 'Bearer ' + tok} if tok else {}), **(hdr or {})))
    try:
        with U.urlopen(rq) as r: return r.status, json.loads(r.read())
    except U.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
J2 = lambda o: json.dumps(o, separators=(',', ':'), ensure_ascii=False)
H = lambda l, p: hashlib.sha256(('eqms|' + l + '|' + p).encode()).hexdigest()
def q(sql, *a):
    c = sqlite3.connect(DBF); r = c.execute(sql, a).fetchall(); c.close(); return r
def ctxpage(b, errs, clock_shift=0):
    c = b.new_context(accept_downloads=True); c.add_init_script(open(S + '/autosign.js').read())
    if clock_shift: c.add_init_script('(() => { const n = Date.now; Date.now = () => n() + %d; })();' % clock_shift)
    pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(BASE + '/'); pg.wait_for_selector('#lg-id'); return pg
try:
    for _ in range(60):
        try:
            if api('GET', '/health')[1].get('ok'): break
        except Exception: time.sleep(0.5)
    first = re.search(r'Temporary password: (\S+)', open(TMP + '/eqms-first-password.txt').read())[1]
    with sync_playwright() as p:
        b = p.chromium.launch(); errs = []
        A = ctxpage(b, errs)
        body = txt(A)
        ok('Super@2026' not in body and A.locator('#lg-sso').count() == 1, 'sign-in page: no published password, and Sign in with Microsoft is offered', body[:300])
        signin(A, 'superadmin', 'Super@2026'); ok('not correct' in txt(A).lower(), 'the published starting password is refused by the server')
        signin(A, 'superadmin', first, 'Admin#Server2026'); A.wait_for_timeout(2500)
        ok(A.locator('#lg-id').count() == 0, 'the first password from the private file works, and the new password is set through the server')
        st, sj = api('POST', '/session', {'login': 'superadmin', 'password': 'Admin#Server2026'}); tok = sj.get('token')
        ok(st == 200 and q("SELECT body FROM record_store WHERE doc_id='R~rmUsers~superadmin'")[0][0].count('$2y$') >= 1, 'the server keeps the new password as a bcrypt hash')
        seedR = A.evaluate("()=>window.__comp.seedRoles()")
        roles = {r['id']: r for r in seedR if r['id'] in ('qa', 'initiator', 'viewer')}
        users = [('headqa', 'Head of QA', 'qa', 'headqa@corp.example'), ('ini1', 'I. Nair', 'initiator', 'ini1@corp.example')]
        _, cur = api('GET', '/docs?since=0', None, tok); have = {d['id']: d for d in cur['docs']}
        docs = [{'id': 'R~rmRoles~' + k, 'k': 'rmRoles', 't': 'R', 'r': k, 'j': J2(v), 'base': have['R~rmRoles~' + k]['v'] if 'R~rmRoles~' + k in have else 0} for k, v in roles.items()]
        docs += [{'id': 'R~rmUsers~' + l, 'k': 'rmUsers', 't': 'R', 'r': l, 'j': J2({'login': l, 'name': n, 'roles': [r], 'dept': 'Quality Assurance', 'kind': 'Employee', 'email': e, 'active': True, 'pwH': H(l, 'Qa#Server2026x'), 'mustChange': False, 'pwHist': [], 'pwSet': time.strftime('%d %b %Y')}), 'base': 0} for l, n, r, e in users]
        o = have.get('O~rmUsers'); keys = json.loads(o['j']) if o else []
        docs.append({'id': 'O~rmUsers', 'k': 'rmUsers', 't': 'O', 'r': None, 'j': J2(keys + [u[0] for u in users]), 'base': o['v'] if o else 0})
        st, wj = api('PUT', '/docs', {'docs': docs}, tok)
        ok(st == 200 and not wj.get('refused'), 'roles and two accounts created through the API', wj.get('refused'))
        # a signed change in the app: the password goes to the server, the signature is bound to what was saved
        n0 = q("SELECT COUNT(*) FROM api_signature")[0][0]
        PUTH = []
        A.on('request', lambda rq: PUTH.append(rq.headers) if rq.method == 'PUT' else None)
        import_master(A, 'Server check product 80'); A.wait_for_timeout(3500)
        sig = q("SELECT signer_name, meaning, signed_docs, used_at FROM api_signature WHERE used_at IS NOT NULL AND signed_docs LIKE '%msMasters%' ORDER BY signature_id DESC")
        ok(q("SELECT COUNT(*) FROM api_signature")[0][0] > n0 and sig and sig[0][0] == 'Super administrator', 'a signed change in the app: the server checked the password and bound the signature to the saved masters', sig[:1])
        aud = q("SELECT signature_ids, changes FROM api_audit WHERE doc_id='V~msMasters' ORDER BY audit_id DESC")
        ok(aud and aud[0][0] and 'Server check product 80' in aud[0][1], 'the server audit trail has the change, its new value and the signature', aud[:1])
        ok(PUTH and all('x-eqms-clock' in h for h in PUTH), 'every save carries the computer\'s clock', PUTH[:1])
        # Head of QA in the app: no password hashes, a wrong signature password refused by the server, a refused change explained
        B = ctxpage(b, errs); signin(B, 'headqa', 'Qa#Server2026x'); B.wait_for_timeout(2500)
        ok(B.evaluate("()=>(window.__comp.state.rmUsers||[]).every(u=>!u.pwH||u.pwH==='server')"), 'no password hash reaches the browser')
        ok(B.evaluate("()=>window.__comp.uaPwOk('Head of QA','wrong')") is False and B.evaluate("()=>window.__comp.uaPwOk('Head of QA','Qa#Server2026x')") is True, 'signature passwords are checked by the server')
        ok(q("SELECT COUNT(*) FROM api_session_log WHERE user_login='headqa' AND event='failed' AND note LIKE 'Signature:%'")[0][0] == 1, 'the wrong signature password is in the sign-in log')
        B.evaluate("()=>{const c=window.__comp; c.setState({rmRoles:(c.state.rmRoles||[]).map(r=>r.id==='viewer'?Object.assign({},r,{perms:Object.assign({},r.perms,{approveQa:true})}):r)})}"); B.wait_for_timeout(3500)
        tell = txt(B, '#rs-tell')
        ok('Not saved' in tell and 'cannot change this account or role' in tell, 'a change the server refuses is explained, and the saved version comes back', tell[:200])
        ok(json.loads(q("SELECT body FROM record_store WHERE doc_id='R~rmRoles~viewer'")[0][0])['perms'].get('approveQa') in (None, False), 'the role is unchanged in the database')
        # a computer whose clock is 15 minutes ahead cannot save
        C = ctxpage(b, errs, clock_shift=15 * 60000); signin(C, 'ini1', 'Qa#Server2026x'); C.wait_for_timeout(3000)
        ok('15 minutes ahead' in txt(C, '#rs-tell') and q("SELECT COUNT(*) FROM api_write_log WHERE user_login='ini1'")[0][0] == 0, 'a computer whose clock is 15 minutes ahead is told, and nothing is saved', txt(C, '#rs-tell')[:200])
        # Sign in with Microsoft
        D = ctxpage(b, errs); U.urlopen('http://localhost:8091/set?user=headqa@corp.example')
        D.locator('#lg-sso').click(); D.wait_for_timeout(500)
        for _ in range(40):
            if D.locator('#lg-id').count() == 0: break
            D.wait_for_timeout(300)
        ok(D.locator('#lg-id').count() == 0 and D.evaluate("()=>(window.__comp.state.auth||{}).login") == 'headqa' and '#sso' not in D.url, 'Sign in with Microsoft signs Head of QA in, and the code leaves the address bar', D.url)
        ok(q("SELECT COUNT(*) FROM api_session_log WHERE user_login='headqa' AND note='Signed in with single sign-on'")[0][0] == 1, 'the sign-in log says single sign-on')
        E = ctxpage(b, errs); U.urlopen('http://localhost:8091/set?user=stranger@corp.example')
        E.locator('#lg-sso').click(); E.wait_for_timeout(2500)
        ok('No active eQMS account' in txt(E) and E.locator('#lg-id').count() == 1, 'an unknown company account is told why, on the sign-in page', txt(E)[:300])
        # the Server audit trail tab
        B.evaluate("()=>window.__comp.setState({view:'audit'})"); B.wait_for_timeout(500)
        B.get_by_role('button', name='Server audit trail', exact=True).click(); B.wait_for_timeout(2000)
        ok(B.locator('#sv-rows').count() == 1 and 'msMasters' in txt(B, '#sv-rows') or 'V~msMasters' in txt(B, '#sv-rows'), 'Server audit trail (Head of QA): the latest changes, with the server time and what changed', txt(B, '#sv-panel')[:300])
        B.locator('#sv-verify').click(); B.wait_for_timeout(1500)
        ok('intact' in txt(B, '#sv-msg'), 'Verify the chain: intact', txt(B, '#sv-msg'))
        ok(B.evaluate("()=>(window.__comp.auditLive||[])[0].change").startswith('Hash chain of the server audit trail verified: Intact'), 'the check itself is in the audit trail')
        fill(B, '#sv-rec', 'headqa'); B.locator('#sv-load').click(); B.wait_for_timeout(1200)
        ok('rmUsers' in txt(B, '#sv-panel') or 'headqa' in txt(B, '#sv-rows'), 'rows for one record', txt(B, '#sv-msg'))
        B.locator('#sv-sigs').click(); B.wait_for_timeout(1200)
        ok(B.locator('#sv-sig-rows').count() == 1 and 'Super administrator' in txt(B, '#sv-sig-rows') and 'msMasters' in txt(B, '#sv-sig-rows'), 'the signature register shows the signer, the meaning and the records signed', txt(B, '#sv-sig-rows')[:300])
        with B.expect_download() as dl: B.locator('#sv-csv').click()
        csvp = dl.value.path(); ok(csvp and 'Records signed' in open(csvp, encoding='utf-8-sig').read(), 'Export as CSV of the signature register')
        F = ctxpage(b, errs); signin(F, 'ini1', 'Qa#Server2026x'); F.wait_for_timeout(2000); F.evaluate("()=>window.__comp.setState({view:'audit'})"); F.wait_for_timeout(500)
        F.get_by_role('button', name='Server audit trail', exact=True).click(); F.wait_for_timeout(1500)
        for _ in range(40):
            if 'Only QA approvers' in txt(F, '#sv-msg'): break
            F.wait_for_timeout(250)
        ok('Only QA approvers and administrators' in txt(F, '#sv-msg') and F.locator('#sv-rows').count() == 0, 'an initiator is told that only QA and administrators read it')
        ok(q("SELECT COUNT(*) FROM api_audit")[0][0] > 5, 'server audit rows: %d' % q("SELECT COUNT(*) FROM api_audit")[0][0])
        ok(not errs, 'no page errors', errs[:3]); b.close()
finally:
    srv.terminate(); idp.terminate()
print('TOTAL', len(res), 'FAIL', res.count(False))
