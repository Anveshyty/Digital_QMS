# small helpers for the b54 tests (fixture mode: example users, password Sign@2026)
import re, sys, time
from playwright.sync_api import sync_playwright
S='/home/claude/eqms'
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:600]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def has(pg,t,label,i='body'): ok(t in txt(pg,i),label,txt(pg,i)[:300] if i!='body' else msg(pg))
def msg(pg):
    return pg.evaluate("()=>{const c=window.__comp;return c?(c.state.ooMsg||''):''}")
def settle(pg,sel,ms=15000):
    t=0
    while t<ms:
        if any(pg.locator(x).count() for x in sel): return True
        pg.wait_for_timeout(150); t+=150
    return False
def click(pg,name):
    pg.get_by_role('button',name=name,exact=True).first.click(); pg.wait_for_timeout(250)
def fill(pg,i,v): pg.fill(i,v); pg.locator(i).dispatch_event('change'); pg.wait_for_timeout(60)
def sel(pg,i,label): pg.select_option(i,label=label); pg.wait_for_timeout(120)
PW={'superadmin':'Super@2026'}
CUR=['']
def signin(pg,login,pw='Sign@2026'):
    if pg.locator('#lg-id').count()==0:
        pg.get_by_role('button',name='Sign out',exact=True).first.click()
    pg.wait_for_selector('#lg-id',timeout=20000)
    for _ in range(20):
        fill(pg,'#lg-id',login); fill(pg,'#lg-pw',pw); click(pg,'Sign in')
        if settle(pg,['#ui-classic','button.nav','#lg-np'],4000): break
    if pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); settle(pg,['button.nav'])
    CUR[0]=pw
def nav(pg,n):
    pg.locator('button.nav').filter(has_text=re.compile('^'+re.escape(n)+'$')).first.click(); pg.wait_for_timeout(300)
def sign(pg,comment='Checked and signed at the step',pw=None,meaning=None):
    """sign the panel that opens at the step"""
    if not settle(pg,['#es-panel'],3000): return False
    if meaning and pg.locator('#es-m').count():
        try: pg.select_option('#es-m',label=meaning)
        except Exception: pass
    if pg.locator('#es-c').count(): fill(pg,'#es-c',comment)
    fill(pg,'#es-p',pw or CUR[0]); pg.locator('#es-sign').click(); pg.wait_for_timeout(400)
    return pg.locator('#es-panel').count()==0
def act(pg,button,**kw):
    click(pg,button); return sign(pg,**kw)
def run(body,fixture=True):
    with sync_playwright() as p:
        b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':1000}); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        if fixture: ctx.add_init_script('window.EQMS_FIXTURE=true;')
        import os; pg.goto('file://'+os.environ.get('EQMS_APP',S+'/out/eQMS.html')); pg.wait_for_selector('#lg-id',timeout=30000)
        try: body(pg)
        except Exception as e:
            import traceback; traceback.print_exc(); res.append(False)
        print('PAGE ERRORS',errs[:5]); ok(not errs,'no page errors')
        b.close()
    print('TOTAL',len(res),'FAIL',res.count(False))
