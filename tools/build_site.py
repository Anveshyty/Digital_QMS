#!/usr/bin/env python3
"""Build the website's homepage from a single-file eQMS export.

    python3 tools/build_site.py path/to/export.html   # publish a new app version
    python3 tools/build_site.py                       # rebuild after editing modules.json, home.html or home.md

Splits the export into assets/eqms.css, assets/eqms-libs.html, assets/eqms-template.html
and assets/eqms-app.js, then writes index.html, index.md and server/cleaning.json. Their text is not changed,
except for the PATCHES below. The export may be packed (one gzip block that unpacks itself
in the browser), and may be index.html itself, if it was just uploaded over it.
"""
import ast
import base64
import gzip
import hashlib
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'assets'
PARTS = {'CSS': 'eqms.css', 'LIBS': 'eqms-libs.html', 'TEMPLATE': 'eqms-template.html', 'APP': 'eqms-app.js'}
PACKED = re.compile(r'<script id="eqz"[^>]*>([^<]*)</script>')
STYLE = re.compile(r'<head>.*?<style>(?P<CSS>.*?)</style>\s*</head>', re.S)
# LIBS: libraries the app starts when it needs them, and the SQLite engine.
BODY = re.compile(
    r'(?P<LIBS>(?:<script\b[^>]*>.*?</script>\s*)*)<div id="root"></div>\s*'
    r'<template id="tpl">(?P<TEMPLATE>.*)</template>\s*'
    r'<script>(?P<APP>.*)</script>\s*(?:</body>\s*</html>\s*)?$', re.S)
# Changes to the app for this website. Each must match exactly once, or the build stops.
PATCHES = [
    # Sign-out: save the last changes before the session is dropped, not after.
    ('const t = this.rsTok; this.rsTok = null; this.rsFlush().finally(() => {',
     'const t = this.rsTok; this.rsFlush().finally(() => { this.rsTok = null;'),
    # The first password is generated on the server, so the published one must not be shown as valid.
    ('lgShowEx: !!s.auth === false && (fx || first)',
     'lgShowEx: !!s.auth === false && (fx || first) && !window.EQMS_API'),
    # Passwords are checked on the server, and the browser has no hashes to compare with. The app needs the answer at once,
    # so the request is synchronous. No answer counts as not correct.
    ('uaPwOk(name, pw) { ',
     'rsTell(msg) { this.stStatus(msg, false); let d = document.getElementById(\'rs-tell\'); if (!d) { d = document.createElement(\'div\'); d.id = \'rs-tell\'; d.setAttribute(\'role\', \'alert\'); '
     'd.style.cssText = \'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:200;display:flex;gap:16px;align-items:center;max-width:min(640px,calc(100vw - 32px));box-sizing:border-box;padding:14px 18px;border:1px solid #7A3A06;border-radius:10px;background:#FBEBD3;color:#7A3A06;font:14px/1.4 Inter,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.2)\'; '
     'const t = document.createElement(\'span\'); const b = document.createElement(\'button\'); b.type = \'button\'; b.className = \'btn\'; b.textContent = \'Close\'; b.onclick = () => d.remove(); d.append(t, b); document.body.append(d); } d.firstChild.textContent = msg; }\n'
     'rsAsk(path, body) { try { const x = new XMLHttpRequest(); x.open(\'POST\', window.EQMS_API + path, false); '
     'x.setRequestHeader(\'Content-Type\', \'application/json\'); x.setRequestHeader(\'Authorization\', \'Bearer \' + this.rsTok); '
     'x.send(JSON.stringify(body)); return x.status === 200 ? JSON.parse(x.responseText) : {}; } catch (e) { return {}; } }\n'
     'uaPwOk(name, pw) { if (window.EQMS_API) return !!this.rsAsk(\'/sign\', { name, password: String(pw || \'\') }).ok; '),
    ('if (cu.pwH !== this.uaHash(cu.login, op)) {', 'if (!this.uaPwOk(cu.name, op)) {'),
    ('if (u && (u.pwH === this.uaHash(u.login, p) ||',
     'if (u && (u.pwH === this.uaHash(u.login, p) || (window.EQMS_API && u.login === this.rsWho && this.rsAsk(\'/password-used\', { login: u.login, password: p }).used) ||'),
    # Signing in: the server has just checked this password.
    ('this.rsWho = j.login;', 'this.rsWho = j.login; this.rsLgH = this.uaHash(j.login, pw);'),
    ('if (u.pwH !== this.uaHash(u.login, pw)) {', 'if ((window.EQMS_API ? this.rsLgH : u.pwH) !== this.uaHash(u.login, pw)) {'),
    # Say why the server refused a change, and do not send a refused log entry again and again.
    ('put: async (docs) => { const groups = [];', 'put: async (docs) => { docs = docs.slice().sort((a, b) => (b.k === \'alSigLog\' ? 1 : 0) - (a.k === \'alSigLog\' ? 1 : 0)); const groups = [];'),
    ('const out = { docs: [], conflicts: [] }; for', 'const out = { docs: [], conflicts: [], refused: [] }; for'),
    ('out.conflicts = out.conflicts.concat(j.conflicts || []); }', 'out.conflicts = out.conflicts.concat(j.conflicts || []); out.refused = out.refused.concat(j.refused || []); }'),
    ('if (res.conflicts && res.conflicts.length) { this.rsApply(res.conflicts, { force: true });',
     'if (res.conflicts && res.conflicts.length) { this.rsApply(res.conflicts, { force: true }); (res.refused || []).forEach((x) => { if (x.id.indexOf(\'L~\') === 0 && plan.docs[x.id]) this.rsSent[x.id] = plan.docs[x.id].j; });'),
    ("this.stStatus('Saved, except ' + res.conflicts.length",
     "if (res.refused && res.refused.length) this.rsTell('Not saved: ' + res.refused[0].reason + (res.refused.length > 1 ? ' (' + res.refused.length + ' records)' : '') + ' The saved version is shown.'); "
     "else this.stStatus('Saved, except ' + res.conflicts.length"),
    # Lines stopped by a rule: one row per note, which is only added, so that two people stopped at the same time both keep
    # theirs. The time tells equal notes of one person apart.
    ('uaLog: 1, rmLog: 1, icRetLog: 1, nmCfgLog: 1 }', 'uaLog: 1, rmLog: 1, icRetLog: 1, nmCfgLog: 1, lbBlk: 1 }'),
    ('lbBlk: (s.lbBlk || []).concat([{ when: today, book: sel.id, who: actor.name, kind, text: m }])',
     'lbBlk: (this.state.lbBlk || []).concat([{ when: today, book: sel.id, who: actor.name, kind, text: m, at: new Date().toISOString() }])'),
    # Two people in one cleaning record: put together what each of them added since the version that both started from,
    # and save the result. Only where both signed the same step does the saved version stay, and the app says so.
    ('rsApply(list, opts) {\n',
     'rsMix(baseJ, mineJ, theirsJ) {\n'
     'let base; let mine; let their; try { base = JSON.parse(baseJ); mine = JSON.parse(mineJ); their = JSON.parse(theirsJ); } catch (e) { return null; }\n'
     'if (!base || !mine || !their || [base, mine, their].some((r) => r.kind !== \'cln\' || !r.bl || !Array.isArray(r.hist))) return null;\n'
     'const same = (a, b) => JSON.stringify(a) === JSON.stringify(b); const ticks = (b) => ((b || {}).st || []).reduce((n, y) => n + ((y || {}).n || 0), 0);\n'
     'const join = (t, m) => {\n'
     'const ts = t.st || []; const ms = m.st || [];\n'
     'if (t.na || m.na || (ts.length && ms.length && [\'dis\', \'dlot\'].some((k) => (t[k] || \'\') !== (m[k] || \'\'))) || (t.chk && m.chk && !same(t.chk, m.chk)) || ts.some((y, i) => y.end && ms[i] && ms[i].end && (y.end !== ms[i].end || y.by !== ms[i].by))) return null;\n'
     'const st = (ts.length > ms.length ? ts : ms).map((z, i) => { const a = ts[i]; const b = ms[i]; return a && b ? { n: Math.max(a.n, b.n), start: a.start, end: a.end || b.end, by: a.end ? a.by : b.by } : (a || b); });\n'
     'return Object.assign({}, m, t, { st }, t.chk || m.chk ? { chk: t.chk || m.chk } : {});\n'
     '};\n'
     '// my new lines of the history that the saved version does not have yet\n'
     'const have = {}; their.hist.slice(base.hist.length).forEach((h) => { const j = JSON.stringify(h); have[j] = (have[j] || 0) + 1; });\n'
     'let add = mine.hist.slice(base.hist.length).filter((h) => { const j = JSON.stringify(h); if (have[j]) { have[j] -= 1; return false; } return true; });\n'
     'const bl = Object.assign({}, their.bl); const clash = []; const R = this.lfClnRooms();\n'
     'Object.keys(mine.bl).forEach((k) => {\n'
     'const b = base.bl[k]; const m = mine.bl[k]; const t = their.bl[k]; if (same(m, b)) return;\n'
     'if (t === undefined || same(t, b)) { bl[k] = m; return; }\n'
     'const p = k.split(\'.\'); const name = R[+p[0]].room + \', \' + R[+p[0]].blocks[+p[1]].title; const x = same(m, t) ? t : join(t, m); const of = (h) => String(h.text).indexOf(name + \': \') === 0;\n'
     'if (!x) { clash.push(name); add = add.filter((h) => !of(h)); return; }\n'
     'bl[k] = x; let extra = add.filter((h) => of(h) && String(h.text).indexOf(name + \': ticked \') === 0).length - (ticks(x) - ticks(t));\n'
     'add = add.filter((h) => { if (extra > 0 && of(h) && String(h.text).indexOf(name + \': ticked \') === 0) { extra -= 1; return false; } return true; });\n'
     '});\n'
     'const out = Object.assign({}, their, { bl });\n'
     'const all = R.every((r0, i) => r0.blocks.every((b0, j) => [\'Checked\', \'Not applicable\'].indexOf(this.lfBlkState(out, i, j)) >= 0));\n'
     'if (their.status === \'In progress\' && all) { out.status = \'Completed\'; if (!add.some((h) => / Record completed\\.$/.test(h.text))) add.push({ when: this.alStamp(), who: this.uaCur().name, text: \'All blocks are done and checked. Record completed.\' }); }\n'
     'else add = add.map((h) => (/ Record completed\\.$/.test(h.text) ? Object.assign({}, h, { text: h.text.replace(/ Record completed\\.$/, \'\') }) : h));\n'
     'out.hist = their.hist.concat(add); return { j: JSON.stringify(out), clash };\n'
     '}\n'
     'rsApply(list, opts) {\nconst mixed = this.rsMixed = {}; let clash = [];\n'),
    ('list.forEach((d) => { if (!d || !d.id) return; if (d.gone) delete this.rsDocs[d.id];',
     'list.forEach((d) => { if (!d || !d.id) return; '
     'if (d.k === \'lfRecs\' && d.t === \'R\' && dirty[d.id] && !d.gone && !d.del && this.rsSent[d.id] !== undefined && (o.refused || []).indexOf(d.id) < 0) { '
     'const x = this.rsMix(this.rsSent[d.id], dirty[d.id].j, d.j); if (x) { mixed[d.id] = 1; clash = clash.concat(x.clash); this.rsDocs[d.id] = d; this.rsSent[d.id] = d.j; keys[d.k] = 1; '
     'if (x.j === d.j) delete dirty[d.id]; else { dirty[d.id] = Object.assign({}, dirty[d.id], { j: x.j }); if (this.rsBusy) this.rsAgain = true; else this.rsDirty(); } return; } } '
     'if (d.gone) delete this.rsDocs[d.id];'),
    ('else if (audit) this.stOrig({ stTick: (this.state.stTick || 0) + 1 });\nreturn Object.keys(patch).length',
     'else if (audit) this.stOrig({ stTick: (this.state.stTick || 0) + 1 });\n'
     'if (clash.length) this.rsTell(\'Someone else recorded the same step at the same moment: \' + clash.join(\'; \') + \'. Their entry is kept. Look at it, and repeat yours if it is still needed.\');\n'
     'return Object.keys(patch).length'),
    ('this.rsApply(res.conflicts, { force: true });', 'this.rsApply(res.conflicts, { force: true, refused: (res.refused || []).map((x) => x.id) }); res.conflicts = res.conflicts.filter((d) => !this.rsMixed[d.id]);'),
    ("else this.stStatus('Saved, except ' + res.conflicts.length", "else if (res.conflicts.length) this.stStatus('Saved, except ' + res.conflicts.length"),
    # An answer that was on its way while a newer version was saved is out of date.
    ('filter((d) => (this.rsDocs[d.id] || {}).v !== d.v)', 'filter((d) => !((this.rsDocs[d.id] || {}).v >= d.v))'),
]


def write(path, text):
    path.write_bytes(text.encode('utf-8'))


def cleaning_rooms(app):
    """What the server needs to check the order of a cleaning record: the rooms and blocks of the format, and the disinfectants."""
    rooms = re.search(r'^lfClnRooms\(\) \{\s*return (\[.*?\]);?\s*^\}', app, re.S | re.M)
    agents = re.search(r'^lfDis\(\) \{ return (\[.*\]); \}$', app, re.M)
    if not rooms or not agents:
        sys.exit('The rooms of the cleaning record were not found in the app; server/cleaning.json needs to be reviewed.')
    return {'disinfectants': ast.literal_eval(agents[1]), 'rooms': [{'room': r['room'], 'blocks': [{
        't': b['t'], 'title': b['title'], 'items': sum(not i.startswith('# ') for i in b['items']), 'stages': len(b.get('stages') or [0]),
        'confirm': b.get('pre') or ('Fogging completed before the change room cleaning' if r.get('chr') and b['t'] == 'wfi' else ''),
    } for b in r['blocks']]} for r in json.loads(rooms[1])]}


def main():
    if len(sys.argv) > 1:
        source = Path(sys.argv[1]).read_bytes().decode('utf-8')
        style = STYLE.search(source)
        packed = PACKED.search(source)
        body = gzip.decompress(base64.b64decode(packed[1])).decode('utf-8') if packed else source[source.find('<body>') + 6:]
        match = BODY.search(body.lstrip())
        if not style or not match:
            sys.exit(sys.argv[1] + ' is not a single-file eQMS export; nothing was changed.')
        parts = {**style.groupdict(), **match.groupdict()}
        for old, new in PATCHES:
            if parts['APP'].count(old) != 1:
                sys.exit('This app version needs its patches reviewed; nothing was changed. Not found once: ' + old)
            parts['APP'] = parts['APP'].replace(old, new)
        for part, name in PARTS.items():
            write(ASSETS / name, parts[part])

    rooms = cleaning_rooms((ASSETS / PARTS['APP']).read_bytes().decode('utf-8'))
    write(ROOT / 'server/cleaning.json', json.dumps(rooms, ensure_ascii=False, indent=1) + '\n')

    modules = json.loads((ROOT / 'modules.json').read_text('utf-8'))
    page = (ROOT / 'tools/home.html').read_text('utf-8')
    for part, name in {**PARTS, 'LOADER': 'loader.js'}.items():
        digest = hashlib.sha256((ASSETS / name).read_bytes()).hexdigest()[:12]
        page = page.replace('@@' + part + '@@', digest)
    page = page.replace('@@MODULES@@', '\n'.join(
        '<li><strong>%s</strong>: %s</li>' % (html.escape(m['name']), html.escape(m['summary'])) for m in modules))
    write(ROOT / 'index.html', page)

    markdown = (ROOT / 'tools/home.md').read_text('utf-8')
    write(ROOT / 'index.md', markdown.replace('@@MODULES@@', '\n'.join(
        '- **%s**: %s' % (m['name'], m['summary']) for m in modules)))


if __name__ == '__main__':
    main()
