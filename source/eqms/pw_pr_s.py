# Password reset on the eQMS server: reset in the app, first sign-in with the temporary password through the server, nothing stored in the database
exec(open('/home/claude/eqms/pw_b51.py').read().split('def products')[0].replace("run(", "_run_unused("))
import subprocess, tempfile, urllib.request, json, os, time, re
def M(pg, k): return pg.evaluate("(k)=>window.__comp.state[k]||''", k)
dbf = tempfile.mktemp(suffix='.sqlite'); PORT = '8096'; B = 'http://localhost:' + PORT
env = dict(os.environ, PORT=PORT, EQMS_DB='sqlite', EQMS_SQLITE_FILE=dbf, EQMS_SECRET='tpr')
srv = subprocess.Popen(['node', 'src/server.js'], cwd=S + '/server', env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
def api(login, pw):
    rq = urllib.request.Request(B + '/api/session', data=json.dumps({'login': login, 'password': pw}).encode(), method='POST', headers={'Content-Type': 'application/json'})
    try: return urllib.request.urlopen(rq).status
    except urllib.error.HTTPError as e: return e.code
try:
    for _ in range(60):
        try:
            if json.load(urllib.request.urlopen(B + '/api/health'))['ok']: break
        except Exception: time.sleep(0.5)
    with sync_playwright() as p:
        b = p.chromium.launch(); errs = []
        A = b.new_context(viewport={'width': 1440, 'height': 1000}).new_page(); A.add_init_script(open('/home/claude/eqms/autosign.js').read()); A.on('pageerror', lambda e: errs.append(str(e)))
        A.goto(B + '/'); A.wait_for_selector('#lg-id'); signin(A, 'superadmin', 'Super@2026', 'Admin#Server2026'); A.wait_for_timeout(1500)
        packs(A); import_users(A, [['qa1', 'Q. Approver', 'Quality Assurance', 'QA approver']]); A.wait_for_timeout(2000)
        ok(api('qa1', 'Wrong#1') == 401, 'server: imported user known to the server')
        adm(A, 'Users')
        A.evaluate("()=>window.__comp.setState({uaSel:'Q. Approver'})"); A.wait_for_timeout(300)
        fill(A, '#ua-ew', 'Forgot the password, ticket IT-5530'); click(A, 'Reset password')
        fill(A, '#es-c', 'Identity checked by phone'); fill(A, '#es-p', 'Admin#Server2026'); A.locator('#es-sign').click(); A.wait_for_timeout(500)
        mm = re.search(r'Temporary password: (\S+) \.', M(A, 'uaMsg')); tp = mm.group(1) if mm else None; ok(tp, 'server: reset signed, temporary password shown', M(A, 'uaMsg'))
        for _ in range(40):
            A.wait_for_timeout(500)
            if 'Saved to the eQMS server' in (A.evaluate("()=>window.__comp.stMsg") or ''): break
        A.wait_for_timeout(1500)
        raw = open(dbf, 'rb').read(); ok(tp.encode() not in raw, 'server: the temporary password is nowhere in the database file')
        ok(api('qa1', tp) == 200, 'server: the temporary password works through the server')
        Q = b.new_context(viewport={'width': 1440, 'height': 1000}).new_page(); Q.add_init_script(open('/home/claude/eqms/autosign.js').read()); Q.on('pageerror', lambda e: errs.append(str(e)))
        Q.goto(B + '/'); Q.wait_for_selector('#lg-id')
        for _ in range(20):
            fill(Q, '#lg-id', 'qa1'); fill(Q, '#lg-pw', tp); click(Q, 'Sign in'); Q.wait_for_timeout(800)
            if Q.locator('#lg-np').count() or Q.locator('#lg-id').count() == 0: break
        ok(Q.locator('#lg-np').count() == 1, 'server: first sign-in asks for a new password', M(Q, 'lgMsg'))
        fill(Q, '#lg-np', 'Approver#Fresh26'); fill(Q, '#lg-np2', 'Approver#Fresh26'); click(Q, 'Set the new password'); Q.wait_for_timeout(500)
        ok(Q.locator('#lg-id').count() == 0, 'server: new password set and signed in', M(Q, 'lgMsg'))
        for _ in range(40):
            Q.wait_for_timeout(500)
            if 'Saved to the eQMS server' in (Q.evaluate("()=>window.__comp.stMsg") or ''): break
        Q.wait_for_timeout(1500)
        ok(api('qa1', 'Approver#Fresh26') == 200 and api('qa1', tp) == 401, 'server: new password works, temporary password no longer does')
        for i in range(5): api('qa1', 'Wrong#' + str(i))
        ok(api('qa1', 'Approver#Fresh26') == 423, 'server: five failures lock the login for 15 minutes')
        ok(not errs, 'no page errors', errs[:3]); b.close()
finally:
    srv.terminate()
print('TOTAL', len(res), 'FAIL', res.count(False))
