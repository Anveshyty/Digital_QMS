#!/usr/bin/env python3
"""Build the website's homepage from a single-file eQMS export.

    python3 tools/build_site.py path/to/export.html   # publish a new app version
    python3 tools/build_site.py                       # rebuild after editing modules.json, home.html or home.md

Splits the export into assets/eqms.css, assets/eqms-libs.html, assets/eqms-template.html
and assets/eqms-app.js, then writes index.html and index.md. Their text is not changed,
except for the PATCHES below. The export may be packed (one gzip block that unpacks itself
in the browser), and may be index.html itself, if it was just uploaded over it.
"""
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
]


def write(path, text):
    path.write_bytes(text.encode('utf-8'))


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
