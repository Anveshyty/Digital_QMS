import re,csv,json,os,sqlite3,subprocess,time,urllib.request,urllib.error,shutil
from playwright.sync_api import sync_playwright
S='/home/claude/eqms'
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:600]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def has(pg,t,label,i='body'): b=txt(pg,i); ok(t in b,label,b[:600])
def fill(pg,i,v): pg.fill(i,v); pg.dispatch_event(i,'change')
def click(pg,name): pg.get_by_role('button',name=name,exact=True).first.click(); pg.wait_for_timeout(250)
def nav(pg,n): pg.locator('nav button').filter(has_text=re.compile('^'+re.escape(n)+'$')).first.click(); pg.wait_for_timeout(300)
PW={}
def es(pg,who):
    if pg.locator('#es-panel').count():
        if pg.locator('#es-c').count() and not pg.input_value('#es-c'): fill(pg,'#es-c','Checked and signed')
        fill(pg,'#es-p',PW[who]); pg.locator('#es-sign').click(); pg.wait_for_timeout(400)
def signin(pg,i,p,new=None,wait_ready=True):
    if pg.locator('#lg-id').count()==0: click(pg,'Sign out')
    pg.wait_for_selector('#lg-id',timeout=20000)
    for _ in range(40):
        fill(pg,'#lg-id',i); fill(pg,'#lg-pw',p); click(pg,'Sign in'); pg.wait_for_timeout(400)
        if 'Opening the database' in txt(pg) or 'Signing in to the eQMS server' in txt(pg): pg.wait_for_timeout(600)
        if pg.locator('#lg-id').count()==0 or pg.locator('#lg-np').count(): break
        if 'not correct' in txt(pg) or 'locked' in txt(pg): break
    if pg.locator('#lg-np').count(): fill(pg,'#lg-np',new); fill(pg,'#lg-np2',new); click(pg,'Set the new password'); p=new
    if pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    PW[i]=p
def wcsv(name,rows):
    p='/tmp/'+name
    with open(p,'w',newline='',encoding='utf-8') as f: csv.writer(f).writerows(rows)
    return p
def adm(pg,tab): nav(pg,'Administration'); pg.locator('#adm-tabs').get_by_role('button',name=tab,exact=True).click(); pg.wait_for_timeout(300)
def import_users(pg,rows,why='Go-live data migration per CC-2026-002'):
    adm(pg,'Import and export'); fill(pg,'#io-why',why)
    pg.set_input_files('#io-f-ua',wcsv('u51.csv',[['Login ID','Name','Department','Roles']]+rows)); pg.wait_for_timeout(700)
    return {m.group(1):m.group(2) for m in re.finditer(r'(\w+)\s+\S+ \S+\s+(Tmp\S+)',txt(pg,'#io-creds'))}
def import_master(pg,value,why='Go-live data migration per CC-2026-002'):
    adm(pg,'Import and export'); fill(pg,'#io-why',why)
    pg.set_input_files('#io-f-ms',wcsv('m51.csv',[['List key','Value','Parent value','Active'],['products',value,'','Yes']])); pg.wait_for_timeout(500)
def packs(pg):
    adm(pg,'Starter packs'); fill(pg,'#pk-why','Go-live configuration per CC-2026-001')
    for k in ['roles','masters']: pg.locator('#pk-'+k).get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(400)
def products(pg): return pg.evaluate("()=>((window.__comp.state.msMasters||{}).products||[]).map(x=>x.v)")
def logins(pg): return pg.evaluate("()=>(window.__comp.state.rmUsers||[]).map(x=>x.login)")
def wait_for(fn,ms=12000):
    for _ in range(ms//250):
        try:
            if fn(): return True
        except Exception: pass
        time.sleep(0.25)
    return False
MOCK=r"""
(() => {
const KEY='mockdb2'; const load=()=>{ try { return JSON.parse(localStorage.getItem(KEY)||'{}'); } catch(e){ return {}; } };
const subs=[]; const fire=()=>{ const o=load(); subs.forEach(([c,f])=>{ const col=o[c]||{}; const docs=Object.keys(col).sort().map(id=>({id,exists:true,data:()=>col[id]})); f({docs,size:docs.length,empty:!docs.length,metadata:{fromCache:false,hasPendingWrites:false},docChanges:()=>[]}); }); };
window.addEventListener('storage',(e)=>{ if(e.key===KEY) fire(); });
let t=null; const soon=()=>{ clearTimeout(t); t=setTimeout(fire,40); };
const db={ collection:(c)=>({ onSnapshot:(next,err)=>{ subs.push([c,next]); setTimeout(fire,60); return ()=>{ const i=subs.findIndex(x=>x[1]===next); if(i>=0) subs.splice(i,1); }; },
  doc:(id)=>({ set: async (d)=>{ const o=load(); (o[c]=o[c]||{})[id]=JSON.parse(JSON.stringify(d)); localStorage.setItem(KEY,JSON.stringify(o)); soon(); }, delete: async ()=>{ const o=load(); if(o[c]) delete o[c][id]; localStorage.setItem(KEY,JSON.stringify(o)); soon(); } }) }) };
window.EQMS_SHARED=true; window.claude={ use: async (n)=> (n==='db'? db : null) };
})();
"""
with sync_playwright() as p:
    b=p.chromium.launch()
    # ================= A. downloaded file: local database on this computer =================
    ctx=b.new_context(viewport={'width':1440,'height':1000}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append('A:'+str(e)))
    A.goto('file://'+S+'/out/eQMS.html'); signin(A,'superadmin','Super@2026','Admin#Local2026')
    packs(A); tmp=import_users(A,[['qa1','Q. Approver','Quality Assurance','QA approver']]); ok('qa1' in tmp,'local: user imported',tmp)
    A.wait_for_timeout(1200)
    adm(A,'System'); t=txt(A,'#adm-sys'); m=re.search(r"browser database \(IndexedDB\): (\d+) rows",t); ok(m and int(m.group(1))>100,'local: records kept as rows in the browser database',t[:400])
    A.reload(); A.wait_for_selector('#lg-id'); signin(A,'superadmin','Admin#Local2026')
    ok(A.locator('#lg-id').count()==0,'local: after a reload the changed password still works')
    ok('qa1' in logins(A),'local: imported user still there after the reload',logins(A))
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B:'+str(e))); B.goto('file://'+S+'/out/eQMS.html'); B.wait_for_selector('#lg-id'); B.wait_for_timeout(1200)
    import_master(A,'Local sync check product'); A.wait_for_timeout(1500)
    ok(wait_for(lambda: 'Local sync check product' in products(B)),'local: a second tab receives the change without reloading',products(B))
    h=A.evaluate("()=>new Promise(r=>{const q=indexedDB.open('eqms_local');q.onsuccess=()=>{const t=q.result.transaction(['hist']);const c=t.objectStore('hist').count();t.oncomplete=()=>r(c.result)}})")
    ok(h>=1,'local: earlier versions kept in the history store',h)
    B.close()
    signin(A,'qa1',tmp['qa1'],'Qa#Local2026'); ok(A.locator('#lg-id').count()==0,'local: imported user signs in'); adm(A,'System')
    ok(A.locator('#rs-local').count()==0,'local: only the super administrator can clear the local database')
    signin(A,'superadmin','Admin#Local2026'); adm(A,'System')
    fill(A,'#rs-conf','clear'); click(A,'Clear the local database'); has(A,'Type CLEAR in capitals','local: typed confirmation required',i='#rs-msg')
    fill(A,'#rs-conf','CLEAR'); click(A,'Clear the local database'); ok(A.locator('#es-panel').count()==1,'local: clearing asks for the signature'); es(A,'superadmin')
    A.wait_for_timeout(2500); A.wait_for_selector('#lg-id',timeout=15000)
    signin(A,'superadmin','Super@2026','Admin#Again2026'); ok(A.locator('#lg-id').count()==0 and 'qa1' not in logins(A),'local: after clearing, a clean installation again',logins(A))
    ok(not errs,'local: no page errors',errs); ctx.close()
    # ================= B. hosted link: shared database, one row per record =================
    ctx=b.new_context(viewport={'width':1440,'height':1000}); ctx.add_init_script(MOCK); errs=[]
    old_masters={'products':[{'v':'Moved from the old storage','active':True}]}
    j=json.dumps(old_masters); seed={'eqms':{'msMasters':{'rev':'r1','n':1,'at':'x'},'msMasters~0':{'rev':'r1','i':0,'s':j}}}
    P0=ctx.new_page(); P0.goto('file://'+S+'/out/eQMS.html'); P0.evaluate("s=>localStorage.setItem('mockdb2',JSON.stringify(s))",seed); P0.close()
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A:'+str(e))); A.goto('file://'+S+'/out/eQMS.html')
    ok(wait_for(lambda: 'Moved from the old storage' in products(A),15000),'hosted: data in the earlier whole-collection storage is moved into the record store',products(A))
    A.wait_for_timeout(1500)
    st=A.evaluate("()=>{const o=JSON.parse(localStorage.getItem('mockdb2')||'{}');const e=o.eqr||{};const ids=Object.keys(e);return {n:ids.length,R:ids.filter(x=>x.startsWith('R~')).length,V:ids.filter(x=>x.startsWith('V~')).length,old:Object.keys(o.eqms||{}).length,user:ids.find(x=>x.startsWith('R~rmUsers~'))||'',body:e['R~rmUsers~superadmin']||null}}")
    ok(st['R']>=1 and st['V']>=1 and st['old']==2,'hosted: one row per record in the new collection; the old data is left untouched',st)
    ok(st['body'] and st['body']['v']>=1 and st['body']['by'] and st['body']['at'],'hosted: each row carries version, user and time',st['body'] and {k:st['body'][k] for k in ['v','by','at']})
    signin(A,'superadmin','Super@2026','Admin#Shared2026'); packs(A)
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B:'+str(e))); B.goto('file://'+S+'/out/eQMS.html'); B.wait_for_timeout(1500); signin(B,'superadmin','Admin#Shared2026')
    ok(B.locator('#lg-id').count()==0,'hosted: second user sees the changed password')
    # two people change different records at the same moment: both changes survive
    A.evaluate("()=>{const c=window.__comp;c.setState({dvRecs:(c.state.dvRecs||[]).concat([{id:'DEV-TEST-0001',status:'Draft',on:'2026-11-18',title:'Change from A'}])})}")
    B.evaluate("()=>{const c=window.__comp;c.setState({dvRecs:(c.state.dvRecs||[]).concat([{id:'DEV-TEST-0002',status:'Draft',on:'2026-11-18',title:'Change from B'}])})}")
    ids=lambda pg: pg.evaluate("()=>(window.__comp.state.dvRecs||[]).map(x=>x.id)")
    ok(wait_for(lambda: set(['DEV-TEST-0001','DEV-TEST-0002'])<=set(ids(A)) and set(['DEV-TEST-0001','DEV-TEST-0002'])<=set(ids(B))),'hosted: two simultaneous new records from two users both kept',(ids(A),ids(B)))
    A.evaluate("()=>{const c=window.__comp;c.setState({dvRecs:c.state.dvRecs.map(x=>x.id==='DEV-TEST-0001'?Object.assign({},x,{status:'QA review'}):x)})}")
    B.evaluate("()=>{const c=window.__comp;c.setState({dvRecs:c.state.dvRecs.map(x=>x.id==='DEV-TEST-0002'?Object.assign({},x,{status:'Closed'}):x)})}")
    st2=lambda pg: pg.evaluate("()=>Object.fromEntries((window.__comp.state.dvRecs||[]).map(x=>[x.id,x.status]))")
    ok(wait_for(lambda: st2(A).get('DEV-TEST-0001')=='QA review' and st2(A).get('DEV-TEST-0002')=='Closed' and st2(B).get('DEV-TEST-0001')=='QA review'),'hosted: simultaneous edits to different records both kept',(st2(A),st2(B)))
    aud=A.evaluate("()=>Object.keys(JSON.parse(localStorage.getItem('mockdb2')).eqr).filter(x=>x.startsWith('L~_audit~')).length")
    ok(aud>=2,'hosted: each audit trail entry is its own row',aud)
    big='X'*150000
    A.evaluate("b=>{const c=window.__comp;c.setState({dvRecs:c.state.dvRecs.map(x=>x.id==='DEV-TEST-0001'?Object.assign({},x,{notes:b}):x)})}",big)
    A.wait_for_timeout(2500)
    ok(wait_for(lambda: B.evaluate("()=>((window.__comp.state.dvRecs||[]).find(x=>x.id==='DEV-TEST-0001')||{}).notes||''").__len__()==150000),'hosted: a large record is stored in parts and arrives whole')
    C=ctx.new_page(); C.goto('file://'+S+'/out/eQMS.html'); C.wait_for_timeout(2500)
    ok(len(C.evaluate("()=>((window.__comp.state.dvRecs||[]).find(x=>x.id==='DEV-TEST-0001')||{}).notes||''"))==150000 and 'Closed'==st2(C).get('DEV-TEST-0002'),'hosted: a fresh page loads every record from the shared database')
    ok(not errs,'hosted: no page errors',errs); ctx.close()
    # ================= C. production server: REST API over the record store =================
    shutil.copy(S+'/out/eQMS.html',S+'/server/public/eqms.html')
    dbf='/tmp/eqms_b51.sqlite'
    for f in [dbf,dbf+'-wal',dbf+'-shm']:
        if os.path.exists(f): os.remove(f)
    env=dict(os.environ,PORT='8099',EQMS_DB='sqlite',EQMS_SQLITE_FILE=dbf,EQMS_SECRET='test-secret-b51')
    srv=subprocess.Popen(['node','src/server.js'],cwd=S+'/server',env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    try:
        ok(wait_for(lambda: json.load(urllib.request.urlopen('http://localhost:8099/api/health'))['ok']),'server: starts and answers health checks')
        try: urllib.request.urlopen('http://localhost:8099/api/docs?since=0'); code=200
        except urllib.error.HTTPError as e: code=e.code
        ok(code==401,'server: records cannot be read without signing in',code)
        def post(path,body,tok=None,method='POST'):
            rq=urllib.request.Request('http://localhost:8099'+path,data=json.dumps(body).encode() if body is not None else None,method=method,headers=dict({'Content-Type':'application/json'},**({'Authorization':'Bearer '+tok} if tok else {})))
            try: r=urllib.request.urlopen(rq); return r.status,json.load(r)
            except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b'{}')
        c0,_=post('/api/session',{'login':'superadmin','password':'wrong'}); ok(c0==401,'server: wrong starting password refused',c0)
        ctx=b.new_context(viewport={'width':1440,'height':1000}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append('A:'+str(e)))
        A.goto('http://localhost:8099/'); A.wait_for_selector('#lg-id')
        ok(A.evaluate("()=>window.EQMS_API")=='/api','server: the app is served in server mode')
        signin(A,'superadmin','Super@2026','Admin#Server2026'); ok(A.locator('#lg-id').count()==0,'server: first sign-in on an empty database, password changed')
        A.wait_for_timeout(1500); n=json.load(urllib.request.urlopen('http://localhost:8099/api/health'))['rows']; ok(n>100,'server: the starting data saved as rows',n)
        packs(A); tmp=import_users(A,[['qa1','Q. Approver','Quality Assurance','QA approver']]); A.wait_for_timeout(1500)
        ok('qa1' in tmp,'server: user imported',tmp)
        c1,j1=post('/api/session',{'login':'superadmin','password':'Super@2026'}); ok(c1==401,'server: the starting password no longer works once accounts exist',c1)
        ctx2=b.new_context(viewport={'width':1440,'height':1000}); Bp=ctx2.new_page(); Bp.on('pageerror',lambda e:errs.append('B:'+str(e))); Bp.goto('http://localhost:8099/'); Bp.wait_for_selector('#lg-id')
        ok(Bp.evaluate("()=>(window.__comp.state.rmUsers||[]).length")<=1,'server: nothing is loaded before signing in')
        signin(Bp,'qa1',tmp['qa1'],'Qa#Server2026'); ok(Bp.locator('#lg-id').count()==0 and 'superadmin' in logins(Bp),'server: second user signs in on the server and gets the records')
        # simultaneous changes to the same record: one is refused and the person is told
        A.evaluate("()=>{const c=window.__comp;c.setState({dvRecs:(c.state.dvRecs||[]).concat([{id:'DEV-SRV-0001',status:'Draft',on:'2026-11-18',title:'Server record'}])})}")
        ok(wait_for(lambda: 'DEV-SRV-0001' in Bp.evaluate("()=>(window.__comp.state.dvRecs||[]).map(x=>x.id)"),15000),'server: a new record reaches the other user within seconds')
        A.evaluate("()=>{const c=window.__comp;c.setState({dvRecs:c.state.dvRecs.map(x=>x.id==='DEV-SRV-0001'?Object.assign({},x,{status:'QA review'}):x)})}")
        Bp.evaluate("()=>{const c=window.__comp;c.setState({dvRecs:c.state.dvRecs.map(x=>x.id==='DEV-SRV-0001'?Object.assign({},x,{status:'Closed'}):x)})}")
        A.wait_for_timeout(2500); Bp.wait_for_timeout(500)
        warn=lambda pg: 'changed by someone else at the same moment' in txt(pg,'#st-bar') if pg.locator('#st-bar').count() else False
        ok(warn(A) or warn(Bp),'server: same record changed by two users at once: the later save is refused and the user is told',(txt(A,'#st-bar'),txt(Bp,'#st-bar')))
        ok(wait_for(lambda: A.evaluate("()=>(window.__comp.state.dvRecs.find(x=>x.id==='DEV-SRV-0001')||{}).status")==Bp.evaluate("()=>(window.__comp.state.dvRecs.find(x=>x.id==='DEV-SRV-0001')||{}).status"),15000),'server: both users end with the same version of the record')
        # direct API checks
        c2,j2=post('/api/session',{'login':'qa1','password':'Qa#Server2026'}); tok=j2.get('token'); ok(c2==200 and tok,'server: API sign-in with the changed password')
        _,docs=post('/api/docs?since=0',None,tok,'GET'); aud=[d for d in docs['docs'] if d['id'].startswith('L~_audit~')]
        c3,j3=post('/api/docs',{'docs':[dict(id=aud[0]['id'],k='_audit',t='L',r=None,j=json.dumps({'when':'x','change':'tampered'}),n=0,base=aud[0]['v'])]},tok,'PUT')
        ok(c3==409 and j3['conflicts'],'server: an audit trail entry cannot be changed',(c3,j3.get('error')))
        c4,_=post('/api/docs',{'docs':[{'id':'X~bad','k':'x','t':'X','j':'{}'}]},tok,'PUT'); ok(c4==400,'server: documents outside the record format refused',c4)
        for i in range(5): post('/api/session',{'login':'qa1','password':'bad'})
        c5,_=post('/api/session',{'login':'qa1','password':'Qa#Server2026'}); ok(c5==423,'server: five failed sign-ins lock the login for 15 minutes',c5)
        # the database itself
        con=sqlite3.connect(dbf)
        ok(con.execute("select count(*) from record_store_history").fetchone()[0]>0,'server: earlier versions kept in record_store_history')
        ok(con.execute("select count(*) from api_write_log where user_login='qa1'").fetchone()[0]>0,'server: every write logged with the user')
        ok(con.execute("select count(*) from api_session_log where ok=0").fetchone()[0]>=6,'server: failed sign-ins logged')
        ok(con.execute("select count(*) from users").fetchone()[0]==2,'server: relational view of users',con.execute("select login from users").fetchall())
        ok(con.execute("select count(*) from deviations where id='DEV-SRV-0001'").fetchone()[0]==1,'server: relational view of deviations')
        ok(con.execute("select count(*) from audit_trail").fetchone()[0]>0 and con.execute("select count(*) from master_values").fetchone()[0]>0,'server: audit trail and master values as views')
        ok(con.execute("select count(*) from v_open_records").fetchone()[0]>=0,'server: open-records view runs')
        try: con.execute("delete from record_store"); con.commit(); dele=True
        except Exception: dele=False
        ok(not dele,'server: rows in the record store cannot be deleted'); con.close()
        # sign out ends the session
        tokA=A.evaluate("()=>window.__comp.rsTok")
        click(A,'Sign out'); A.wait_for_timeout(1500); A.wait_for_selector('#lg-id',timeout=15000)
        cs,_=post('/api/docs?since=0',None,tokA,'GET'); ok(cs==401,'server: signing out ends the session on the server',cs)
        ok(A.evaluate("()=>(window.__comp.state.rmUsers||[]).length")<=1,'server: after signing out the page no longer holds the records')
        ok(not errs,'server: no page errors',errs)
    finally:
        srv.terminate()
        try: print('SERVER LOG',srv.stdout.read().decode()[-600:])
        except Exception: pass
    print('TOTAL',len(res),'FAIL',res.count(False))
    b.close()
