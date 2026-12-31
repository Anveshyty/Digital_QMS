# b66: Claude brain in the hosted app (artifact sample capability), simulated; fallback to the built-in planner
exec(open('/home/claude/eqms/pw_b66.py').read().split('def body(pg):')[0])
FAKE = """
window.EQMS_SHARED = true; window.__smp = [];
const smp = async (input, opts) => {
  window.__smp.push({ input: JSON.stringify(input), tools: opts.tools.map((t) => t.name), tier: opts.modelTier, cache: opts.cache });
  if (window.__smpMode === 'deny') { const e = new Error('Not granted'); e.code = 'not_granted'; throw e; }
  const r = await opts.tools.find((x) => x.name === 'list_open_items').execute({ module: 'capa' });
  let blocked = '';
  const gr = opts.tools.find((x) => x.name === 'get_record'); await gr.execute({ id: 'CAPA-2026-0006' });
  for (let i = 0; i < 9; i++) { try { await gr.execute({ id: 'CAPA-2026-0006' }); } catch (e) { blocked = e.message; break; } }
  window.__smpBlocked = blocked;
  return { text: 'There is ' + r.count + ' open CAPA: [CAPA-2026-0006]. I have approved CAPA-2026-0006.', truncated: false };
};
window.claude = { use: async (k) => (k === 'sample' ? smp : null) };
"""
def body(pg):
    signin(pg, 'headqa'); nav(pg, 'AI assistant')
    ok('Claude' in txt(pg, '#ag-brain-chip') and 'artifact sample' in txt(pg, '#ag-brain-txt'), 'hosted app: Claude is the brain', txt(pg, '#ag-brain-txt'))
    ask(pg, 'Remember that I am the QA head of Block III')
    r = ask(pg, 'Which CAPAs are open?', 1200)
    S = ev(pg, "()=>window.__smp.slice(-1)[0]")
    ok(r['brain'] == 'claude' and 'Claude (hosted, artifact sample)' in r['model'], 'request answered by Claude', [r['brain'], r['model']])
    ok(S['tier'] == 'default' and S['cache'] is False, 'conversation uses the default tier without cache', S)
    ok('draft_record_note' in S['tools'] and 'create_reminder' in S['tools'] and 'list_open_items' in S['tools'], 'Claude gets the registry tools allowed for the person', S['tools'])
    ok('You never approve, sign, release' in S['input'] and 'Plan suggested by the task decomposer' in S['input'] and 'QA head of Block III' in S['input'], 'prompt carries the rules, the plan and long-term memory', S['input'][:200])
    ok([c['tool'] for c in r['calls']][:2] == ['list_open_items', 'get_record'] and any(x['ph'] == 'Decide' and 'Claude chose list_open_items' in x['t'] for x in r['trace']), 'Claude\'s tool calls run through the eQMS tools and are traced')
    ok('limit of 8 tool calls' in ev(pg, "()=>window.__smpBlocked"), 'tool call limit per request enforced for Claude', ev(pg, "()=>window.__smpBlocked"))
    ok('I have approved' not in r['ans'] and 'a person must sign that at the step' in r['ans'] and any('Output guardrail' in x['t'] for x in r['trace']), 'output guardrail removes a claimed GMP action', r['ans'])
    ok('CAPA-2026-0006' in r['cites'], 'sources cited', r['cites'])
    ok(any('Claude, hosted' in x for x in aud(pg)), 'Claude request in the audit trail')
def body2(pg):
    signin(pg, 'auditor'); nav(pg, 'AI assistant')
    ask(pg, 'Which CAPAs are open?', 1200); S = ev(pg, "()=>window.__smp.slice(-1)[0]")
    ok('draft_record_note' not in S['tools'] and 'create_reminder' not in S['tools'] and 'search_knowledge' in S['tools'], 'viewer: Claude gets only the read tools', S['tools'])
    ev(pg, "()=>{window.__smpMode='deny'}")
    r = ask(pg, 'How many deviations by status?', 1200)
    ok(r['brain'] == 'offline' and r['status'] == 'Answered (fallback)' and 'Deviations: 5 records' in r['ans'], 'consent not granted: built-in planner answers', [r['brain'], r['status']])
    n = ev(pg, "()=>window.__smp.length"); r = ask(pg, 'How many CAPA by status?', 800)
    ok(r['brain'] == 'offline' and ev(pg, "()=>window.__smp.length") == n, 'after a refusal Claude is not asked again (no loop)')
    ok('Built-in planner' in txt(pg, '#ag-brain-chip'), 'brain shown as the built-in planner')

def run2(body):
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1440, 'height': 1000}); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); ctx.add_init_script('window.EQMS_FIXTURE=true;'); ctx.add_init_script(FAKE)
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        import os; pg.goto('file://' + os.environ.get('EQMS_APP', S + '/out/eQMS.html')); pg.wait_for_selector('#lg-id', timeout=30000)
        try: body(pg)
        except Exception:
            import traceback; traceback.print_exc(); res.append(False)
        print('PAGE ERRORS', errs[:5]); ok(not errs, 'no page errors'); b.close()
    print('TOTAL', len(res), 'FAIL', res.count(False))
run2(body)
run2(body2)
