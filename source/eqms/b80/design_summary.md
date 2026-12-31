# eQMS database: design summary (November 2026, updated 31 December 2026)

Full specification: [eQMS Database Design Specification](https://claude.ai/artifact/D6byWyHb53XrCLm3z2ZWrF). The data dictionary (eQMS_data_dictionary.xlsx) and the server package (eqms-server.zip) are on the eQMS Downloads page.

## Decision
eQMS stores every record as its own row with a version, the user and time of the last change, and its history. The same record store design runs in three places:

| Mode | For | Storage | History |
|---|---|---|---|
| Hosted link | UAT and pilot team | Shared storage of the hosted page, one doc per record | Version and last change |
| Downloaded file | One person, demos | Browser IndexedDB on that PC | Every earlier version |
| Production server | Whole site, validated use | Microsoft SQL Server, eqms.record_store (system-versioned) | Every earlier version |

## Production database (SQL Server 2016 SP1+)
- `eqms.record_store`: one row per record or audit trail entry. It is system-versioned, so earlier versions go to `record_store_history`, and DELETE is refused by a trigger.
- `eqms.api_write_log`, `eqms.api_session_log` and `eqms.api_mail_log` are append-only. The mail log records who emailed sign-in details to which login and address, and whether the mail server accepted it. It never stores the message text or the password.
- There are 106 relational views: 92 module collections plus `audit_trail`, `e_signatures`, `record_history`, `master_values`, `record_versions`, `document_comments` (b72), `v_open_records`, and from b74 `document_visibility`, `documents_effective`, `document_comments_effective`, `record_history_auditor` and `document_renditions`. From b75 also `audit_trail_flag_dispositions`, `audit_trail_rules`, `document_templates`, `document_template_sections` and `document_template_layout`.
  - Examples of module views: `users` (with email, joining date and temporary access end date), `password_reset_requests`, `oos_results`, `control_samples`, `batch_records`, `material_lots`, `process_orders`, `equipment_cleaning_status`, `file_store`, `action_items`, `effectiveness_verifications`.
  - No view has a password column.
- Database roles:
  - `eqms_api`: read, insert and update; no delete.
  - `eqms_reader`: read only, everything.
  - `eqms_auditor`: read only, effective document versions only; no user accounts, stored files or server logs (b74).
- The server (Node.js 22), from b80 the authority for every GxP decision (enterprise phase 1, server-side security):
  - checks every row of every save with the record store rules (ported from the website's PHP record store: roles per collection, settings permissions, workflow states and the permission of each decision, stamps that name a person who must have signed, author and reviewer separation, overdue training, equipment status, logbook, designed log, particle and cleaning record formats, records that are never removed); a refused row is answered under `refused` with the reason and logged as `refused` in `api_write_log`
  - checks signature passwords (`POST /api/sign`, bcrypt) and accepts a Signed log entry once per check; `eqms.api_signature` binds it to its meaning, the SHA-256 of the entry and of every record saved with it
  - writes `eqms.api_audit` in the same transaction as each change: server UTC time, person, record, version, action, field changes (passwords hidden), signatures; append-only, hash-chained, verified by `GET /api/audit/verify`; views `eqms.server_audit_trail` and `eqms.server_signatures`
  - keeps passwords as bcrypt hashes and never sends a hash to a browser; refuses the published passwords and the last three; wraps earlier fast hashes in bcrypt at start
  - creates superadmin on a new database with a random temporary password in `eqms-first-password.txt` (private folder); `eqms-reset-superadmin.txt` resets it
  - keeps sessions in `eqms_rt.api_session` (token hash only): 15-minute idle sign-out (background polls are not activity), 8-hour end, deactivation or password reset ends them, optional single session per person; lockouts counted in the database (5 per login ID, 30 per address, 15 minutes)
  - refuses sign-in before the joining date and after the temporary password has expired
  - refuses saves and signatures from a computer whose clock is more than 5 minutes off
  - offers Sign in with Microsoft (Entra ID, OpenID Connect with PKCE; ID token checked; account matched by email or sso field; one-time code to the browser); e-signatures still need the eQMS password
  - checks the version on every write; the later of two simultaneous saves is refused and the user is told; writers take turns through an application lock (`sp_getapplock`)
  - takes "forgot your password" requests from the sign-in page (`POST /api/reset-request`) with the same answer for every login ID, a limit of 3 per login ID per day and 10 per hour per computer
  - optionally emails sign-in details through SMTP (`EQMS_SMTP_*`); only the super administrator can send
  - optionally receives process orders from SAP or another ERP (`POST /api/erp/process-orders`, key `EQMS_ERP_KEY`); writes are logged as `(erp)`
  - optionally runs the AI assistant's brain (`POST /api/agent/llm`, key `ANTHROPIC_API_KEY`) and emails AI reminders (`POST /api/agent/notify`)
  - optionally converts uploaded office files to PDF with LibreOffice (`POST /api/convert`, `EQMS_SOFFICE`; from b72)
## Native Word editing (build b79, 30 December 2026)
- **Where:**
  - DMS: on a draft version, its author has **Edit in Word editor** (the attached .docx) or **Write in Word editor** (no file yet: starts from the Word file of the effective template of the type, or from its standard sections).
  - Document templates: the author of a draft template has **Edit the Word template**; an effective template with a Word layout opens read only, and Download the Word template issues that file.
  - eBMR and eBPR, Design from draft (AI): **Edit in Word editor** on the chosen Word draft before the AI reads it.
- **Editor:** full screen inside eQMS, outside the page markup so typing is never redrawn. Paragraph styles (Normal, Title, Heading 1 to 3, List bullet, List number, or the paragraph's own style), bold, italic, underline (buttons and Ctrl+B, I, U), Enter for a new paragraph, Shift+Enter for a line break, Backspace joins paragraphs, add and delete paragraphs, insert tables, add and delete rows, edit cells, find and replace all, word count. Header and footer parts are edited too.
- **Fidelity:** unchanged paragraphs and tables keep their original Word XML byte for byte; changed paragraphs keep their paragraph properties and the run font of the original; pictures, fields (Page x of y), hyperlinks, content controls, equations and tracked changes are shown locked and kept unchanged; bookmarks and section properties are kept. Missing heading or list styles are added to styles.xml; lists get Word numbering (numbering.xml, content type and relationship added when absent). Child elements of paragraph and run properties are written in schema order. Each saved file passes the Office Open XML schema checks (tested) and opens in LibreOffice.
- **Save:** a new .docx with SHA-256 and a PDF rendition, signed through the every-change gate (DMS, templates); cancelling the signature saves nothing and keeps the edits. The earlier file is kept (dcDocs.fileHist, tpRecs.wordHist) and listed under Earlier files of this version; the history says how many paragraphs were changed, added and removed and which tables and rows changed. Saving with no change is refused; Close warns about unsaved changes.
- **Who:** only the author, only while the version or template is a draft; effective documents change through a revision.
- **SQL:** documents and documents_effective gain file_made_with and file_history; document_templates gains word_file, word_sha256, word_edited_by, word_edited_at and word_history. Upgrade script 03_upgrade_b79.sql (views only, runs twice cleanly on SQL Server 2025 Express, 108 views).
- **Fix found in testing:** the Word templates made by eQMS wrote paragraph alignment before spacing, which the Word schema does not allow; now in schema order.
- **Tests:** pw_b79.py 45 checks (including the Office Open XML validator on every saved file); 14 UAT cases (1,391 in all).

## eBMR and eBPR designed by AI from a draft (build b78, 30 December 2026)
- **Where:** eBMR and eBPR, tab Design from draft (AI). Upload a draft BMR or BPR (Word .docx, PDF with text, or .txt), or press **Push to eBMR / eBPR** on a batch record or batch packing record in DMS (any non-obsolete version; the DMS log records the push).
- **AI:** Claude in the hosted app (artifact sample) or through the eQMS server (/api/agent/llm); otherwise the built-in designer (rules, nothing leaves the page). Claude's JSON proposal is checked by the same rules; an unusable reply falls back to the built-in designer and the trace says so.
- **What it reads:** header fields (product, product code, line, batch size, minimum yield), sections (headings, numbered headings), step tables (instruction, acceptance criteria, done by, checked by, critical columns), numbered paragraphs, bill of materials and equipment tables. PDF tables are read column by column from the header positions; wrapped lines are joined.
- **What it proposes:** each step's type (confirmation, number with limits, material weighing, observation, dropdown, equipment ID), limits and unit (ranges, NLT/NMT, target ± tolerance), material and quantity, who does it (PF, WH, MB, IPQA) and who checks it, critical flag, confidence (High, Medium, Low, From the BOM, Claude), source reference (table and row or paragraph) and notes. Points to check: missing line clearance, no critical step, no yield or reconciliation, product code or line not in the masters, missing minimum yield.
- **Bill of materials, from approved records only:** the effective BOM for the product code and line is mapped; weighing steps are linked to BOM lines and QA-approved materials (unit from the material master, quantity from the BOM, with a note where the draft differs); dispensing lines of the BOM that the draft does not weigh are added as marked steps after line clearance; materials not in the BOM or not approved are flagged. A BOM still in Draft, Review or QA approval is matched and **linked automatically when QA approves it** (history entry on the master record, message on the BOM approval); with no BOM yet, the first approved BOM for that product code and line is linked. QA approval of the master record is blocked until the BOM is linked.
- **Review and signature:** the author edits steps (type, limits, material, options, who, checker, critical, section), adds, moves or leaves out steps, saves changes (signed), then creates the draft master record with the signature Reviewed and found suitable and a comment, or discards the design (signed, Reviewed and returned). The master record keeps ai_design_id, source_document (file name, SHA-256, file id, DMS number and version) and bom_auto_mapping, and then goes through review and QA approval as usual.
- **Collection:** bdRecs (SQL view batch_record_designs, child view batch_record_design_steps); master_batch_records gains ai_design_id, source_document, bom_auto_mapping. Upgrade script 03_upgrade_b78.sql (views only; runs twice cleanly on SQL Server 2025 Express, 108 views). Report bp10 AI designs of batch records.
- **Samples:** eQMS_sample_draft_BMR_BPR.zip on the Downloads page (Word BMR LIQ/L1V with a draft BOM, PDF BMR APS/L2P with the effective BOM, Word BPR LIQ/PK1 with no BOM).
- **Tests:** pw_b78.py 64 checks; 15 UAT cases (1,377 in all).

## Demo version (build b76, 29 December 2026)
- File eQMS_demo.html, and a separate hosted demo link (https://claude.ai/artifact/92gKpLN7qdz1rs8SityMqG). The ordinary app (eQMS.html) and the installed app are unchanged: the demo is switched on only by window.EQMS_DEMO together with the example data.
- Sign-in page: a Demo accounts panel beside the form. Start here lists 14 accounts (Head of QA, QA reviewer, second QA approver, QA Document controller, training coordinator, authors in QA, QC and Production, Production head, IT administrator, external auditor, site head and superadmin) with what to try; All accounts lists all 55 users with search and filters by department and role. One click signs in; the password is Sign@2026 for everyone (superadmin Super@2026).
- After sign-in a yellow demo bar names the user, role and department, with Switch user. Nothing is kept after the page is reloaded or closed; e-signatures work with the demo password.
- Demo masters: all 131 master lists (842 values), 10 roles, 10 document types, 59 employees, 19 materials, 8 vendors, equipment, templates, and seven active master data types with 49 records: Room, Instrument location, Product (feeds the Products dropdowns), Instrument, Test method (feeds the OOS test list), Stability storage condition, Customer and distributor.
- Typed sign-in in the demo (build b77): spaces around the password are ignored, the login ID is not case-sensitive, a wrong password shows the demo passwords, and demo accounts are never locked. The password field is not autofilled. The installed app keeps the three-attempt lock and exact passwords.
- No new collections or columns, so the data dictionary and SQL Server scripts are unchanged. Tests: pw_b76.py (20 checks, all 55 accounts signed in); 9 new UAT cases (1,362 in all).
- Hosted UAT link: on 29 December 2026 the superadmin password, changed to a test password during first-sign-in testing on 22 December, was reset to the initial Super@2026 (change required at the next sign-in), with an entry in the account history and the sign-in log.

## Audit trail review, unusual entries and audit trail report (build b75, 29 December 2026)
- **Where:** Audit trail screen, tabs Entries, Unusual entries, Audit trail review, Detection rules, Audit trail report.
- **Detection rules (10, versioned):**
  - AT-R01: refused actions in a row (3 in 15 minutes)
  - AT-R02: failed sign-in, wrong signature password or locked account
  - AT-R03: changes outside working hours 07:00 to 20:00 or at weekends
  - AT-R04: deletion or removal
  - AT-R05: role, permission or account change
  - AT-R06: bursts of changes (10 in 10 minutes)
  - AT-R07: self-approval
  - AT-R08: entry out of time order
  - AT-R09: many exports in a day (5)
  - AT-R10: action by an external, inactive or unknown account
  - Rules run each time the trail is shown; the trail itself is never changed. A QA approver changes thresholds, severity or on and off with a reason and e-signature; each change is a new version with its history.
- **Disposition:**
  - each unusual entry is Justified or Raised as a deviation (an existing deviation), signed Reviewed and found suitable
  - needs the Review or QA approver permission and an internal account
  - never by the person who acted
  - a High entry is justified only with the evidence named
  - it cannot be changed afterwards
  - numbered ATF-yyyy-nnn
- **Periodic review:**
  - signed by a QA approver for all modules or one module
  - the period follows on from the last review (no gap), is not in the future and is not a repeat
  - blocked while any unusual entry of the period is open
  - the outcome follows the dispositions
  - kept in audit_trail_reviews with source, unusual, justified, to deviation, refused and the signature
  - a review of all modules counts for every module on the ALCOA++ page
- **Report (PDF or Excel):**
  - scope, period, every entry or unusual only
  - needs Export, purpose, login ID and password (three failures lock)
  - recorded in the download register with SHA-256
  - PDF: summary, entries by action (bars), by module, unusual entries with disposition, reviews, entries, rules, review and approval block
  - Excel: protected sheets, with filter and sort on Unusual entries and Entries
- **SQL:**
  - collections `awFlg` (audit_trail_flag_dispositions) and `awRules` (audit_trail_rules)
  - a disposition keeps the person who acted as `actor` and the signer as `by`; the PHP record store reads `who` and `by` as the person who signed, so `who` is not used
  - the delivered rule set names no person (`by` is "eQMS (delivered rule set)") until a QA approver changes a rule
  - app table `audit_trail_flags`, computed by the rules
  - reports aud2 and aud3

## Document templates (build b75, 29 December 2026)
- **Where:** Document control > Document templates, for every DMS type (SOP, POL, SPC, STP, BMR, BPR, PRT, RPT, FMT, APP and new types).
- **Template:** TPL-<code>-nnn with version; standard sections of the type with guidance; header, footer and signature block. Required ones cannot be removed.
- **Flow:**
  1. Draft by the author
  2. Submitted to a named reviewer (Authored and submitted)
  3. Review (Reviewed and found suitable, or Returned with the reason)
  4. QA approval by a QA approver who is not the author or the reviewer (Approved for use)
  5. Made effective by a document controller or QA approver who is not the author and has current training (Performed and recorded); the earlier version is superseded and the next review is set by the type
- **After effective:**
  - periodic review opens 90 days before it is due
  - revision needs an existing change control; one open revision at a time
  - withdrawal of drafts by the author or QA
  - retirement by QA, not while a revision is open
  - new documents record the newest effective template (`dcDocs[].tpl`)
  - the effective version downloads as a Word template
- **SQL:**
  - collection `tpRecs` (document_templates)
  - views document_template_sections and document_template_layout (also on SQL Server and SQLite)
  - upgrade script `03_upgrade_b75.sql`, checked twice on SQL Server 2025 Express
  - reports tp1 and tp2
- **Flowcharts:** Document_template_flowchart.docx (editable Word shapes), a Whiteboard, and the procedure doc.
- **Tests:** pw_b75 110/110; regression all pass except the known b46 62/5; api_test 60/60; 35 UAT cases (1,353 in total); data dictionary 100 views, 1,902 columns.

## Source code in GitHub (29 December 2026)
- The source is in `Anveshyty/Digital_QMS` under `source/`: the design canvas file and full build of b75, the patches of every build from b54, packing, Playwright tests, generators, the Node.js server with its SQL scripts, and the SQL Server Express kit. `.htaccess` refuses requests under `source/`.
- The website (sqlcloudly.com, PHP record store on MySQL) is rebuilt to b75 with `tools/build_site.py`, on the branch `eqms-b75-source`, pull request #2; it goes live when the pull request is merged.
- `server/test/b75_test.py` checks the b75 records on the PHP record store (22 checks on MariaDB); `server/test/api_test.py` still passes.

## One Windows PC with SQL Server 2025 Express (28 December 2026)
`eQMS-SQLExpress-Kit.zip` installs eQMS on one Windows PC with the live database on the local disk and backups copied to Google Drive. Guide: [eQMS on SQL Server Express: installation and backup guide](https://claude.ai/artifact/9Wf2ghhc6TF5Z7FjX5bVw1).

- **Decision:** the live database files stay on a local disk (default C:\eQMS\Data). Google Drive receives only finished, verified backup files, because a sync folder can lock or half-copy files SQL Server keeps open.
- **Setup-eQMS.ps1** (run as administrator; safe to re-run): installs SQL Server 2025 Express (50 GB per database), sqlcmd and Node.js LTS with winget; turns on TCP on a fixed port (1433) and SQL sign-in; creates the database (`00_create_database.sql`: full recovery, page checksums, read committed snapshot), `01_schema.sql`, `02_views.sql` (or `03_upgrade_b74.sql` on an existing database) and the login `eqms_app` (`04_app_login.sql`, random password); copies the server with its packages to C:\eQMS\App, writes `.env` (values quoted, administrators only) and runs it as the scheduled task "eQMS server" (SYSTEM, at start-up, restarts itself).
- **Live database in Google Drive (chosen by the user, 28 December 2026):** `-DatabaseInGoogleDrive` puts the data and log files in `My Drive\eQMS\Database`. Google Drive for desktop must be in Mirror files mode (NTFS; the Stream files G: drive is refused), the user types I ACCEPT, `eqms.owner.json` limits the database to one PC (setup and replace-restore refuse on another), Check-eQMS.ps1 fails on Drive conflict copies ("eqms (1).mdf"), test restores are made outside Drive, and an existing database is moved (offline, copy, SHA-256 compare, MODIFY FILE, online, DBCC CHECKDB; rolled back on failure). The Drive copy of open files is current only after SQL Server stops, so it is not a backup.
- **Backups** (SQL Server Express has no SQL Agent, so Task Scheduler runs them): full daily at 22:00 and transaction log every 30 minutes as SYSTEM (login with `dbcreator` and `db_backupoperator` only), each `WITH CHECKSUM` and `RESTORE VERIFYONLY`, SHA-256 in a sidecar file and `backup_log.csv`; kept 14 days locally, never the latest full backup and the logs after it.
- **Google Drive copy:** "eQMS copy backups to Google Drive" runs as the signed-in user (Google Drive for desktop works only in that session) at sign-in and every 30 minutes; each file is encrypted (AES-256-CBC with HMAC-SHA256, key C:\eQMS\Keys\eqms-backup.key), written, read back, decrypted and compared before it is listed in `copy_log.csv`; kept 90 days.
- **Restore-eQMS.ps1:** test mode restores into `eqms_restore_test`, runs DBCC CHECKDB and removes it; replace mode stops the server, takes a tail-log backup, restores full + logs + tail (nothing lost), or stops at `-StopAt`; a changed or damaged file is refused. Results go to `restore_log.csv`.
- **Check-eQMS.ps1:** services, server health, size against 50 GB (warning 70%, failure 90%), backup and copy ages, key present, last restore test, optional DBCC CHECKDB.
- **Tested on SQL Server 2025 Express 17.0.5075.4 (Linux):** database creation and every view (101), upgrade of a b72 database (96 to 101 views, re-run safe), the app and server on it with Playwright (pw_b74m, 8 checks), the database rules (no delete, append-only logs, eqms_auditor limits), backup, encrypted copy, test restore, replace restore with tail log, restore to a moment, and a tampered file refused. The Windows-only steps (winget, registry, Task Scheduler, ACLs) are tested at the first run on the PC.
- **Defects found and fixed:** `eqms.api_mail_log` was missing from `01_schema.sql` (the server's email of sign-in details would have failed on SQL Server; `03_upgrade_b74.sql` adds it); an unquoted `#` in a `.env` value is read as a comment, so generated passwords no longer contain `#` and values are quoted.

## Database side of the tester fixes (build b74, 26 December 2026)
The document visibility rule (effective versions for everyone; other versions only for the people who work on documents and the trainees of that version) is now kept by the server and the database as well as by the app.

| Layer | Change |
|---|---|
| Server (`src/visibility.js`) | `GET /api/docs` sends viewer-only and external accounts effective versions only (plus versions whose training they are assigned), with the register order to match, and leaves out other people's password hashes (`pwH`, `pwHist`). Such sessions cannot write document versions, other accounts or roles: 403, recorded in `api_session_log` as "Write refused". Their copy of the register order is answered but not stored. People who work on documents receive everything, as before. |
| SQL Server views | 101 views (5 new). `document_visibility`: each version with `effective_stage` and `is_effective` (stage named Effective of the document type, else the last stage that is not obsolete or superseded; never when obsolete). `documents_effective`, `document_comments_effective`, `record_history_auditor`: the effective versions only. `document_renditions`: engine (browser, server, simplified), dpi, pages, bytes, SHA-256, tables fitted, time, who and when, and the document version. `document_comments` gains `placed_with` (pointer, keyboard, general); `file_store` gains the rendition columns. |
| SQL Server permissions | `eqms_auditor` is denied SELECT on `record_store`, its history, `documents`, `document_comments`, `record_history`, `record_versions`, `users`, `password_reset_requests`, `file_store` and the server logs, and granted the three effective views. `eqms_reader` (internal QA) still reads everything. |
| Upgrade | `sql/03_upgrade_b74.sql` for a database set up before b74 (views and permissions only, `CREATE OR ALTER`). The SQLite evaluation store recreates its views at every start. |
| App | Rendition parts keep `eng`, `dpi`, `fit`, `ms`, `by`, `at`. Each comment keeps `via`. The SQL database page has `document_visibility`, `document_comments` and `document_renditions`; the SQL Server export creates `documents_effective` and `document_comments_effective` with the same auditor permissions. |
| Data dictionary | 95 views and 1,819 columns documented, with two new rules. |

- **Tests and UAT:** api_test 60 (17 new), pw_b74 12, pw_b74s 8 (server mode with Playwright), every view parsed with a T-SQL parser (sqlglot); 10 UAT cases (1,318 in total).
- **Limit:** apart from these document, account and role writes, the server still relies on the app for permission checks on writes. Add server-side permission checks per collection before GxP use.

## Fixes from the tester session of 26 December 2026 (build b73)
Build b73 fixes the 8 defects in the [eQMS b72 tester report](https://claude.ai/artifact/Hhrd7bt3wM3afGMzLa6j2C).

| Defect | Fix |
|---|---|
| D1 SQL page open to the external auditor | The SQL database page, its queries and its exports need the Export permission together with QA approval, administration or super administrator rights (`sbMay`). Viewer and external accounts never open it; a query sent directly is refused. The `documents` table is built with the same visibility rule as the DMS (`dcDraftOk`) for the signed-in account. |
| D2 wide Word tables cut off | After the Word layout, a table that runs past the right margin is fitted to the text width with fixed layout, keeping its column proportions; long words wrap inside cells (`hfFitTables`). The rendition note says how many tables were fitted. |
| D3 long files slow and large | Pages are laid out in a separate empty document (an iframe), so each page picture copies only that document: about 6 times faster. Text pages are stored as 16-colour images packed 4 bits a pixel (`hfQuant2`); richer pages keep 64 colours, photo-like pages JPEG. Files over 20 pages are drawn at 120 dpi instead of 144. The converter row shows "Converting… page n of N". 87-page Word file: 42 s and 6.9 MB before, 10 s and 1.3 MB now. 3,000-row workbook: 50 s and 6.2 MB before, 11 s and 2.7 MB now. |
| D4 viewer cramped on a phone | Up to 640 px wide the viewer fills the screen with a compact toolbar; the page takes the full width and the comments sit under it, at most 46% of the height. |
| D5 no keyboard way to place a comment | "Add a comment on the page" puts the focus on a green marker on the page. Arrow keys move it in 2% steps (Shift 10%), Page Up and Page Down change the page, Enter places the comment; the marker's label explains the keys. Comment pins now have ids. |
| D6 Escape closed the viewer | Escape cancels placing first, then closes an empty comment box. With a typed comment it keeps the text and warns; a second Escape closes the viewer. |
| D7 non-Latin text in the comment list | When a comment has text outside Latin-1, the list page of the PDF with comments is drawn in the browser (system fonts such as Nirmala UI) with an invisible Unicode text layer, so it reads and searches as typed. |
| D8 Cell banks overflow on a phone | The attribute table header wraps like its rows. |
| Wording | Empty workbooks and decks with no slides say "The file has no content to lay out: …" instead of a renderer failure. |

- **Database:** carried into the server and the SQL scripts in build b74 (see above).
- **Tests and UAT:** pw_b73 (38 checks); pw_b72 54 and pw_b72s 6 still pass; 14 UAT cases (1,308 in total).

## PDF renditions laid out like the file, and comments on documents (from 26 December 2026, build b72)
**Rendition at upload (DMS, attachments, PDF converter)**
- **Order:** the eQMS server with LibreOffice when the app is connected to a server that has `EQMS_SOFFICE` set (also converts .doc, .xls, .ppt, .rtf and OpenDocument files); otherwise the page renderer in the browser; and if that fails, the simplified rendition used before, with the reason in the viewer.
- **Word in the browser** (docx-preview 0.4.1, Apache-2.0, embedded):
  - page size and orientation of each section, margins, fonts, colours, tables, pictures, bullets, headers and footers
  - before drawing, eQMS applies Word rules that docx-preview does not: a section without its own header or footer takes the previous one; a section break (unless continuous) starts a new page
  - pages that run past the paper are split at paragraph and table-row boundaries, with the header and footer repeated; a different first-page header stays on the first page only
  - PAGE and NUMPAGES fields are filled in ("Page 2 of 5"); Symbol and Wingdings bullets are shown as Unicode
- **Excel in the browser:** each visible sheet as printed: cell fonts, fills, borders, alignment, merged cells, column widths and row heights, number, date, percentage and currency formats, the print area, landscape and fit-to-width from the page setup. Long sheets continue on more pages; hidden sheets are left out. Gridlines are printed only when the sheet's print options ask for them. The sheet's own header and footer are printed, with Excel's codes (&A sheet name, &P page, &N pages, &D date, &T time, &F file name); otherwise no sheet name is printed, as in Excel.
- **PowerPoint in the browser:** one page per slide at the slide size. It draws the shapes, text (with the master's sizes, bullets and colours), pictures, tables, groups and backgrounds, with placeholders positioned from the layout or master. Charts and SmartArt are shown as a box saying to open the original.
- **The PDF:**
  - each page is captured with html2canvas 1.4.1 (MIT) at 144 dpi; JSZip 3.10.1 is embedded too
  - flat-colour pages are stored as 64-colour indexed images with Flate compression, which is sharper and about half the size of JPEG (about 50–150 kB a page); photo-like pages are stored as JPEG
  - an invisible Unicode text layer, one line per text line, carries the text, so search, copy and the version comparison work; Telugu, ₹ and ° are kept
  - the rendition note goes in the PDF properties (Subject, Producer) and is no longer printed on the page
- **Viewer text:** "Converted from Word (DOCX) as it is laid out …" or "Converted on the eQMS server with LibreOffice …".
- **Download PDF:** the controlled copy stamps each page at its own size.
- **Server** (`POST /api/convert`):
  - session required; at most 20 MB, office file types only; at most `EQMS_CONVERT_MAX` (2) at a time and `EQMS_CONVERT_TIMEOUT` (90 s)
  - temporary folder and LibreOffice profile per request, removed afterwards; every conversion is logged on the console
  - `/api/health` reports `convert`; Docker builds with `WITH_LIBREOFFICE=true` (fonts: Carlito, Caladea, Liberation, Noto)
- **Size:** the app is 2.97 MB packed.

**Comments in the document viewer**
- **Panel:** "Comments (n open)" in the viewer. A comment is placed by clicking the page, which drops a pin and records the page, the position and the text of the nearest line. General comments have no place.
- **Kinds:** must fix, suggestion and question.
- **List:** filter open or all; Show jumps to the page.
- **Actions:** reply, resolve, withdraw and reopen.
- **DMS document versions (stored):**
  - comments are kept in the version (`dcDocs[].comments`, numbered CMT-yyyy-nnnn) and are no longer cleared when the review is signed; the history says "kept with the version"
  - each change is signed through the every-change gate, with the meaning bound to it: add and reply "Authored and submitted"; resolve and withdraw "Performed and recorded"; reopen "Reviewed and returned"
  - the signature panel opens fixed above the viewer
  - every change is in the version history, the audit trail and the signature log
- **Who may do what:**
  - add: reviewers, QA and department approvers and Document controllers, not the author, while the version is in review or approval
  - reply: the author and the people who may comment
  - resolve: the author, the person who wrote the comment, or a QA approver, with how it was addressed (at least 10 characters)
  - withdraw: only the person who wrote it, with a reason
  - reopen: the person who wrote it or a QA approver, with a reason
  - after approval, and for effective and obsolete versions, comments are closed and listed
- **Interlocks:** an open must-fix comment blocks the review (as before), the approval and Make effective; the comment numbers are named.
- **DMS card:** the Review comments card lists the same comments with place, quote, replies and outcome; Reply, Resolve, Withdraw and Reopen; "Show in the document" opens the viewer at the comment; general comments are added there.
- **Other files** (PDF converter, attachments): comments are kept while the viewer is open, with no signature because nothing is stored in eQMS.
- **PDF with comments** (both cases): every placed comment that is not withdrawn becomes a PDF note (Text annotation) at its place, which any reader shows. A list of all comments and their outcomes is added at the end. The download is in the access log and the audit trail.
- **SQL:** new view `document_comments` (one row per comment; older comments get Open or Resolved from their done flag), so there are 96 views. The data dictionary has the view.
- **Tests and UAT:** pw_b72 (54 checks), pw_b72s (server with real LibreOffice, 6), api_test 43 (8 new: conversion and the comments view); 22 UAT cases (1,294 in total). Two older checks now expect the new rendition: pw_b61 (no "Sheet:" headings unless the sheet header asks) and pw_b67 (whole page laid out, with a Unicode text layer).

## Chart choices and the AI layer of the trend report (from 24 December 2026, build b71)
**Charts**
- **Chart types:** columns with a line (combination), clustered columns, stacked columns, horizontal bars, line, stacked area, pie, doughnut, and Pareto (largest first, with the cumulative % on a second axis).
- **Data shown:**
  - raised, closed, cancelled and open at end
  - raised and quality impacting raised
  - open and overdue at end
  - closed on time (%)
  - average days to close
  - this period against the previous period and last year (key figures)
  - each breakdown
  - raised by module (all modules only)
- **Limits:** pie, doughnut and Pareto are refused for percentages, averages and the period comparison, with the reason. Breakdowns with more than 15 values are grouped as "Other".
- **Values on the chart:** can be shown or hidden.
- **One chart model, three outputs** (`tzSpec` → `tzScene`):
  - an SVG picture in the preview, with a text alternative and the chart data table under it
  - vector drawing in the PDF
  - native Excel charts: barChart, lineChart, areaChart, pieChart and doughnutChart; Pareto on a secondary axis
- **Charts in the report:** up to 8 charts, ordered with Move up and removed with Remove. Without a list, the report carries the chart shown in the preview.
  - PDF section 2 becomes "Trend by month, with n charts", followed by the trend table.
  - The workbook gains a Charts sheet: the data of each chart, with its Excel chart beside it. The Summary and Trend charts stay.
  - The download register records the number and types of charts.

**AI layer (decision support; no GMP record is changed)**
- **Analyse the trend with AI:**
  - **Brains:** Claude in the hosted page (artifact `sample`), or Claude through the eQMS server (`/api/agent/llm`, no tools). If neither is available, refused or replies in the wrong structure, the built-in analysis is used and marked as fallback. A refused Claude is not asked again.
  - **Data sent to Claude:** only the figures of the report: measures, trend, breakdowns and modules. No record titles are sent, and owner names are replaced by placeholders such as Person A. The request is redacted like the assistant's.
- **Built-in analysis** (`tzAiRules`, deterministic):
  - rises of 25% or more on the previous period (50% on the same period last year)
  - a backlog that grew
  - share of open records overdue: 20% or more is Medium, 40% or more is High
  - closed on time below 80% (below 60% is High)
  - records open more than 90 days
  - quality impacting share of 50% or more
  - a month or quarter above the mean plus two standard deviations
  - three or more rises in a row in raised or open
  - an upward fitted trend
  - one category with 50% or more of a breakdown (with a Pareto chart)
  - a category that doubled
  - breakdowns with "Not stated" for 30% or more
  - fewer than 5 records, or no data for last year (Info)
  - overlapping findings are removed
- **Output:** a summary, findings (severity, evidence, guideline, suggested chart), suggestions for the reviewer, and a suggested chart.
- **Checks on Claude's reply:**
  - every number must be in the report data or be a simple percentage of it; years are allowed
  - a finding with an unknown figure is marked "Not verified" and left out until the reviewer includes it
  - a claim that something was approved, signed, closed, released or made effective is removed
  - a high finding of the statistics that Claude missed is added back
- **Review and acceptance:** the reviewer includes or leaves out each finding and suggestion and accepts. Only a person with the Export permission can accept. Any change withdraws the acceptance.
  - The acceptance belongs to one module, period and unit. After a change it is shown as made for the other report and is not printed.
  - The accepted analysis is printed in the PDF ("AI-assisted analysis (decision support)", naming the brain and the reviewer) and in an AI analysis sheet.
- **Ask about this report:** questions are answered from the report figures (by Claude, or by matching measures, months and categories in the built-in analysis). They pass the assistant's guardrails: GMP decisions and prompt injection are refused, and the rate limit applies. Figures that cannot be found in the report are flagged.
- **Assistant tool `trend_summary`** (read, view permission): figures and signals for one module and period. The planner sends comparison questions (this or last month, quarter or year, "compared with", "previous period", "quality impacting", "cancelled") to it. The registry now has 15 tools.
- **Logging:** each analysis and question is an AI assistant run (AGR number, kinds "Trend analysis" and "Trend question"). The analysis and its acceptance are in the audit trail (Reports).
- **Tests and UAT:** pw_b71 (90 checks, including a simulated Claude); 18 new UAT cases (1,272 in total). pw_b66 now expects 15 tools and pw_b70 expects the Charts sheet.

## Trend and comparison reports (from 23 December 2026, build b70)
Reports has a trend report builder called "Open the trend report". The methods use the `tz` prefix (`tzBuild`, `tzPdfDoc`, `tzXlsxDoc`).
- **Modules:** Change control, Deviations, CAPA, Investigations, OOS, OOT and OOL, Laboratory investigations, Complaints and Recalls. "All quality modules" gives a management review summary with one line per module.
- **Periods:** this or last month, this or last quarter, this or last year, the last 12 months, or a custom range.
- **Comparisons:** each period is compared with the previous period and with the same period last year.
  - For the calendar periods, the previous period is the calendar month, quarter or year before.
  - A custom range of whole months is compared with the same number of months before it; any other custom range with the same number of days before it.
  - The trend is shown by month or by quarter.
- **Measures:**
  - raised, closed and cancelled (withdrawn or rejected) in the period
  - open at the start and at the end of the period
  - quality impacting, raised and open
  - overdue at the end of the period, and open more than 90 days
  - closed on time (%) and average days to close
  - critical, major and minor
  - module measures: emergency, temporary and regulatory-impact changes, post-implementation review and effectiveness verification results for change control; repeat deviations; confirmed and invalidated OOS with the invalidated rate; alert, action and out-of-limit levels; adverse events; recall classes
  - For a period that ends in the future, open and overdue are judged at today.
- **Quality impacting (definitions in the report):**
  - Change control: major or critical, product quality impact, or regulatory impact.
  - Deviations: every class except "Non-quality impacting".
  - Investigations and laboratory events: major or critical.
  - OOS: open, confirmed or inconclusive.
  - OOT: action level or out of limit.
  - Complaints: major or critical, or adverse events.
  - CAPA: from complaints, recalls, OOS, inspections, or major and critical deviations.
  - Recalls: all.
- **Targets for on-time closure:** deviations and investigations count 30 days from raising; the other modules use their own target or due date.
- **PDF** (A4 landscape, protected: printing only):
  1. key figures and comparison, with the guideline for each measure
  2. trend chart and table
  3. breakdowns: raised this period, previous period and last year; closed; open at end
  4. the records of the period
  5. guideline basis and definitions
  6. a review and approval block
- **PDF references:** the basis section cites ICH Q10 4.1 and 3.2.x, EU GMP Chapter 1 section 1.10, 21 CFR 211.180(e), ICH Q9(R1), WHO TRS 986 Annex 2 section 1.6, revised Schedule M, plus references for each module.
- **Excel** (protected workbook):
  - Sheets: Summary, Trend, Breakdown, Records and Basis.
  - Two native charts: this period against the previous period and last year; and the monthly trend.
  - The Records sheet carries every field and allows filter and sort.
- **Controls:** the same as other report downloads: the Export permission, a purpose, login ID and password (3 failures lock the account), and a download ID on every page. The download register records the period, the number of records and the SHA-256, and the audit trail records the download.
- **Shared builders:** `rptPdfPack` (PDF objects and encryption) and `rptXlsStyles` were taken out of the register builders and are shared.
- **Tests and UAT:** pw_b70 (52 checks); 13 new UAT cases (1,254 in total).
- **Example data:** it has only a few records per module, and none before August 2026, so the previous-year columns show zeros.

## Action items at every stage and effectiveness verification after closure (from 23 December 2026, build b69)
**Change control**
- **Action items at every stage.** An action item can be added at every open stage, and also after closure while the effectiveness verification is open.
  - At change owner review only the change owner adds items. At every later stage the change owner or a QA approver adds them.
  - Items added before the plan is approved (change owner review, initial QA review) are approved with the plan, as before.
- **Approval of items added after the plan.** An item added after the plan was approved is *proposed* (flags `prop`, `ph`, `pBy`, `pOn`, and `post` when added after closure). The proposal is signed Authored and submitted.
  - A QA approver approves it with "Approved for use", or rejects it with "Reviewed and returned" (`ap` or `rej` on the item). The approver cannot be the proposer, the initiator or the change owner. Only the proposer is barred from rejecting.
  - A proposed item cannot be recorded as done.
  - An item approved at the post-implementation review or at QA closure takes the change back to implementation.
  - Rejected items no longer count: when the last open item is rejected in implementation, the change moves on to the post-implementation review.
- **Interlocks.**
  - The post-implementation review cannot be signed Effective while an item is open or waiting for approval.
  - QA closure is refused while an item is open or waiting for approval.
  - Rejected items are skipped in the linked-record checks.
- **Effectiveness verification after closure (`ev` on the change).** At QA closure the QA approver chooses Required or Not required.
  - **Not required:** allowed for minor changes only, with a justification of at least 20 characters.
  - **Required:** the QA approver sets a due date within 24 months and a verifier, who cannot be the person closing. The criterion is the one from the impact assessment.
  - **Recording:** after closure the verifier records the result on or after the due date (Performed and recorded), with evidence of at least 20 characters. "Not effective" needs an existing CAPA, or a change control other than this one, as follow-up.
  - **Approval:** a QA approver who is not the verifier, the initiator or the change owner approves it (Approved for use) or returns it (Reviewed and returned). The final status is "Verified effective" or "Verified not effective, follow-up …".
  - Open post-closure items block both the recording and the approval. After approval no more items can be added.
  - Changes closed before 23 December 2026 show "Not planned". The example change CC-2026-0139 has a verification due 14 Jan 2027.
- **Dashboard and reports.**
  - New tiles: Actions waiting for approval, and Effectiveness verifications due.
  - Needs attention lists items waiting for approval, overdue verifications, and verifications waiting for QA.
  - The register (cc1) has an "Effectiveness verification after closure" column. The action items report (cc2) has "Added" and "Approved" columns.

**Other modules: one shared panel (`axVals`, collections `axAct` and `axEff`)**
- **Where it appears.** "Action items of <record>" appears in Deviations, Investigations, CAPA, OOS, OOT and OOL, Laboratory investigations, Complaints and Recalls. Each item is numbered ACT-yyyy-nnnn and runs Proposed → Approved → Done → Verified, or Rejected.
  - **Propose:** anyone internal with Raise, Execute, Review or QA approver permission, signed Authored and submitted.
  - **Approve or reject:** a QA approver who did not propose the item. The item's owner cannot approve it either.
  - **Done:** only the owner, with evidence of at least 10 characters and an optional linked record (Performed and recorded).
  - **Verify:** a QA approver who is not the owner ("Verified, data is accurate and complete"). A QA approver can also return a done item to its owner.
- **Closure interlock (`axOpenMsg`).** Items that are proposed, approved or done but not verified block the closing step of the host module:
  - Deviations: Verify and close
  - Investigations: Approve as QA
  - CAPA: Record effective and close
  - OOS: QA final decision
  - OOT and OOL, and Laboratory investigations: Close
  - Complaints: Close
  - Recalls: added to the list of closure gaps
- **Effectiveness verification after closure (EFV-yyyy-nnnn).** Available in Deviations, Investigations, OOS, OOT and OOL, Laboratory investigations and Complaints. CAPA keeps its own effectiveness check stage, and recalls keep their consignee checks.
  - A QA approver plans the verification (criterion of at least 15 characters, due date within 24 months, a verifier who is not the planner) or records that none is needed (justification of at least 20 characters).
  - The verifier records the result on or after the due date. "Not effective" needs an existing CAPA, change control, deviation or investigation as follow-up.
  - A QA approver who is not the verifier approves or returns it. Open items block recording, approval and "not needed".
- **Signatures.** Every step signs at the step with the meaning bound to it. The module message carries the manifestation, and the signature is written to the signature log, signed once (`es2nd` bypass of the legacy message check).
- **Reports:** "Action items in all modules" (ax1) and "Effectiveness verifications after closure" (ax2), in the Quality events group.
- **SQL:** 95 views, with the new `action_items` and `effectiveness_verifications`. `change_controls` gains the effectiveness_* columns.
- **Tests and UAT:** pw_b69 (84 checks); UAT has 25 new cases (1,241 in total).

## Document visibility (decided 23 December 2026)
- **Effective documents (SOPs and every other type) are visible to everyone**, including viewer-only and external accounts: View, Download PDF and Open file.
- **Other versions** (draft, in review, approved and in training, obsolete) are shown only to the people who work on documents: Raise, Review, QA approval, Document controller, Edit or administrator permissions. The trainees of an approved version also see that version.
- Viewer-only and external accounts see a note instead of the buttons: "Effective documents are shown to everyone; other versions only to the people who work on documents."
- Comparison lists only the versions the person may see. The AI assistant follows the same rule (`dcDraftOk`).

## Fixes from the tester session (23 December 2026)
All defects found in the tester session of 19 December 2026 are fixed (builds b67 and b68, test suite pw_b67 with 43 checks, 16 UAT cases).
- **eBMR second-person check in the same session:** the checker's own login and password are the signature. The performer is no longer asked to sign "Checked, data is accurate and complete". The record message carries the checker's manifestation; the signature log names the checker only.
- **Signature meaning bound to the step:** the panel offers only the meaning of the step. DMS: author stage "Authored and submitted", review stage "Reviewed and found suitable", approval "Approved for use", Make effective "Released, made effective after training". Any other meaning is refused (`esNeed` on the change, checked again when the held change is replayed).
- **Trainee who left:** the training coordinator (permission `trainMgmt`) can withdraw an open training assignment with a reason (at least ten characters), signed. The record shows Withdrawn (`void`: by, date, reason) and no longer counts as pending. Make effective names inactive trainees and says how to clear them.
- **Scanned PDFs:** if either version has no readable text, the comparison is refused ("not reported as the same") and the refusal is logged.
- **Document visibility:** see "Document visibility" above.
- **Telugu, Chinese, ₹ and other characters in PDFs:** headings and paragraphs with characters outside the standard PDF font are drawn as pictures of the line, with an invisible Unicode text layer, so search, copy and comparison read the real characters. Table cells still show "?". The shaping of Indic scripts depends on the fonts installed on the PC (Windows: Nirmala UI or Gautami).
- **Password-protected PDFs:** refused at upload when a password is needed to open them; PDFs with only an owner password are accepted.
- **Plain messages:** damaged or protected PDFs in the viewer, the comparison and the converter are explained in plain words.
- **Cancel keeps the form:** cancelling a signature (button or Escape) restores what the person had typed in the form, including a chosen file.
- **Keyboard and screen readers:** the viewer and the comparison are marked `aria-modal`, the focus moves to Close when they open, Escape closes them (and cancels a signature panel) and the focus returns to the button that opened them. The signature panel opens with the cursor in the password field, and Enter signs.
- **Phones:** the comparison details fit a 390 px screen.
- **Master record builder:** each change is still signed (the rule chosen on 15 December). Signing is now one step: type the password and press Enter.

## AI assistant: agentic, four-layer architecture (from 22 December 2026)
Built inside eQMS (Work, AI assistant) after the "Agentic AI Architecture" diagram. Tabs: Assistant, Knowledge, Tools, Governance, Runs report, Architecture. The earlier "AI agents" page (static suggestion agents) is unchanged.
- **Brains:** Claude in the hosted app (artifact `sample` capability, asked on the first request, default tier, no cache); Claude through the eQMS server (`/api/agent/llm`; the key stays on the server; model `EQMS_AI_MODEL`, default `claude-sonnet-5-5`); built-in planner (rules, hybrid search and statistics, deterministic) in the downloaded file. If Claude is refused or fails, the built-in planner answers ("Answered (fallback)") and a refused Claude is not asked again.
- **Layer 1, access, security and governance:**
  - one entry point for every request; the assistant acts only as the signed-in person, and every tool checks that person's permission (view, edit, raise)
  - rate limit per person per hour (default 30) and tool calls per request (default 8); the server also limits AI calls per account (`EQMS_AI_RATE`)
  - request validation (length, default 2000 characters), prompt-injection patterns, GMP decisions refused (approve, sign, release, make effective, close, delete, audit trail changes, acting in another person's name)
  - redaction of passwords, email addresses, phone numbers, Aadhaar, PAN and card-like numbers in requests, records sent to Claude, answers and logs; password hashes and binary fields are never indexed
  - output check: a claim that a GMP action was done is removed; answers are shown as text, never markup
  - audit trail module "AI assistant": every request (person, brain, status, guardrail, tools, reminders, drafts, facts saved). Settings and tool registry changes are signed. Requests, reminders and memory are not GMP records and are not signed.
  - identity: eQMS accounts; SSO (OIDC, SAML, OAuth2) in front of `/api/session` on the server
- **Layer 2, orchestration:** conversations per person (`agSess`, AGS numbers); the ReAct loop Perceive, Think, Decide, Act, Learn recorded for each request (`agRuns`, AGR numbers) with plan, trace, tool calls, sources, time and feedback; planner / task decomposer; memory: short-term (last turns), long-term (facts the person asked to keep, `agMem`), episodic (earlier requests), semantic (the index).
- **Layer 3, data and knowledge:** ingestion of every module's records (sbCatalog collections) and, on request, the text of the PDF renditions of effective documents; cleaning, chunking (900 characters, 150 overlap), 384-dimension hashed embeddings, metadata (module, status, department, date); hybrid search = vector similarity + BM25 keywords + metadata filters, exact IDs first; knowledge graph of records that name each other (deviation, investigation, CAPA, change control, document, training). Document versions follow the document visibility rule; user accounts are shown only to administrators. Vector store: local index now; adapter setting for pgvector, Pinecone, Weaviate, Qdrant or Milvus (keys on the server).
- **Layer 4, tools (registry of 15 since b71, versioned, enable/disable signed by an administrator with Configure):**
  - Read: search_knowledge, get_record, list_open_items, count_records, trend_summary (b71), record_links, document_versions, erp_process_orders, run_calculation (calculator sandbox, no code run), recall_memory
  - Prepare (person reviews and signs): draft_record_note (added to the record history only with the reviewer's e-signature), draft_change_request (opens the New change request form, submitted in the normal signed way), draft_email (opened in the person's mail program)
  - Act (low risk, no GMP record): create_reminder (in-app, `agRem`, AGN numbers; emailed by the server when mail and an address exist), save_memory
  - No tool exists to approve, sign, release, close, delete or change the audit trail.
- **Tests:** pw_b66 (74 checks), pw_b66c (Claude in the hosted app, simulated, 16), pw_b66s (server with a mock AI service, 10), api_test (35 including 9 for the AI endpoints). UAT: 42 cases, module "AI assistant".

## Uploaded files and record numbers (fixed 12 December 2026)
- **File contents:** every uploaded file is kept in the record store in parts of 192 KB (collection `fsBin`; view `file_store` lists file, part, size and SHA-256). This covers attachments, DMS documents, vendor documents, deviation and investigation files, and equipment printout scans. Before this fix only the file name was kept, or the file was held in memory until the page closed.
- **Integrity:** the SHA-256 is checked every time a file is opened, and a damaged file is refused.
- **Upload checks:**
  - 20 MB limit per file (10 MB for vendor documents)
  - the file's content must match its type; programs are refused even when renamed
  - empty files and duplicates (same SHA-256) are refused
  - PDFs that need a password to open are refused (from 23 December 2026)
- **Server saves:** large saves are sent to the server in batches of about 6 MB.
- **Files from before the fix:** files added before 12 December 2026 have no stored content and must be attached again.
- **Record numbers:** numbers carry the current year and start again at 0001 each year, for example DEV-2027-0001. 2026 numbering continues unchanged.

## DMS: effective only after training, by the QA Document controller (from 19 December 2026)
- **Final approval no longer makes a version effective.** The version becomes "Approved, training in progress" (flag `apv` on the document version: date, approver, enclosures approved with it). It has no effective date, and the current version stays effective.
- **Training at approval:** read and understood training (Document reading) is assigned at approval to the people of the department, other than the author, due in 14 days. Document types with training switched off need none. The training coordinator can withdraw an assignment with a reason (for example a person who left); a withdrawn assignment no longer blocks Make effective.
- **Make effective: only QA.** Only a Document controller (permission `docControl`) who belongs to Quality Assurance can make the version effective, with an electronic signature whose meaning must be "Released, made effective after training". Document controllers of other departments (for example QC or Regulatory Affairs) are refused.
  - Interlocks: blocked while any assigned training is not completed (the count and the names pending are shown, and inactive trainees are named); the author cannot make their own version effective; enclosures approved with an SOP have no Make effective of their own.
  - At that moment the effective date is set, the earlier version and enclosure versions become obsolete, and enclosures approved with the SOP become effective with it. The history and the audit trail name the Document controller and the training count (`effBy` on the version).
- **Locked after approval:** an approved version cannot be signed again or returned to the author.
- **Display:** the document card lists every trainee with Pending or Completed and n of N completed. The stage bar shows Effective as "QA Document controller, after training". The status is shown in Documents and the Library: "Approved, training in progress", "Approved, ready to be made effective" or "Approved, effective with <SOP>".

## PDF renditions, in-app viewer and version comparison (from 15 December 2026)
- **Rendition at upload:** each uploaded Word (DOCX), Excel (XLSX), PowerPoint (PPTX), CSV, text or image file is converted to PDF in the browser when it is uploaded.
  - The rendition is stored beside the original in `fsBin`, as file `<file id>-PDF`.
  - Its parts carry the source file (`src`), how it was converted (`cv`), the page count (`pg`) and its own SHA-256.
  - The original stays unchanged and remains the master record.
  - PDFs are shown as uploaded.
  - Old .doc, .xls, .msg, ZIP and TIFF files cannot be converted in the browser; the viewer says so and offers the original for download.
- **Viewer:** documents open inside eQMS without a download; effective documents for everyone, other versions as set out in "Document visibility".
  - Pages are drawn by pdf.js 3.11.174, which is embedded in eQMS.html and loaded from cdnjs in the design canvas.
  - The viewer offers page navigation, zoom, status chips, a DRAFT or OBSOLETE watermark and an on-screen stamp ("viewed by … on …, uncontrolled if printed").
  - Both SHA-256 values are checked before a page is shown, and a damaged rendition is refused.
  - Views are kept in the access log (collection `pvLog`), which is shown in the Library Access log tab and on the Document file card.
- **Version comparison:** two versions of the same document number can be compared in Documents and in the Library.
  - The comparison is made on the text of the PDF renditions, line by line, with changed words marked.
  - Version details are shown side by side, with counts of lines added, removed, changed and unchanged.
  - A PDF comparison report can be downloaded.
  - Comparisons and report downloads are recorded in the audit trail.
  - Layout, fonts and pictures are not compared; scanned (image-only) PDFs cannot be compared and are not reported as the same.
- **Example records:** DMS example records have no file. For them the viewer generates example content, marked as not controlled, so that viewing and comparing can be tried.

## PDF converter and automatic Word-to-PDF (from 19 December 2026)
- **PDF converter page** (Document control, PDF converter): a free converter that runs in the browser, for every role.
  - Word, Excel, PowerPoint, CSV, text and image files are converted to PDF automatically as soon as they are added. Automatic conversion can be turned off.
  - Converted files can be viewed, downloaded as PDF, combined into one PDF in a chosen order, or saved as PNG pictures of their pages (ZIP).
  - Files are not sent to a server and are not stored in eQMS. Conversions are listed in the conversion log (`pvLog`); downloads and combinations are recorded in the audit trail.
  - Interlocks: up to 20 files at a time, 20 MB each; old .doc and .xls files, programs, empty files and duplicates are refused with the reason.
  - No signature is needed, because no record changes.
- **Word to PDF in the DMS:** a Word file attached to a document is converted to PDF automatically at upload. The record message and the document history say so.
- **Download PDF** on a document version gives `NUM_vVER.pdf`:
  - the converted content
  - a footer on every page with the document, the status, who made the PDF and the date, time and time zone
  - a DRAFT, NOT FOR USE (or OBSOLETE) watermark unless the version is effective; effective versions say "Controlled copy on screen; uncontrolled if printed"
  - a last page, Document approval record, listing the history and the electronic signatures
  - The download is recorded in the audit trail.
- **Viewer:** Download PDF gives the PDF made from a Word or other file, beside Download original.
- **Libraries:** combining and stamping use pdf-lib 1.17.1 (MIT), embedded in eQMS.html and loaded from cdnjs in the design canvas.

## Electronic signatures at every change (from 15 December 2026)
- **What is signed:** every action that changes a stored record is signed at the step, whoever does it: initiator, reviewer or approver. This includes create, edit, upload, submit, review and approve.
  - The panel opens at the button or file box that started the action, with the cursor in the password field; Enter signs.
  - Nothing is saved until the person signs.
  - Cancel (or Escape) saves nothing and keeps what was typed in the form.
  - After a wrong password the entries are kept for a retry. Three wrong passwords lock the account (21 CFR 11.300).
- **Meanings:** steps with a fixed meaning offer only that meaning (for example Approved for use at approval, Reviewed and found suitable at review); another meaning is refused. Other changes preselect Authored and submitted or Performed and recorded, and any listed meaning may be chosen.
- **Second person in the same session (eBMR):** the checker's own login and password are the signature; the performer does not sign it.
- **Manifestation:** "Signed electronically by <name> on <dd Mon yyyy hh:mm:ss> (UTC+hh:mm): <meaning>." This appears in the record message and the audit trail. The signature log keeps the name, the meaning, the date and time with seconds and the time zone.
- **Not signed:** reading, viewing, comparing, converting to PDF, favourites, reports and AI assistant requests, reminders and memory need no signature, because nothing in a GMP record changes. They are in the audit trail.

## User access (from November 2026)
- New joinee: the joining date is chosen when the login ID is created, up to 180 days ahead.
- Temporary password: generated or entered by the super administrator, valid for 1, 3 or 7 days from the joining date. It is shown once and must be changed at the first sign-in.
- Delivery of sign-in details: copy, the user's own mail program, or the server's email. Including the password is optional.
- Password reset: the super administrator resets the password with an electronic signature. The open request is closed at the same time.

## OOS investigation (from December 2026)
The OOS module follows three phases and replaces the earlier Phase I/Phase II flow.

**Phase 1: laboratory investigation**
1. Analyst raw data review, done by the analyst.
2. Supervisor review, done by a second person.
3. Supervised re-analysis, with the number of repeats fixed before testing.
4. Decision: assignable laboratory error?
   - Yes: QA closes the OOS as invalidated, with a CAPA.

**Phase 2**
1. Second analyst review or confirmatory analysis, by a different analyst.
2. Scientific evaluation.
3. Decision: does the result comply with the specification?
   - Yes is allowed only with a proven cause, then QA closes the OOS as invalidated with a CAPA.

**Phase 3**
1. Full-scale investigation and batch impact. The investigation must first be raised in Investigations.
2. Decision: resampling required?
   - Yes: approved by QA and then by the Quality Head, two different people.
   - No: proceed without resampling.

**Final decision by QA**
- Outcomes: invalidated, inconclusive (needs a QA risk assessment) or confirmed OOS.
- No result is ever replaced, averaged or deleted.
- OOS records made before this change keep their data. Their earlier steps are marked "Recorded before the three-phase workflow".

## Control samples (from December 2026)
The module follows one lifecycle in date order:
1. Sample withdrawal from the batch.
2. Handover by the person who took the sample, and receipt by a second person with a count.
3. Storage at the label condition, verified by a second person.
4. Annual inspection of finished products.
5. Withdrawal for market complaints.
6. Withdrawal for investigations (OOS, OOT, laboratory investigation, deviation or investigation).
   - Withdrawals in steps 5 and 6 are approved by QA, issued by the store and closed with the recorded use. A withdrawn unit never goes back to storage.
7. Destruction after the retention period, by QA with a witness.

## eBMR MES capabilities (from December 2026)
**Design and setup**
- No-code master record builder with new step types: acknowledgment (locked), in-process check (interval and number of readings), equipment cleaning record, point-of-use barcode check (dispensing hold time).
- Material steps can be adjusted for lot potency and weighed on a connected balance. Units must be of the same kind as the material (mass or volume).
- Any step can run only if a condition on an earlier key is met (for example `A3 > 7.2`); unmet steps are skipped automatically and listed as exceptions.
- ERP: process orders arrive from SAP (interface, CSV import or manual entry). QA release with a signature creates the executable batch record from the effective master record of the product code and line.
- Role and training: department, active employee record and training are checked at each step.

**Execution and compliance**
- Interlocks block execution for overdue calibration or maintenance, a cleaning past its clean hold time, and a full campaign.
- Equipment status tab with signed cleaning rules (hold time, campaign length).
- Second-person check in the same session: the checker enters their own login and password; the performer stays signed in and does not sign the check. Wrong passwords count against the checker (locked after 3), and a locked checker cannot sign.
- Timed steps show a countdown, are blocked before the window opens and flagged after it closes. If the step the window starts from was skipped or not applicable, the window does not apply and the reason is noted. In-process checks flag missed or out-of-limit readings.

**Materials and dispensing**
- Material lots: receipt into quarantine, QA release with the QC report (LIMS) and potency.
- FEFO pick list and lot dropdown: only QA-released, in-date lots with stock. Using a later lot needs a reason and is flagged.
- The target is adjusted by potency.
- Tare and gross are read from an MT-SICS balance over Web Serial (Chrome or Edge). Typed weights need a reason and a second-person check.
- Code 128 dispensing labels are scanned at the point of use to confirm batch, material, lot, quantity and hold time.

**Monitoring and release**
- Review by exception: QA signs the exception review before disposition. There is an exceptions-only view of the steps.
- A flagged step or an out-of-range yield without a deviation number raises a deviation automatically, and the dashboard alerts supervisors.
- Per-batch audit trail card.
- PDF reports: full record, critical parameters, exceptions and yield summary (with ·, °, µ shown correctly).
- Four new reports: material lots and FEFO, process orders, review by exception, equipment cleaning.

## Open items before GxP use
1. Run the SQL scripts on the target SQL Server in IQ. From 28 December 2026 they have run on SQL Server 2025 Express (Linux), with the app and server on top; the Windows set-up steps of the Express kit are tested at the first installation.
2. E-signature passwords are checked in the browser. Cover this in the risk assessment, or add server-side verification. The same applies to the same-session second-person check.
3. The hosted link and the downloaded file are for UAT and demos only. The hosted link uses the browser clock and keeps only the latest version of each row.
4. Decide by SOP whether temporary passwords may be sent by email, or only the login ID.
5. Confirm in the OOS SOP:
   - whether a supervised re-analysis is allowed before an assignable cause is found
   - who the Quality Head is for resampling approval
6. The full automated regression suite (about 1,600 checks) was lost with an environment reset in December 2026. Rebuild it before validation.
7. eBMR MES:
   - qualify the balance connection (MT-SICS over Web Serial, Chrome or Edge on the dispensing PC) and the barcode scanners
   - agree the SAP outbound call with the ERP team
   - validate the clean hold times and campaign lengths entered in eQMS against the cleaning validation
8. Hosted link: large files are written in many small parts. Check the storage limit of the hosted page before uploading many large files there.
9. The older automated test suites b46, b47, b49, b50, b51 and b52 no longer match the current screens. Update them before validation.
10. PDF renditions (from b72): in the browser, Word, Excel and PowerPoint files are laid out like the original and stored as page pictures (144 dpi) with a searchable text layer. Fonts not installed on the PC are replaced by similar ones, and Word features that docx-preview does not draw (text boxes anchored to the page, SmartArt, charts, tracked changes, section-based page numbering) may differ. On the server, LibreOffice gives vector PDFs with real fonts. State in the DMS SOP that the original file is the controlled record and the PDF is for reading, comparison, comments and distribution copies; for GxP use prefer the server conversion, install the document fonts on the server, and qualify it (IQ/OQ).
11. Signature at every change: agree in the e-signature SOP which actions are signed and which meanings apply, and train users. The hosted and file modes take the time from the PC clock and time zone; the production server should take the time from the server.
12. The regression suites sign the "every change" panel automatically through a test-only script (autosign.js); pw_b62 and pw_b67 test signing without it. Keep this script out of any installation.
13. Effective after training: decide in the DMS SOP who is trained (now the document's department, except the author), when the training coordinator may withdraw an assignment (people who left, long leave), and whether an approved version may be withdrawn before it is effective (today it cannot be returned; it must be made effective and then revised).
14. Tester session of 19 December 2026: all defects fixed on 23 December 2026 (see "Fixes from the tester session"). Write the document visibility rule (effective documents for everyone; other versions only for the people who work on documents and the trainees) into the DMS SOP.
15. AI assistant: classify it under EU GMP Annex 22 (draft) and GAMP 5 second edition before use; it is decision support only. Validate the guardrail patterns and the tool registry as configuration; set the intended use, the brain (hosted Claude, server Claude or built-in planner) and the model version in the SOP; decide whether record content may be sent to the AI service (data processing agreement, data residency); monitor the helpful rate and refused tool calls from the Runs report. The built-in hashed embeddings are for evaluation; for production use a qualified embedding model and vector store through the server adapter. The guardrails are pattern based and can miss reworded requests; the real control is that no tool can approve, sign or delete.
16. Action items and effectiveness verification (b69): write into the change control, deviation and CAPA SOPs:
    - who may add action items at each stage, and that items added after approval are approved by QA
    - the default due period of the effectiveness verification by classification (eQMS allows up to 24 months)
    - when "not required" is acceptable (eQMS allows it for minor changes only)
    - which follow-up record is expected when a change or event was not effective
    Change controls closed before 23 December 2026 have no verification planned; decide whether to plan one retrospectively.
17. Trend reports (b70): confirm in the management review and product quality review SOPs:
    - the definitions of "quality impacting" and "on time" used by the report
    - the 30-day target for deviations and investigations
    - which periods and modules are reviewed
18. AI analysis of trends (b71): classify it with the AI assistant under EU GMP Annex 22 (draft) and GAMP 5 second edition as decision support. In the management review SOP:
    - state that the reviewer's conclusions, not the AI text, are the record
    - set who may accept an analysis for a report
    - decide whether report figures may be sent to the AI service (data processing agreement)
    - confirm the thresholds of the built-in rules (25% rise, 20% and 40% overdue, 80% and 60% on time, mean plus two standard deviations, three rises in a row, 50% concentration)
19. Renditions and comments (b72):
    - decide whether GxP renditions must come from the server (LibreOffice) rather than the browser
    - list the fonts to install on the server and on PCs (Calibri, Cambria, Arial and the Indic fonts used)
    - write into the DMS SOP that review comments stay with the version and that must-fix comments block review, approval and Make effective
    - comments added in the PDF converter are not stored; keep the downloaded PDF with comments if it is needed as a record
20. Server permissions (b74): the server now keeps the document visibility rule and refuses document, account and role writes from viewer and external sessions. Other writes are still checked by the app only; add per-collection permission checks on the server, and decide in the IT SOP who is a member of `eqms_auditor` and `eqms_reader`.
21. SQL Server Express kit: confirm with IT and QA that encrypted GMP backups may be kept in Google Drive (company Workspace, not a personal account); name the custodian of the second copy of the backup key; keep the set-up output, SETUP-SUMMARY.txt, the first Check-eQMS.ps1 output and the first restore test as IQ evidence, and repeat the restore test quarterly.
22. Audit trail detection rules (b75): confirm the working hours, thresholds and severities with QA before go-live, and write the review frequency (30 days) and the disposition rule into the data integrity SOP.
23. Document templates (b75): assign the SOP number of the template procedure and load the site's real templates for each type.


## Build b80 (31 December 2026): server-side security, enterprise phase 1
- Request: "Scale up to enterprise level" (architecture and roadmap: https://claude.ai/artifact/BbqBiEpNgz462SWw1Hsszd), then "Build phase 1".
- Server: `src/policy/` (rules.js, workflow.js, equipment.js, logbooks.js, save.js, php.js) is a line-by-line port of the website's PHP rules; `src/auth.js` (sessions, sign-in, signatures, first account), `src/oidc.js` (Entra ID), `src/store/common.js` (audit diff and hash chain); both stores (SQLite, SQL Server) give the rules one transaction with an application lock.
- SQL Server: `sql/03_upgrade_b80.sql` (safe to run twice) and `01_schema.sql` add `eqms.api_signature`, `eqms.api_audit`, schema `eqms_rt` (`api_session`, `api_sso_code`), the `event` column of `api_session_log`, views `server_audit_trail` and `server_signatures`, triggers and grants (`eqms_api` cannot update `api_audit` or delete signatures; auditors and readers cannot read `eqms_rt`).
- App: the website's server patches are part of the app (passwords and signatures checked on the server, refusals explained, entries of two people put together); every request carries the computer's clock and whether the person was active; Sign in with Microsoft; Audit trail, Server audit trail tab (rows, Verify the chain, Signature register, CSV).
- Tests: the website's PHP suites (230 and 17 checks) pass against the Node server on SQLite and SQL Server; `server/test/api_test.js` 77 checks; `pw_b80.py` 26 checks in the browser with a stand-in identity provider.
- Open items for phase 1: SCIM provisioning from Entra ID; step-up re-authentication with Entra ID for signatures; per-site scoping is phase 2; the PHP record store of the website keeps its own rules (no server audit table) until the website moves to the Node server.
