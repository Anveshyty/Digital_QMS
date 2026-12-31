# eQMS source (build b81, 31 December 2026)

This folder holds the source code of the eQMS app, its tests, its Node.js server and the SQL Server Express kit. The website at the top of the repository is built from the single-file app that this source produces. Since 31 December 2026 (b81) sqlcloudly.com no longer runs these PHP files: it runs the Node.js server in `eqms/server` on Hostinger, with the same website pages served by the server (see `eqms/b81`). The PHP files stay as the earlier version and for rollback; pushes no longer deploy them. `.htaccess` refuses every request under `source/`, so none of it is served.

## Layout

| Folder | What it holds |
| --- | --- |
| `eqms/Main_b80.html` | The design canvas file of the app (one component, markup and logic). Each build is a set of patches applied to it. b81 changed only the server, so b80 is the current app. |
| `eqms/eQMS_full_b80.html` | The full app built from the same patches; packed into the single-file `eQMS.html`. |
| `eqms/b54` … `eqms/b81` | The patch of each build: `apply_bNN.py` with the new methods (`bNN.js`) and markup, and that build's design summary. |
| `eqms/b73/pack73.py`, `eqms/b73/shell.html` | Packs the full app into `eQMS.html` (one self-unpacking gzip block, with the phone CSS of the shell). |
| `eqms/pw_*.py`, `h54.py`, `autosign.js`, `run_reg75.sh`, `run_reg80.sh` | Playwright tests of each build and the regression run. `autosign.js` signs the every-change panel in tests only; never ship it. |
| `eqms/mk_*.py` | Generators: UAT cases (`mk_uat75.py` … `mk_uat81.py`), data dictionary (`mk_dd75.py` … `mk_dd80.py`), SQL Server views and upgrade script (`mk_server_sql.py`), SQL exports (`mk_sqlout.py`), Downloads page (`mk_dl75.py` … `mk_dl81.py`). |
| `eqms/out/` | The UAT workbook, the data dictionary and the template flowchart that the generators add to. |
| `eqms/server/` | The Node.js 22 server (`src/`), its SQL scripts (`sql/01_schema.sql`, `02_views.sql`, `03_upgrade_b74.sql` … `03_upgrade_b80.sql`) and its tests. From b80 it decides every GxP step itself (rules, signatures, its own hash-chained audit trail); from b81 it also runs on Hostinger web hosting and serves the website (`src/site.js`, `src/start.js`, `src/import_mysql.js`). `npm ci` restores `node_modules`. |
| `eqms/b81/mk_hostinger81.sh` | Builds the archive that runs sqlcloudly.com on Hostinger (server plus website, without node_modules). |
| `kit/` | eQMS on SQL Server 2025 Express for one Windows PC: `Setup-eQMS.ps1`, backup, copy to Google Drive, restore and check scripts. `server/` inside it is filled from `eqms/server` with `npm ci --omit=dev`. |

## Build and test

The scripts use absolute paths from the build machine, so link the folders there first:

```
ln -s "$PWD/source/eqms" /home/claude/eqms
ln -s "$PWD/source/kit" /home/claude/kit
cd /home/claude/eqms
# Main_b80.html and eQMS_full_b80.html are the current source. A new build is a b82/apply_b82.py that patches them
# the way b80/apply_b80.py patched the b79 files (kept for the record; earlier full files are in the git history).
python3 b80/mkdemo.py                            # packs o80/eQMS.html and o80/eQMS_demo.html
python3 pw_b80.py                                # 26 checks (server mode, stand-in identity provider)
bash run_reg80.sh                                # all suites; logs in logs80/
(cd server && npm ci && npm test)                # 77 + 12 checks (16 with EQMS_TEST_MYSQL_CONFIG)
```

`pw_b74m.py` runs against a real SQL Server and reads the `sa` password from `EQMS_SQL_PASSWORD`.

## Publish the website (Hostinger, from b81)

```
sh source/eqms/b81/mk_hostinger81.sh source/eqms/o80/eQMS.html /tmp/app.zip   # from the repository root
```

Upload the archive to public_html and build it as a Node.js website (Express, Node 22, entry file `src/start.js`); the settings are in `eqms/server/README.md`, "Hostinger web hosting". The records live in `~/eqms-data/eqms.sqlite`, outside the build.

## The PHP website (until b80, kept for rollback)

```
python3 tools/build_site.py source/eqms/o75/eQMS.html   # from the repository root
python3 server/test/api_test.py http://localhost:8099 path/to/eqms-first-password.txt   # PHP record store, empty test database
python3 server/test/b75_test.py http://localhost:8099 path/to/eqms-first-password.txt   # b75 records on the PHP record store, empty test database
```

The design summary of each build is `eqms/bNN/design_summary.md` (b75: `eqms/b75_design_summary.md`).
