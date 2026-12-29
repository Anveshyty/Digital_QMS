# b58: password reset fixes. Temporary passwords never reach the audit trail or the signature log; a reset clears the failed sign-ins and the sign-in lock
import sys
P = '/home/claude/eqms/'
def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        n = m.count(a)
        if n != cnt: print('COUNT', n, 'for', a[:150]); sys.exit(1)
        m = m.replace(a, b)
    # mask: "temporary password X ." -> not recorded (messages that show it once still show it on the screen)
    rep("auditFrom(p) {", "pwMask(s) { return String(s == null ? '' : s).replace(/(temporary password:? )(\\S+)( \\.)/gi, '$1[shown once, not recorded]$3'); }\nauditFrom(p) {")
    rep("const msg = p[k];\nconst erHit", "const msg = this.pwMask(p[k]);\nconst erHit")
    rep("text: m + '. ' + msg.slice(0, 140)", "text: m + '. ' + this.pwMask(msg).slice(0, 140)")
    # reset by the super administrator: failed sign-ins and the sign-in lock of that account are cleared, and the history says so
    rep("this.setState({ rmUsers: setU(sel.name, { pwH: this.uaHash(sel.login, t.pw), pwHist: [sel.pwH].concat(sel.pwHist || []).slice(0, 3), pwSet: this.lbFmt(new Date()), mustChange: true, tmpUntil: until, email: em || sel.email || '' }, 'Password reset; temporary password ' + (pwFields('r').mode === 'gen' ? 'generated' : 'entered by the super administrator') + ', valid until ' + until + '. Reason: ' + why), uaReq: reqs,",
        "const hadLock = !!((s.uaLock || {})[sel.name]); const hadFail = !!((s.uaFail || {})[sel.name]); const fl0 = Object.assign({}, s.uaFail || {}); delete fl0[sel.name]; const lk0 = Object.assign({}, s.uaLock || {}); delete lk0[sel.name];\nthis.setState({ uaFail: fl0, uaLock: lk0, rmUsers: setU(sel.name, { pwH: this.uaHash(sel.login, t.pw), pwHist: [sel.pwH].concat(sel.pwHist || []).slice(0, 3), pwSet: this.lbFmt(new Date()), mustChange: true, tmpUntil: until, email: em || sel.email || '' }, 'Password reset; temporary password ' + (pwFields('r').mode === 'gen' ? 'generated' : 'entered by the super administrator') + ', valid until ' + until + '.' + (hadLock ? ' Sign-in lock cleared.' : (hadFail ? ' Failed sign-in count cleared.' : '')) + ' Reason: ' + why), uaReq: reqs,")
    return m
for src, dst in [(P + 'Main_b57.html', P + 'Main_b58.html'), (P + 'eQMS_full_b57.html', P + 'eQMS_full_b58.html')]:
    m = open(src).read(); m = patch(m); open(dst, 'w').write(m); print('patched', dst, len(m))
