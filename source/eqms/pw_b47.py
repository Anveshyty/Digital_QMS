import re,csv
from playwright.sync_api import sync_playwright
S='/home/claude/eqms'
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:500]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def has(pg,t,label,i='body'): b=txt(pg,i); ok(t in b,label,b[:500])
def fill(pg,i,v): pg.fill(i,v); pg.dispatch_event(i,'change')
def click(pg,name): pg.get_by_role('button',name=name,exact=True).first.click(); pg.wait_for_timeout(250)
def sv(pg,i,label): pg.select_option(i,label=label); pg.wait_for_timeout(150)
def nav(pg,n): pg.locator('nav button').filter(has_text=re.compile('^'+re.escape(n)+'$')).first.click(); pg.wait_for_timeout(300)
PW={}; CUR=['']
def es(pg):
    if pg.locator('#es-panel').count():
        if pg.locator('#es-c').count() and not pg.input_value('#es-c'): fill(pg,'#es-c','Checked and signed')
        fill(pg,'#es-p',PW[CUR[0]]); pg.locator('#es-sign').click(); pg.wait_for_timeout(300)
def signin(pg,i,p,new=None,classic=True):
    if pg.locator('#lg-id').count()==0: click(pg,'Sign out')
    pg.wait_for_selector('#lg-id',timeout=15000); fill(pg,'#lg-id',i); fill(pg,'#lg-pw',p); click(pg,'Sign in'); pg.wait_for_timeout(300)
    if pg.locator('#lg-np').count(): fill(pg,'#lg-np',new); fill(pg,'#lg-np2',new); click(pg,'Set the new password'); p=new
    if classic and pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    CUR[0]=i; PW[i]=p
def wcsv(name,rows):
    p='/tmp/'+name
    with open(p,'w',newline='',encoding='utf-8') as f: csv.writer(f).writerows(rows)
    return p
def key(pg,k): pg.locator('h1').first.click(); pg.keyboard.press(k); pg.wait_for_timeout(250)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':1000}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+S+'/out/eQMS.html'); signin(pg,'superadmin','Super@2026','Admin#Clean2026')
    ok(pg.locator('#gs-bar').count()==1,'top bar with search in the classic interface')
    navs=pg.evaluate("""()=>[...document.querySelectorAll('nav button')].map(b=>b.innerText.trim())""")
    ok(navs and navs[0]=='My tasks','My tasks first in the navigation',navs[:3])
    t=txt(pg,'#gs-tasks'); ok(re.match(r'My tasks \(\d+\)',t),'task count on the top bar',t)
    click(pg,t); has(pg,'Create the roles or load the standard roles','go-live set-up appears as tasks for the super administrator')
    ok('Change the initial password' not in txt(pg,'#inbox'),'no password task once it is changed')
    pg.locator('#inbox button.rowbtn').filter(has_text='Create the roles').first.click(); pg.wait_for_timeout(300); has(pg,'Starter packs','a task opens the page where it is done')
    # shortcuts
    key(pg,'?'); ok(pg.locator('#kb-help').count()==1,'? shows the keyboard shortcuts'); has(pg,'Search all records','shortcut list',i='#kb-help')
    key(pg,'Escape'); ok(pg.locator('#kb-help').count()==0,'Esc closes the panel')
    key(pg,'g'); pg.keyboard.press('t'); pg.wait_for_timeout(300); ok(pg.locator('#inbox').count()==1,'g then t opens My tasks')
    key(pg,'g'); pg.keyboard.press('a'); pg.wait_for_timeout(300); ok(pg.locator('#adm').count()==1,'g then a opens Administration')
    key(pg,'/'); ok(pg.evaluate("document.activeElement && document.activeElement.id")=='gs-q','/ focuses the search box')
    # set-up for tasks and search
    nav(pg,'Administration'); pg.locator('#adm-tabs').get_by_role('button',name='Starter packs',exact=True).click(); fill(pg,'#pk-why','Go-live configuration per CC-2026-001')
    for k in ['roles','masters']: pg.locator('#pk-'+k).get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(400)
    pg.locator('#adm-tabs').get_by_role('button',name='Import and export',exact=True).click(); fill(pg,'#io-why','Go-live data migration per CC-2026-002')
    pg.set_input_files('#io-f-ua',wcsv('u47.csv',[['Login ID','Name','Department','Roles'],['auth1','A. Author','Quality Assurance','Reviewer'],['qa1','Q. Approver','Quality Assurance','QA approver']])); pg.wait_for_timeout(500)
    tmp={m.group(1):m.group(2) for m in re.finditer(r'(auth1|qa1)\s+\S+ \S+\s+(Tmp\S+)',txt(pg,'#io-creds'))}
    signin(pg,'auth1',tmp['auth1'],'Auth#One2026'); nav(pg,'Comparability'); click(pg,'New exercise')
    fill(pg,'#dx-cmTitle','Change of resin supplier'); fill(pg,'#dx-cmCc','CC-2026-0011'); fill(pg,'#dx-cmProd','Monoclonal antibody'); click(pg,'Create the exercise')
    fill(pg,'#dx-cmAttr','Purity by SEC'); sv(pg,'#dx-cmCrit','Critical quality attribute'); fill(pg,'#dx-cmAcc','Not less than 98%'); fill(pg,'#dx-cmMeth','SEC-HPLC'); click(pg,'Add the attribute')
    nav(pg,'My tasks'); has(pg,'Complete and submit','author sees the draft to finish in My tasks')
    nav(pg,'Comparability'); pg.select_option('#dx-cmAt',label='Purity by SEC'); fill(pg,'#dx-cmBefore','99.1%'); fill(pg,'#dx-cmAfter','99.0%'); sv(pg,'#dx-cmRes','Pass'); click(pg,'Sign the result'); es(pg); click(pg,'Submit for QA approval'); es(pg)
    nav(pg,'Deviations'); click(pg,'New deviation')
    signin(pg,'qa1',tmp['qa1'],'Qa#One2026'); t=txt(pg,'#gs-tasks'); ok(int(re.search(r'\((\d+)\)',t).group(1))>=1,'QA approver has tasks waiting',t)
    nav(pg,'My tasks'); has(pg,'QA approval','comparability approval waiting for QA',i='#inbox')
    ok(pg.locator('#inbox').get_by_role('button',name=re.compile('^Comparability')).count()>=1,'module filter offered',txt(pg,'#inbox')[:300])
    pg.locator('#inbox').get_by_role('button',name=re.compile('^Comparability')).first.click(); pg.wait_for_timeout(200); ok('Comparability' in txt(pg,'#inbox') and 'in Comparability' in txt(pg,'#inbox'),'filter by module',txt(pg,'#inbox')[:200])
    pg.locator('#inbox button.rowbtn').filter(has_text='CMP-2026-0001').first.click(); pg.wait_for_timeout(300); has(pg,'Approve the conclusion','task opens the record with its action')
    # search
    fill(pg,'#gs-q','CMP-2026'); pg.press('#gs-q','Enter'); pg.wait_for_timeout(400); has(pg,'Search results','Enter runs the search'); has(pg,'Comparability (1)','new modules are searchable')
    fill(pg,'#gs-q','DEV-2026-0001'); click(pg,'Search'); has(pg,'Deviations (1)','records found by number')
    pg.locator('#vs-res button').filter(has_text='DEV-2026-0001').first.click(); pg.wait_for_timeout(300); has(pg,'DEV-2026-0001','search result opens the record')
    # print
    nav(pg,'Comparability'); pg.emulate_media(media='print')
    ok(not pg.locator('.eq-side').first.is_visible() and not pg.locator('#gs-bar').is_visible(),'navigation and top bar hidden when printing')
    ok(pg.locator('#pr-head').is_visible() and 'Uncontrolled copy when printed' in txt(pg,'#pr-head') and 'Q. Approver' in txt(pg,'#pr-head'),'print header names the user and marks the copy uncontrolled',txt(pg,'#pr-head'))
    ok(not pg.get_by_role('button',name='Approve the conclusion').first.is_visible(),'action buttons not printed')
    pg.emulate_media(media='screen'); ok(not pg.locator('#pr-head').is_visible(),'print header only on paper')
    # mobile
    m=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True); q=m.new_page(); q.on('pageerror',lambda e:errs.append(str(e)))
    q.goto('file://'+S+'/out/eQMS.html'); q.wait_for_selector('#lg-id',timeout=15000); CUR[0]='qa1'
    fill(q,'#lg-id','qa1'); fill(q,'#lg-pw','Qa#One2026'); click(q,'Sign in'); q.wait_for_timeout(300)
    if q.locator('#ui-classic').count(): q.locator('#ui-classic').click(); q.wait_for_timeout(200)
    ok(q.locator('#mob-menu').is_visible() and not q.locator('nav').first.is_visible(),'phone: menu button shown, navigation folded away')
    sw=q.evaluate("document.documentElement.scrollWidth"); ok(sw<=400,'phone: no sideways scrolling',sw)
    q.locator('#mob-menu').click(); q.wait_for_timeout(250); ok(q.locator('nav').first.is_visible(),'phone: menu opens the navigation')
    q.locator('nav button').filter(has_text=re.compile('^Deviations$')).first.click(); q.wait_for_timeout(300); ok(not q.locator('nav').first.is_visible() and 'Deviations' in txt(q),'phone: choosing a page closes the menu')
    q.screenshot(path=S+'/out/mobile_b47.png')
    # tabbed interface
    t2=b.new_context(viewport={'width':1440,'height':1000}); r=t2.new_page(); r.on('pageerror',lambda e:errs.append(str(e)))
    r.goto('file://'+S+'/out/eQMS.html'); r.wait_for_selector('#lg-id',timeout=15000); fill(r,'#lg-id','qa1'); fill(r,'#lg-pw','Qa#One2026'); click(r,'Sign in'); r.wait_for_timeout(300)
    ok(r.locator('#vs-top').count()==1 and r.get_by_role('button',name=re.compile(r'^My tasks \(\d+\)$')).count()>=1 and r.get_by_role('button',name='Print',exact=True).count()==1,'tabbed interface has My tasks and Print')
    print('PAGE ERRORS',errs); ok(not errs,'no page errors',errs)
    print('TOTAL',len(res),'FAIL',res.count(False))
    b.close()
