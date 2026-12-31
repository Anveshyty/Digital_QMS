#!/bin/sh
# b81: build the archive that runs sqlcloudly.com on Hostinger (Node.js website, Express, Node 22, entry file src/start.js).
#   sh source/eqms/b81/mk_hostinger81.sh path/to/eQMS.html out.zip    (from the repository root)
# It builds the website around the app from the single-file export (tools/build_site.py on a copy of the repository root),
# then packs the server (source/eqms/server) with the website as site/. node_modules is left out: Hostinger runs npm install.
# Upload the archive to public_html (any unguessable name), then build it with hPanel or the Hostinger API
# (hosting_nodejs_start-build, source_type archive). Environment variables: see source/eqms/server/README.md, "Hostinger web hosting".
set -eu
APP=$(readlink -f "$1"); OUT=$(readlink -f "$2"); ROOT=$(pwd)
[ -f "$ROOT/tools/build_site.py" ] || { echo "Run this from the repository root." >&2; exit 1; }
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/web" "$TMP/pkg/site"
tar -C "$ROOT" --exclude=./source --exclude=./.git -cf - . | tar -C "$TMP/web" -xf -
(cd "$TMP/web" && python3 tools/build_site.py "$APP")
(cd "$TMP/web" && cp -r index.html index.md about.html contact.html terms.html llms.txt robots.txt sitemap.xml modules.json .well-known assets "$TMP/pkg/site/")
(cd "$ROOT/source/eqms/server" && cp -r src public sql package.json package-lock.json README.md "$TMP/pkg/")
rm -f "$OUT"; (cd "$TMP/pkg" && zip -qr "$OUT" src public site sql package.json package-lock.json README.md)
echo "$OUT: $(wc -c < "$OUT") bytes"
