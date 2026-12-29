import re,csv,sqlite3,os
from playwright.sync_api import sync_playwright
exec(open('/home/claude/eqms/pw_b49.py').read().split('def tiles(')[0].split("S='/home/claude/eqms'")[1].join(["S='/home/claude/eqms'\n",'']) if False else '')
S='/home/claude/eqms'
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:600]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def has(pg,t,label,i='body'): b=txt(pg,i); ok(t in b,label,b[:600])
def fill(pg,i,v): pg.fill(i,v); pg.dispatch_event(i,'change')
def click(pg,name): pg.get_by_role('button',name=name,exact=True).first.click(); pg.wait_for_timeout(250)
def nav(pg,n): pg.locator('nav button').filter(has_text=re.compile('^'+re.escape(n)+'$')).first.click(); pg.wait_for_timeout(300)
PW={}; CUR=['']
def es(pg):
    if pg.locator('#es-panel').count():
        if pg.locator('#es-c').count() and not pg.input_value('#es-c'): fill(pg,'#es-c','Checked and signed')
        fill(pg,'#es-p',PW[CUR[0]]); pg.locator('#es-sign').click(); pg.wait_for_timeout(400)
def signin(pg,i,p,new=None):
    if pg.locator('#lg-id').count()==0: click(pg,'Sign out')
    pg.wait_for_selector('#lg-id',timeout=15000); fill(pg,'#lg-id',i); fill(pg,'#lg-pw',p); click(pg,'Sign in'); pg.wait_for_timeout(300)
    if pg.locator('#lg-np').count(): fill(pg,'#lg-np',new); fill(pg,'#lg-np2',new); click(pg,'Set the new password'); p=new
    if pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    CUR[0]=i; PW[i]=p
def wcsv(name,rows):
    p='/tmp/'+name
    with open(p,'w',newline='',encoding='utf-8') as f: csv.writer(f).writerows(rows)
    return p
def ready(pg):
    for _ in range(60):
        if 'tables ·' in txt(pg,'#sb-status') or 'did not start' in txt(pg,'#sb-status'): return
        pg.wait_for_timeout(250)
def run(pg,sql):
    fill(pg,'#sb-q',sql); click(pg,'Run the query'); pg.wait_for_timeout(200)
def nrows(pg):
    m=re.search(r'QRY-\d+-\d+: ([\d,]+) rows?',txt(pg,'#sb-res')); return int(m.group(1).replace(',','')) if m else -1
def cell0(pg): return pg.locator('#sb-res tbody tr').first.locator('td').first.inner_text() if pg.locator('#sb-res tbody tr').count() else None
def download(pg,btn,path):
    with pg.expect_download(timeout=30000) as d:
        click(pg,btn); es(pg)
    d.value.save_as(path); pg.wait_for_timeout(300); return open(path,'rb').read()
CHECK="""()=>{const c=window.__comp;const M=c.sbModel(c.state);const bad=[];
 M.tables.forEach(t=>{t.cols.forEach((col,ci)=>{const ty=c.sbTsType(col,t.pk.indexOf(col.name)>=0);const L=(ty.match(/NVARCHAR\\((\\d+)\\)/)||[])[1];
  t.rows.forEach(r=>{const v=r[ci];if(v===null)return;
   if(L&&String(v).length>+L)bad.push(t.table+'.'+col.name+' too long');
   if(col.t==='date'&&!/^\\d{4}-\\d{2}-\\d{2}$/.test(v))bad.push(t.table+'.'+col.name+' date '+v);
   if(col.t==='datetime'&&!/^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}$/.test(v))bad.push(t.table+'.'+col.name+' datetime '+v);
   if((col.t==='int'||col.t==='num'||col.t==='bool')&&typeof v!=='number')bad.push(t.table+'.'+col.name+' number '+v);
   if(col.t==='json'){try{JSON.parse(v)}catch(e){bad.push(t.table+'.'+col.name+' json')}}});
  if(t.pk.indexOf(col.name)>=0&&t.rows.some(r=>r[ci]===null))bad.push(t.table+'.'+col.name+' null key');});
  if(t.cols.length>1000)bad.push(t.table+' too many columns');
  const k={};if(t.pk.length)t.rows.forEach(r=>{const key=t.pk.map(p=>r[t.cols.findIndex(x=>x.name===p)]).join('|');if(k[key])bad.push(t.table+' duplicate key '+key);k[key]=1;});});
 return {tables:M.tables.length,rows:M.nRows,bad:bad.slice(0,20),nbad:bad.length};}"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+S+'/out/eQMS.html'); signin(pg,'superadmin','Super@2026','Admin#Clean2026')
    navs=pg.evaluate("""()=>[...document.querySelectorAll('nav button')].map(b=>b.innerText.trim())""")
    ok(navs.index('SQL database')==navs.index('Process maps')+1,'SQL database in the navigation after Process maps',navs[:14])
    nav(pg,'SQL database'); ready(pg); st=txt(pg,'#sb-status'); ok(re.search(r'\d+ tables · [\d,]+ rows · built from the live records',st),'database built from the live records',st)
    ok(int(re.search(r'(\d+) tables',st).group(1))>=85,'every collection is a table',st)
    click(pg,'Run the query'); ok(nrows(pg)>=85,'default query lists the tables',txt(pg,'#sb-res')[:200]); has(pg,'Query QRY-','query numbered and recorded',i='#sb-msg')
    hdr=pg.locator('#sb-res thead th').all_inner_texts(); ok(hdr[:3]==['module','table_name','row_count'],'result columns shown',hdr)
    pg.select_option('#sb-sample',label='Open records by module'); pg.wait_for_timeout(300); ok(nrows(pg)==0 and 'No rows.' in txt(pg,'#sb-res'),'empty installation: no open records')
    # ---- read-only interlocks
    run(pg,'DELETE FROM users'); has(pg,'Blocked. Only read-only queries run here','DELETE refused',i='#sb-msg')
    run(pg,'SELECT 1; DROP TABLE users'); has(pg,'Blocked. Run one statement at a time','second statement refused',i='#sb-msg')
    run(pg,'WITH x AS (SELECT 1) DELETE FROM users'); has(pg,'changes data','write inside WITH refused',i='#sb-msg')
    run(pg,"SELECT replace(login,'a','b') AS l FROM users"); ok(nrows(pg)==1,'the replace() function is allowed',txt(pg,'#sb-msg'))
    run(pg,'SELECT * FROM no_such_table'); has(pg,'did not complete','failing query reported',i='#sb-msg'); has(pg,'no such table','error text shown',i='#sb-err')
    # ---- tables, users, no passwords
    pg.locator('#sb-tables button.rowbtn').filter(has_text=re.compile(r'^users')).first.click(); pg.wait_for_timeout(300)
    hdr=pg.locator('#sb-res thead th').all_inner_texts(); ok('login' in hdr and not any(re.search(r'pw_h|pw_hist|password|tmp',h) for h in hdr),'users table without password columns',hdr)
    ok('superadmin' in txt(pg,'#sb-res'),'super administrator in the users table')
    run(pg,"SELECT role_id, permission FROM role_permissions WHERE role_id = 'superadmin'"); ok(nrows(pg)>=5,'role permissions as rows')
    run(pg,"SELECT COUNT(*) FROM audit_trail"); ok(int(cell0(pg) or 0)>=1,'audit trail as a table',cell0(pg))
    # ---- exports: reason, signature, files
    fill(pg,'#sb-why','short'); click(pg,'Download the SQL Server schema'); has(pg,'Enter the reason for the export, at least 10 characters','reason required',i='#sb-msg')
    fill(pg,'#sb-why','Migration to the production SQL Server per CC-2026-0042')
    with pg.expect_download(timeout=30000) as d:
        click(pg,'Download the SQL Server schema'); ok(pg.locator('#es-panel').count()==1,'export asks for the electronic signature at the step'); es(pg)
    d.value.save_as('/tmp/b50_ddl.sql'); ddl=open('/tmp/b50_ddl.sql').read(); pg.wait_for_timeout(300)
    t=txt(pg,'#sb-msg'); yy=str(__import__('datetime').date.today().year)[2:]
    ok('SQX-'+yy+'-001' in t and 'reviewed and signed by Super administrator' in t and 'Signed electronically' in t,'schema export signed',t)
    ok('CREATE TABLE [eqms].[deviations]' in ddl and 'SYSTEM_VERSIONING = ON' in ddl and 'tr_audit_trail_append_only' in ddl and 'CREATE VIEW [eqms].[v_open_records]' in ddl,'schema script: tables, history, append-only audit trail, open-records view')
    ok('DENY DELETE ON SCHEMA::[eqms] TO [eqms_app]' in ddl,'schema script: application role cannot delete')
    fill(pg,'#sb-why','Migration to the production SQL Server per CC-2026-0042'); dat=download(pg,'Download the SQL Server data script','/tmp/b50_data.sql').decode()
    ok('BEGIN TRANSACTION;' in dat and 'INSERT INTO [eqms].[users]' in dat and 'COMMIT TRANSACTION;' in dat,'data script loads in one transaction')
    ok('pw_h' not in dat and 'Admin#Clean2026' not in dat,'no password or hash in the data script')
    fill(pg,'#sb-why','Backup of the clean installation before go-live'); raw=download(pg,'Download the SQLite database','/tmp/b50_clean.sqlite')
    c=sqlite3.connect('/tmp/b50_clean.sqlite'); meta=dict(c.execute('select key,value from app_meta').fetchall())
    ok(meta.get('app')=='eQMS' and meta.get('format')=='eqms-sqlite-1','SQLite file opens in another tool',meta)
    ok(c.execute("select count(*) from users where login='superadmin'").fetchone()[0]==1,'SQLite file holds the users')
    ok(c.execute('pragma integrity_check').fetchone()[0]=='ok','SQLite file integrity check passes'); c.close()
    t=txt(pg,'#sb-exps'); ok('SQX-'+yy+'-001' in t and 'SQX-'+yy+'-003' in t,'exports listed',t[:300])
    ok('QRY-'+yy+'-0' in txt(pg,'#sb-log'),'query log listed')
    # ---- restore, interlocks first
    adm=lambda tab: (nav(pg,'Administration'), pg.locator('#adm-tabs').get_by_role('button',name=tab,exact=True).click(), pg.wait_for_timeout(300))
    adm('Import and export'); fill(pg,'#io-why','Go-live data migration per CC-2026-002')
    pg.set_input_files('#io-f-ms',wcsv('m50.csv',[['List key','Value','Parent value','Active'],['products','Restore check product','','Yes']])); pg.wait_for_timeout(500)
    nav(pg,'SQL database'); ready(pg); run(pg,"SELECT COUNT(*) FROM master_values WHERE value = 'Restore check product'"); ok(cell0(pg)=='1','rebuilt on entry: new master value visible',cell0(pg))
    junk='/tmp/junk.sqlite'; os.path.exists(junk) and os.remove(junk); j=sqlite3.connect(junk); j.execute('create table t(a)'); j.commit(); j.close()
    pg.set_input_files('#sb-f',junk); pg.wait_for_timeout(800); has(pg,'is not an eQMS database file','other SQLite files refused',i='#sb-msg')
    pg.set_input_files('#sb-f','/tmp/b50_clean.sqlite'); pg.wait_for_timeout(800); has(pg,'read: eQMS database built','backup file read',i='#sb-msg')
    fill(pg,'#sb-why','Return to the go-live baseline per CC-2026-003'); fill(pg,'#sb-conf','restore'); click(pg,'Restore from the file'); has(pg,'Type RESTORE in capitals','typed confirmation required',i='#sb-msg')
    fill(pg,'#sb-conf','RESTORE'); click(pg,'Restore from the file'); ok(pg.locator('#es-panel').count()==1,'restore asks for the signature'); es(pg); pg.wait_for_timeout(600)
    has(pg,'complete','restore completed',i='#sb-msg'); ready(pg)
    run(pg,"SELECT COUNT(*) FROM master_values WHERE value = 'Restore check product'"); ok(cell0(pg)=='0','restore replaced the records with the backup',cell0(pg))
    # ---- reports and audit trail
    nav(pg,'Reports')
    for t0,v in [('SQL query log','QRY-'+yy+'-001'),('Database exports and restores','SQX-'+yy+'-001')]:
        v0=pg.evaluate("t=>{const o=[...document.querySelectorAll('#rp-rep option')].find(o=>o.textContent.includes(t));return o?o.value:null}",t0)
        if v0: pg.select_option('#rp-rep',value=v0); pg.wait_for_timeout(300)
        ok(v0 and v in txt(pg),'report '+t0,txt(pg)[:200])
    adm('Audit trail'); t=txt(pg); ok('SQL database' in t and 'SQX-'+yy+'-001' in t,'exports in the audit trail',t[:300])
    # ---- permission: a reviewer cannot open it, and only the super administrator restores
    adm('Starter packs'); fill(pg,'#pk-why','Go-live configuration per CC-2026-001'); pg.locator('#pk-roles').get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(400)
    adm('Import and export'); fill(pg,'#io-why','Go-live data migration per CC-2026-002')
    pg.set_input_files('#io-f-ua',wcsv('u50.csv',[['Login ID','Name','Department','Roles'],['rev1','R. Reviewer','Quality Assurance','Reviewer'],['qa1','Q. Approver','Quality Assurance','QA approver']])); pg.wait_for_timeout(500)
    tmp={m.group(1):m.group(2) for m in re.finditer(r'(rev1|qa1)\s+\S+ \S+\s+(Tmp\S+)',txt(pg,'#io-creds'))}
    signin(pg,'rev1',tmp['rev1'],'Rev#One2026'); nav(pg,'SQL database'); has(pg,'cannot open the SQL database. It needs the Export permission','reviewer blocked',i='#sb-denied')
    signin(pg,'qa1',tmp['qa1'],'Qa#One2026'); nav(pg,'SQL database'); ready(pg); ok(pg.locator('#sb-q').count()==1 and pg.locator('#sb-rst').count()==0,'QA queries but cannot restore')
    run(pg,'SELECT login, name FROM users ORDER BY login'); ok(nrows(pg)==3,'imported users visible after rebuild',txt(pg,'#sb-res')[:200])
    pg.locator('#sb-res').scroll_into_view_if_needed()
    with pg.expect_download() as d: click(pg,'Export the result as CSV')
    d.value.save_as('/tmp/b50_res.csv'); ok(open('/tmp/b50_res.csv',encoding='utf-8-sig').read().startswith('login,name'),'result exported as CSV')
    # ---- model check: every value fits its SQL Server type
    r=pg.evaluate(CHECK); ok(r['nbad']==0,'clean data: every value fits its SQL Server column',r)
    # ---- tabbed, phone width
    pg.locator('#ui-tab').click() if pg.locator('#ui-tab').count() else None; pg.wait_for_timeout(300)
    pg.locator('#vs-top').get_by_role('button',name='Home',exact=True).first.click(); pg.wait_for_timeout(300)
    ok(pg.locator('button.vssub').filter(has_text=re.compile('^SQL database$')).count()==1,'SQL database in the tabbed interface')
    pg.locator('button.vssub').filter(has_text=re.compile('^SQL database$')).first.click(); pg.wait_for_timeout(300); ok(pg.locator('#sb-page').count()==1,'opens in the tabbed interface')
    pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(300); sw=pg.evaluate('document.documentElement.scrollWidth'); ok(sw<=392,'no sideways scrolling at phone width',sw)
    print('PAGE ERRORS',errs); ok(not errs,'no page errors',errs)
    # ---- example data
    ctx2=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True); ctx2.add_init_script('window.EQMS_FIXTURE=true;'); q=ctx2.new_page(); errs2=[]; q.on('pageerror',lambda e:errs2.append(str(e)))
    q.goto('file://'+S+'/out/eQMS.html'); q.wait_for_selector('#lg-id',timeout=15000); fill(q,'#lg-id','headqa'); fill(q,'#lg-pw','Sign@2026'); click(q,'Sign in'); q.wait_for_timeout(300)
    if q.locator('#ui-classic').count(): q.locator('#ui-classic').click()
    CUR[0]='headqa'; PW['headqa']='Sign@2026'
    nav(q,'SQL database'); ready(q)
    run(q,'SELECT COUNT(*) FROM deviations'); ok(cell0(q)=='5','example deviations: 5 rows',cell0(q))
    run(q,"SELECT d.id, d.status, i.id AS investigation FROM deviations d JOIN record_links l ON l.from_table='deviations' AND l.from_id=d.id AND l.to_table='investigations' JOIN investigations i ON i.id=l.to_id"); ok(nrows(q)>=3,'joins across modules through record links',txt(q,'#sb-res')[:300])
    run(q,'SELECT COUNT(*) FROM audit_trail'); ok(int(cell0(q) or 0)>=20,'audit trail includes the recorded events',cell0(q))
    run(q,"SELECT COUNT(*) FROM record_history"); ok(int(cell0(q) or 0)>=50,'record history from every module',cell0(q))
    q.select_option('#sb-sample',label='Open deviations, oldest first'); q.wait_for_timeout(300); ok(nrows(q)==4,'ready-made query: open deviations',txt(q,'#sb-res')[:300])
    q.screenshot(path=S+'/out/sql_console.png',full_page=False)
    r=q.evaluate(CHECK); ok(r['nbad']==0,'example data: every value fits its SQL Server column',r)
    fill(q,'#sb-why','Migration rehearsal with the example data set'); dat=download(q,'Download the SQL Server data script','/tmp/b50_fx_data.sql').decode()
    ok(dat.count('INSERT INTO [eqms].')>=60,'example data script covers the tables',dat.count('INSERT INTO [eqms].'))
    run(q,'SELECT COUNT(*) FROM e_signatures'); click(q,'Rebuild from the live records'); ready(q); run(q,'SELECT COUNT(*) FROM e_signatures'); ok(int(cell0(q) or 0)>=1,'signatures table holds the export signature',cell0(q))
    print('PAGE ERRORS 2',errs2); ok(not errs2,'no page errors with the example data',errs2)
    # ---- a copy without the SQL engine says so
    ctx3=b.new_context(); ctx3.add_init_script("Object.defineProperty(window,'EQMS_SQLWASM',{get(){return undefined},set(v){}});"); r3=ctx3.new_page()
    r3.goto('file://'+S+'/out/eQMS.html'); signin(r3,'superadmin','Super@2026','Admin#Clean2026'); nav(r3,'SQL database'); ready(r3)
    has(r3,'The SQL engine did not start','missing engine reported',i='#sb-status'); fill(r3,'#sb-why','Migration to the production SQL Server per CC-2026-0042'); click(r3,'Download the SQL Server schema'); has(r3,'still being built','exports wait for the database',i='#sb-msg')
    print('TOTAL',len(res),'FAIL',res.count(False))
    b.close()
