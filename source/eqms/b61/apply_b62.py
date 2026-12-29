# b62: electronic signature, with date, time and time zone, at every action that changes a record
P = '/home/claude/eqms/'

def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:100])
        m = m.replace(a, b)
    # remember file and field changes as the start of an action, like button clicks
    rep("document.addEventListener('click', (e) => { const b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b || b.closest('#es-panel')) return; this.esBtn = b; this.esBtnAt = Date.now(); }, true);",
        "document.addEventListener('click', (e) => { const b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b || b.closest('#es-panel')) return; this.esBtn = b; this.esBtnAt = Date.now(); }, true); "
        "document.addEventListener('change', (e) => { const t = e.target; if (!t || !t.closest || t.closest('#es-panel') || t.closest('#pv-panel') || t.closest('#cmp-panel')) return; this.esIn = t; this.esInAt = Date.now(); }, true);")
    rep("esTake() { const p = this.esPay || null; this.esPay = null; return p; }",
        "esTake() { const p = this.esPay || null; this.esPay = null; if (p) this.esJust = Date.now(); return p; }\n"
        "// the element the person used just now: a button (2.5 s), a file box (20 s, the file is read and converted first) or another field (2.5 s)\n"
        "esFresh() { const now = Date.now(); const b = this.esBtn && now - (this.esBtnAt || 0) <= 2500 && this.esBtn.isConnected !== false ? this.esBtn : null; const i = this.esIn && now - (this.esInAt || 0) <= (this.esIn.type === 'file' ? 20000 : 2500) ? this.esIn : null; if (b && i) return (this.esInAt || 0) > (this.esBtnAt || 0) ? i : b; return b || i; }\n"
        "alStampS() { const t = new Date(); const mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const two = (n) => ('0' + n).slice(-2); return two(t.getDate()) + ' ' + mo[t.getMonth()] + ' ' + t.getFullYear() + ' ' + two(t.getHours()) + ':' + two(t.getMinutes()) + ':' + two(t.getSeconds()); }\n"
        "alTz() { const o = -new Date().getTimezoneOffset(); const a = Math.abs(o); return 'UTC' + (o >= 0 ? '+' : '-') + ('0' + Math.floor(a / 60)).slice(-2) + ':' + ('0' + (a % 60)).slice(-2); }\n"
        "// every action a person takes that changes a stored record is signed (21 CFR 11.50, 11.70, 11.200; EU GMP Annex 11 section 14)\n"
        "alSigAll(key, msg, p) {\n"
        "if (['rptMsg', 'alMsg', 'pvMsg', 'uaMsg'].indexOf(key) >= 0) return false;\n"
        "if (!this.esReplay && this.esJust && Date.now() - this.esJust < 2000) return false;\n"
        "if (/signed electronically/i.test(msg)) return false;\n"
        "if (!this.esReplay && !this.esFresh()) return false;\n"
        "const IGN = ['pvLog', 'vlRecent', 'vlFav', 'uiPref', 'uaLog', 'alSigLog', 'alFail', 'alLock', 'uaFail', 'uaLock', 'vlFavs'];\n"
        "const s = this.state;\n"
        "return Object.keys(p).some((k) => !/Msg$|Ok$|^es|^gs/.test(k) && IGN.indexOf(k) < 0 && this.stKeep(k, p[k]) && p[k] !== s[k]);\n"
        "}")
    # a held change is replayed with the signature: it is always signed, however long the person took to sign
    rep("if (this.esHeld) { const h = this.esHeld; this.setState(Object.assign({}, h.p)); this.esPay = null; return; }",
        "if (this.esHeld) { const h = this.esHeld; this.esReplay = true; try { this.setState(Object.assign({}, h.p)); } finally { this.esReplay = false; } this.esPay = null; return; }")
    # the panel opens at the button or the field that started the action
    rep("esPatch(need, comReq) {\nconst b = this.esBtn; if (!b || Date.now() - (this.esBtnAt || 0) > 2500) return null;",
        "esPatch(need, comReq, all) {\nconst b = all ? this.esFresh() : this.esBtn; if (!b || (!all && Date.now() - (this.esBtnAt || 0) > 2500)) return null;")
    rep("const label = String(b.textContent || '').replace(/\\s+/g, ' ').trim();\nreturn { es: { need: needs, comReq: !!comReq, label, top: Math.round(top), left: Math.round(left), view: this.state.view }, esM: needs[0] || '', esErr: '' };",
        "let label = String(b.tagName === 'BUTTON' ? (b.textContent || '') : '').replace(/\\s+/g, ' ').trim();\n"
        "if (!label) { try { const l = b.id ? document.querySelector('label[for=\"' + b.id + '\"]') : null; label = l ? String(l.textContent || '').replace(/\\s+/g, ' ').trim() : ''; } catch (er) { label = ''; } if (b.type === 'file') label = (label || 'File') + ' (upload)'; if (!label) label = 'Change'; }\n"
        "return { es: { need: needs, comReq: !!comReq, label, top: Math.round(top), left: Math.round(left), view: this.state.view, all: !!all }, esM: needs[0] || '', esErr: '' };")
    # the gate: legacy signed steps keep their meanings; every other change is signed too
    rep("if (this.alSigKeys().indexOf(key) >= 0 && (key !== 'uaMsg' || /^Password reset of /.test(msg)) && (key !== 'adMsg' || /^Example users approved for use/.test(msg)) && SIG.test(msg) && !NOSIG.test(msg)) {\n"
        "const need = ",
        "const legacy = this.alSigKeys().indexOf(key) >= 0 && (key !== 'uaMsg' || /^Password reset of /.test(msg)) && (key !== 'adMsg' || /^Example users approved for use/.test(msg)) && SIG.test(msg) && !NOSIG.test(msg);\n"
        "const sigAll = !legacy && this.alSigAll(key, msg, p);\n"
        "if (legacy || sigAll) {\n"
        "const need = sigAll ? null : ")
    rep("const esP = this.esTake();\nif (!esP) { const op = this.esPatch(need || this.esMeans(), false); if (op) { this.esHeld = { p }; return op; } }",
        "const esP = this.esTake(); if (esP) this.esJust = 0;\n"
        "const order = /\\b(created|raised|initiated|submitted|drafted|registered|added|attached|uploaded|saved|imported|loaded)\\b/i.test(msg) ? ['Authored and submitted', 'Performed and recorded'] : (/\\b(checked|verified)\\b/i.test(msg) ? ['Checked, data is accurate and complete', 'Verified, data is accurate and complete'] : ['Performed and recorded']);\n"
        "if (!esP) { const op = this.esPatch(need || order.concat(this.esMeans().filter((x) => order.indexOf(x) < 0)), false, sigAll); if (op) { this.esHeld = { p }; return op; } }")
    rep("extra[key] = msg + ' Signed electronically by ' + actor.name + ': ' + m + '.';",
        "const whenS = this.alStampS() + ' (' + this.alTz() + ')';\n"
        "extra[key] = msg + ' Signed electronically by ' + actor.name + ' on ' + whenS + ': ' + m + '.';")
    rep("extra.alSigLog = (st.alSigLog || []).concat([{ when, who: actor.name, mod, kind: 'Signed', text: m + '. ' + this.pwMask(msg).slice(0, 140) }]);",
        "extra.alSigLog = (st.alSigLog || []).concat([{ when: whenS, who: actor.name, mod, kind: 'Signed', text: m + '. ' + this.pwMask(msg).slice(0, 140) }]);")
    # the panel shows the date, time and time zone that will be recorded, and marks every-change signatures
    rep("esWho: actor ? actor.name + (acc.login ? ' (' + acc.login + ')' : '') : '', esWhen: this.alStamp(),",
        "esWho: actor ? actor.name + (acc.login ? ' (' + acc.login + ')' : '') : '', esWhen: this.alStampS() + ' ' + this.alTz(), esAll: es && es.all ? '1' : '0', esIsAll: !!(es && es.all),")
    rep('<div id="es-panel" role="dialog" aria-label="Electronic signature"', '<div id="es-panel" data-all="{{esAll}}" role="dialog" aria-label="Electronic signature"')
    rep('<div class="muted" style="font-size:11px">Your name, the meaning, the date and time are recorded with the step and in the audit trail.</div>',
        '<sc-if value="{{esIsAll}}" hint-placeholder-val="{{false}}"><div class="muted" style="font-size:12px">Every change to a record is signed. Nothing is saved until you sign.</div></sc-if><div class="muted" style="font-size:11px">Your name, the meaning, the date, the time and the time zone are recorded with the step and in the audit trail.</div>')
    return m

for src, dst in [(P + 'Main_b61.html', P + 'Main_b62.html'), (P + 'eQMS_full_b61.html', P + 'eQMS_full_b62.html')]:
    m = open(src).read(); m = patch(m); open(dst, 'w').write(m); print('patched', dst, len(m))
