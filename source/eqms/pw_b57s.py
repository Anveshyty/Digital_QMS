# b57 server mode: a 9 MB file is sent in several saves, kept in the SQL record store and comes back for another user
exec(open('/home/claude/eqms/pw_b51.py').read().split('def wcsv')[0].replace("run(", "_run_unused("))
import subprocess, tempfile, urllib.request, json, os, hashlib, time
BIG = b'%PDF-1.4\n' + os.urandom(9 * 1048576); open('/tmp/big9.pdf', 'wb').write(BIG); H = hashlib.sha256(BIG).hexdigest()
dbf = tempfile.mktemp(suffix='.sqlite')
env = dict(os.environ, PORT='8097', EQMS_DB='sqlite', EQMS_SQLITE_FILE=dbf, EQMS_SECRET='t57')
srv = subprocess.Popen(['node', 'src/server.js'], cwd=S + '/server', env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
try:
    for _ in range(60):
        try:
            if json.load(urllib.request.urlopen('http://localhost:8097/api/health'))['ok']: break
        except Exception: time.sleep(0.5)
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); A = ctx.new_page(); errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
        A.goto('http://localhost:8097/'); A.wait_for_selector('#lg-id'); signin(A, 'superadmin', 'Super@2026', 'Admin#Server2026'); A.wait_for_timeout(2000)
        A.evaluate("()=>{const i=document.createElement('input');i.type='file';i.id='tmpf';document.body.appendChild(i)}"); A.set_input_files('#tmpf', '/tmp/big9.pdf')
        r = A.evaluate("async()=>{const c=window.__comp;return await c.atAdd({files:[document.getElementById('tmpf').files[0]],mod:'Change control',rec:'CC-SRV-1',desc:'Large evidence file',actor:{name:'Super administrator'},can:()=>true,msgKey:'x1',okKey:'x2'})}")
        ok(r, 'server: 9 MB file attached')
        for _ in range(60):
            A.wait_for_timeout(1000)
            if 'Saved to the eQMS server' in (A.evaluate("()=>window.__comp.stMsg") or ''): break
        print('status:', A.evaluate("()=>window.__comp.stMsg"))
        import sqlite3; con = sqlite3.connect(dbf); n = con.execute("SELECT COUNT(*) FROM record_store WHERE coll='fsBin' AND kind='R'").fetchone()[0]
        ok(n == 49, 'server: the file is kept as 49 rows in the record store', n)
        ok(con.execute("SELECT COUNT(*) FROM api_write_log").fetchone()[0] >= 2, 'server: sent in more than one save (6 MB each)')
        ctx2 = b.new_context(accept_downloads=True); ctx2.add_init_script(open('/home/claude/eqms/autosign.js').read()); B = ctx2.new_page(); B.goto('http://localhost:8097/'); B.wait_for_selector('#lg-id'); signin(B, 'superadmin', 'Admin#Server2026'); B.wait_for_timeout(4000)
        with B.expect_download(timeout=60000) as dl: m = B.evaluate("()=>{const c=window.__comp;const a=(c.state.atFiles||[]).find(x=>x.rec==='CC-SRV-1');return a?c.atSave(a):'none'}")
        ok(hashlib.sha256(open(dl.value.path(), 'rb').read()).hexdigest() == H, 'server: another session downloads the original 9 MB file')
        ok(not errs, 'no page errors', errs[:3]); b.close()
finally:
    srv.terminate()
print('TOTAL', len(res), 'FAIL', res.count(False))
