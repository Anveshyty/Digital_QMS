# b76: demo version: every account on the sign-in page, demo bar, demo master data
P = '/home/claude/eqms/'
JS = open(P + 'b76/demo.js').read().strip()
PANEL = open(P + 'b76/login_panel.html').read().strip()
BAR = '<sc-if value="{{demoBar}}" hint-placeholder-val="{{false}}"><div id="demo-bar" style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between;padding:10px 16px;border-radius:8px;background:#FFF4D6;color:#6B4A00;font-size:13px;font-weight:500"><span>{{demoBarText}}</span><button type="button" class="btn" style="height:32px;font-size:13px" onClick="{{meSignOut}}">Switch user</button></div></sc-if>'
def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:140])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + JS + "\nfsSig(name, u8) {")
    rep('<div style="width:100%;max-width:420px;display:flex;flex-direction:column;gap:20px"><div style="display:flex;align-items:center;gap:10px"><div style="width:36px;height:36px;',
        '<div style="width:100%;max-width:{{lgMaxW}};display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start;justify-content:center"><div style="flex:1 1 340px;max-width:420px;min-width:0;display:flex;flex-direction:column;gap:20px"><div style="display:flex;align-items:center;gap:10px"><div style="width:36px;height:36px;')
    rep('</sc-if></div></div></sc-if><sc-if value="{{authIn}}"', '</sc-if></div>' + PANEL + '</div></div></sc-if><sc-if value="{{authIn}}"')
    rep('<div class="eq-main" style="flex:999 1 640px;min-width:0;box-sizing:border-box;padding:24px 32px 40px;display:flex;flex-direction:column;gap:24px">', '<div class="eq-main" style="flex:999 1 640px;min-width:0;box-sizing:border-box;padding:24px 32px 40px;display:flex;flex-direction:column;gap:24px">' + BAR)
    rep("lgShowEx: !!s.auth === false && (fx || first),", "lgShowEx: !!s.auth === false && (fx || first) && !this.demoOn(),")
    rep("...this.awVals({ actor: dcActor, can: dcCan, audAll }),", "...this.awVals({ actor: dcActor, can: dcCan, audAll }),\n...this.demoVals({}),")
    rep("mdTypes: this.mdSeedTypes(), mdRecs: this.mdSeedRecs(),", "mdTypes: this.demoMdTypes(this.mdSeedTypes()), mdRecs: this.demoMdRecs(this.mdSeedRecs()),")
    return m
for a, b in [('Main_b75.html', 'Main_b76.html'), ('eQMS_full_b75.html', 'eQMS_full_b76.html')]:
    m = open(P + a).read(); m = patch(m); open(P + b, 'w').write(m); print(b, len(m))
