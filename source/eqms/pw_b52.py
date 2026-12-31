import re,csv,json,os,sqlite3,subprocess,time,urllib.request,urllib.error,shutil,datetime
from playwright.sync_api import sync_playwright
S='/home/claude/eqms'
res=[]
def ok(c,label,extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+label+('' if c else '  << '+str(extra)[:700]))
def txt(pg,i='body'): return pg.inner_text(i) if pg.locator(i).count() else ''
def has(pg,t,label,i='body'): b=txt(pg,i); ok(t in b,label,b[:700])
def fill(pg,i,v): pg.fill(i,v); pg.dispatch_event(i,'change')
def click(pg,name): pg.get_by_role('button',name=name,exact=True).first.click(); pg.wait_for_timeout(300)
def sv(pg,i,label): pg.select_option(i,label=label); pg.wait_for_timeout(150)
def nav(pg,n): pg.locator('nav button').filter(has_text=re.compile('^'+re.escape(n)+'$')).first.click(); pg.wait_for_timeout(300)
PW={}; CUR=['']
def es(pg):
    if pg.locator('#es-panel').count():
        if pg.locator('#es-c').count() and not pg.input_value('#es-c'): fill(pg,'#es-c','Checked and signed')
        fill(pg,'#es-p',PW[CUR[0]]); pg.locator('#es-sign').click(); pg.wait_for_timeout(400)
def signin(pg,i,p,new=None):
    if pg.locator('#lg-id').count()==0: click(pg,'Sign out')
    pg.wait_for_selector('#lg-id',timeout=20000)
    for _ in range(30):
        fill(pg,'#lg-id',i); fill(pg,'#lg-pw',p); click(pg,'Sign in'); pg.wait_for_timeout(300)
        b=txt(pg)
        if 'Opening the database' in b or 'Signing in to the eQMS server' in b: pg.wait_for_timeout(500)
        if pg.locator('#lg-id').count()==0 or pg.locator('#lg-np').count(): break
        if 'not correct' in b or 'starts on' in b or 'expired on' in b or 'locked' in b: break
    if pg.locator('#lg-np').count() and new: fill(pg,'#lg-np',new); fill(pg,'#lg-np2',new); click(pg,'Set the new password'); p=new
    if pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    CUR[0]=i; PW[i]=p
def wcsv(name,rows):
    p='/tmp/'+name
    with open(p,'w',newline='',encoding='utf-8') as f: csv.writer(f).writerows(rows)
    return p
def adm(pg,tab): nav(pg,'Administration'); pg.locator('#adm-tabs').get_by_role('button',name=tab,exact=True).click(); pg.wait_for_timeout(300)
def packs(pg):
    adm(pg,'Starter packs'); fill(pg,'#pk-why','Go-live configuration per CC-2026-001')
    for k in ['roles','masters']: pg.locator('#pk-'+k).get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(400)
def fmt(d): return d.strftime('%d %b %Y')
def iso(d): return d.strftime('%Y-%m-%d')
T=datetime.date.today()
def user(pg,login): return pg.evaluate("l=>(window.__comp.state.rmUsers||[]).find(u=>u.login===l)||null",login)
def pick(pg,login): pg.locator('button').filter(has_text=re.compile('^'+login+r'\b')).first.click(); pg.wait_for_timeout(250)
def tmp_of(pg): m=re.search(r'Temporary password: (\S+) \.',txt(pg,'#ua-msg')); return m.group(1) if m else None
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1440,'height':1100}); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+S+'/out/eQMS.html'); signin(pg,'superadmin','Super@2026','Admin#Users2026'); packs(pg)
    # ---------- create with joining date, email and an entered temporary password
    adm(pg,'Users')
    ok(pg.locator('#ua-join').get_attribute('type')=='date' and pg.input_value('#ua-join')==iso(T),'joining date picker, today by default',pg.input_value('#ua-join'))
    def form(name,login,join,email,mode='Generate a temporary password',tp=None,days='3 days'):
        fill(pg,'#ua-nm',name); sv(pg,'#ua-dp','Quality Assurance'); sv(pg,'#ua-role','QA approver'); fill(pg,'#ua-id',login); fill(pg,'#ua-why','New joinee, access request ARQ-2026-101')
        fill(pg,'#ua-join',join); fill(pg,'#ua-email',email); sv(pg,'#ua-tm',mode)
        if tp is not None: fill(pg,'#ua-tp',tp)
        sv(pg,'#ua-td',days)
    jd=T+datetime.timedelta(days=5)
    form('R. Sharma','rsharma',iso(jd),'r.sharma@','Enter a temporary password','Start#Joiner26','7 days'); click(pg,'Create the login ID'); has(pg,'Blocked. The email address r.sharma@ is not valid','invalid email refused',i='#ua-msg')
    form('R. Sharma','rsharma',iso(T+datetime.timedelta(days=200)),'r.sharma@example.com','Enter a temporary password','Start#Joiner26','7 days'); click(pg,'Create the login ID'); has(pg,'more than 180 days ahead','joining date too far ahead refused',i='#ua-msg')
    form('R. Sharma','rsharma',iso(jd),'r.sharma@example.com','Enter a temporary password','abc','7 days'); click(pg,'Create the login ID'); has(pg,'Blocked. Temporary password: it needs at least 8 characters','weak entered temporary password refused',i='#ua-msg')
    form('R. Sharma','rsharma',iso(jd),'r.sharma@example.com','Enter a temporary password','Start#Joiner26','7 days'); click(pg,'Create the login ID')
    t=txt(pg,'#ua-msg'); until=fmt(jd+datetime.timedelta(days=7))
    ok('Login ID rsharma created for R. Sharma' in t and 'Account starts on '+fmt(jd) in t and 'Temporary password: Start#Joiner26 .' in t and 'Valid until '+until in t,'account created with joining date, entered password and validity',t)
    u=user(pg,'rsharma'); ok(u and u['join']==fmt(jd) and u['email']=='r.sharma@example.com' and u['tmpUntil']==until and u['mustChange'],'stored: joining date, email, valid-until',u and {k:u.get(k) for k in ['join','email','tmpUntil']})
    ok('Start#Joiner26' not in json.dumps(u),'the temporary password itself is not stored, only its hash')
    # ---------- the sign-in details card
    ok(pg.locator('#ua-cred').count()==1,'sign-in details card shown')
    c=txt(pg,'#ua-cred'); ok('rsharma' in c and 'Start#Joiner26' in c and fmt(jd) in c and until in c and 'r.sharma@example.com' in c,'card: login ID, password, start, valid until, email',c[:400])
    href=pg.locator('#ua-cred-mail').get_attribute('href'); ok(href.startswith('mailto:r.sharma%40example.com?subject=') and 'Start%23Joiner26' in href and 'Login%20ID%3A%20rsharma' in href,'email draft addressed to the person with the details',href[:200])
    sv(pg,'#ua-cred-incl','Leave the password out (give it separately)'); href=pg.locator('#ua-cred-mail').get_attribute('href'); ok('Start%23Joiner26' not in href and 'given%20to%20you%20separately' in href,'email without the password when chosen')
    pg.evaluate("document.getElementById('ua-cred-mail').addEventListener('click',e=>e.preventDefault(),true)"); pg.locator('#ua-cred-mail').click(); pg.wait_for_timeout(300)
    has(pg,'Email with the sign-in details of rsharma opened for r.sharma@example.com','opening the email is recorded',i='#ua-msg')
    click(pg,'Copy the sign-in details'); t=txt(pg,'#ua-msg'); ok('copied by' in t or 'Copying was not allowed' in t,'copy works or says how to copy',t)
    ok(pg.locator('#ua-cred-send').count()==0,'no server email button in the downloaded file')
    click(pg,'Done'); ok(pg.locator('#ua-cred').count()==0 and 'not kept anywhere' in txt(pg,'#ua-msg'),'card closed; password not kept')
    pick(pg,'rsharma'); t=txt(pg); ok('Starts '+fmt(jd) in t and 'r.sharma@example.com' in t and '(cannot sign in before this day)' in t,'new joiner shown with start date and email',t[:300])
    ok('Joining soon' in txt(pg),'tile for new joiners')
    # ---------- second account, generated password valid 1 day
    form('P. Kumar','pkumar',iso(T),'p.kumar@example.com','Generate a temporary password',None,'1 day'); click(pg,'Create the login ID')
    t1=tmp_of(pg); ok(t1 and re.match(r'Tmp[A-Z][a-z]{2}\d{4}#$',t1) and 'Valid until '+fmt(T+datetime.timedelta(days=1)) in txt(pg,'#ua-msg'),'generated temporary password valid 1 day',txt(pg,'#ua-msg'))
    click(pg,'Done')
    # ---------- sign-in rules
    signin(pg,'rsharma','Start#Joiner26'); has(pg,'The account rsharma starts on '+fmt(jd)+', the joining date','no sign-in before the joining date')
    signin(pg,'superadmin','Admin#Users2026'); pg.evaluate("()=>{const c=window.__comp;const y=new Date(Date.now()-86400000);c.setState({rmUsers:c.state.rmUsers.map(u=>u.login==='pkumar'?Object.assign({},u,{tmpUntil:c.lbFmt(y)}):u)})}"); pg.wait_for_timeout(300)
    adm(pg,'Users'); ok('Temporary password expired' in txt(pg),'expired temporary password shown in the list')
    signin(pg,'pkumar',t1); has(pg,'The temporary password of pkumar expired on','expired temporary password refused at sign-in')
    # ---------- reset request from the sign-in page
    pg.locator('#lg-fg').click(); pg.wait_for_timeout(200); ok(pg.locator('#lg-fgf').count()==1,'forgot-password form')
    fill(pg,'#lg-fg-id','pkumar'); fill(pg,'#lg-fg-note','Extension 2214, QA'); click(pg,'Send the reset request')
    yy=str(T.year)[2:]; has(pg,'Request PRR-'+yy+'-001 sent. If pkumar is a login ID in eQMS','request sent with a neutral answer')
    pg.locator('#lg-fg').click(); fill(pg,'#lg-fg-id','nosuch'); click(pg,'Send the reset request'); has(pg,'Request PRR-'+yy+'-002 sent. If nosuch is a login ID','unknown login IDs get the same answer')
    for i in range(3): pg.locator('#lg-fg').click(); fill(pg,'#lg-fg-id','zzuser'); click(pg,'Send the reset request')
    pg.locator('#lg-fg').click(); fill(pg,'#lg-fg-id','zzuser'); click(pg,'Send the reset request'); has(pg,'Three requests were already sent today','requests limited to three a day per login ID')
    click(pg,'Cancel')
    signin(pg,'superadmin','Admin#Users2026'); adm(pg,'Users')
    t=txt(pg,'#ua-req'); ok('PRR-'+yy+'-001' in t and 'pkumar (P. Kumar)' in t and 'Extension 2214' in t and 'nosuch (no such login ID)' in t,'requests listed for the super administrator',t[:500])
    pg.locator('#ua-req .row').filter(has_text='PRR-'+yy+'-002').get_by_role('button',name='Close without a reset').click(); pg.wait_for_timeout(300)
    ok('PRR-'+yy+'-002' not in txt(pg,'#ua-req'),'request closed without a reset')
    pg.locator('#ua-req .row').filter(has_text='PRR-'+yy+'-001').get_by_role('button',name='Open the account').click(); pg.wait_for_timeout(300)
    ok(pg.input_value('#ua-ew').startswith('Password reset request PRR-'+yy+'-001'),'reason filled from the request',pg.input_value('#ua-ew'))
    # ---------- reset by the super administrator, signed
    sv(pg,'#ua-r-tm','Enter a temporary password'); fill(pg,'#ua-r-tp','short'); click(pg,'Reset password'); has(pg,'Blocked. Temporary password','weak reset password refused',i='#ua-msg')
    fill(pg,'#ua-ew','Password reset request PRR-'+yy+'-001'); sv(pg,'#ua-r-tm','Generate a temporary password'); sv(pg,'#ua-r-td','3 days'); fill(pg,'#ua-r-email','p.kumar@example.org')
    click(pg,'Reset password'); ok(pg.locator('#es-panel').count()==1,'password reset asks for the signature at the step'); es(pg)
    t=txt(pg,'#ua-msg'); t2=tmp_of(pg)
    ok('Password reset of pkumar (P. Kumar) reviewed and signed by Super administrator' in t and 'Signed electronically by Super administrator' in t and 'Valid until '+fmt(T+datetime.timedelta(days=3)) in t,'reset signed, new temporary password and validity',t)
    ok('New temporary password for P. Kumar' in txt(pg,'#ua-cred') and 'p.kumar@example.org' in txt(pg,'#ua-cred'),'card for the reset with the new email')
    ok(not pg.locator('#ua-req').count() or 'PRR-'+yy+'-001' not in txt(pg,'#ua-req'),'the request is closed by the reset')
    click(pg,'Done')
    signin(pg,'pkumar',t2,'Kumar#Own2026'); ok(pg.locator('#lg-id').count()==0,'user signs in with the new temporary password and sets an own one')
    # ---------- joining date reached
    signin(pg,'superadmin','Admin#Users2026'); pg.evaluate("()=>{const c=window.__comp;c.setState({rmUsers:c.state.rmUsers.map(u=>u.login==='rsharma'?Object.assign({},u,{join:c.lbFmt(new Date())}):u)})}"); pg.wait_for_timeout(300)
    signin(pg,'rsharma','Start#Joiner26'); ok(pg.locator('#lg-np').count()==1,'on the joining date the temporary password works and must be changed')
    fill(pg,'#lg-np','Sharma#Own2026'); fill(pg,'#lg-np2','Sharma#Own2026'); click(pg,'Set the new password')
    # ---------- CSV import with email and joining date
    signin(pg,'superadmin','Admin#Users2026'); adm(pg,'Import and export'); fill(pg,'#io-why','New joinees per ARQ-2026-120')
    pg.set_input_files('#io-f-ua',wcsv('u52.csv',[['Login ID','Name','Department','Roles','Email','Joining date'],['akhan','A. Khan','Quality Assurance','Reviewer','a.khan@example.com',iso(T+datetime.timedelta(days=10))],['bdas','B. Das','Quality Assurance','Reviewer','b.das@','']])); pg.wait_for_timeout(600)
    t=txt(pg); u=user(pg,'akhan'); ok(u and u['join']==fmt(T+datetime.timedelta(days=10)) and u['email']=='a.khan@example.com','CSV import takes the email and joining date',u and {k:u.get(k) for k in ['join','email','tmpUntil']})
    ok('email b.das@ is not valid' in t,'CSV row with a bad email refused',t[:400])
    # ---------- audit trail
    adm(pg,'Audit trail'); t=txt(pg); ok('Password reset of pkumar' in t and 'User accounts' in t,'reset in the audit trail',t[:300])
    ok(pg.evaluate("()=>(window.__comp.state.alSigLog||[]).some(x=>/User accounts/.test(x.mod))"),'reset signature in the signature log')
    print('PAGE ERRORS',errs); ok(not errs,'no page errors',errs); ctx.close()
    # ================= server: email from the eQMS server, sign-in rules on the server =================
    from aiosmtpd.controller import Controller
    got=[]
    class H:
        async def handle_DATA(self, server, session, envelope): got.append((envelope.rcpt_tos, envelope.content.decode('utf8','replace'))); return '250 OK'
    smtp=Controller(H(),hostname='127.0.0.1',port=8026); smtp.start()
    shutil.copy(S+'/out/eQMS.html',S+'/server/public/eqms.html')
    dbf='/tmp/eqms_b52.sqlite'
    for f in [dbf,dbf+'-wal',dbf+'-shm']:
        if os.path.exists(f): os.remove(f)
    env=dict(os.environ,PORT='8098',EQMS_DB='sqlite',EQMS_SQLITE_FILE=dbf,EQMS_SECRET='t52',EQMS_SMTP_HOST='127.0.0.1',EQMS_SMTP_PORT='8026',EQMS_SMTP_FROM='eqms@example.com',EQMS_SMTP_TLS_REJECT='false')
    srv=subprocess.Popen(['node','src/server.js'],cwd=S+'/server',env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    try:
        for _ in range(40):
            try:
                if json.load(urllib.request.urlopen('http://localhost:8098/api/health'))['mail']: break
            except Exception: pass
            time.sleep(0.25)
        ok(json.load(urllib.request.urlopen('http://localhost:8098/api/health'))['mail'],'server: email set up')
        ctx=b.new_context(viewport={'width':1440,'height':1100}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
        A.goto('http://localhost:8098/'); A.wait_for_selector('#lg-id'); signin(A,'superadmin','Super@2026','Admin#Srv2026'); A.wait_for_timeout(800)
        pg=A; packs(A); adm(A,'Users')
        form('S. Iyer','siyer',iso(T+datetime.timedelta(days=3)),'s.iyer@example.com','Generate a temporary password',None,'3 days'); click(A,'Create the login ID'); t3=tmp_of(A)
        ok(A.locator('#ua-cred-send').count()==1,'server: send-by-email button offered')
        click(A,'Send by email from the eQMS server'); A.wait_for_timeout(1200)
        has(A,'Sign-in details of siyer sent to s.iyer@example.com by the eQMS server','server: email sent',i='#ua-msg')
        ok(got and got[-1][0]==['s.iyer@example.com'] and 'Login ID: siyer' in got[-1][1] and t3 in got[-1][1],'server: the message reached the mail server with the details',got[-1:] and got[-1][1][:300])
        A.wait_for_timeout(1500)
        con=sqlite3.connect(dbf); r=con.execute("select user_login,to_addr,ok from api_mail_log").fetchall(); con.close()
        ok(r==[('superadmin','s.iyer@example.com',1)],'server: email logged without its text',r)
        c0=urllib.request.Request('http://localhost:8098/api/session',data=json.dumps({'login':'siyer','password':t3}).encode(),headers={'Content-Type':'application/json'},method='POST')
        try: urllib.request.urlopen(c0); code=200; body={}
        except urllib.error.HTTPError as e: code=e.code; body=json.loads(e.read())
        ok(code==403 and 'starts on' in body.get('error',''),'server: no sign-in before the joining date',(code,body))
        signin(A,'siyer',t3); has(A,'starts on','server: the app shows the server\'s reason')
        ok(not errs,'server: no page errors',errs)
    finally:
        srv.terminate(); smtp.stop()
    print('TOTAL',len(res),'FAIL',res.count(False))
    b.close()
