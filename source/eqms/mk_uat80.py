# UAT: server-side security, enterprise phase 1 (b80)
import openpyxl, copy
OUT = '/home/claude/eqms/out/eQMS_UAT_test_cases.xlsx'
wb = openpyxl.load_workbook(OUT); ws = wb['Test cases']; last = ws.max_row
st = [copy.copy(ws.cell(row=last, column=c)._style) for c in range(1, 10)]
n = int(ws.cell(row=last, column=1).value.split('-')[1])
M = 'Server security'
C = [
(M, 'First account on a new server', 'Install the server on an empty database and open eqms-first-password.txt in the private folder (EQMS_PRIVATE_DIR).', 'The file holds a random temporary password for superadmin, readable by its owner only. Super@2026 is refused. The first sign-in asks for a new password.'),
(M, 'Passwords never reach the browser', 'Sign in as Head of QA and inspect the accounts in the browser (developer tools, network answers).', 'Every account shows pwH "server" and an empty history; the server keeps bcrypt hashes only.'),
(M, 'Published passwords refused', 'As the super administrator set a user password to Sign@2026 or Super@2026.', 'Not saved: This password is published with the app. Choose another one.'),
(M, 'Signature password checked by the server', 'Sign any GMP step with a wrong password, then with the right one.', 'The wrong password is refused and logged on the server (Signature: Wrong password); the right one signs. Five wrong passwords lock the login for 15 minutes.'),
(M, 'A signature cannot be forged', 'Through the API, save an approval or a Signed log entry without first checking the password at POST /api/sign.', 'Refused: This step needs an electronic signature / The server has no password check for this signature.'),
(M, 'One password check, one signature', 'Check the password once and save two signature log entries.', 'The first is saved; the second is refused.'),
(M, 'Signature bound to what was signed', 'Approve a record with a signature, then open Audit trail, Server audit trail, Signature register.', 'The row shows the signer, the meaning (module, kind, text), when it was used, and each record saved with it with its version and SHA-256.'),
(M, 'Workflow steps enforced on the server', 'Through the API move a deviation from Draft straight to Actions, or approve your own protocol.', 'Refused with the reason (cannot go from Draft to Actions; The author cannot give this approval); nothing is saved.'),
(M, 'Refusal explained in the app', 'Change a role as Head of QA (no administrator permission), for example by an edited browser.', 'The app says Not saved: Your role cannot change this account or role, and shows the saved version again.'),
(M, 'Server audit trail', 'Change a record, then open Audit trail, Server audit trail.', 'A row with the server time, the person, the record, version, action, each field changed (old to new) and the signature used; passwords show as (hidden).'),
(M, 'Audit trail cannot be edited', 'As a database user try to update or delete a row of eqms.api_audit, or delete a row of eqms.api_signature.', 'SQL Server refuses (permission denied, trigger).'),
(M, 'Verify the chain', 'Press Verify the chain.', 'The chain of N rows is intact. The check is added to the audit trail. If a row was changed in the database, the row number and record are named.'),
(M, 'Who reads the server audit trail', 'Open Server audit trail as an initiator.', 'Only QA approvers and administrators read the server audit trail.'),
(M, 'Export the server audit trail', 'Press Export as CSV on the rows and on the signature register.', 'CSV files with every column; the export needs the Export permission.'),
(M, 'Idle sign-out', 'Sign in and leave the computer for 15 minutes (EQMS_IDLE_MINUTES).', 'The next action says Your session ended after 15 minutes without activity. Sign in again. Background refreshes do not keep the session open.'),
(M, 'One session per person (option)', 'With EQMS_SINGLE_SESSION=true sign in on two computers.', 'The first session ends; the sign-in log says other session ended.'),
(M, 'Deactivation ends sessions', 'Deactivate an account, or reset its password, while the person is signed in.', 'Their next request is refused: Your session has ended. Sign in again.'),
(M, 'Clock of the computer', 'Set a computer clock 15 minutes wrong and save or sign.', 'The computer is told its clock is 15 minutes ahead (or behind) of the server; nothing is saved.'),
(M, 'Sign in with Microsoft', 'With EQMS_OIDC_* set, press Sign in with Microsoft and sign in with a company account whose address is the eQMS account email.', 'Signed in to eQMS; the sign-in log says single sign-on; the address bar holds no code. Electronic signatures still ask for the eQMS password.'),
(M, 'Unknown company account', 'Sign in with Microsoft with an account that has no eQMS account.', 'The sign-in page says No active eQMS account has the company account ...; the attempt is logged.'),
(M, 'Single sign-on only (option)', 'With EQMS_OIDC_ONLY=true sign in with a password as an employee, then as an external auditor.', 'The employee is told to use Sign in with Microsoft; the external account signs in with its password.'),
(M, 'MFA required (option)', 'With EQMS_OIDC_REQUIRE_MFA=true sign in with an account that did not use MFA.', 'Refused: Multi-factor authentication is required. (Or enforce MFA with Conditional Access in Entra ID.)'),
(M, 'Upgrade an existing SQL Server database', 'Run sql/03_upgrade_b80.sql twice on a b79 database, then start the b80 server.', 'Both runs succeed; earlier fast password hashes are wrapped in bcrypt at start; users sign in with the same passwords.'),
(M, 'Nobody knows the superadmin password', 'Put eqms-reset-superadmin.txt in the private folder.', 'The next request removes it, writes a new temporary password to eqms-first-password.txt, unlocks superadmin and ends its sessions; nothing else changes.')
]
for i, (mod, t, s, e) in enumerate(C):
    for c, v in enumerate(['TC-%04d' % (n + 1 + i), mod, t, s, e, None, None, None, None]):
        cell = ws.cell(row=last + 1 + i, column=c + 1); cell.value = v; cell._style = copy.copy(st[c])
new_last = last + len(C)
for row in wb['Summary'].iter_rows():
    for c in row:
        if isinstance(c.value, str) and str(last) in c.value: c.value = c.value.replace(str(last), str(new_last))
wb.save(OUT); print('cases', new_last - 1, 'added', len(C))
