import re,os,csv
from playwright.sync_api import sync_playwright
S='/home/claude/eqms'
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:500]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def has(pg,t,label,i='body'): b=txt(pg,i); ok(t in b,label,b[b.find('Administration'):][:600] if 'Administration' in b else b[:600])
def fill(pg,i,v): pg.fill(i,v); pg.dispatch_event(i,'change')
def click(pg,name): pg.get_by_role('button',name=name,exact=True).first.click(); pg.wait_for_timeout(250)
def sv(pg,i,label): pg.select_option(i,label=label); pg.wait_for_timeout(150)
def nav(pg,n): pg.locator('nav button, aside button').filter(has_text=re.compile('^'+re.escape(n)+'$')).first.click(); pg.wait_for_timeout(250)
def adm(pg,tab=None):
    nav(pg,'Administration')
    if tab: pg.locator('#adm-tabs').get_by_role('button',name=tab,exact=True).click(); pg.wait_for_timeout(250)
def signin(pg,i,p,new=None):
    pg.wait_for_selector('#lg-id',timeout=15000); fill(pg,'#lg-id',i); fill(pg,'#lg-pw',p); click(pg,'Sign in'); pg.wait_for_timeout(300)
    if new and pg.locator('#lg-np').count(): fill(pg,'#lg-np',new); fill(pg,'#lg-np2',new); click(pg,'Set the new password')
    if pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
def card(pg,i): return txt(pg,'#pk-'+i)
def load(pg,i): pg.locator('#pk-'+i).get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(400)
def wcsv(name,rows):
    p='/tmp/'+name
    with open(p,'w',newline='',encoding='utf-8') as f: csv.writer(f).writerows(rows)
    return p
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+S+'/out/eQMS.html'); signin(pg,'superadmin','Super@2026','Admin#Clean2026')
    adm(pg); ok(pg.locator('#adm-tabs').get_by_role('button',name='Starter packs',exact=True).count()==1 and pg.locator('#adm-tabs').get_by_role('button',name='Import and export',exact=True).count()==1,'new administration tabs')
    has(pg,'Load the recommended values in Starter packs','checklist points to the starter packs')
    adm(pg,'Starter packs')
    for i in ['roles','masters','types','supnum','cblib','vtpl']: ok('Not loaded' in card(pg,i),'pack '+i+' not loaded in a clean installation',card(pg,i))
    ok('9 roles' in card(pg,'roles') and 'Document controller' in card(pg,'roles'),'roles pack lists the nine standard roles',card(pg,'roles'))
    ok('Site-specific lists stay empty' in card(pg,'masters'),'site lists excluded from the masters pack',card(pg,'masters'))
    pg.locator('#pk-roles').get_by_role('button',name='Show the contents').click(); pg.wait_for_timeout(200); ok('QA approver: 20 permissions' in card(pg,'roles'),'pack contents can be previewed',card(pg,'roles'))
    load(pg,'roles'); has(pg,'Enter the reason or change control number for loading the starter pack','reason required to load a pack')
    fill(pg,'#pk-why','Go-live configuration per CC-2026-001'); load(pg,'roles'); has(pg,'Standard roles loaded by Super administrator: 9 added','standard roles loaded')
    ok('Loaded' in card(pg,'roles') and pg.locator('#pk-roles').get_by_role('button',name=re.compile('^Load')).count()==0,'pack marked loaded, cannot be loaded twice',card(pg,'roles'))
    load(pg,'masters'); t=txt(pg); m=re.search(r'Recommended master values loaded by Super administrator: (\d+) added',t); ok(m and int(m.group(1))>500,'recommended master values loaded',t[:300])
    load(pg,'types'); has(pg,'Document types, lifecycles and numbering loaded by Super administrator: 10 added','document types loaded')
    load(pg,'supnum'); has(pg,'Material and vendor numbering codes loaded','numbering codes loaded')
    load(pg,'cblib'); has(pg,'added as drafts for QA approval','cell bank tests loaded as drafts')
    load(pg,'vtpl'); has(pg,'Validation protocol and report templates loaded','validation templates loaded')
    adm(pg,'Masters'); t=txt(pg); ok('152 lists' in t and 'Departments' in t,'masters page after loading',t[:200])
    adm(pg,'Roles and permissions'); t=txt(pg); ok('QA approver' in t and 'Document controller' in t,'roles page shows the loaded roles')
    adm(pg,'Document types'); t=txt(pg); ok('Standard operating procedure' in t and 'No records yet' not in t,'document types available in the designer',t[:300])
    adm(pg); t=txt(pg,'#adm-home'); ok('In progress' in t and 'Document types and lifecycles' in t,'checklist progresses',t[:900])
    ok(re.search(r'10 of 10 document types published',t) is not None,'loaded types are published',t[:900])
    nav(pg,'Cell bank release'); t=txt(pg); ok('Cell bank release' in t,'cell bank module opens')
    # ---- import and export
    adm(pg,'Import and export')
    pm=wcsv('ms.csv',[['List key','Value','Parent value','Active'],['products','11 Liquid injectable, vial','','Yes'],['products','12 Prefilled syringe','','Yes'],['nolist','x','','Yes'],['subcat','Isolator glove','Equipment','Yes'],['subcat','Orphan','Nope','Yes'],['dept','Quality Assurance','','Yes']])
    pg.set_input_files('#io-f-ms',pm); pg.wait_for_timeout(400); has(pg,'Enter the reason or change control number for the import','import needs a reason')
    fill(pg,'#io-why','Go-live data migration per CC-2026-002'); pg.set_input_files('#io-f-ms',pm); pg.wait_for_timeout(500)
    t=txt(pg); ok('Masters imported from ms.csv by Super administrator: 3 values added, 2 rows refused' in t,'masters import adds valid rows, skips duplicates',t[t.find('Masters imported'):][:400])
    ok('list key nolist does not exist' in t and 'parent category Nope is not in Masters' in t,'refused rows explained',t[t.find('Masters imported'):][:500])
    pu=wcsv('ua.csv',[['Login ID','Name','Department','Roles'],['rsharma','R. Sharma','Quality Assurance','QA approver'],['pkumar','P. Kumar','Production','Initiator; Reviewer'],['superadmin','X Y','IT','Viewer'],['badrole','B. Role','Production','Nonexistent'],['mixed','M. Ixed','IT','Administrator; QA approver'],['nodept','N. Dept','Mars','Viewer']])
    pg.set_input_files('#io-f-ua',pu); pg.wait_for_timeout(500); t=txt(pg)
    ok('User accounts imported from ua.csv by Super administrator: 2 login IDs created, 4 rows refused' in t,'user import creates valid accounts',t[t.find('User accounts imported'):][:500])
    ok('superadmin is already used' in t and 'role Nonexistent does not exist' in t and 'would hold an administrator role and an approval role' in t and 'department Mars is not in Masters' in t,'user import refuses duplicates, unknown roles, admin plus approval and unknown departments',t[t.find('User accounts imported'):][:700])
    cr=txt(pg,'#io-creds'); m=re.search(r'rsharma\s+R\. Sharma\s+(Tmp\S+)',cr); ok(m,'temporary passwords shown once',cr); tmp=m.group(1) if m else ''
    with pg.expect_download() as dl: click(pg,'Save as CSV')
    d=dl.value; pth=d.path(); body=open(pth,encoding='utf-8-sig').read(); ok('rsharma' in body and tmp in body,'temporary passwords downloadable as CSV',body[:200])
    click(pg,'Clear from the screen'); ok(pg.locator('#io-creds').count()==0,'temporary passwords cleared from the screen')
    with pg.expect_download() as dl: click(pg,'Export user accounts')
    body=open(dl.value.path(),encoding='utf-8-sig').read(); ok('rsharma' in body and 'Tmp' not in body and 'pwH' not in body,'user export has no passwords',body[:300])
    with pg.expect_download() as dl: click(pg,'Export masters')
    body=open(dl.value.path(),encoding='utf-8-sig').read(); ok('Folder,' in body.replace('"','') and 'Isolator glove' in body,'masters export',body[:200])
    sv(pg,'#io-reg-sel','Equipment')
    pe=wcsv('eq.csv',[['id','name','type','cls','area','dept','owner','calFreq','calLast','pmFreq','pmLast'],['EQ-HPLC-001','HPLC, QC lab','Analytical instrument','USP <1058> Group C','QC lab 2','Quality Control','R. Sharma','12','2026-09-01','6','2026-09-01'],['EQ-BAD-001','Bad','Robot','Direct impact','x','Quality Control','R. Sharma','12','2026-09-01','6','2026-09-01'],['EQ-BAD-002','Bad owner','Storage','Direct impact','x','Quality Control','Nobody','0','2026-09-01','0','2026-09-01']])
    pg.set_input_files('#io-f-reg',pe); pg.wait_for_timeout(500); t=txt(pg)
    ok('Equipment imported from eq.csv by Super administrator: 1 added, 2 rows refused' in t,'register import',t[t.find('Equipment imported'):][:500])
    ok('Type must be one of' in t and 'Owner Nobody has no active account' in t,'register rows checked like the screen',t[t.find('Equipment imported'):][:500])
    nav(pg,'Equipment'); has(pg,'EQ-HPLC-001','imported equipment in the Equipment module')
    adm(pg,'Audit trail'); t=txt(pg); ok('Starter' in t or 'starter pack' in t or 'imported' in t,'packs and imports in the audit trail',t[:300])
    # imported user signs in
    click(pg,'Sign out'); signin(pg,'rsharma',tmp,'Qa#Approver2026'); t=txt(pg); ok('R. Sharma' in t and 'Sign out' in t,'imported account signs in after changing the temporary password',t[:200])
    nav(pg,'Deviations'); click(pg,'New deviation'); has(pg,'DEV-2026-0001 created as a draft by R. Sharma','imported QA approver raises the first record')
    print('PAGE ERRORS',errs); ok(not errs,'no page errors',errs)
    print('TOTAL',len(res),'FAIL',res.count(False))
    b.close()
