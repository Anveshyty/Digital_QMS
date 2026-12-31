# UAT: move of sqlcloudly.com to the Node.js server on Hostinger (b81)
import openpyxl, copy
OUT = '/home/claude/eqms/out/eQMS_UAT_test_cases.xlsx'
wb = openpyxl.load_workbook(OUT); ws = wb['Test cases']; last = ws.max_row
st = [copy.copy(ws.cell(row=last, column=c)._style) for c in range(1, 10)]
n = int(ws.cell(row=last, column=1).value.split('-')[1])
M = 'Hosting (Hostinger)'
C = [
(M, 'Website answers from the Node.js server', 'Open https://sqlcloudly.com/api/health.', 'ok true, store sqlite, the number of records; the home page, About, Contact and Terms open as before.'),
(M, 'Records moved from MySQL', 'Open eqms-import.log in the private folder (eqms-data) on the hosting account.', 'It names the MySQL database, the counts of records, earlier versions and logs, says records match and earlier versions match, and that the MySQL database was only read.'),
(M, 'Same password after the move', 'Sign in with an account that existed on the PHP website, with its old password.', 'Signed in; the records, documents and logs entered before the move are there.'),
(M, 'Audit trail starts at the move', 'As Head of QA open Audit trail, Server audit trail, then press Verify the chain.', 'One imported row per record (Move from the website record store), and the chain is intact.'),
(M, 'Import runs once', 'Restart the app in hPanel (or build again).', 'The server log says Import from MySQL skipped; no record is copied twice.'),
(M, 'Records survive a new build', 'Save a record, build the website again from a new archive, then sign in.', 'The record is still there: the SQLite file is in eqms-data, outside the build folder and public_html.'),
(M, 'Private files not served', 'Open https://sqlcloudly.com/package.json, /src/server.js, /server/api.php, /.git/config and /eqms-data/eqms.sqlite.', 'Not found or Forbidden for each.'),
(M, 'Single-file copies open the real sign-in', 'Open https://sqlcloudly.com/eQMS.html.', 'The browser is sent to https://sqlcloudly.com/ and the sign-in page.'),
(M, 'Markdown and MCP for agents', 'Request / with Accept: text/markdown, and POST tools/call search_modules to /mcp.', 'The Markdown home page; a JSON-RPC answer listing the matching modules.'),
(M, 'Address of the person in the logs', 'Try to sign in with a wrong password while sending a made-up X-Forwarded-For header.', 'The sign-in log records the real address of the computer (EQMS_PROXY_HOPS=1), not the made-up one.'),
]
for i, (mod, t, s, e) in enumerate(C):
    for c, v in enumerate(['TC-%04d' % (n + 1 + i), mod, t, s, e, None, None, None, None]):
        cell = ws.cell(row=last + 1 + i, column=c + 1); cell.value = v; cell._style = copy.copy(st[c])
new_last = last + len(C)
for row in wb['Summary'].iter_rows():
    for c in row:
        if isinstance(c.value, str) and str(last) in c.value: c.value = c.value.replace(str(last), str(new_last))
wb.save(OUT); print('cases', new_last - 1, 'added', len(C))
