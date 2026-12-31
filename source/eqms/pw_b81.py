# b81: the website served by the Node server (site mode) after the move from the PHP store
import json, sys, urllib.request
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8181'
exec(open('/home/claude/eqms/pw_b51.py').read().split('def wcsv')[0].replace("run(", "_run_unused("))
from playwright.sync_api import sync_playwright
R = []
def ok(c, name, extra=''):
    R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + name + ('' if c else ' :: ' + str(extra)[:300]))
with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '/'); pg.wait_for_selector('#lg-id', timeout=60000)
    body = pg.inner_text('body')
    ok('Super@2026' not in body, 'the site loader opens the sign-in page, with no published password shown')
    ok(pg.evaluate('window.EQMS_API') == '/api', 'the app keeps its records on this server (/api)')
    signin(pg, 'b75ann', 'Pass#Word1'); pg.wait_for_timeout(2500)
    ok(pg.locator('#lg-id').count() == 0, 'a person moved from the MySQL store signs in with the same password')
    pg.wait_for_timeout(2000)
    t = pg.inner_text('body')
    ok('Ann Author' in t, 'the signed-in name comes from the moved record', t[:200])
    ok(not [e for e in errs if 'ResizeObserver' not in e], 'no script errors', errs[:3])
    b.close()
print(f'{sum(R)}/{len(R)} passed')
