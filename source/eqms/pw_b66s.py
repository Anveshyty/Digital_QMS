# b66: AI assistant on the eQMS server: Claude through /api/agent/llm (mock AI service), tools run in the app, fallback
exec(open('/home/claude/eqms/pw_b51.py').read().split('def products')[0].replace("run(", "_run_unused("))
import subprocess, tempfile, urllib.request, json, os, time, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
SEEN = []
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers.get('content-length', 0)); j = json.loads(self.rfile.read(n)); SEEN.append({'key': self.headers.get('x-api-key'), 'body': j})
        last = j['messages'][-1]; s = json.dumps(last)
        if 'FAILNOW' in s:
            out = (500, {'error': {'message': 'overloaded'}})
        elif isinstance(last['content'], list) and any(c.get('type') == 'tool_result' for c in last['content']):
            out = (200, {'content': [{'type': 'text', 'text': 'Counted through the server: ' + last['content'][0]['content'][:80]}], 'stop_reason': 'end_turn', 'model': 'mock-claude'})
        else:
            out = (200, {'content': [{'type': 'text', 'text': 'Let me count.'}, {'type': 'tool_use', 'id': 'tu1', 'name': 'count_records', 'input': {'module': 'deviations', 'by': 'status'}}], 'stop_reason': 'tool_use', 'model': 'mock-claude'})
        b = json.dumps(out[1]).encode(); self.send_response(out[0]); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
mock = HTTPServer(('127.0.0.1', 0), H); threading.Thread(target=mock.serve_forever, daemon=True).start()
dbf = tempfile.mktemp(suffix='.sqlite'); PORT = '8097'; B = 'http://localhost:' + PORT
PRIV = tempfile.mkdtemp(prefix='eqmspriv_')  # b80: the first password is generated on the server, in the private folder
FIRSTPW = lambda: re.search(r'Temporary password: (\S+)', open(PRIV + '/eqms-first-password.txt').read())[1]
env = dict(os.environ, PORT=PORT, EQMS_DB='sqlite', EQMS_SQLITE_FILE=dbf, EQMS_PRIVATE_DIR=PRIV, EQMS_SECRET='t66', ANTHROPIC_API_KEY='sk-ant-test-66', EQMS_AI_URL='http://127.0.0.1:%d/v1/messages' % mock.server_address[1])
srv = subprocess.Popen(['node', 'src/server.js'], cwd=S + '/server', env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
try:
    for _ in range(60):
        try:
            if json.load(urllib.request.urlopen(B + '/api/health'))['ok']: break
        except Exception: time.sleep(0.5)
    with sync_playwright() as p:
        b = p.chromium.launch(); errs = []
        A = b.new_context(viewport={'width': 1440, 'height': 1000}).new_page(); A.add_init_script(open('/home/claude/eqms/autosign.js').read()); A.on('pageerror', lambda e: errs.append(str(e)))
        A.goto(B + '/'); A.wait_for_selector('#lg-id'); signin(A, 'superadmin', FIRSTPW(), 'Admin#Server2026'); A.wait_for_timeout(1500)
        nav(A, 'AI assistant')
        ok('Claude' in txt(A, '#ag-brain-chip') and '/api/agent/llm' in txt(A, '#ag-brain-txt'), 'server mode: Claude through the eQMS server is the brain', txt(A, '#ag-brain-txt'))
        fill(A, '#ag-q', 'How many deviations by status?'); A.locator('#ag-ask').click()
        for _ in range(40):
            A.wait_for_timeout(300)
            if A.locator('#ag-ask').count() and A.evaluate("()=>(window.__comp.state.agRuns||[]).length"): break
        r = A.evaluate("()=>JSON.parse(JSON.stringify(window.__comp.state.agRuns.slice(-1)[0]))")
        ok(r['brain'] == 'server' and 'mock-claude' in r['model'], 'answered by Claude through the server', [r['brain'], r['model']])
        ok([c['tool'] for c in r['calls']] == ['count_records'] and r['calls'][0]['ok'], 'the tool asked for by Claude ran in the app with the person\'s permissions', r['calls'])
        ok(r['ans'].startswith('Counted through the server') and '"module":"Deviations"' in r['ans'], 'tool result sent back and the final answer shown', r['ans'][:200])
        ok(len(SEEN) == 2 and SEEN[0]['key'] == 'sk-ant-test-66' and any(t['name'] == 'search_knowledge' for t in SEEN[0]['body']['tools']), 'server added the key and passed the tool registry', len(SEEN))
        ok('sk-ant-test-66' not in A.content() and 'sk-ant-test-66' not in json.dumps(A.evaluate("()=>window.__comp.state.agRuns")), 'the API key never reaches the browser')
        ok('You never approve, sign, release' in json.dumps(SEEN[0]['body']['messages']), 'rules sent with the request')
        fill(A, '#ag-q', 'FAILNOW how many CAPA by status?'); A.locator('#ag-ask').click()
        for _ in range(40):
            A.wait_for_timeout(300)
            if A.locator('#ag-ask').count() and A.evaluate("()=>(window.__comp.state.agRuns||[]).length") == 2: break
        r = A.evaluate("()=>JSON.parse(JSON.stringify(window.__comp.state.agRuns.slice(-1)[0]))")
        ok(r['brain'] == 'offline' and r['status'] == 'Answered (fallback)' and 'CAPA: 0 records' in r['ans'], 'AI service error: the built-in planner answers', [r['brain'], r['status'], r['ans'][:80]])
        for _ in range(40):
            A.wait_for_timeout(500)
            if 'Saved to the eQMS server' in (A.evaluate("()=>window.__comp.stMsg") or ''): break
        A.wait_for_timeout(1500)
        docs = json.load(urllib.request.urlopen(urllib.request.Request(B + '/api/docs?since=0', headers={'Authorization': 'Bearer ' + A.evaluate("()=>window.__comp.rsTok")})))['docs']
        ok(any(d['k'] == 'agRuns' for d in docs) and any(d['k'] == '_audit' and 'AI assistant request' in d['j'] for d in docs), 'runs and their audit entries saved on the server')
        ok(not errs, 'no page errors', errs[:3]); b.close()
finally:
    srv.terminate(); mock.shutdown()
    try: os.unlink(dbf)
    except Exception: pass
print('TOTAL', len(res), 'FAIL', res.count(False))
