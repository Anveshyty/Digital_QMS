# eQMS server

The eQMS app with a central database: a Node.js service that serves the app, signs users in, and keeps every record in Microsoft SQL Server.

```
Browser (eQMS app) ──HTTPS──> reverse proxy (IIS / nginx) ──> eqms server (Node.js 22, port 8080) ──> SQL Server (database eqms)
```

## What is in the database

| Object | What it holds |
|---|---|
| `eqms.record_store` | One row per record, plus one per audit trail entry. Each row has a version, the time and user of the last change, and a change sequence number. The table is system-versioned. |
| `eqms.record_store_history` | Every earlier version of every row, kept by SQL Server (21 CFR 11.10(e), EU GMP Annex 11 §9). |
| `eqms.api_write_log` | Every write through the server: user, time, record, version and client address. Append-only. |
| `eqms.api_session_log` | Every sign-in, failure and sign-out. Append-only. |
| `eqms.api_mail_log` | Every email of sign-in details: who sent it, to which login and address, when, and whether the mail server accepted it. The message text and the password are never stored. Append-only. (created by `01_schema.sql` from b74; `03_upgrade_b74.sql` adds it to older databases) |
| `eqms.<table>` views | 101 relational views: 89, one per module collection (for example `eqms.deviations`, `eqms.capa`, `eqms.change_controls`, `eqms.action_items`, `eqms.effectiveness_verifications`, `eqms.users`, `eqms.password_reset_requests`, `eqms.batch_records`, `eqms.material_lots`, `eqms.process_orders`, `eqms.file_store`), plus `audit_trail`, `e_signatures`, `record_history`, `master_values`, `record_versions`, `document_comments` and `v_open_records`, and from b74 `document_visibility`, `documents_effective`, `document_comments_effective`, `record_history_auditor` and `document_renditions`. |

**Rules enforced in the database:**
- Rows in `record_store` cannot be deleted (a trigger refuses it). The app marks a record deleted by writing a new version.
- Audit trail entries cannot be changed. The server refuses the write, and the history table would keep the original anyway.
- The application login is a member of `eqms_api`. It can read, insert and update only. `DELETE` is denied on the whole schema.
- **Document visibility (b74):** members of `eqms_auditor` (for example an inspector given database access) read effective document versions only, through `documents_effective`, `document_comments_effective` and `record_history_auditor`. `SELECT` is denied to them on `record_store`, its history, `documents`, `document_comments`, `record_history`, `record_versions`, `users`, `password_reset_requests`, `file_store` and the server logs. `eqms_reader` (internal QA) still reads everything.

**Other rules:**
- **Document visibility on the server (b74):** `GET /api/docs` sends viewer-only and external accounts effective document versions only (and versions whose read and understood training they are assigned), with the register order to match, and never another person's password hash. Such accounts cannot write document versions, other people's accounts or roles; a refused write is answered 403 and recorded in `api_session_log`. People who work on documents (Raise, Review, QA approval, Document controller, Edit, administrators) receive everything, as before.
- **Version checks:** every write carries the version it was based on. If someone else saved the record in between, the write is refused, and the app shows the newer version and tells the user.
- **Sign-in:**
  - Checked on the server against the password hashes the app keeps.
  - Five failures lock the login for 15 minutes, and an account locked in eQMS stays locked.
  - Sessions are signed tokens that end after 8 hours (`EQMS_SESSION_MINUTES`) or at sign-out.
  - Nothing is sent to the browser before sign-in.
  - An account cannot sign in before its joining date, or with a temporary password whose validity (1 to 7 days, set by the super administrator) has ended. The server refuses both with a clear message.
- **Forgot your password:** the sign-in page sends the request to `POST /api/reset-request` (no session needed). The server gives the same answer for every login ID, allows three requests per login ID a day and ten an hour per computer, and stores the request for the super administrator, who resets the password with an electronic signature.
- **Email of sign-in details (optional):** set the `EQMS_SMTP_*` values in `.env` (host, port, secure, user, password, from, TLS check). With them set, the super administrator can send a new user's login ID, joining date and, if chosen, the temporary password from the app (`POST /api/mail`, super administrator only). Without them, the app offers Copy and the user's own mail program instead. Sending the password by email is optional; many sites send the login ID by email and give the password in person or by phone.
- **ERP interface for process orders (optional):** set `EQMS_ERP_KEY` in `.env` to a long random value and give it to the SAP (or other ERP) team. The ERP sends released process orders to `POST /api/erp/process-orders` with the header `x-eqms-erp-key`. Body: `{ "orders": [ { "processOrder": "1000045821", "productCode": "APS", "line": "L2P", "batch": "APS-L2P-004-26", "quantity": 25000, "unit": "syringes", "startDate": "2026-12-12", "source": "SAP S/4HANA" } ] }`, up to 200 orders per call. The answer lists the orders created and those rejected (duplicate, missing field, quantity not above zero). An order waits in eQMS, eBMR and eBPR, Process orders, until QA releases it with a signature; only then is the executable batch record created from the effective master record of the product code and line. Writes are logged in `api_write_log` as `(erp)`. Without the key the interface is off. In SAP this is usually an outbound call from the process order release (for example a BAdI or an integration flow in SAP Integration Suite); the CSV import on the same page is the manual fallback.
- **AI assistant brain (optional):** set `ANTHROPIC_API_KEY` in `.env` and the AI assistant page uses Claude through `POST /api/agent/llm`. The key stays on the server; the browser never sees it. The app sends the conversation and the tool registry; Claude asks for tools, the app runs them with the signed-in person's permissions and sends the results back, at most the configured number of tool calls per request. Settings: `EQMS_AI_MODEL` (default `claude-sonnet-5-5`), `EQMS_AI_MAX_TOKENS` (2048), `EQMS_AI_RATE` (requests per account per hour, 120), `EQMS_AI_TIMEOUT_MS` (60000) and `EQMS_AI_URL` to go through your own gateway. Each call is logged on the console with the account, status, time and tokens; every request, tool call, draft and reminder is also in the eQMS audit trail. Without the key, or when the AI service fails, the app answers with its built-in planner. The assistant never approves, signs, releases, closes or deletes: drafts are reviewed and signed by a person.
- **PDF renditions with LibreOffice (optional):** set `EQMS_SOFFICE` to the soffice program (for example `/usr/bin/soffice`; in Docker build with `--build-arg WITH_LIBREOFFICE=true`, which also installs the Carlito, Caladea, Liberation and Noto fonts). The app then sends uploaded Word, Excel, PowerPoint, OpenDocument and RTF files to `POST /api/convert` and stores LibreOffice's PDF as the rendition, with real text and the layout of the original; old .doc, .xls and .ppt files are converted too. At most `EQMS_CONVERT_MAX` (2) conversions run at a time, each limited to `EQMS_CONVERT_TIMEOUT` ms (90000) and 20 MB; temporary files are removed at once. Install the fonts your documents use on the server, and qualify the conversion (IQ/OQ) before GxP use. Without `EQMS_SOFFICE` the app lays the pages out in the browser.
- **Reminders by email (optional):** with `EQMS_SMTP_HOST` set, a reminder made by the AI assistant is also emailed to the person when their account has an email address (`POST /api/agent/notify`); otherwise it stays in eQMS.
- **Uploaded files:** the content of every uploaded file (attachments, DMS documents, vendor documents, deviation and investigation files, printout scans) is kept in `record_store` as parts of 192 KB (collection `fsBin`, view `eqms.file_store` lists file, part, size and SHA-256). The app checks the SHA-256 every time a file is opened. The limit is 20 MB per file (10 MB for vendor documents); large saves are sent in batches of about 6 MB, within the 25 MB request limit.

## Option A: Docker (one host)

1. Install Docker and Docker Compose.
2. In this folder, copy `.env.example` to `.env` and set the three passwords and the secret.
3. Start everything:
   ```
   docker compose up -d
   ```
   This starts SQL Server 2022 and creates the `eqms` database and the login `eqms_app` (`sql/init.sh`), then starts the server on port 8080.
4. Open `http://<host>:8080`. Sign in as `superadmin` with `Super@2026` and set your own password. The starting password works only while the database has no user accounts.
5. Set up the system in Administration: starter packs, then import users and masters.

## Option B: your SQL Server and a Windows or Linux server

1. **Database.** On SQL Server 2016 SP1 or later (or Azure SQL Database), create a database `eqms`, then run, in this order:
   ```
   sqlcmd -S <server> -d eqms -b -i sql/01_schema.sql
   sqlcmd -S <server> -d eqms -b -i sql/02_views.sql
   ```
2. **Login.** Create a login and user for the service, and add the user to the role `eqms_api`.
3. **Service.** Install Node.js 22 LTS, then in this folder run:
   ```
   npm ci --omit=dev
   ```
4. **Settings (environment variables):**
   ```
   EQMS_DB=mssql
   MSSQL_SERVER=<host>
   MSSQL_PORT=1433
   MSSQL_DATABASE=eqms
   MSSQL_USER=<login>
   MSSQL_PASSWORD=<password>
   MSSQL_ENCRYPT=true
   MSSQL_TRUST_CERT=false
   EQMS_SECRET=<64 random hex characters>
   PORT=8080
   ```
5. **Run.** Start with `npm start`. Run it as a Windows service (NSSM) or a systemd unit.
6. **HTTPS.** Put IIS (URL Rewrite plus ARR) or nginx in front with HTTPS. Do not expose port 8080 directly.

## One Windows PC with SQL Server Express

The separate kit `eQMS-SQLExpress-Kit.zip` installs SQL Server 2025 Express (free, 50 GB per database), this server and scheduled, verified backups with encrypted copies in Google Drive, in one PowerShell script (`Setup-eQMS.ps1`). The scripts were run against SQL Server 2025 Express (17.0.5075.4).

## Evaluation without SQL Server

```
npm ci
EQMS_DB=sqlite npm start
```

This keeps the database in `data/eqms.sqlite`, with the same tables, history, append-only rules and views. `npm test` runs the API checks on a temporary SQLite file.

## Moving data in

- **From the downloaded file or the hosted link:** in the app, open SQL database and download the SQLite database (a signed export). Then sign in here as superadmin and use **Restore from a SQLite file** on the same page. Every record is written to the server with your name and a new version.

## Operations

- **Backups:** full backup daily and log backups every 15 minutes (recovery model FULL). Test a restore every quarter.
- **Time:** the server stores UTC times (`changed_at`). Keep the database host and the app server on NTP.
- **Health:** `GET /api/health` returns the store and the row count. Use it for monitoring.
- **Upgrades:** replace `public/eqms.html` and `src/`, then restart. The tables do not change between app versions, because each record is stored as JSON. Only `02_views.sql` is regenerated when modules add fields. A database set up before b74 runs `sql/03_upgrade_b74.sql` once, and one set up before b75 runs `sql/03_upgrade_b75.sql` once (views and permissions only; b75 adds the audit trail dispositions and detection rules, and the document templates with their sections and layout); the SQLite evaluation store recreates its views at every start.

## Validation notes

- **Records the server cannot vouch for:** the app checks the e-signature password in the browser, against the hash held in the database. The server signs users in and records who wrote every row, but it does not separately re-check each signature. Cover this in the risk assessment, or add server-side signature verification before GxP use.
- **Typed view columns:** these use `TRY_CONVERT`. A value that does not convert shows as NULL; the original text stays in `record_store.body`.
