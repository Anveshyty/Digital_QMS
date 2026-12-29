import re,csv,openpyxl
from playwright.sync_api import sync_playwright
S='/home/claude/eqms'
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:700]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def fill(pg,i,v): pg.fill(i,v); pg.dispatch_event(i,'change')
def click(pg,name): pg.get_by_role('button',name=name,exact=True).first.click(); pg.wait_for_timeout(250)
wb=openpyxl.load_workbook(S+'/out/eQMS_UAT_test_cases.xlsx')
def tocsv(sheet):
    ws=wb[sheet]; p='/tmp/'+sheet.replace(' ','_')+'.csv'
    with open(p,'w',newline='',encoding='utf-8') as f:
        w=csv.writer(f)
        for r in ws.iter_rows(min_row=3,values_only=True):
            if any(v not in (None,'') for v in r): w.writerow(['' if v is None else v for v in r])
    return p, ws.max_row-3
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':1000}); pg.add_init_script(open('/home/claude/eqms/autosign.js').read()); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+S+'/out/eQMS.html'); pg.wait_for_selector('#lg-id',timeout=15000)
    fill(pg,'#lg-id','superadmin'); fill(pg,'#lg-pw','Super@2026'); click(pg,'Sign in'); fill(pg,'#lg-np','Admin#Clean2026'); fill(pg,'#lg-np2','Admin#Clean2026'); click(pg,'Set the new password')
    if pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    pg.locator('nav button').filter(has_text=re.compile('^Administration$')).first.click(); pg.wait_for_timeout(250)
    pg.locator('#adm-tabs').get_by_role('button',name='Starter packs',exact=True).click(); fill(pg,'#pk-why','UAT baseline per the Test set-up sheet')
    for k in ['roles','masters','types','supnum','cblib','vtpl']:
        pg.locator('#pk-'+k).get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(500)
        ok('Loaded' in txt(pg,'#pk-'+k),'starter pack '+k+' loaded',txt(pg,'#pk-'+k)[:200])
    pg.locator('#adm-tabs').get_by_role('button',name='Import and export',exact=True).click(); fill(pg,'#io-why','UAT baseline per the Test set-up sheet')
    f,n=tocsv('Data - users'); pg.set_input_files('#io-f-ua',f); pg.wait_for_timeout(600); t=txt(pg)
    ok(re.search(r'User accounts imported from Data_-_users\.csv by Super administrator: 54 login IDs created\.',t),'all 54 test accounts import',t[t.find('User accounts imported'):][:600])
    f,n=tocsv('Data - site master values'); pg.set_input_files('#io-f-ms',f); pg.wait_for_timeout(600); t=txt(pg)
    m=re.search(r'Masters imported from \S+ by Super administrator: (\d+) values added(, \d+ rows refused)?',t); ok(m and not m.group(2),'site master values import without refusals',t[t.find('Masters imported'):][:600])
    for sheet,reg in [('Data - equipment','Equipment'),('Data - reference standards','Reference standards'),('Data - utility systems','Utility systems'),('Data - sampling points','Sampling points'),('Data - control-sample products','Control-sample products'),('Data - production batches','Production batches'),('Data - distributed batches','Distributed batches')]:
        pg.select_option('#io-reg-sel',label=reg); pg.wait_for_timeout(150); f,n=tocsv(sheet); pg.set_input_files('#io-f-reg',f); pg.wait_for_timeout(600); t=txt(pg)
        k=t.find(reg+' imported'); seg=t[k:k+600]; ok(k>=0 and 'refused' not in seg.split('Reason')[0],sheet+' imports without refusals',seg)
    pg.locator('#adm-tabs').get_by_role('button',name='Go-live setup',exact=True).click(); t=txt(pg,'#adm-home'); ok(t.count('Done')>=5,'baseline completes most go-live steps',t[:900])
    print('PAGE ERRORS',errs); ok(not errs,'no page errors',errs)
    print('TOTAL',len(res),'FAIL',res.count(False))
    b.close()
