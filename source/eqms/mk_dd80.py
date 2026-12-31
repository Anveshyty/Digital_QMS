# data dictionary for b80: the server's security tables and views (sessions, signatures, server audit trail) and their rules
import openpyxl, copy, re
OUT = '/home/claude/eqms/out/eQMS_data_dictionary.xlsx'
wb = openpyxl.load_workbook(OUT); T = wb['Tables']; C = wb['Columns']; R = wb['Rules']
tst = [copy.copy(T.cell(row=2, column=i)._style) for i in range(1, 8)]
cst = [copy.copy(C.cell(row=2, column=i)._style) for i in range(1, 8)]
rst = [copy.copy(R.cell(row=2, column=i)._style) for i in range(1, 4)]
TABLES = [
 ('Server security', 'eqms.api_audit', '(server)', 'Table, one row per change saved through the server; append-only, hash-chained', 'audit_id', None,
  [('audit_id', 'BIGINT', 'Yes'), ('at', 'DATETIME2(3)', None), ('user_login', 'NVARCHAR(100)', None), ('user_name', 'NVARCHAR(200)', None), ('doc_id', 'NVARCHAR(450)', None), ('coll', 'NVARCHAR(100)', None), ('record_id', 'NVARCHAR(400)', None), ('version', 'INT', None), ('action', 'NVARCHAR(20)', None), ('changes', 'NVARCHAR(MAX) JSON', None), ('signature_ids', 'NVARCHAR(400)', None), ('client_ip', 'NVARCHAR(64)', None), ('prev_hash', 'CHAR(64)', None), ('row_hash', 'CHAR(64)', None)]),
 ('Server security', 'eqms.api_signature', '(server)', 'Table, one row per password check for an electronic signature; never deleted, final once used', 'signature_id', None,
  [('signature_id', 'BIGINT', 'Yes'), ('at', 'DATETIME2(3)', None), ('signer_login', 'NVARCHAR(100)', None), ('signer_name', 'NVARCHAR(200)', None), ('session_login', 'NVARCHAR(100)', None), ('client_ip', 'NVARCHAR(64)', None), ('token_hash', 'CHAR(64)', None), ('method', 'NVARCHAR(10)', None), ('used_at', 'DATETIME2(3)', None), ('doc_id', 'NVARCHAR(450)', None), ('meaning', 'NVARCHAR(400)', None), ('entry_sha256', 'CHAR(64)', None), ('signed_docs', 'NVARCHAR(MAX) JSON', None)]),
 ('Server security', 'eqms_rt.api_session', '(server)', 'Table, one row per open session (not GxP data; removed when it ends)', 'token_hash', None,
  [('token_hash', 'CHAR(64)', 'Yes'), ('user_login', 'NVARCHAR(100)', None), ('password_hash', 'NVARCHAR(100)', None), ('created_at', 'DATETIME2(3)', None), ('last_seen', 'DATETIME2(3)', None), ('expires_at', 'DATETIME2(3)', None), ('client_ip', 'NVARCHAR(64)', None), ('via', 'NVARCHAR(10)', None)]),
 ('Server security', 'eqms_rt.api_sso_code', '(server)', 'Table, one-time single sign-on codes (two minutes)', 'code_hash', None,
  [('code_hash', 'CHAR(64)', 'Yes'), ('user_login', 'NVARCHAR(100)', None), ('expires_at', 'DATETIME2(3)', None), ('client_ip', 'NVARCHAR(64)', None)]),
 ('Server security', 'eqms.server_audit_trail', '(server)', 'View of eqms.api_audit for QA and auditors', 'audit_id', None,
  [('audit_id', 'BIGINT', 'Yes'), ('at_utc', 'DATETIME2(3)', None), ('user_login', 'NVARCHAR(100)', None), ('user_name', 'NVARCHAR(200)', None), ('doc_id', 'NVARCHAR(450)', None), ('collection', 'NVARCHAR(100)', None), ('record_id', 'NVARCHAR(400)', None), ('version', 'INT', None), ('action', 'NVARCHAR(20)', None), ('changes', 'NVARCHAR(MAX) JSON', None), ('signature_ids', 'NVARCHAR(400)', None), ('client_ip', 'NVARCHAR(64)', None), ('prev_hash', 'CHAR(64)', None), ('row_hash', 'CHAR(64)', None)]),
 ('Server security', 'eqms.server_signatures', '(server)', 'View of eqms.api_signature without session tokens', 'signature_id', None,
  [('signature_id', 'BIGINT', 'Yes'), ('password_checked_at_utc', 'DATETIME2(3)', None), ('signer_login', 'NVARCHAR(100)', None), ('signer_name', 'NVARCHAR(200)', None), ('session_login', 'NVARCHAR(100)', None), ('method', 'NVARCHAR(10)', None), ('used_at_utc', 'DATETIME2(3)', None), ('log_entry', 'NVARCHAR(450)', None), ('meaning', 'NVARCHAR(400)', None), ('entry_sha256', 'CHAR(64)', None), ('signed_docs', 'NVARCHAR(MAX) JSON', None), ('client_ip', 'NVARCHAR(64)', None)]),
]
have = {r[1].value for r in T.iter_rows(min_row=2)}
for mod, view, coll, storage, key, final, cols in TABLES:
    if view in have: continue
    T.append([mod, view, coll, storage, key, len(cols), final]); rr = T.max_row
    for j in range(7): T.cell(row=rr, column=j + 1)._style = copy.copy(tst[j])
    for i, (name, typ, k) in enumerate(cols):
        C.append([view, i + 1, name, typ, '(column of the table)', k, 'b80: server security']); rr = C.max_row
        for j in range(7): C.cell(row=rr, column=j + 1)._style = copy.copy(cst[j])
T.auto_filter.ref = 'A1:G%d' % T.max_row; C.auto_filter.ref = 'A1:G%d' % C.max_row
RULES = [
 ('Permissions, workflow steps and separation of duties are decided by the server', 'Server (src/policy): every row of every save is checked against the roles of the person signed in, the allowed next states of the record, the permission that each decision needs, who did what in the record, the author and reviewer rules, the training and equipment rules and the logbook rules. A refused row is not saved; the reason is returned and the attempt is logged in api_write_log as refused.', '21 CFR 11.10(d), (f), (g); EU GMP Annex 11 sections 12 and 14'),
 ('Signature passwords are checked by the server, and one check gives one signature, bound to what was signed', 'Server: POST /api/sign checks the password (bcrypt) and writes eqms.api_signature; saving the Signed log entry uses that row up within 10 minutes and records its meaning and SHA-256, and the records saved with it (id, version, SHA-256) in signed_docs. A used signature cannot be changed; signatures are never deleted.', '21 CFR 11.50, 11.70, 11.100, 11.200; EU GMP Annex 11 section 14'),
 ('The server writes its own audit trail, with its own time', 'Server: one row of eqms.api_audit per change, in the same transaction as the change: server UTC time, the person signed in, record, version, action, each field changed (old and new value; passwords hidden) and the signatures used. Append-only (trigger and DENY UPDATE); each row carries the SHA-256 of the row before it; GET /api/audit/verify recomputes the chain.', '21 CFR 11.10(e); EU GMP Annex 11 section 9; WHO TRS 1033 Annex 4'),
 ('Passwords are kept only on the server, as bcrypt hashes', 'Server: the app sends the SHA-256 of a new password once; the server keeps bcrypt(SHA-256), refuses the published passwords and the last three, and never sends a hash back (pwH shows "server").', '21 CFR 11.300'),
 ('Sessions end when idle, at their end time, on deactivation or a password reset', 'Server: eqms_rt.api_session keeps the hash of the token, the account hash at sign-in, the last activity and the end time; EQMS_IDLE_MINUTES (15), EQMS_SESSION_MINUTES (480), optional EQMS_SINGLE_SESSION. Five wrong passwords per login ID, or thirty per address, lock for 15 minutes.', '21 CFR 11.10(d), 11.300(d); EU GMP Annex 11 section 12'),
 ('The clock of the computer must agree with the server', 'Server: saves and signatures from a computer whose clock is more than EQMS_MAX_SKEW_SECONDS (300) off are refused, so the times the app writes are right.', 'EU GMP Annex 11 section 9; WHO TRS 1033 Annex 4'),
 ('Single sign-on with Microsoft Entra ID (option)', 'Server: OpenID Connect authorization code flow with PKCE; the ID token is checked (RS256 key of the provider, issuer, audience, expiry, nonce, optionally MFA); the company account is matched to the eQMS account email or sso field; the browser gets a one-time code only. Electronic signatures still need the eQMS password.', '21 CFR 11.300; EU GMP Annex 11 section 12'),
]
for rule in RULES:
    if any(r[0].value == rule[0] for r in R.iter_rows(min_row=2)): continue
    R.append(list(rule)); rr = R.max_row
    for j in range(3): R.cell(row=rr, column=j + 1)._style = copy.copy(rst[j])
nviews = T.max_row - 1; ncols = C.max_row - 1
for row in wb['Read me'].iter_rows():
    for cell in row:
        if isinstance(cell.value, str): cell.value = re.sub(r'\b\d+ views, [\d,]+ columns', f'{nviews} views and tables, {ncols:,} columns', cell.value)
wb.save(OUT); print('tables', nviews, 'columns', ncols, 'rules', R.max_row - 1)
