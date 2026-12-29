import re,csv,sys,datetime
from playwright.sync_api import sync_playwright
S='/home/claude/eqms'
FILE=S+(sys.argv[1] if len(sys.argv)>1 else '/out/eQMS.html')
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:600]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def has(pg,t,label,i='body'):
    b=txt(pg,i); k=b.find('Blocked'); ok(t in b,label,(b[k:k+400] if k>=0 else b[:500]))
def fill(pg,i,v): pg.fill(i,v); pg.dispatch_event(i,'change')
def click(pg,name,i=None):
    loc=(pg.locator(i) if i else pg).get_by_role('button',name=name,exact=True).first; loc.click(); pg.wait_for_timeout(250)
def sv(pg,i,label): pg.select_option(i,label=label); pg.wait_for_timeout(150)
def svs(pg,i,start):
    o=[x for x in pg.locator(i+' option').all_inner_texts() if x.startswith(start)][0]; pg.select_option(i,label=o); pg.wait_for_timeout(150)
def nav(pg,n): pg.locator('nav button, aside button').filter(has_text=re.compile('^'+re.escape(n)+'$')).first.click(); pg.wait_for_timeout(300)
PW={}
def es(pg,who=None):
    if pg.locator('#es-panel').count(): fill(pg,'#es-p',PW[CUR[0]]); pg.locator('#es-sign').click(); pg.wait_for_timeout(300)
CUR=['']
def signin(pg,i,p,new=None):
    if pg.locator('#lg-id').count()==0:
        click(pg,'Sign out')
    pg.wait_for_selector('#lg-id',timeout=15000); fill(pg,'#lg-id',i); fill(pg,'#lg-pw',p); click(pg,'Sign in'); pg.wait_for_timeout(300)
    if pg.locator('#lg-np').count(): fill(pg,'#lg-np',new); fill(pg,'#lg-np2',new); click(pg,'Set the new password'); p=new
    if pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    CUR[0]=i; PW[i]=p
def wcsv(name,rows):
    p='/tmp/'+name
    with open(p,'w',newline='',encoding='utf-8') as f: csv.writer(f).writerows(rows)
    return p
def adm(pg,tab): nav(pg,'Administration'); pg.locator('#adm-tabs').get_by_role('button',name=tab,exact=True).click(); pg.wait_for_timeout(250)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':1000}); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+FILE); signin(pg,'superadmin','Super@2026','Admin#Clean2026')
    navs=pg.evaluate("""()=>[...document.querySelectorAll('nav button, aside button')].map(b=>b.innerText.trim())""")
    ok(all(x in navs for x in ['Development projects','Fill-finish batches','Comparability','Clinical studies','Protocol amendments']),'five development and clinical modules in the navigation',navs)
    # set-up through the starter packs and imports
    adm(pg,'Starter packs'); fill(pg,'#pk-why','Go-live configuration per CC-2026-001')
    for k in ['roles','masters']: pg.locator('#pk-'+k).get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(400)
    adm(pg,'Import and export'); fill(pg,'#io-why','Go-live data migration per CC-2026-002')
    pg.set_input_files('#io-f-ms',wcsv('m46.csv',[['List key','Value'],['mfLine','Fill line 1'],['mfOperator','R. Babu']])); pg.wait_for_timeout(400)
    pg.set_input_files('#io-f-ua',wcsv('u46.csv',[['Login ID','Name','Department','Roles'],['pdlead','P. Lead','Production','Reviewer'],['gkeeper','G. Keeper','Quality Assurance','QA approver'],['qatwo','Q. Two','Quality Assurance','QA approver']])); pg.wait_for_timeout(500)
    tmp={m.group(1):m.group(2) for m in re.finditer(r'(pdlead|gkeeper|qatwo)\s+\S+ \S+\s+(Tmp\S+)',txt(pg,'#io-creds'))}
    ok(len(tmp)==3,'three test accounts imported',txt(pg,'#io-creds'))
    sv(pg,'#io-reg-sel','Production batches')
    pg.set_input_files('#io-f-reg',wcsv('b46.csv',[['no','stage','prod','parent'],['11A001','Compounding','11',''],['11A001A','Filling','11','11A001']])); pg.wait_for_timeout(400)
    has(pg,'Production batches imported from b46.csv by Super administrator: 2 added','production batches imported')
    # ---------------- development projects
    signin(pg,'pdlead',tmp.get('pdlead',''),'Lead#Proj2026'); nav(pg,'Development projects'); has(pg,'No records yet','development projects start empty')
    click(pg,'New project'); click(pg,'Create the project'); has(pg,'Enter the project title','title required')
    fill(pg,'#dx-dpTitle','Liquid injectable 10 mg/mL vial'); sv(pg,'#dx-dpType','Sterile injectable'); sv(pg,'#dx-dpOwner','P. Lead'); fill(pg,'#dx-dpTarget','IV infusion, 10 mL vial, 24 months at 2 to 8 °C'); click(pg,'Create the project')
    has(pg,'PD-2026-0001 Liquid injectable 10 mg/mL vial created as a draft by P. Lead','project created with the first number')
    ok(txt(pg,'#dp-stages').count('Locked until the previous gate is passed')==5,'later stages locked',txt(pg,'#dp-stages')[:300])
    pg.locator('#dp-stages').get_by_role('button',name='Mark done').first.click(); pg.wait_for_timeout(250); has(pg,'Enter the evidence for','evidence required')
    for i,ev in enumerate(['TPP-2026-001','DP-2026-002','PAT-2026-003','PLN-2026-004']):
        fill(pg,'#dx-dpEv',ev); pg.locator('#dp-stages').get_by_role('button',name='Mark done').first.click(); pg.wait_for_timeout(250); es(pg)
    has(pg,'"Development plan and budget approved" recorded as done and signed by P. Lead. Evidence PLN-2026-004','items signed with evidence')
    ok(pg.get_by_role('button',name='Pass the gate').count()==1,'gate review offered when the stage is complete')
    click(pg,'Pass the gate'); has(pg,'P. Lead cannot pass a development gate','owner without the gate permission cannot pass it')
    signin(pg,'gkeeper',tmp.get('gkeeper',''),'Keep#Gate2026'); nav(pg,'Development projects')
    fill(pg,'#dx-dpGc','Concept approved for formulation work.'); click(pg,'Pass the gate'); es(pg)
    has(pg,'PD-2026-0001 gate 1 Concept and target profile approved by G. Keeper. Stage 2 Formulation and process design is open','independent reviewer passes the gate with a signature')
    click(pg,'New project'); fill(pg,'#dx-dpTitle','Monoclonal antibody PFS'); sv(pg,'#dx-dpType','Biologic'); sv(pg,'#dx-dpOwner','G. Keeper'); fill(pg,'#dx-dpTarget','SC injection, 1 mL prefilled syringe'); click(pg,'Create the project')
    for ev in ['A','B','C','D']:
        fill(pg,'#dx-dpEv','EV-'+ev+'-001'); pg.locator('#dp-stages').get_by_role('button',name='Mark done').first.click(); pg.wait_for_timeout(250); es(pg)
    click(pg,'Pass the gate'); has(pg,'The project owner cannot pass their own gate','owner cannot pass their own gate')
    fill(pg,'#dx-dpWhy','Budget review'); click(pg,'Put on hold'); has(pg,'Enter the reason, at least ten characters','hold needs a reason')
    fill(pg,'#dx-dpWhy','Budget review in Q1 2027'); click(pg,'Put on hold'); es(pg); has(pg,'PD-2026-0002 put on hold and signed by G. Keeper','project put on hold')
    ok(pg.locator('#dp-stages').get_by_role('button',name='Mark done').count()==0 and pg.get_by_role('button',name='Pass the gate').count()==0,'no work on a project on hold')
    fill(pg,'#dx-dpWhy','Budget approved for 2027'); click(pg,'Resume the project'); es(pg); has(pg,'PD-2026-0002 resumed','project resumed')
    # ---------------- comparability
    nav(pg,'Comparability'); click(pg,'New exercise'); fill(pg,'#dx-cmTitle','Bioreactor scale-up to 2,000 L'); fill(pg,'#dx-cmCc','CC-26-1'); fill(pg,'#dx-cmProd','Monoclonal antibody'); click(pg,'Create the exercise')
    has(pg,'Enter the change control number (CC-YYYY-NNNN)','comparability belongs to a change control')
    fill(pg,'#dx-cmCc','CC-2026-0001'); click(pg,'Create the exercise'); has(pg,'CMP-2026-0001 created as a draft by G. Keeper','exercise created')
    for a,cr,acc,me in [('Charge variants, main peak','Critical quality attribute','Within the pre-change range','CEX-HPLC'),('Glycan G0F','Key attribute','Within ±5%','HILIC')]:
        fill(pg,'#dx-cmAttr',a); sv(pg,'#dx-cmCrit',cr); fill(pg,'#dx-cmAcc',acc); fill(pg,'#dx-cmMeth',me); click(pg,'Add the attribute')
    click(pg,'Submit for QA approval'); has(pg,'Every attribute needs a result before submission','results needed before submission')
    for a,b0,a0 in [('Charge variants, main peak','68.2%','67.9%'),('Glycan G0F','41%','43%')]:
        sv(pg,'#dx-cmAt',a); fill(pg,'#dx-cmBefore',b0); fill(pg,'#dx-cmAfter',a0); sv(pg,'#dx-cmRes','Pass'); click(pg,'Sign the result'); es(pg)
    sv(pg,'#dx-cmAt','Glycan G0F'); fill(pg,'#dx-cmBefore','1'); fill(pg,'#dx-cmAfter','2'); sv(pg,'#dx-cmRes','Fail'); click(pg,'Sign the result'); has(pg,'Results are never overwritten','results never overwritten')
    ok(txt(pg,'#cm-concl')=='Comparable','conclusion computed from the results',txt(pg,'#cm-concl'))
    click(pg,'Submit for QA approval'); es(pg); click(pg,'Approve the conclusion'); has(pg,'The author cannot approve their own comparability exercise','author cannot approve')
    signin(pg,'qatwo',tmp.get('qatwo',''),'Two#Quality2026'); nav(pg,'Comparability'); click(pg,'Approve the conclusion'); es(pg); has(pg,'CMP-2026-0001 approved by Q. Two. Conclusion: Comparable','independent QA approval')
    click(pg,'New exercise'); fill(pg,'#dx-cmTitle','New working cell bank WCB-002'); fill(pg,'#dx-cmCc','CC-2026-0002'); fill(pg,'#dx-cmProd','Monoclonal antibody'); click(pg,'Create the exercise')
    fill(pg,'#dx-cmAttr','Potency'); sv(pg,'#dx-cmCrit','Critical quality attribute'); fill(pg,'#dx-cmAcc','80 to 125%'); fill(pg,'#dx-cmMeth','Cell-based assay'); click(pg,'Add the attribute')
    sv(pg,'#dx-cmAt','Potency'); fill(pg,'#dx-cmBefore','98%'); fill(pg,'#dx-cmAfter','71%'); sv(pg,'#dx-cmRes','Fail'); click(pg,'Sign the result'); es(pg)
    ok(txt(pg,'#cm-concl')=='Not comparable','failed critical attribute means not comparable',txt(pg,'#cm-concl'))
    # ---------------- fill-finish (clean installation: no media fill yet)
    signin(pg,'pdlead',PW['pdlead']); nav(pg,'Fill-finish batches'); t=txt(pg); ok('Fill line 1' in t and 'Not qualified' in t,'line state from Aseptic media fill',t[:400])
    click(pg,'Plan a batch'); sv(pg,'#dx-fxBatch','11A001A'); sv(pg,'#dx-fxLine','Fill line 1'); fill(pg,'#dx-fxUnits','8000'); click(pg,'Add the batch'); has(pg,'11A001A added as planned for Fill line 1 by P. Lead','batch planned from the register')
    sv(pg,'#dx-fxOp','R. Babu'); sv(pg,'#dx-fxPre','Pass'); click(pg,'Sign and start filling'); has(pg,'Fill line 1 has no media fill with a QA decision','unqualified line cannot fill')
    # ---------------- clinical studies
    signin(pg,'gkeeper',PW['gkeeper']); nav(pg,'Clinical studies'); click(pg,'Register a study')
    fill(pg,'#dx-tcTitle','Phase 2 study of a sterile injectable'); sv(pg,'#dx-tcPhase','Phase 2'); fill(pg,'#dx-tcProd','Liquid injectable 10 mg/mL'); fill(pg,'#dx-tcProt','PRT-2026-001'); click(pg,'Register the study')
    has(pg,'CT-2026-0001 Phase 2 study of a sterile injectable created as a draft by G. Keeper','study registered')
    fill(pg,'#dx-tcSite','City hospital'); fill(pg,'#dx-tcPi','Dr. A. Kumar'); fill(pg,'#dx-tcTarget','2'); click(pg,'Add the site'); has(pg,'Site S01 added to CT-2026-0001','site added')
    sv(pg,'#dx-tcSiteSel','S01 City hospital'); fill(pg,'#dx-tcSubj','S01-001'); click(pg,'Enrol the subject'); has(pg,'S01 is not active','no enrolment before activation')
    click(pg,'Activate the site'); has(pg,'Record the regulatory approval of the study first','activation needs the regulatory approval')
    fill(pg,'#dx-tcRef','CT-04-2026-118'); click(pg,'Sign the regulatory approval'); es(pg)
    click(pg,'Activate the site'); has(pg,'S01 needs ethics approval of protocol version 1.0','activation needs ethics approval')
    fill(pg,'#dx-tcEc','EC/2026/014'); click(pg,'Sign the ethics approval'); es(pg); click(pg,'Activate the site'); es(pg); has(pg,'S01 activated on protocol version 1.0 and approved by G. Keeper','site activated')
    fill(pg,'#dx-tcSubj','S01-001'); click(pg,'Enrol the subject'); es(pg); has(pg,'Subject S01-001 enrolled at S01','subject enrolled')
    fill(pg,'#dx-tcSubj','S01-001'); click(pg,'Enrol the subject'); has(pg,'already enrolled','no duplicate subject')
    fill(pg,'#dx-tcSubj','S01-002'); click(pg,'Enrol the subject'); es(pg); fill(pg,'#dx-tcSubj','S01-003'); click(pg,'Enrol the subject'); has(pg,'has reached its planned enrolment of 2','enrolment target enforced')
    fill(pg,'#dx-tcQty','20'); click(pg,'Sign the shipment'); has(pg,'No batch is released for clinical use','only released clinical batches ship')
    aware=(datetime.datetime.now()-datetime.timedelta(days=2)).strftime('%Y-%m-%dT%H:%M')
    fill(pg,'#dx-tcSaeSubj','S01-001'); fill(pg,'#dx-tcSaeAware',aware); sv(pg,'#dx-tcFatal','Yes'); sv(pg,'#dx-tcRel','Related'); sv(pg,'#dx-tcExp','Unexpected'); fill(pg,'#dx-tcSaeDesc','Anaphylaxis 20 minutes after the infusion'); click(pg,'Sign the SAE report'); es(pg)
    has(pg,'Suspected unexpected serious adverse reaction: expedited report due within 7 days','SUSAR clock of 7 days')
    t=txt(pg,'#tc-sae'); ok('Investigator report within 24 hours: OVERDUE' in t and 'Expedited SUSAR report: due' in t,'clocks shown with the overdue 24-hour report',t[:600])
    svs(pg,'#dx-tcSaeSel','SAE-2026-0001-01'); sv(pg,'#dx-tcRepKind','Investigator report within 24 hours'); fill(pg,'#dx-tcRef','SAE-ACK-2026-0001'); click(pg,'Sign the report sent'); es(pg); has(pg,'Investigator report within 24 hours for SAE-2026-0001-01 recorded and signed','report recorded')
    sv(pg,'#dx-tcSiteSel','S01 City hospital'); fill(pg,'#dx-tcPdDesc','Visit 3 done two days outside the window'); sv(pg,'#dx-tcPdClass','Not important'); click(pg,'Sign the protocol deviation'); es(pg); has(pg,'PDV-2026-0001-01 recorded and signed','protocol deviation recorded')
    click(pg,'Complete the study'); has(pg,'Every SAE must be fully reported first','study cannot complete with SAE reports open')
    # ---------------- protocol amendments
    nav(pg,'Protocol amendments'); has(pg,'CT-2026-0001 Phase 2 study of a sterile injectable, current version 1.0','amendments follow the study')
    fill(pg,'#dx-amVer','1.0'); sv(pg,'#dx-amKind','Substantial'); fill(pg,'#dx-amCc','CC-2026-0003'); fill(pg,'#dx-amSum','Additional ECG at visit 2 and 4'); click(pg,'Raise the amendment'); has(pg,'must be higher than the current version 1.0','version must increase')
    fill(pg,'#dx-amVer','2.0'); click(pg,'Raise the amendment'); has(pg,'AMD-2026-0001-01 for version 2.0 created as a draft by G. Keeper','amendment raised')
    click(pg,'Approve the amendment'); has(pg,'The author cannot approve their own amendment','author cannot approve the amendment')
    signin(pg,'qatwo',PW['qatwo']); nav(pg,'Protocol amendments'); click(pg,'Approve the amendment'); es(pg); has(pg,'Regulatory and ethics approvals are needed before any site uses version 2.0','sponsor approval of a substantial amendment')
    sv(pg,'#dx-amSite','S01 City hospital'); click(pg,'Activate at the site'); has(pg,'Record the regulatory approval first','regulatory approval needed for a substantial amendment')
    fill(pg,'#dx-amReg','CT-04A-2026-019'); click(pg,'Sign the regulatory approval'); es(pg); click(pg,'Activate at the site'); has(pg,'S01 needs the ethics committee approval of version 2.0','ethics approval needed')
    fill(pg,'#dx-amEc','EC/2026/031'); click(pg,'Sign the ethics approval'); es(pg)
    fill(pg,'#dx-amDelegated','5'); fill(pg,'#dx-amTrained','4'); click(pg,'Sign the training'); es(pg); click(pg,'Activate at the site'); has(pg,'must be trained on version 2.0 first (4 of 5)','all delegated staff trained first')
    fill(pg,'#dx-amDelegated','5'); fill(pg,'#dx-amTrained','5'); click(pg,'Sign the training'); es(pg); click(pg,'Activate at the site'); es(pg)
    has(pg,'Version 2.0 activated at S01 and approved by Q. Two. Now the current version of CT-2026-0001','new version active and current')
    # ---------------- reports and audit trail
    nav(pg,'Reports')
    for t0,v in [('Development projects','PD-2026-0001'),('Comparability exercises','CMP-2026-0002'),('Fill-finish batches','11A001A'),('Clinical studies and sites','City hospital'),('Serious adverse events','SAE-ACK-2026-0001'),('Protocol amendments','AMD-2026-0001-01')]:
        b0=pg.get_by_role('button',name=re.compile('^'+re.escape(t0)))
        if b0.count(): b0.first.click(); pg.wait_for_timeout(300)
        ok(v in txt(pg),'report '+t0,txt(pg)[:200])
    print('PAGE ERRORS',errs); ok(not errs,'no page errors',errs)
    # ---------------- example data set: qualified line, filling to release and shipment
    ctx2=b.new_context(viewport={'width':1440,'height':1000}); ctx2.add_init_script(open('/home/claude/eqms/autosign.js').read()); ctx2.add_init_script('window.EQMS_FIXTURE=true;'); q=ctx2.new_page(); errs2=[]; q.on('pageerror',lambda e:errs2.append(str(e)))
    q.goto('file://'+FILE); q.wait_for_selector('#lg-id',timeout=15000)
    def fsign(i):
        if q.locator('#lg-id').count()==0: click(q,'Sign out')
        fill(q,'#lg-id',i); fill(q,'#lg-pw','Sign@2026'); click(q,'Sign in'); q.wait_for_timeout(300)
        if q.locator('#ui-classic').count(): q.locator('#ui-classic').click(); q.wait_for_timeout(200)
        CUR[0]=i; PW[i]='Sign@2026'
    fsign('arao'); nav(q,'Fill-finish batches'); t=txt(q); ok('Qualified' in t,'example line qualified by its media fills',t[:500])
    ql=[x for x in q.locator('#dff .row').all_inner_texts() if 'Qualified' in x]; line=ql[0].split('\n')[0].strip() if ql else ''
    click(q,'Plan a batch'); bo=[x for x in q.locator('#dx-fxBatch option').all_inner_texts() if not x.startswith('Select') and not x.startswith('No ')]
    ok(bo,'filling batches from the register',bo)
    if bo and line:
        sv(q,'#dx-fxBatch',bo[0]); sv(q,'#dx-fxLine',line); fill(q,'#dx-fxUnits','5000'); click(q,'Add the batch'); has(q,'added as planned for '+line,'batch planned')
        fsign('kreddy'); nav(q,'Fill-finish batches')
        ops=[x for x in q.locator('#dx-fxOp option').all_inner_texts() if not x.startswith('Select')]
        sv(q,'#dx-fxPre','Fail'); sv(q,'#dx-fxOp',ops[0]); click(q,'Sign and start filling'); t=txt(q)
        if 'pre-use filter integrity test failed' in t: ok(True,'failed pre-use filter test blocks filling')
        else: ok(False,'failed pre-use filter test blocks filling',t[t.find('Blocked'):][:300])
        started=False
        for op in ops:
            sv(q,'#dx-fxOp',op); sv(q,'#dx-fxPre','Pass'); click(q,'Sign and start filling'); es(q)
            if 'aseptic filling started on' in txt(q): started=True; break
        ok(started,'filling starts on a qualified line with a qualified operator',txt(q)[txt(q).find('Blocked'):][:300])
        fill(q,'#dx-fxFilled','4980'); sv(q,'#dx-fxPost','Pass'); fill(q,'#dx-fxExc','1'); click(q,'Sign the end of filling'); has(q,'A Grade A excursion needs the deviation number','excursion needs a deviation')
        fill(q,'#dx-fxExc','0'); click(q,'Sign the end of filling'); es(q); has(q,'filling complete, recorded and signed by K. Reddy: 4980 units','end of filling signed')
        fsign('riyer'); nav(q,'Fill-finish batches'); fill(q,'#dx-fxRej','150'); sv(q,'#dx-fxAql','Pass'); click(q,'Sign the inspection'); has(q,'above the 2% alert','high reject rate needs a deviation')
        fill(q,'#dx-fxRej','40'); click(q,'Sign the inspection'); es(q); has(q,'inspection recorded and signed by R. Iyer: 40 rejects (0.8%)','inspection signed')
        fsign('headqa'); nav(q,'Fill-finish batches'); sv(q,'#dx-fxDisp','Release'); sv(q,'#dx-fxSterR','Pass'); fill(q,'#dx-fxSter','MB-STR-2026-044'); click(q,'Sign the decision'); has(q,'Select whether the batch is released for clinical or commercial use','release purpose required')
        sv(q,'#dx-fxUse','Clinical use'); click(q,'Sign the decision'); es(q); has(q,'released for clinical use and approved by Head of QA','independent QA release')
        nav(q,'Clinical studies'); click(q,'Register a study'); fill(q,'#dx-tcTitle','Phase 1 study'); sv(q,'#dx-tcPhase','Phase 1'); fill(q,'#dx-tcProd','Liquid injectable'); fill(q,'#dx-tcProt','PRT-2026-009'); click(q,'Register the study')
        fill(q,'#dx-tcSite','Site one'); fill(q,'#dx-tcPi','Dr. B'); fill(q,'#dx-tcTarget','10'); click(q,'Add the site'); svs(q,'#dx-tcSiteSel','S01')
        fill(q,'#dx-tcRef','CT-04-2026-200'); click(q,'Sign the regulatory approval'); es(q); fill(q,'#dx-tcEc','EC/2026/100'); click(q,'Sign the ethics approval'); es(q); click(q,'Activate the site'); es(q)
        svs(q,'#dx-tcBatch',bo[0]); fill(q,'#dx-tcQty','200'); click(q,'Sign the shipment'); es(q); has(q,'200 units of '+bo[0]+' shipped to S01 and signed by Head of QA','released clinical batch ships to an active site')
    print('PAGE ERRORS 2',errs2); ok(not errs2,'no page errors with the example data',errs2)
    print('TOTAL',len(res),'FAIL',res.count(False))
    b.close()
