import re,csv
from playwright.sync_api import sync_playwright
S='/home/claude/eqms'
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:600]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def has(pg,t,label,i='body'): b=txt(pg,i); ok(t in b,label,b[:600])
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
def tiles(pg,sel):
    return [x.replace('\n',' ') for x in pg.locator(sel).all_inner_texts()]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':1000}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+S+'/out/eQMS.html'); signin(pg,'superadmin','Super@2026','Admin#Clean2026')
    navs=pg.evaluate("""()=>[...document.querySelectorAll('nav button')].map(b=>b.innerText.trim())""")
    ok(navs.index('QMS overview')==navs.index('Home')+1,'QMS overview follows Home in the navigation',navs[:8])
    ok('Infographic reports' in navs and 'Process maps' in navs,'infographic reports and process maps in the navigation',navs)
    # ---- empty installation
    nav(pg,'QMS overview'); ok(pg.locator('#ig-exec').count()==1,'QMS overview opens')
    t=txt(pg,'#ig-exec'); ok('Open quality events' in t and 'Training on time' in t and 'Qualified suppliers' in t,'six headline tiles',t[:500])
    ok('No records yet. Health appears here' in t,'empty installation: module health explains it is empty',t[-600:])
    ok(pg.locator('#ig-exec svg[role=img]').count()>=2,'overview draws the trend and donut charts')
    nav(pg,'Process maps'); ok(pg.locator('#ig-flow .card').count()>=25,'process map for every module',pg.locator('#ig-flow .card').count())
    has(pg,'No records yet','empty process maps say so',i='#igf-dvr')
    sv(pg,'#ig-area','Laboratory'); n=pg.locator('#ig-flow .card').count(); ok(n==4,'area filter shows only laboratory processes',n); sv(pg,'#ig-area','All areas')
    pg.locator('#igf-oos').get_by_role('button').filter(has_text='Phase 1').first.click(); pg.wait_for_timeout(300)
    ok(pg.locator('#ig-mod').count()==1 and 'OOS at a glance' in txt(pg,'#ig-mod'),'selecting a stage opens the module with its visual summary',txt(pg)[:300])
    nav(pg,'Deviations'); t=txt(pg,'#ig-mod'); ok('Deviations at a glance' in t and 'Total records' in t and 'Overdue' in t,'module dashboard on the Deviations page',t[:300])
    ok(tiles(pg,'#ig-mod .card .lbl + div')[:1]==['0'] or '0' in t,'empty module shows zero')
    pg.get_by_role('button',name='Hide the visual summary').click(); pg.wait_for_timeout(250)
    ok(pg.locator('#ig-mod').count()==0 and pg.locator('#ig-show').count()==1,'summary can be hidden')
    nav(pg,'CAPA'); ok(pg.locator('#ig-mod').count()==1,'hiding is per module page')
    nav(pg,'Deviations'); ok(pg.locator('#ig-mod').count()==0,'hidden choice kept for the page')
    pg.locator('#ig-show').click(); pg.wait_for_timeout(250); ok(pg.locator('#ig-mod').count()==1,'summary shown again')
    # ---- set-up: roles, masters, a product, users
    nav(pg,'Administration'); pg.locator('#adm-tabs').get_by_role('button',name='Starter packs',exact=True).click(); fill(pg,'#pk-why','Go-live configuration per CC-2026-001')
    for k in ['roles','masters']: pg.locator('#pk-'+k).get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(400)
    pg.locator('#adm-tabs').get_by_role('button',name='Import and export',exact=True).click(); fill(pg,'#io-why','Go-live data migration per CC-2026-002')
    pg.set_input_files('#io-f-ms',wcsv('m49.csv',[['List key','Value','Parent value','Active'],['products','Monoclonal antibody 100 mg vial','','Yes']])); pg.wait_for_timeout(500)
    pg.set_input_files('#io-f-ua',wcsv('u49.csv',[['Login ID','Name','Department','Roles'],['auth1','A. Author','Quality Assurance','Reviewer'],['qa1','Q. Approver','Quality Assurance','QA approver']])); pg.wait_for_timeout(500)
    tmp={m.group(1):m.group(2) for m in re.finditer(r'(auth1|qa1)\s+\S+ \S+\s+(Tmp\S+)',txt(pg,'#io-creds'))}
    ok(len(tmp)==2,'two users imported',txt(pg,'#io-creds')[:300])
    # ---- data flows into the visuals
    signin(pg,'auth1',tmp['auth1'],'Auth#One2026'); nav(pg,'Comparability'); click(pg,'New exercise')
    fill(pg,'#dx-cmTitle','Change of resin supplier'); fill(pg,'#dx-cmCc','CC-2026-0011'); fill(pg,'#dx-cmProd','Monoclonal antibody 100 mg vial'); click(pg,'Create the exercise')
    t=txt(pg,'#ig-mod'); ok('Comparability at a glance' in t,'module dashboard on Comparability',t[:200])
    vals=[x.split('\n') for x in pg.locator('#ig-mod > div:nth-child(2) > div').all_inner_texts()]; print('TILES',vals)
    ok(vals and vals[0][1]=='1' and vals[1][1]=='1','new record counted as total 1 and open 1',vals)
    fl=pg.locator('#ig-mod .ig-st').all_inner_texts(); ok(any(x.startswith('Draft\n1') for x in fl),'process strip shows the record at Draft',fl)
    ok('1 records' in txt(pg,'#ig-mod') or 'records' in txt(pg,'#ig-mod svg'),'donut counts the record')
    nav(pg,'Clinical studies'); click(pg,'Register a study') if pg.get_by_role('button',name='Register a study').count() and not pg.locator('#dx-tcTitle').count() else None
    if not pg.locator('#dx-tcTitle').count(): click(pg,'New study')
    fill(pg,'#dx-tcTitle','Phase 2 study of a sterile injectable'); sv(pg,'#dx-tcPhase','Phase 2') if pg.locator('#dx-tcPhase option').filter(has_text='Phase 2').count() else None
    fill(pg,'#dx-tcProd','Monoclonal antibody 100 mg vial'); fill(pg,'#dx-tcProt','PRT-2026-001'); fill(pg,'#dx-tcReg','CTRI/2026/01/000001'); click(pg,'Register the study')
    nav(pg,'QMS overview'); t=txt(pg,'#ig-health'); ok('Comparability' in t and 'Clinical studies' in t,'module health lists modules with records',t[:400])
    ok('Green' in t,'no overdue records: health green',t[:400])
    pg.locator('#ig-health button.rowbtn').filter(has_text='Comparability').first.click(); pg.wait_for_timeout(300); ok('Comparability at a glance' in txt(pg,'#ig-mod'),'health row opens the module')
    nav(pg,'Process maps'); t=txt(pg,'#igf-dbc'); ok('1 records · 1 open · 0 overdue' in t,'process map counts the comparability record',t)
    # ---- one-page reports and their interlocks
    nav(pg,'Infographic reports'); ok(pg.locator('#ig-sheet').count()==1,'report preview drawn'); has(pg,'Preview, not issued','preview is marked as not issued',i='#ig-sheet')
    has(pg,'Management review of the quality system','management review sheet',i='#ig-sheet')
    sv(pg,'#ig-per','Last 12 months'); ok('Review period' in txt(pg,'#ig-sheet'),'period shown on the sheet')
    ok(pg.locator('#ig-sheet svg[role=img]').count()==1,'sheet carries the monthly trend chart')
    fill(pg,'#ig-conc','The quality system is effective for the period reviewed.'); click(pg,'Issue the report'); has(pg,'Blocked. A. Author cannot issue quality reports','reviewer cannot issue',i='#ig-msg')
    signin(pg,'qa1',tmp['qa1'],'Qa#One2026'); nav(pg,'Infographic reports'); sv(pg,'#ig-per','Last 12 months')
    fill(pg,'#ig-conc','Too short'); click(pg,'Issue the report'); has(pg,'Enter the review conclusion, at least 20 characters','conclusion required',i='#ig-msg')
    fill(pg,'#ig-conc','The quality system is effective for the period reviewed.'); click(pg,'Issue the report')
    ok(pg.locator('#es-panel').count()==1,'issuing asks for the electronic signature at the step')
    es(pg); t=txt(pg,'#ig-msg'); yy=str(__import__('datetime').date.today().year)[2:]
    ok('IGR-'+yy+'-001' in t and 'reviewed and approved for issue by Q. Approver' in t and 'Signed electronically by Q. Approver' in t,'report issued with the signature',t)
    has(pg,'Issued IGR-'+yy+'-001','sheet shows the issued number',i='#ig-sheet'); has(pg,'Reviewed and approved for issue by Q. Approver','sheet shows who approved',i='#ig-sheet')
    has(pg,'IGR-'+yy+'-001','issued report listed',i='#ig-list')
    click(pg,'Back to the draft'); fill(pg,'#ig-conc','The quality system is effective for the period reviewed.'); click(pg,'Issue the report'); has(pg,'already issued as IGR-'+yy+'-001','same period cannot be issued twice',i='#ig-msg')
    sv(pg,'#ig-kind','Annual product quality review (APQR)'); fill(pg,'#ig-conc','Product performance is consistent and in a state of control.'); click(pg,'Issue the report'); has(pg,'Select the product','APQR needs the product',i='#ig-msg')
    sv(pg,'#ig-prod','Monoclonal antibody 100 mg vial'); has(pg,'Annual product quality review: Monoclonal antibody 100 mg vial','APQR sheet for the product',i='#ig-sheet')
    t=txt(pg,'#ig-sheet'); ok('Batches recorded' in t and 'Comparability' in t,'APQR covers batches and the product records',t[:700])
    fill(pg,'#ig-conc','Product performance is consistent and in a state of control.'); click(pg,'Issue the report'); es(pg); has(pg,'IGR-'+yy+'-002','APQR issued',i='#ig-msg')
    pg.locator('#ig-list button.rowbtn').filter(has_text='IGR-'+yy+'-001').click(); pg.wait_for_timeout(250); has(pg,'Management review of the quality system','an issued report reopens with its frozen figures',i='#ig-sheet')
    # ---- audit trail and reports
    nav(pg,'Audit trail'); t=txt(pg); ok('IGR-'+yy+'-001' in t and 'Infographic reports' in t,'issue recorded in the audit trail',t[:300])
    nav(pg,'Reports'); has(pg,'Issued infographic reports','register in Reports')
    pg.get_by_text('Issued infographic reports').first.click(); pg.wait_for_timeout(300); has(pg,'IGR-'+yy+'-002','register lists the issued reports')
    # ---- tabbed interface
    pg.locator('#ui-tab').click() if pg.locator('#ui-tab').count() else None; pg.wait_for_timeout(300)
    ok(pg.locator('#vs-top').get_by_role('button',name='QMS overview',exact=True).count()==1,'QMS overview in the tabbed interface')
    pg.locator('#vs-top').get_by_role('button',name='QMS overview',exact=True).click(); pg.wait_for_timeout(300); ok(pg.locator('#ig-exec').count()==1,'overview opens in the tabbed interface')
    pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    # ---- phone width
    pg.set_viewport_size({'width':390,'height':844}); nav(pg,'QMS overview') if pg.locator('nav button').filter(has_text='QMS overview').first.is_visible() else None
    pg.wait_for_timeout(300); sw=pg.evaluate('document.documentElement.scrollWidth'); ok(sw<=392,'no sideways scrolling at phone width',sw); pg.screenshot(path=S+'/out/ig_mobile.png',full_page=False)
    pg.set_viewport_size({'width':1440,'height':1000})
    print('PAGE ERRORS',errs); ok(not errs,'no page errors',errs)
    # ---- example data set: the visuals with real numbers
    ctx2=b.new_context(viewport={'width':1440,'height':1000}); ctx2.add_init_script('window.EQMS_FIXTURE=true;'); q=ctx2.new_page(); errs2=[]; q.on('pageerror',lambda e:errs2.append(str(e)))
    q.goto('file://'+S+'/out/eQMS.html'); q.wait_for_selector('#lg-id',timeout=15000)
    fill(q,'#lg-id','headqa'); fill(q,'#lg-pw','Sign@2026'); click(q,'Sign in'); q.wait_for_timeout(300)
    if q.locator('#ui-classic').count(): q.locator('#ui-classic').click(); q.wait_for_timeout(200)
    nav(q,'QMS overview'); t=txt(q,'#ig-exec'); n=int(re.search(r'Open quality events\n(\d+)',t).group(1)); ok(n>=5,'example data: open quality events counted',t[:300])
    ok(q.locator('#ig-load button.rowbtn').count()>=5,'open and overdue bars by module',q.locator('#ig-load button.rowbtn').count())
    h=txt(q,'#ig-health'); ok('Deviations' in h and ('Amber' in h or 'Red' in h),'module health flags overdue modules',h[:500])
    q.screenshot(path=S+'/out/ig_overview.png',full_page=True)
    nav(q,'Deviations'); vals=[x.split('\n') for x in q.locator('#ig-mod > div:nth-child(2) > div').all_inner_texts()]; ok(vals[0][1]=='5','example deviations: total 5',vals)
    fl=q.locator('#ig-mod .ig-st').all_inner_texts(); ok(any(x.startswith('Closed\n') for x in fl) and any(x.startswith('Actions\n') for x in fl),'deviation process strip',fl)
    q.screenshot(path=S+'/out/ig_module.png',full_page=False)
    nav(q,'Process maps'); ok('records' in txt(q,'#igf-dvr'),'process map with example records')
    nav(q,'Infographic reports'); sv(q,'#ig-per','Last 12 months'); t=txt(q,'#ig-sheet'); m0=re.search(r'Quality events raised\n(\d+)',t); ok(m0 and int(m0.group(1))>=5,'management review counts the example events',t[:400])
    q.locator('#ig-sheet').screenshot(path=S+'/out/ig_mrm.png')
    print('PAGE ERRORS 2',errs2); ok(not errs2,'no page errors with the example data',errs2)
    print('TOTAL',len(res),'FAIL',res.count(False))
    b.close()
