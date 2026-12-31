# b76: demo version with every account on the sign-in page and all masters
exec(open('/home/claude/eqms/h54.py').read())
import os
from playwright.sync_api import sync_playwright
DEMO = 'file:///home/claude/eqms/o76/eQMS_demo.html'
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def classic(pg):
    b = pg.get_by_role('button', name='Classic interface', exact=True)
    if b.count(): b.first.click(); pg.wait_for_timeout(400)
def demo_body(pg):
    pg.goto(DEMO); pg.wait_for_selector('#dm-panel'); pg.wait_for_timeout(500)
    t = txt(pg)
    ok('Demo accounts' in t and 'Sign@2026' in t and 'Super@2026' in t and 'Showing 55 of 55 accounts in 10 departments.' in t, 'sign-in page lists the 55 demo accounts with their passwords')
    ok(pg.locator('#dm-panel button.btnp').count() == 14, 'Start here shows 14 accounts with what to try', pg.locator('#dm-panel button.btnp').count())
    ok('Example accounts (example app)' not in t, 'the old example list is replaced by the demo panel')
    pg.select_option('#dm-dept', 'Quality Assurance'); pg.wait_for_timeout(200)
    ok('Showing 9 of 55' in txt(pg) or 'of 55 accounts' in txt(pg), 'department filter', txt(pg)[txt(pg).find('Showing'):][:40])
    n_qa = ev(pg, "()=>document.querySelectorAll('[id^=dm-row-]').length"); ok(n_qa == ev(pg, "()=>window.__comp.state.rmUsers.filter(u=>u.active&&u.dept==='Quality Assurance').length"), 'department filter shows only that department', n_qa)
    pg.select_option('#dm-dept', ''); pg.select_option('#dm-role', 'Document controller'); pg.wait_for_timeout(200)
    ok(sorted(ev(pg, "()=>[...document.querySelectorAll('[id^=dm-row-]')].map(b=>b.id.slice(7))")) == ['kyadav', 'mdas', 'nsunkara'], 'role filter')
    pg.select_option('#dm-role', ''); fill(pg, '#dm-q', 'gorantla'); pg.wait_for_timeout(200)
    ok(ev(pg, "()=>[...document.querySelectorAll('[id^=dm-row-]')].map(b=>b.id.slice(7))") == ['lgorantla'], 'search by name')
    fill(pg, '#dm-q', ''); pg.wait_for_timeout(200)
    logins = ev(pg, "()=>window.__comp.state.rmUsers.filter(u=>u.active).map(u=>u.login)")
    bad = []
    for lg in logins:
        pg.locator('#dm-row-' + lg).click(); pg.wait_for_timeout(250)
        cu = ev(pg, "()=>{const u=window.__comp.uaCur&&window.__comp.uaCur();return u?u.login:''}")
        bar = pg.locator('#demo-bar').count()
        if cu != lg or not bar: bad.append((lg, cu, bar, ev(pg, "()=>window.__comp.state.lgMsg")))
        if pg.locator('#demo-bar button').count(): pg.locator('#demo-bar button').click(); pg.wait_for_timeout(250)
        else: ev(pg, "()=>window.__comp.setState({auth:null})")
        if not pg.locator('#dm-panel').count(): pg.goto(DEMO); pg.wait_for_selector('#dm-panel')
    ok(not bad and len(logins) == 55, 'one click signs in every one of the 55 accounts and Switch user returns to the sign-in page', bad[:3])
    pg.locator('#dm-go-headqa').click(); pg.wait_for_timeout(500)
    ok('Demo version with example data. Signed in as Head of QA (QA approver, Quality Assurance).' in txt(pg), 'demo bar names the account, role and department')
    s = ev(pg, """()=>{const s=window.__comp.state;const C=window.__comp;const eff=C.mdEffMasters();return {lists:Object.keys(s.msMasters||{}).length, vals:Object.values(s.msMasters||{}).reduce((a,l)=>a+l.length,0),
      types:s.mdTypes.map(t=>t.code+':'+t.status), recs:s.mdRecs.length, emp:(s.mdEmp||[]).length, mat:(s.supMat||[]).length, ven:(s.supVen||[]).length, roles:s.rmRoles.length, dtypes:s.lcTypes.length,
      prod:(eff.products||[]).filter(x=>x.md).length, tests:(eff.ooTest||[]).filter(x=>x.md).length, eq:(s.eqList||[]).length, tpl:(s.tpRecs||[]).length}}""")
    ok(s['lists'] >= 131 and s['vals'] >= 842, 'all master lists and values are loaded', (s['lists'], s['vals']))
    ok(s['types'] == ['ROOM:Active', 'LOC:Active', 'PRD:Active', 'INS:Active', 'TM:Active', 'STC:Active', 'CUS:Active'] and s['recs'] == 49, 'seven active master data types with 49 records', s)
    ok(s['emp'] >= 59 and s['mat'] >= 19 and s['ven'] >= 8 and s['roles'] == 10 and s['dtypes'] == 10 and s['eq'] >= 22 and s['tpl'] == 7, 'employees, materials, vendors, roles, document types, equipment and templates are loaded', s)
    ok(s['prod'] == 6 and s['tests'] == 8, 'products and test methods from master data appear in the linked dropdowns', (s['prod'], s['tests']))
    classic(pg); nav(pg, 'Master data'); pg.wait_for_timeout(300); pg.get_by_role('button', name='Master data types', exact=True).first.click(); pg.wait_for_timeout(300)
    t = txt(pg); ok('Product master' in t and 'Instrument master' in t and 'Test method master' in t and 'Customer and distributor master' in t, 'Master data types page lists the demo masters')
    nav(pg, 'Audit trail'); pg.wait_for_timeout(300); pg.locator('button.btn', has_text='Unusual entries').first.click(); pg.wait_for_timeout(300)
    pick = pg.locator('button.rowbtn').filter(has_text='23:52:40'); pick.first.click(); pg.wait_for_timeout(200)
    pg.locator('#demo-bar button').click(); pg.wait_for_timeout(300)
    pg.locator('#dm-go-kreddy').click(); pg.wait_for_timeout(500); classic(pg); nav(pg, 'Audit trail'); pg.locator('button.btn', has_text='Unusual entries').first.click(); pg.wait_for_timeout(300)
    pg.locator('button.rowbtn').filter(has_text='23:52:40').first.click(); pg.wait_for_timeout(200)
    sel(pg, '#aw-disp', 'Justified'); fill(pg, '#aw-note', 'Typing error corrected; confirmed against the analyst logbook'); click(pg, 'Sign the disposition')
    sg = sign(pg, 'Demo signature', meaning='Reviewed and found suitable', pw='Sign@2026')
    ok(sg and ev(pg, "()=>window.__comp.state.awMsg").startswith('ATF-2026-001'), 'an e-signature in the demo works with the demo password Sign@2026')
    pg.goto(DEMO); pg.wait_for_selector('#dm-panel'); ok(ev(pg, "()=>(window.__comp.state.awFlg||[]).length") == 0, 'a reload returns the demo to its example data')
def fixture_body(pg):
    t = txt(pg)
    ok('Demo accounts' not in t and pg.locator('#dm-panel').count() == 0, 'the ordinary example app has no demo panel')
    ok(ev(pg, "()=>window.__comp.state.mdTypes.length") == 2 and ev(pg, "()=>window.__comp.state.mdRecs.length") == 11, 'the ordinary example app keeps its two master data types')
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1440, 'height': 1000}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    try: demo_body(pg)
    except Exception:
        import traceback; traceback.print_exc(); res.append(False)
    ok(not errs, 'no page errors in the demo', errs[:3])
    b.close()
os.environ['EQMS_APP'] = '/home/claude/eqms/o76/eQMS.html'
run(fixture_body)
