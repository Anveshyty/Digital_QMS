# Password reset: super administrator reset, forgot-password requests, first sign-in, expiry, locks, what is stored
exec(open('/home/claude/eqms/h54.py').read())
import os, re, json, datetime
def M(pg, k='uaMsg'): return pg.evaluate("(k)=>window.__comp.state[k]||''", k)
def U(pg, login): return pg.evaluate("(l)=>JSON.parse(JSON.stringify(window.__comp.state.rmUsers.find(u=>u.login===l)||null))", login)
def blk(pg, part, label, k='uaMsg'): m = M(pg, k); ok('Blocked' in m[:12] and part in m, label, m)
def to_user(pg, login):
    nav(pg, 'User accounts'); n = U(pg, login)['name']; pg.evaluate("(n)=>window.__comp.setState({uaSel:n})", n); pg.wait_for_timeout(300)
def reset(pg, login, why='Forgot the password, ticket IT-5521', sign_pw='Super@2026', mode=None, tp=None, days=None, email=None):
    to_user(pg, login)
    if mode: pg.select_option('#ua-r-tm', label=mode)
    if tp is not None: fill(pg, '#ua-r-tp', tp)
    if days: pg.select_option('#ua-r-td', label=days)
    if email is not None: fill(pg, '#ua-r-email', email)
    fill(pg, '#ua-ew', why); click(pg, 'Reset password')
    if pg.locator('#es-panel').count(): return sign(pg, comment='Identity checked by phone', pw=sign_pw)
    return None
def tmp_of(pg):
    m = re.search(r'Temporary password: (\S+) \.', M(pg)); return m.group(1) if m else None
def login_try(pg, login, pw):
    if pg.locator('#lg-id').count() == 0: click(pg, 'Sign out')
    pg.wait_for_selector('#lg-id'); fill(pg, '#lg-id', login); fill(pg, '#lg-pw', pw); click(pg, 'Sign in'); pg.wait_for_timeout(400)
    return M(pg, 'lgMsg')
def set_new(pg, a, b=None):
    fill(pg, '#lg-np', a); fill(pg, '#lg-np2', b if b is not None else a); click(pg, 'Set the new password'); pg.wait_for_timeout(300); return M(pg, 'lgMsg')
def signed_in(pg): return pg.locator('#lg-id').count() == 0 and pg.locator('#lg-np').count() == 0

def body(pg):
    # ---- who may reset
    signin(pg, 'arao'); nav(pg, 'User accounts'); ok(pg.get_by_role('button', name='Reset password', exact=True).count() == 0, 'an initiator has no reset button')
    signin(pg, 'superadmin', 'Super@2026')
    to_user(pg, 'superadmin'); fill(pg, '#ua-ew', 'Testing own reset here'); click(pg, 'Reset password'); blk(pg, 'Change your own password', 'super administrator cannot reset own password here')
    to_user(pg, 'riyer'); fill(pg, '#ua-ew', 'short'); click(pg, 'Reset password'); blk(pg, 'reason for the password reset', 'reason of at least ten characters needed')
    before = U(pg, 'riyer')['pwH']
    reset(pg, 'riyer', mode='Enter a temporary password', tp='short'); blk(pg, 'Temporary password', 'weak temporary password refused')
    reset(pg, 'riyer', mode='Enter a temporary password', tp='Welcome@2026'); blk(pg, 'well-known default', 'well-known default refused')
    reset(pg, 'riyer', mode='Enter a temporary password', tp='Sign@2026'); blk(pg, 'current password', 'temporary password equal to the current one refused')
    reset(pg, 'riyer', mode='Enter a temporary password', tp='Riyer#2026x'); blk(pg, 'login ID', 'temporary password containing the login ID refused')
    reset(pg, 'riyer', email='not-an-email'); blk(pg, 'not valid', 'invalid email refused')
    r = reset(pg, 'riyer', mode='Generate a temporary password', email='', sign_pw='Wrong#Pass1')
    ok(U(pg, 'riyer')['pwH'] == before, 'wrong signature password: nothing changed', M(pg))
    if pg.locator('#es-panel').count():
        try: pg.get_by_role('button', name='Cancel', exact=True).first.click()
        except Exception: pass
    # ---- forgot password from the sign-in page (before the reset, so it is closed by it)
    click(pg, 'Sign out')
    def forgot(login, note='Locked out after holiday'):
        if not pg.locator('#lg-fg-id').count(): click(pg, 'Forgot your password?')
        fill(pg, '#lg-fg-id', login); fill(pg, '#lg-fg-note', note)
        b0 = pg.locator('#lg-fgf button').first; b0.click(); pg.wait_for_timeout(300); return M(pg, 'lgMsg')
    m1 = forgot('riyer'); m2 = forgot('nobody9')
    ok(m1.startswith('Request PRR-') and m2.startswith('Request PRR-') and m1.split(' sent.')[1].replace('riyer', 'X') == m2.split(' sent.')[1].replace('nobody9', 'X'), 'same answer for a real and an unknown login ID', [m1, m2])
    m3 = forgot('Bad ID!'); ok('Enter your login ID' in m3, 'invalid login ID format refused', m3)
    forgot('riyer'); forgot('riyer'); m4 = forgot('riyer'); ok('Three requests' in m4, 'fourth request of the day refused', m4)
    signin(pg, 'superadmin', 'Super@2026'); nav(pg, 'User accounts')
    has(pg, 'Password reset requests', 'requests listed for the super administrator')
    # ---- the reset
    nfail = 2
    for i in range(nfail): login_try(pg, 'riyer', 'Wrong#' + str(i))
    signin(pg, 'superadmin', 'Super@2026')
    ok(reset(pg, 'riyer', mode='Generate a temporary password', days='3 days', email='r.iyer@example.com'), 'reset signed by the super administrator')
    tp = tmp_of(pg); u = U(pg, 'riyer'); today = datetime.date.today()
    ok(tp and re.match(r'^Tmp[A-Z][a-z]{2}\d{4}#$', tp), 'generated temporary password', tp)
    ok(u['mustChange'] and u['pwH'] != before and before in u['pwHist'], 'password replaced, change required, old one in history', {k: u[k] for k in ('mustChange', 'tmpUntil', 'email')})
    ok(u['tmpUntil'] == (today + datetime.timedelta(days=3)).strftime('%d %b %Y'), 'temporary password valid for 3 days', u['tmpUntil'])
    ok(all(r['status'] != 'Open' for r in pg.evaluate("()=>window.__comp.state.uaReq") if r['login'] == 'riyer'), 'open requests of riyer closed by the reset')
    ok(any('Password reset' in (h.get('text') or '') and 'IT-5521' in (h.get('text') or '') for h in u['hist']), 'account history keeps the reason')
    has(pg, 'New temporary password for', 'sign-in details card shown once')
    snap = pg.evaluate("()=>{const c=window.__comp;return JSON.stringify(c.stSnap())}")
    ok(tp not in snap, 'temporary password not in the saved data (records, logs, audit trail)', [m.start() for m in re.finditer(re.escape(tp), snap)][:3])
    aud = pg.evaluate("(t)=>(window.__comp.auditLive||[]).filter(a=>JSON.stringify(a).indexOf(t)>=0).map(a=>a.change||a.action)", tp)
    ok(not aud, 'temporary password not in the audit trail', aud)
    fails = pg.evaluate("()=>JSON.stringify(window.__comp.state.uaFail||{})"); ok('I. Riyer' not in fails and 'R. Iyer' not in fails, 'earlier failed sign-ins cleared by the reset', fails)
    # ---- first sign-in with the temporary password
    m = login_try(pg, 'riyer', 'Sign@2026'); ok('not correct' in m, 'old password no longer works', m)
    m = login_try(pg, 'riyer', tp); ok(pg.locator('#lg-np').count() == 1, 'temporary password accepted, new password asked', m)
    ok('Weak' in set_new(pg, 'weak') or 'at least 8' in M(pg, 'lgMsg'), 'weak new password refused', M(pg, 'lgMsg'))
    ok('not the same' in set_new(pg, 'Good#Pass2026', 'Good#Pass2027'), 'mismatch refused', M(pg, 'lgMsg'))
    ok('current password' in set_new(pg, tp), 'new password equal to the temporary one refused', M(pg, 'lgMsg'))
    ok('one of the last three' in set_new(pg, 'Sign@2026'), 'earlier password refused', M(pg, 'lgMsg'))
    ok('login ID' in set_new(pg, 'riyer#Pass2026'), 'password with the login ID refused', M(pg, 'lgMsg'))
    set_new(pg, 'Iyer#Fresh2026'); ok(signed_in(pg), 'new password set and signed in')
    u = U(pg, 'riyer'); ok(not u['mustChange'], 'change no longer required')
    m = login_try(pg, 'riyer', tp); ok('not correct' in m, 'temporary password no longer works', m)
    login_try(pg, 'riyer', 'Iyer#Fresh2026'); ok(signed_in(pg), 'new password works')
    # ---- reset of a locked account
    for i in range(3): login_try(pg, 'kreddy', 'Wrong#' + str(i))
    m = M(pg, 'lgMsg'); ok('locked' in m, 'kreddy locked after three failed sign-ins', m)
    signin(pg, 'superadmin', 'Super@2026'); reset(pg, 'kreddy', mode='Generate a temporary password'); tk = tmp_of(pg)
    m = login_try(pg, 'kreddy', tk); ok(pg.locator('#lg-np').count() == 1, 'after a reset the locked user can sign in with the temporary password', m)
    # ---- deactivated account
    if pg.locator('#lg-np').count(): click(pg, 'Cancel')
    signin(pg, 'superadmin', 'Super@2026'); to_user(pg, 'vkumar'); fill(pg, '#ua-ew', 'Left the company on 30 Nov'); click(pg, 'Deactivate')
    if pg.locator('#es-panel').count(): sign(pg, pw='Super@2026')
    reset(pg, 'vkumar'); blk(pg, 'deactivated', 'deactivated account cannot be reset')
    to_user(pg, 'vkumar'); fill(pg, '#ua-ew', 'Rejoined on 12 Dec 2026'); click(pg, 'Reactivate')
    if pg.locator('#es-panel').count(): sign(pg, pw='Super@2026')
    mm = re.search(r'Temporary password: (\S+) \.', M(pg)); t2 = mm.group(1) if mm else None
    ok(t2 and t2 not in pg.evaluate("()=>JSON.stringify(window.__comp.stSnap())"), 'reactivation: temporary password shown once, not saved', M(pg))
    s = pg.evaluate("()=>{const c=window.__comp;return [c.pwMask('Login ID ab created. Temporary password: Abc#12345x . Valid until'), c.pwMask('Login ID ab, temporary password Abc#12345x . The first'), c.pwMask('Blocked. Temporary password: it cannot be the current password or one of the last three.')]}")
    ok('Abc#12345x' not in s[0] and 'Abc#12345x' not in s[1] and s[2].endswith('last three.'), 'creation messages masked in the records; refusals unchanged', s)

def expiry(pg):
    signin(pg, 'superadmin', 'Super@2026'); reset(pg, 'pnair', mode='Generate a temporary password', days='1 day'); tp = tmp_of(pg)
    pg.clock.fast_forward(49*3600*1000); pg.wait_for_timeout(300)
    m = login_try(pg, 'pnair', tp); ok('expired' in m and pg.locator('#lg-np').count() == 0, 'temporary password refused after its validity', m)
    signin(pg, 'superadmin', 'Super@2026'); reset(pg, 'pnair', mode='Generate a temporary password', days='1 day'); tp = tmp_of(pg)
    m = login_try(pg, 'pnair', tp); ok(pg.locator('#lg-np').count() == 1, 'a new reset gives a working temporary password', m)
    set_new(pg, 'Nair#Fresh2026'); ok(signed_in(pg), 'password changed')
    pg.clock.fast_forward(72*3600*1000); pg.wait_for_timeout(300)
    m = login_try(pg, 'pnair', 'Nair#Fresh2026'); ok(signed_in(pg), 'own password keeps working after the temporary validity date', m)

def run_pr(fn, clock=False):
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1440, 'height': 1000}); ctx.add_init_script(open('/home/claude/eqms/autosign.js').read()); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); ctx.add_init_script('window.EQMS_FIXTURE=true;')
        if clock: pg.clock.install()
        pg.goto('file://' + os.environ.get('EQMS_APP', S + '/o57/eQMS.html')); pg.wait_for_selector('#lg-id', timeout=30000)
        try: fn(pg)
        except Exception:
            import traceback; traceback.print_exc(); res.append(False)
        ok(not errs, 'no page errors (' + fn.__name__ + ')', errs[:3]); b.close()
run_pr(body); run_pr(expiry, True)
print('TOTAL', len(res), 'FAIL', res.count(False))
