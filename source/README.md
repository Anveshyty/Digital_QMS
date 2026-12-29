# eQMS source (build b75, 29 December 2026)

This folder holds the source code of the eQMS app, its tests, its Node.js server and the SQL Server Express kit. The website at the top of the repository is built from the single-file app that this source produces. `.htaccess` refuses every request under `source/`, so none of it is served.

## Layout

| Folder | What it holds |
| --- | --- |
| `eqms/Main_b75.html` | The design canvas file of the app (one component, markup and logic). Each build is a set of patches applied to it. |
| `eqms/eQMS_full_b75.html` | The full app built from the same patches; packed into the single-file `eQMS.html`. |
| `eqms/b54` … `eqms/b75` | The patch of each build: `apply_bNN.py` with the new methods (`bNN.js`) and markup, and that build's design summary. |
| `eqms/b73/pack73.py`, `eqms/b73/shell.html` | Packs the full app into `eQMS.html` (one self-unpacking gzip block, with the phone CSS of the shell). |
| `eqms/pw_*.py`, `h54.py`, `autosign.js`, `run_reg75.sh` | Playwright tests of each build and the regression run. `autosign.js` signs the every-change panel in tests only; never ship it. |
| `eqms/mk_*.py` | Generators: UAT cases (`mk_uat75.py`), data dictionary (`mk_dd75.py`), SQL Server views and upgrade script (`mk_server_sql.py`), SQL exports (`mk_sqlout.py`), Downloads page (`mk_dl75.py`). |
| `eqms/out/` | The UAT workbook, the data dictionary and the template flowchart that the generators add to. |
| `eqms/server/` | The Node.js 22 server (`src/`), its SQL scripts (`sql/01_schema.sql`, `02_views.sql`, `03_upgrade_b74.sql`, `03_upgrade_b75.sql`) and its tests. `npm ci` restores `node_modules`. |
| `kit/` | eQMS on SQL Server 2025 Express for one Windows PC: `Setup-eQMS.ps1`, backup, copy to Google Drive, restore and check scripts. `server/` inside it is filled from `eqms/server` with `npm ci --omit=dev`. |

## Build and test

The scripts use absolute paths from the build machine, so link the folders there first:

```
ln -s "$PWD/source/eqms" /home/claude/eqms
ln -s "$PWD/source/kit" /home/claude/kit
cd /home/claude/eqms
# Main_b75.html and eQMS_full_b75.html are the current source. A new build is a b76/apply_b76.py that patches them
# the way b75/apply_b75.py patched the b74 files (kept for the record; the b74 files are not in the repository).
python3 b73/pack73.py eQMS_full_b75.html o75/eQMS.html
EQMS_APP=$PWD/o75/eQMS.html python3 pw_b75.py   # 111 checks
bash run_reg75.sh                               # all suites; logs in logs75/
(cd server && npm ci && node test/api_test.js)  # 60 checks
```

`pw_b74m.py` runs against a real SQL Server and reads the `sa` password from `EQMS_SQL_PASSWORD`.

## Publish the website

```
python3 tools/build_site.py source/eqms/o75/eQMS.html   # from the repository root
python3 server/test/api_test.py http://localhost:8099 path/to/eqms-first-password.txt   # PHP record store, empty test database
python3 server/test/b75_test.py http://localhost:8099 path/to/eqms-first-password.txt   # b75 records on the PHP record store, empty test database
```

The design summary of the database is `eqms/b75_design_summary.md`.
