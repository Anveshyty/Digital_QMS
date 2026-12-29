# b60: example users and site master data starter pack, on a clean installation
exec(open('/home/claude/eqms/h54.py').read())
import re
def pack(pg):
    pg.locator('button.nav').filter(has_text=re.compile('^Administration$')).first.click(); pg.wait_for_timeout(250)
    pg.locator('#adm-tabs').get_by_role('button',name='Starter packs',exact=True).click(); pg.wait_for_timeout(250)
def load(pg,k):
    pg.locator('#pk-'+k).get_by_role('button',name=re.compile('^Load')).click(); pg.wait_for_timeout(500)
def msg(pg): t=txt(pg); return t
def st(pg,js): return pg.evaluate('()=>{const s=window.__comp.state;'+js+'}')
def body(pg):
    fill(pg,'#lg-id','superadmin'); fill(pg,'#lg-pw','Super@2026'); click(pg,'Sign in'); pg.wait_for_timeout(400)
    fill(pg,'#lg-np','Admin#Clean2026'); fill(pg,'#lg-np2','Admin#Clean2026'); click(pg,'Set the new password'); pg.wait_for_timeout(400)
    CUR[0]='Admin#Clean2026'
    if pg.locator('#ui-classic').count(): pg.locator('#ui-classic').click(); pg.wait_for_timeout(200)
    ok(st(pg,'return s.rmUsers.length')==1,'clean installation has only the super administrator')
    pack(pg)
    t=txt(pg,'#pk-users'); ok('54 example user accounts in 10 departments' in t and 'Not loaded' in t,'pack card describes 54 users in 10 departments',t[:400])
    pg.locator('#pk-users').get_by_role('button',name='Show the contents').click(); pg.wait_for_timeout(200)
    t=txt(pg,'#pk-users'); ok('sgaddam: Srinivas Rao Gaddam, Engineering, Approver' in t,'contents list each user with department and role',t[400:900])
    # interlock: reason
    load(pg,'users'); ok('at least ten characters' in msg(pg),'blocked without a reason')
    fill(pg,'#pk-why','UAT example users per CC-2026-201')
    # interlock: roles first
    load(pg,'users'); ok('Load the standard roles first' in msg(pg),'blocked until the standard roles are loaded',msg(pg)[:300])
    ok(st(pg,'return s.rmUsers.length')==1,'nothing created when blocked')
    load(pg,'roles'); load(pg,'masters')
    # signature: wrong password then cancel-free correct
    load(pg,'users'); ok(pg.locator('#es-panel').count()==1,'e-signature panel opens at the step')
    sign(pg,comment='Example users for UAT',pw='Wrong#Pass1',meaning='Approved for use'); pg.wait_for_timeout(300)
    ok(st(pg,'return s.rmUsers.length')==1,'wrong password: no accounts created')
    ok(pg.locator('#pk-creds').count()==0,'no temporary passwords shown when signature failed')
    if pg.locator('#es-panel').count(): pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    if pg.locator('#es-panel').count():
        b=pg.locator('#es-panel').get_by_role('button',name=re.compile('Cancel'))
        if b.count(): b.first.click(); pg.wait_for_timeout(200)
    load(pg,'users'); okk=sign(pg,comment='Example users for UAT',meaning='Approved for use'); ok(okk,'signed with the correct password')
    t=msg(pg); ok(re.search(r'Example users approved for use and loaded by Super administrator: 54 login IDs created with temporary passwords, \d+ employee records, 9 job descriptions, 11 room and location records and \d+ master values\. Reason: UAT example users per CC-2026-201\. Signed electronically by Super administrator on \d\d \w{3} \d{4} \d\d:\d\d:\d\d \(UTC[+-]\d\d:\d\d\): Approved for use\.',t),'signed message with counts',t[t.find('Example users'):][:500])
    r=st(pg,"""const u=s.rmUsers.filter(x=>x.login!=='superadmin');const D={};u.forEach(x=>{D[x.dept]=(D[x.dept]||0)+1});
      const R=new Set([].concat(...u.map(x=>x.roles)));
      return {n:u.length,D,roles:R.size,must:u.every(x=>x.mustChange),emp:s.mdEmp.length,jds:s.jds.length,recs:s.mdRecs.length,types:s.mdTypes.length,
        linked:u.filter(x=>x.dept!=='External').every(x=>x.emp&&s.mdEmp.some(e=>e.id===x.emp)),
        vp:(s.msMasters.vpOwner||[]).length, an:(s.msMasters.ooAnalyst||[]).map(x=>x.v), dept:(s.msMasters.dept||[]).length,
        noPw:!JSON.stringify(s).match(/"tmp"/), sig:(s.alSigLog||[]).slice(-1)[0], ext:u.filter(x=>x.dept==='External').every(x=>x.kind==='External account'),
        ul:(s.uaLog||[]).filter(x=>/example users starter pack/.test(x.event)).length}""")
    print(r)
    ok(r['n']==54,'54 accounts created')
    ok(len(r['D'])==10 and all(5<=v<=6 for v in r['D'].values()),'5 or 6 users in each of the 10 departments',r['D'])
    ok(r['roles']==9,'every standard role is held',r['roles'])
    ok(r['must'],'every account must change its password at the first sign-in')
    ok(r['emp']==59 and r['linked'],'employee master loaded and linked to the accounts',r)
    ok(r['jds']==9 and r['recs']==11 and r['types']==2,'job descriptions and room master loaded',r)
    ok(r['vp']>=8 and 'Sravani Bandi' in r['an'] and r['dept']==10,'site lists and departments loaded',r)
    ok(r['ext'],'external users are external accounts')
    ok(r['noPw'],'temporary passwords are not kept in the stored data')
    ok(r['sig'] and r['sig']['kind']=='Signed' and 'Example users' in r['sig']['text'],'signature log entry',r['sig'])
    ok(r['ul']==54,'sign-in log records each account creation')
    ok(pg.locator('#pk-creds').count()==1 and len(re.findall(r'\n',txt(pg,'#pk-creds')))>=54,'temporary passwords shown once on the page')
    t=txt(pg,'#pk-users'); ok('Loaded' in t and pg.locator('#pk-users').get_by_role('button',name=re.compile('^Load')).count()==0,'pack shows Loaded, no Load button',t[:200])
    # audit trail
    pg.locator('#adm-tabs').get_by_role('button',name=re.compile('^Audit')).first.click(); pg.wait_for_timeout(400); t=txt(pg); ok('Example users approved for use' in t,'audit trail records the load')
    # the temporary password works and must be changed
    tmp=pg.evaluate("()=>{const c=(window.__comp.adCreds||[]).find(x=>x.login==='sgaddam');return c&&c.tmp}")
    pg.get_by_role('button',name='Sign out',exact=True).first.click(); pg.wait_for_selector('#lg-id')
    fill(pg,'#lg-id','sgaddam'); fill(pg,'#lg-pw',tmp); click(pg,'Sign in'); pg.wait_for_timeout(500)
    ok(pg.locator('#lg-np').count()==1,'temporary password signs in and asks for a new password')
run(body,fixture=False)
