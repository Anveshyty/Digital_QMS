# UAT: audit trail review and document templates (b76)
import openpyxl, copy
OUT = '/home/claude/eqms/out/eQMS_UAT_test_cases.xlsx'
wb = openpyxl.load_workbook(OUT); ws = wb['Test cases']; last = ws.max_row
st = [copy.copy(ws.cell(row=last, column=c)._style) for c in range(1, 10)]
n = int(ws.cell(row=last, column=1).value.split('-')[1])
C = [
('Demo version', 'Demo accounts on the sign-in page', 'Open eQMS_demo.html (or the hosted demo).', 'Beside the sign-in form, Demo accounts lists 14 Start here accounts with role, department, login ID and what to try, and all 55 accounts in 10 departments; the passwords Sign@2026 and Super@2026 are stated.'),
('Demo version', 'Find an account', 'Search for a name, then filter by department and by role.', 'The list and the count follow the search and filters; Document controller shows kyadav, mdas and nsunkara.'),
('Demo version', 'One-click sign-in', 'Press Sign in on several accounts, including superadmin and the external auditor.', 'Each signs in at once as that account with its own menus and permissions; every one of the 55 accounts works.'),
('Demo version', 'Demo bar and Switch user', 'After signing in, read the yellow bar at the top and press Switch user.', 'The bar names the account, role and department and says nothing is kept after reload; Switch user signs out and returns to the demo accounts.'),
('Demo version', 'Signatures in the demo', 'Sign any step (for example a disposition of an unusual audit trail entry as K. Reddy).', 'The signature panel accepts Sign@2026 and the step is recorded with the manifestation as in the real app.'),
('Demo version', 'All masters', 'As IT administrator open Masters, Master data (Employee, Material, Bill of materials, Master data types), Roles and users, Document types.', '131 or more master lists, 59 employees, 19 materials, 10 roles, 10 document types and seven active master data types: Room, Instrument location, Product, Instrument, Test method, Stability storage condition, Customer and distributor (49 records).'),
('Demo version', 'Linked master data', 'Open New change request (Products) and a new OOS (Test).', 'The six products of the Product master and the eight methods of the Test method master appear in those dropdowns.'),
('Demo version', 'Reset by reload', 'Make a change, then reload the page.', 'The demo returns to its example data; the ordinary example app and the installed app are not affected and keep their own data.')
]
for i, (mod, t, s, e) in enumerate(C):
    for c, v in enumerate(['TC-%04d' % (n + 1 + i), mod, t, s, e, None, None, None, None]):
        cell = ws.cell(row=last + 1 + i, column=c + 1); cell.value = v; cell._style = copy.copy(st[c])
new_last = last + len(C)
for row in wb['Summary'].iter_rows():
    for c in row:
        if isinstance(c.value, str) and str(last) in c.value: c.value = c.value.replace(str(last), str(new_last))
wb.save(OUT); print('cases', new_last - 1, 'added', len(C))
