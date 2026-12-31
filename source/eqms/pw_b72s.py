# b72: PDF rendition on the eQMS server with LibreOffice (POST /api/convert), used by the app in server mode
exec(open('/home/claude/eqms/pw_b51.py').read().split('def products')[0].replace("run(", "_run_unused("))
import subprocess, tempfile, urllib.request, json, os, time, base64, io
from pypdf import PdfReader
dbf = tempfile.mktemp(suffix='.sqlite'); PORT = '8098'; B = 'http://localhost:' + PORT
PRIV = tempfile.mkdtemp(prefix='eqmspriv_')  # b80: the first password is generated on the server, in the private folder
FIRSTPW = lambda: re.search(r'Temporary password: (\S+)', open(PRIV + '/eqms-first-password.txt').read())[1]
env = dict(os.environ, PORT=PORT, EQMS_DB='sqlite', EQMS_SQLITE_FILE=dbf, EQMS_PRIVATE_DIR=PRIV, EQMS_SECRET='t72', EQMS_SOFFICE=S + '/sof.sh')
srv = subprocess.Popen(['node', 'src/server.js'], cwd=S + '/server', env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
def conv(A, path):
    u = base64.b64encode(open(path, 'rb').read()).decode()
    r = A.evaluate("""async ([u,n])=>{const b=Uint8Array.from(atob(u),c=>c.charCodeAt(0)); const r=await window.__comp.cvToPdf(n,b,'Super administrator'); let s=''; if(r.u8){for(let i=0;i<r.u8.length;i++)s+=String.fromCharCode(r.u8[i]);} return {how:r.how||'',note:r.note||'',pages:r.pages||0,b:r.u8?btoa(s):''}}""", [u, os.path.basename(path)])
    if r['b']: r['rd'] = PdfReader(io.BytesIO(base64.b64decode(r['b'])))
    return r
try:
    for _ in range(60):
        try:
            if json.load(urllib.request.urlopen(B + '/api/health'))['ok']: break
        except Exception: time.sleep(0.5)
    ok(json.load(urllib.request.urlopen(B + '/api/health'))['convert'] is True, 'server reports PDF conversion set up (EQMS_SOFFICE)')
    with sync_playwright() as p:
        b = p.chromium.launch(); errs = []
        A = b.new_context(viewport={'width': 1440, 'height': 1000}).new_page(); A.add_init_script(open('/home/claude/eqms/autosign.js').read()); A.on('pageerror', lambda e: errs.append(str(e)))
        A.goto(B + '/'); A.wait_for_selector('#lg-id'); signin(A, 'superadmin', FIRSTPW(), 'Admin#Server2026'); A.wait_for_timeout(1500)
        r = conv(A, '/tmp/b72s/sop_sample.docx'); rd = r.get('rd')
        ok(rd is not None and 'Converted on the eQMS server with LibreOffice' in r['how'] and 'real text' in r['how'], 'connected to the server: Word converted by LibreOffice on the server', r['how'] or r['note'])
        t = ''.join((pg.extract_text() or '') for pg in rd.pages) if rd else ''
        ok(len(rd.pages) == 6 and 'Handling of Deviations' in t and 'Annexure 1' in t and float(rd.pages[-1].mediabox.width) > float(rd.pages[-1].mediabox.height), 'server PDF: same pages and landscape annexure, with real text', len(rd.pages) if rd else 0)
        open('/tmp/b72s/srv.pdf', 'wb').write(base64.b64decode(r['b'])); pf = subprocess.run(['pdffonts', '/tmp/b72s/srv.pdf'], capture_output=True, text=True).stdout
        ok(pf.count(' yes ') >= 2 and ('Carlito' in pf or 'Calibri' in pf or 'Liberation' in pf), 'server PDF has the document fonts embedded (vector text, not page pictures)', pf[:400])
        r = conv(A, '/tmp/b72s/sop_sample.doc'); ok(r.get('rd') is not None and 'LibreOffice' in r['how'], 'old Word 97-2003 (.doc) converted on the server', r['how'] or r['note'])
        print('PAGE ERRORS', errs[:3]); ok(not errs, 'no page errors')
        b.close()
finally:
    srv.terminate(); out = srv.communicate(timeout=10)[0].decode(errors='ignore'); print('\n'.join(l for l in out.splitlines() if '[convert]' in l))
print('TOTAL', len(res), 'FAIL', res.count(False))
