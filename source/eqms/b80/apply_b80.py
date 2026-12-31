# b80: server-side security (enterprise phase 1) in the app.
# 1. The changes that the website made to the app for its PHP record store become part of the app (tools/build_site.py PATCHES):
#    passwords and signatures checked on the server (POST /api/sign, /api/password-used), refusals explained, two people's entries put together.
# 2. Every request to the server carries the computer's clock (the server refuses a clock more than 5 minutes off) and whether the
#    person used the keyboard or mouse in the last minute (background polls do not keep an idle session open).
# 3. Sign in with Microsoft (single sign-on) when the server has it set up.
# 4. Audit trail: a Server audit trail tab (the server's own audit trail, its hash chain check, the signature register, CSV export).
import sys
P = '/home/claude/eqms/'
sys.path.insert(0, '/home/claude/digital_qms/tools')
import build_site
JS = open(P + 'b80/sv.js').read().strip()


def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:160])
        m = m.replace(a, b)
    for old, new in build_site.PATCHES:
        rep(old, new)
    # outside the eQMS server: stopped lines stay one list, and open forms stay in the browser's copy as before
    rep("uaLog: 1, rmLog: 1, icRetLog: 1, nmCfgLog: 1, lbBlk: 1 }", "uaLog: 1, rmLog: 1, icRetLog: 1, nmCfgLog: 1, ...(window.EQMS_API ? { lbBlk: 1 } : {}) }")
    rep("rsForm(k) { return k === 'dcSub' || k === 'mfParts' || k === 'ncActions'; }", "rsForm(k) { return !!window.EQMS_API && (k === 'dcSub' || k === 'mfParts' || k === 'ncActions'); }")
    # the clock of the computer and activity, with every request
    rep("const r = await fetch(base + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, this.rsTok ? { Authorization: 'Bearer ' + this.rsTok } : {}),",
        "if (!this.rsActOn) { this.rsActOn = 1; this.rsAct = Date.now(); ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => { try { document.addEventListener(ev, () => { this.rsAct = Date.now(); }, { passive: true, capture: true }); } catch (e) { } }); }\n"
        "const r = await fetch(base + path, { method, headers: Object.assign({ 'Content-Type': 'application/json', 'X-EQMS-Clock': String(Date.now()) }, Date.now() - (this.rsAct || 0) < 60000 ? { 'X-EQMS-Active': '1' } : {}, this.rsTok ? { Authorization: 'Bearer ' + this.rsTok } : {}),")
    rep("x.setRequestHeader('Content-Type', 'application/json'); x.setRequestHeader('Authorization', 'Bearer ' + this.rsTok); x.send(JSON.stringify(body)); return x.status === 200 ? JSON.parse(x.responseText) : {};",
        "x.setRequestHeader('Content-Type', 'application/json'); x.setRequestHeader('Authorization', 'Bearer ' + this.rsTok); x.setRequestHeader('X-EQMS-Clock', String(Date.now())); x.setRequestHeader('X-EQMS-Active', '1'); x.send(JSON.stringify(body)); "
        "if (x.status === 422 || x.status === 403 || x.status === 423) { let m = ''; try { m = JSON.parse(x.responseText).error; } catch (e) { m = ''; } this.rsTell(x.status === 423 ? 'The account is locked on the eQMS server after repeated wrong passwords. Try again in 15 minutes, or ask the super administrator.' : (m || 'The eQMS server refused the request.')); } "
        "return x.status === 200 ? JSON.parse(x.responseText) : {};")
    rep("if (e.code === 401) { this.stStatus('Your session on the eQMS server has ended. Sign out and sign in again.', false); return; }",
        "if (e.code === 401) { const m = (e.message && /without activity|ended/.test(e.message) ? e.message : 'Your session on the eQMS server has ended.') + ' Sign out and sign in again.'; this.stStatus(m, false); this.rsTell(m); return; }")
    rep("else if (c === 401) this.stStatus('Your session on the eQMS server has ended. Sign out and sign in again; your last changes are kept in this tab until then.', false);",
        "else if (c === 401) { const m = (e.message && /without activity/.test(e.message) ? e.message : 'Your session on the eQMS server has ended.') + ' Sign out and sign in again; your last changes are kept in this tab until then.'; this.stStatus(m, false); this.rsTell(m); }\n"
        "else if (c === 422 && e.body && e.body.code === 'clock') { this.stStatus(e.message, false); this.rsTell(e.message); }")
    # the new methods
    rep("\nfsSig(name, u8) {", "\n" + JS + "\nfsSig(name, u8) {")
    # single sign-on on the sign-in page
    rep('<button type="button" class="btnp" onClick="{{lgSignIn}}">Sign in</button>',
        '<button type="button" class="btnp" onClick="{{lgSignIn}}">Sign in</button><sc-if value="{{lgSso}}" hint-placeholder-val="{{false}}"><button type="button" id="lg-sso" class="btn" style="display:flex;align-items:center;justify-content:center;gap:8px" onClick="{{lgSsoGo}}"><span style="display:inline-grid;grid-template-columns:7px 7px;gap:1px"><span style="width:7px;height:7px;background:#F25022"></span><span style="width:7px;height:7px;background:#7FBA00"></span><span style="width:7px;height:7px;background:#00A4EF"></span><span style="width:7px;height:7px;background:#FFB900"></span></span>Sign in with Microsoft</button></sc-if>')
    rep("authIn: !!cu, authOut: !cu, lgIsLogin: !cu && !pend, lgIsChange: !cu && !!pend,", "...this.svSsoVals(), authIn: !!cu, authOut: !cu, lgIsLogin: !cu && !pend, lgIsChange: !cu && !!pend,")
    rep("if (u.mustChange || exp) { this.lgTxt = {}; say(exp ? 'Password expired. Set a new password.' : 'Temporary password accepted. Set your own password.',",
        "if (u.mustChange || exp) { this.lgTxt = {}; say(exp ? 'Password expired. Set a new password.' : (this.rsSso ? 'Signed in with your company account. Set your own eQMS password: you enter it to sign records electronically.' : 'Temporary password accepted. Set your own password.'),")
    rep("rsVals(v) {\nconst out = {}; const s = this.state;", "rsVals(v) {\nconst out = {}; const s = this.state;\nthis.svSsoCheck();")
    # Audit trail: the Server audit trail tab
    rep("['rpt', 'Audit trail report']].map((x) => ({ label: x[1],", "['rpt', 'Audit trail report']].concat(this.rsModeNow === 'api' && this.rsTok ? [['srv', 'Server audit trail']] : []).map((x) => ({ label: x[1],")
    rep("Object.assign(out, { awIsEnt: tab === 'ent',", "Object.assign(out, this.svVals({ tab }));\nObject.assign(out, { awIsEnt: tab === 'ent',")
    rep('<sc-if value="{{awHasMsg}}" hint-placeholder-val="{{false}}"><div id="aw-msg" style="padding:12px 16px;border-radius:8px;font-weight:500;{{awMsgStyle}}">{{awMsgText}}</div></sc-if>',
        '<sc-if value="{{awHasMsg}}" hint-placeholder-val="{{false}}"><div id="aw-msg" style="padding:12px 16px;border-radius:8px;font-weight:500;{{awMsgStyle}}">{{awMsgText}}</div></sc-if>\n'
        '<sc-if value="{{awIsSrv}}" hint-placeholder-val="{{false}}"><div id="sv-panel" style="display:flex;flex-direction:column;gap:16px">'
        '<div class="muted rl">Written by the eQMS server in the same transaction as each change, with the server\'s time and the person signed in, whatever the app sends. Each row carries the SHA-256 hash of the row before it, so a row changed or removed outside eQMS is found by Verify the chain. The signature register shows each password check for an electronic signature and what it was used for.</div>'
        '<div class="card" style="padding:16px 20px;display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">'
        '<div style="flex:1 1 240px;min-width:0;display:flex;flex-direction:column;gap:4px"><label for="sv-rec" class="lbl">Record ID</label><input id="sv-rec" type="text" class="inp" placeholder="Empty: the latest changes" value="{{svRec}}" onChange="{{svSetRec}}"></div>'
        '<button type="button" id="sv-load" class="btnp" onClick="{{svLoad}}">Show</button><button type="button" id="sv-sigs" class="btn" onClick="{{svSigsGo}}">Signature register</button><button type="button" id="sv-verify" class="btn" onClick="{{svVerify}}">Verify the chain</button><button type="button" id="sv-csv" class="btn" onClick="{{svCsv}}">Export as CSV</button></div>'
        '<sc-if value="{{svHasMsg}}" hint-placeholder-val="{{false}}"><div id="sv-msg" style="padding:12px 16px;border-radius:8px;font-weight:500;{{svMsgStyle}}">{{svMsgText}}</div></sc-if>'
        '<sc-if value="{{svIsRows}}" hint-placeholder-val="{{false}}"><div class="card" id="sv-rows" style="overflow-x:auto;padding:8px 12px;font-size:13px"><div style="display:grid;grid-template-columns:150px 150px 160px 60px 90px minmax(260px,1fr) 100px;gap:8px;font-weight:600;border-bottom:1px solid #D5DDDA;padding:6px 0;min-width:1000px"><div>Server time</div><div>Person</div><div>Record</div><div>Version</div><div>Action</div><div>What changed</div><div>Signature</div></div><sc-for list="{{svRows}}" as="r" hint-placeholder-count="4"><div class="sv-row" style="display:grid;grid-template-columns:150px 150px 160px 60px 90px minmax(260px,1fr) 100px;gap:8px;border-bottom:1px solid #EEF1F0;padding:6px 0;min-width:1000px"><div class="mono">{{r.when}}</div><div>{{r.who}}</div><div class="mono" style="word-break:break-all">{{r.rec}}</div><div>{{r.ver}}</div><div>{{r.act}}</div><div>{{r.what}}</div><div>{{r.sig}}</div></div></sc-for></div></sc-if>'
        '<sc-if value="{{svIsSigs}}" hint-placeholder-val="{{false}}"><div class="card" id="sv-sig-rows" style="overflow-x:auto;padding:8px 12px;font-size:13px"><div style="display:grid;grid-template-columns:70px 150px 180px minmax(200px,1fr) 150px minmax(220px,1fr);gap:8px;font-weight:600;border-bottom:1px solid #D5DDDA;padding:6px 0;min-width:1000px"><div>Signature</div><div>Password checked</div><div>Signer</div><div>Meaning</div><div>Used</div><div>Records signed (version, SHA-256)</div></div><sc-for list="{{svSigRows}}" as="r" hint-placeholder-count="3"><div class="sv-sig" style="display:grid;grid-template-columns:70px 150px 180px minmax(200px,1fr) 150px minmax(220px,1fr);gap:8px;border-bottom:1px solid #EEF1F0;padding:6px 0;min-width:1000px"><div>{{r.id}}</div><div class="mono">{{r.when}}</div><div>{{r.who}}</div><div>{{r.meaning}}</div><div class="mono">{{r.used}}</div><div class="mono" style="word-break:break-all">{{r.recs}}</div></div></sc-for></div></sc-if>'
        '</div></sc-if>')
    return m


for a, b in [('Main_b79.html', 'Main_b80.html'), ('eQMS_full_b79.html', 'eQMS_full_b80.html')]:
    m = open(P + a).read(); m = patch(m); open(P + b, 'w').write(m); print(b, len(m))
