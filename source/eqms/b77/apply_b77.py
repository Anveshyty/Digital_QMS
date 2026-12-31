# b77: demo sign-in is forgiving (spaces trimmed, no lock-out), password field not autofilled
P='/home/claude/eqms/'
R=[("const id = String(this.lgTxt.id || '').trim().toLowerCase(); const pw = String(this.lgTxt.pw || '');",
    "const id = String(this.lgTxt.id || '').trim().toLowerCase(); const pw = this.demoOn() ? String(this.lgTxt.pw || '').trim() : String(this.lgTxt.pw || '');"),
   ("if ((s.uaLock || {})[u.name]) { say('The account ' + u.login + ' is locked after three",
    "if ((s.uaLock || {})[u.name] && !this.demoOn()) { say('The account ' + u.login + ' is locked after three"),
   ("if (n >= 3) locks[u.name] = { when: this.alStamp() };",
    "if (n >= 3 && !this.demoOn()) locks[u.name] = { when: this.alStamp() };"),
   ("return !!u && !!u.pwH && u.pwH === this.uaHash(u.login, pw); }",
    "if (u && this.demoOn()) pw = String(pw || '').trim(); return !!u && !!u.pwH && u.pwH === this.uaHash(u.login, pw); }"),
   ('id="lg-pw" type="password" class="inp" placeholder="" value="{{lgPwVal}}"',
    'id="lg-pw" type="password" autocomplete="off" class="inp" placeholder="" value="{{lgPwVal}}"'),
]
for a,b in [('Main_b76.html','Main_b77.html'),('eQMS_full_b76.html','eQMS_full_b77.html')]:
    t=open(P+a).read()
    for x,y in R:
        assert t.count(x)==1,(a,x[:60]); t=t.replace(x,y)
    open(P+b,'w').write(t); print(b,len(t))
X="say('The login ID or password is not correct. Attempt ' + n + ' of 3.' + (n >= 3 ?"
Y="say(this.demoOn() ? 'The login ID or password is not correct. In the demo every account uses Sign@2026 (superadmin: Super@2026), or press Sign in next to a name.' : 'The login ID or password is not correct. Attempt ' + n + ' of 3.' + (n >= 3 ?"
for b in ['Main_b77.html','eQMS_full_b77.html']:
    t=open(P+b).read(); assert t.count(X)==1; open(P+b,'w').write(t.replace(X,Y)); print('msg',b)
