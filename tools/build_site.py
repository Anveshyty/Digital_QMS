#!/usr/bin/env python3
"""Build the website's homepage from a single-file eQMS export.

    python3 tools/build_site.py path/to/export.html   # publish a new app version
    python3 tools/build_site.py                       # rebuild after editing modules.json, home.html or home.md

Splits the export into assets/eqms.css, assets/eqms-template.html and
assets/eqms-app.js without changing their text, then writes index.html and
index.md. The export may be index.html itself, if it was just uploaded over it.
"""
import hashlib
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'assets'
PARTS = {'CSS': 'eqms.css', 'TEMPLATE': 'eqms-template.html', 'APP': 'eqms-app.js'}
EXPORT = re.compile(
    r'<head>.*?<style>(?P<CSS>.*?)</style>\s*</head>\s*<body>\s*<div id="root"></div>\s*'
    r'<template id="tpl">(?P<TEMPLATE>.*)</template>\s*'
    r'<script>(?P<APP>.*)</script>\s*</body>\s*</html>\s*$', re.S)


def write(path, text):
    path.write_bytes(text.encode('utf-8'))


def main():
    if len(sys.argv) > 1:
        match = EXPORT.search(Path(sys.argv[1]).read_bytes().decode('utf-8'))
        if not match:
            sys.exit(sys.argv[1] + ' is not a single-file eQMS export; nothing was changed.')
        for part, name in PARTS.items():
            write(ASSETS / name, match[part])

    modules = json.loads((ROOT / 'modules.json').read_text('utf-8'))
    page = (ROOT / 'tools/home.html').read_text('utf-8')
    for part, name in PARTS.items():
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
