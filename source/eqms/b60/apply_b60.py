# b60: starter pack "Example users and site master data" so the 54 example users, their employee records,
# job descriptions, room master and site lists can be loaded into a clean installation (signed by the super administrator)
P = '/home/claude/eqms/'

def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:90])
        m = m.replace(a, b)

    # 1. capture the example users and site data from the fixture before the clean installation empties it
    rep("vtTpls: c('vtTpls') || [] };\n}",
        "vtTpls: c('vtTpls') || [], exUsers: (c('rmUsers') || []).filter((u) => (u.roles || []).indexOf('superadmin') < 0), exRoleNames: (c('rmRoles') || []).reduce((a, r) => { a[r.id] = r.name; return a; }, {}), exEmp: c('mdEmp') || [], exJds: c('jds') || [], exMdTypes: c('mdTypes') || [], exMdRecs: c('mdRecs') || [], exSite: this.pkSiteLists().reduce((a, k) => { a[k] = ((s.msMasters || {})[k] || []).map((v) => ({ v: v.v, parent: v.parent || '' })); return a; }, {}), exDept: ((s.msMasters || {}).dept || []).map((v) => v.v) };\n}")

    # 2. the pack card
    rep("const P = this.fxCfg || { msMasters: {}, rmRoles: [], lcTypes: [], nmScheme: {}, supNum: { mat: {}, ven: {} }, cbLib: [], vtTpls: [] };\nconst site = this.pkSiteLists();",
        "const P = Object.assign({ msMasters: {}, rmRoles: [], lcTypes: [], nmScheme: {}, supNum: { mat: {}, ven: {} }, cbLib: [], vtTpls: [], exUsers: [], exRoleNames: {}, exEmp: [], exJds: [], exMdTypes: [], exMdRecs: [], exSite: {}, exDept: [] }, this.fxCfg || {});\nconst site = this.pkSiteLists();")
    rep("items: P.vtTpls.map((t) => t.id + ' ' + t.title), total: P.vtTpls.length }\n];",
        "items: P.vtTpls.map((t) => t.id + ' ' + t.title), total: P.vtTpls.length },\n"
        "{ id: 'users', title: 'Example users and site master data', perm: 'superadmin', what: P.exUsers.length + ' example user accounts in ' + Array.from(new Set(P.exUsers.map((u) => u.dept))).length + ' departments (5 or 6 in each) holding every standard role, with ' + P.exEmp.length + ' employee master records, ' + P.exJds.length + ' job descriptions, ' + P.exMdRecs.length + ' room and location records and the site lists (owners, analysts, operators, products, lines and locations). For testing and training. Load the standard roles first. Each account gets a temporary password, shown once here, that must be changed at the first sign-in. Signed by the super administrator.', basis: 'Unique user IDs, one person per account and segregation of duties (21 CFR 11.10(d) and (g), 11.100, 11.300; EU GMP Annex 11 sections 2 and 12).', items: P.exUsers.map((u) => u.login + ': ' + u.name + ', ' + u.dept + ', ' + (u.roles || []).map((r) => P.exRoleNames[r] || r).join(', ')), total: P.exUsers.length }\n];")

    # 3. how much of it is loaded
    rep("if (id === 'vtpl') return (P.vtTpls || []).filter((t) => (s.vtTpls || []).some((x) => x.id === t.id)).length;\nreturn 0;\n}\npkLoad(",
        "if (id === 'vtpl') return (P.vtTpls || []).filter((t) => (s.vtTpls || []).some((x) => x.id === t.id)).length;\n"
        "if (id === 'users') return (P.exUsers || []).filter((u) => (s.rmUsers || []).some((x) => low(x.login) === low(u.login)) || (s.uaRetired || []).some((x) => low(x.login) === low(u.login))).length;\n"
        "return 0;\n}\npkLoad(")

    # 4. loading it
    rep("const H = (text) => [{ when: now, who: actor.name, text }];\nif (id === 'roles') {",
        "const H = (text) => [{ when: now, who: actor.name, text }];\n"
        "if (id === 'users') {\n"
        "const roles = s.rmRoles || []; const RN = P.exRoleNames || {};\n"
        "const roleOf = (rid) => roles.find((x) => low(x.name) === low(RN[rid] || rid));\n"
        "const missing = Array.from(new Set([].concat(...(P.exUsers || []).map((u) => u.roles || [])))).filter((rid) => !roleOf(rid)).map((rid) => RN[rid] || rid);\n"
        "if (missing.length) return { err: 'Blocked. Load the standard roles first. These roles do not exist yet: ' + missing.join(', ') + '.' };\n"
        "const APP = ['approveDept', 'extend', 'classify', 'approveQa', 'smReview', 'retest', 'retro', 'effective', 'supplier', 'close', 'gate', 'ipRelease', 'sae'];\n"
        "const cur = (s.rmUsers || []).slice(); const used = cur.map((u) => low(u.login)).concat((s.uaRetired || []).map((x) => low(x.login)));\n"
        "const emps = (s.mdEmp || []).slice(); const today = this.uaToday(); const tu = new Date(today); tu.setDate(tu.getDate() + 3);\n"
        "const creds = []; const skip = []; let log = (s.uaLog || []).slice();\n"
        "(P.exUsers || []).forEach((u) => {\n"
        "if (used.indexOf(low(u.login)) >= 0) return;\n"
        "if (cur.some((x) => low(x.name) === low(u.name))) { skip.push(u.name + ' already has a login ID'); return; }\n"
        "const rids = (u.roles || []).map((r) => roleOf(r).id);\n"
        "const pm = (q) => ((roles.find((x) => x.id === q) || { perms: {} }).perms || {});\n"
        "if (rids.some((q) => pm(q).admin) && rids.some((q) => APP.some((k) => pm(q)[k]))) { skip.push(u.name + ' would hold an administrator role and an approval role'); return; }\n"
        "const e = (P.exEmp || []).find((x) => x.user === u.name || x.name === u.name);\n"
        "const tmp = this.uaTemp(); const pwH = this.uaHash(u.login, tmp);\n"
        "cur.push({ email: u.email || '', join: e && e.doj ? e.doj : this.lbFmt(today), tmpUntil: this.lbFmt(tu), name: u.name, dept: u.dept, roles: rids, active: true, emp: e ? e.id : '', login: u.login, pwH, pwHist: [], pwSet: now, mustChange: true, lastLogin: '', created: now, createdBy: actor.name, kind: u.kind || 'Employee account', hist: [{ when: now, who: actor.name, text: 'Login ID ' + u.login + ' created from the example users starter pack as ' + rids.map((q) => roleOf(q) ? roleOf(q).name : (roles.find((x) => x.id === q) || { name: q }).name).join(', ') + '. ' + why }] });\n"
        "used.push(low(u.login)); creds.push({ login: u.login, name: u.name, tmp, pwH });\n"
        "log.push({ when: this.alStamp(), login: u.login, name: u.name, event: 'Login ID created (example users starter pack)', ok: true });\n"
        "});\n"
        "let ne = 0; (P.exEmp || []).forEach((e) => { if (emps.some((x) => x.id === e.id || low(x.name) === low(e.name))) return; emps.push(Object.assign(JSON.parse(JSON.stringify(e)), { hist: (e.hist || []).concat(H('Loaded from the example users starter pack. ' + why)) })); ne++; });\n"
        "const jds = (s.jds || []).slice(); let nj = 0; (P.exJds || []).forEach((j) => { if (jds.some((x) => x.id === j.id)) return; jds.push(Object.assign(JSON.parse(JSON.stringify(j)), { hist: (j.hist || []).concat(H('Loaded from the example users starter pack. ' + why)) })); nj++; });\n"
        "const mts = (s.mdTypes || []).slice(); (P.exMdTypes || []).forEach((t) => { if (!mts.some((x) => x.id === t.id)) mts.push(JSON.parse(JSON.stringify(t))); });\n"
        "const mrs = (s.mdRecs || []).slice(); let nr = 0; (P.exMdRecs || []).forEach((r) => { if (mrs.some((x) => x.id === r.id)) return; mrs.push(Object.assign(JSON.parse(JSON.stringify(r)), { hist: (r.hist || []).concat(H('Loaded from the example users starter pack. ' + why)) })); nr++; });\n"
        "const ms = Object.assign({}, s.msMasters || {}); let nv = 0;\n"
        "const addV = (k, v, par) => { const l = (ms[k] || []).slice(); if (l.some((x) => low(x.v) === low(v) && (x.parent || '') === (par || ''))) return; l.push({ v, active: true, parent: par || '' }); ms[k] = l; nv++; };\n"
        "(P.exDept || []).forEach((d) => addV('dept', d));\n"
        "Object.keys(P.exSite || {}).forEach((k) => (P.exSite[k] || []).forEach((x) => addV(k, x.v, x.parent)));\n"
        "return { patch: { rmUsers: cur, uaLog: log, mdEmp: emps, jds, mdTypes: mts, mdRecs: mrs, msMasters: ms }, n: creds.length, creds, counts: { ne, nj, nr, nv }, skip };\n"
        "}\n"
        "if (id === 'roles') {")

    # 5. the Load button: super administrator permission text, interlock message, signed message and the one-time passwords
    rep("const r = this.pkLoad(d.id, actor, why());\nthis.setState(Object.assign({}, r.patch, { adMsg: d.title + ' loaded by '",
        "const r = this.pkLoad(d.id, actor, why());\n"
        "if (r.err) { say(r.err, false); return; }\n"
        "if (d.id === 'users') { if (!r.n) { say('Blocked. All example users already have login IDs (or had them before). Nothing to load.', false); return; } this.adCreds = r.creds; const c = r.counts; this.setState(Object.assign({}, r.patch, { adMsg: 'Example users approved for use and loaded by ' + actor.name + ': ' + r.n + ' login IDs created with temporary passwords, ' + c.ne + ' employee records, ' + c.nj + ' job descriptions, ' + c.nr + ' room and location records and ' + c.nv + ' master values' + (r.skip.length ? '. Not loaded: ' + r.skip.slice(0, 6).join('; ') : '') + '. Reason: ' + why() + '.', adOk: true })); return; }\n"
        "this.setState(Object.assign({}, r.patch, { adMsg: d.title + ' loaded by '")
    rep("numbering: 'Configure document numbering' })[d.perm] + '\".', false); return; }\nif (why().length < 10) { say('Blocked. Enter the reason or change control number for loading the starter pack",
        "numbering: 'Configure document numbering', superadmin: 'Super administrator' })[d.perm] + '\".', false); return; }\nif (why().length < 10) { say('Blocked. Enter the reason or change control number for loading the starter pack")

    # 6. the example users pack is signed at the step (Approved for use)
    rep("'rsMsg', 'uaMsg']; }", "'rsMsg', 'uaMsg', 'adMsg']; }")
    rep("(key !== 'uaMsg' || /^Password reset of /.test(msg)) && SIG.test(msg)",
        "(key !== 'uaMsg' || /^Password reset of /.test(msg)) && (key !== 'adMsg' || /^Example users approved for use/.test(msg)) && SIG.test(msg)")

    # 7. temporary passwords are shown only for accounts that really were created with them (not if the signature was cancelled)
    rep("ioHasCreds: !!(this.adCreds && this.adCreds.length), ioCreds: (this.adCreds || []).map(",
        "ioHasCreds: (this.adCreds || []).some((c) => !c.pwH || users.some((u) => u.login === c.login && u.pwH === c.pwH)), ioCreds: (this.adCreds || []).filter((c) => !c.pwH || users.some((u) => u.login === c.login && u.pwH === c.pwH)).map(")

    # 8. show them on the Starter packs page too
    rep("value=\"{{pkWhyVal}}\" onChange=\"{{pkSetWhy}}\"></div><sc-for list=\"{{pkCards}}\"",
        "value=\"{{pkWhyVal}}\" onChange=\"{{pkSetWhy}}\"></div><sc-if value=\"{{ioHasCreds}}\" hint-placeholder-val=\"{{false}}\"><div id=\"pk-creds\" class=\"card pad\" style=\"border:1px solid #E8C77A;background:#FFF8E6;display:flex;flex-direction:column;gap:6px\"><div style=\"font-weight:600;font-size:13px\">Temporary passwords, shown once. Hand each one over in person; it must be changed at the first sign-in and expires in three days.</div><div style=\"max-height:320px;overflow:auto\"><sc-for list=\"{{ioCreds}}\" as=\"c\" hint-placeholder-count=\"2\"><div style=\"display:flex;gap:12px;font-size:13px\"><span class=\"mono\" style=\"flex:0 0 140px\">{{c.login}}</span><span style=\"flex:1 1 160px\">{{c.name}}</span><span class=\"mono\">{{c.tmp}}</span></div></sc-for></div><div style=\"display:flex;gap:8px\"><button type=\"button\" class=\"btn\" onClick=\"{{ioCredsClear}}\">Clear from the screen</button></div></div></sc-if><sc-for list=\"{{pkCards}}\"")
    return m

for src, dst in [(P + 'Main_b59.html', P + 'Main_b60.html'), (P + 'eQMS_full_b59.html', P + 'eQMS_full_b60.html')]:
    m = open(src).read(); m = patch(m); open(dst, 'w').write(m); print('patched', dst, len(m))
