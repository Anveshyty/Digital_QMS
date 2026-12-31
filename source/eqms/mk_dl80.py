import re, base64
S = '/home/claude/eqms/'
t = open(S + 'dl/page.html').read()
def rep(a, b):
    global t
    assert t.count(a) == 1, a; t = t.replace(a, b)
rep("1391 test cases", "1415 test cases")
rep("102 views, 1,967 columns with their SQL Server types", "106 views and tables, 2,032 columns with their SQL Server types")
rep("The production package: the eQMS server (Node.js 22) with sign-in on the server, version checks,",
    "The production package: the eQMS server (Node.js 22), which from b80 decides every GxP step itself (permissions, workflow steps, separation of duties, signature passwords checked on the server and bound to what was signed, its own hash-chained audit trail with the server's time, bcrypt passwords, idle sign-out, a clock check and Sign in with Microsoft), with version checks,")
rep("and Docker set-up. Start with README.md.", "and Docker set-up. Existing databases: run sql/03_upgrade_b80.sql before starting the b80 server. Start with README.md.")
F = {'H': 'out/eQMS.html', 'DM': 'out/eQMS_demo.html', 'SD': 'out/eQMS_sample_draft_BMR_BPR.zip', 'X': 'out/eQMS_UAT_test_cases.xlsx', 'S1': 'out/eQMS_SQLServer_schema.sql', 'S2': 'out/eQMS_SQLServer_example_data.sql', 'S3': 'out/eQMS_example.sqlite', 'S4': 'out/eqms-server.zip', 'S5': 'out/eQMS_data_dictionary.xlsx'}
for k, f in F.items():
    b = base64.b64encode(open(S + f, 'rb').read()).decode()
    t, n = re.subn(r'const ' + k + r'="[A-Za-z0-9+/=]*";', lambda m: 'const ' + k + '="' + b + '";', t)
    assert n == 1, k
open(S + 'dl/page.html', 'w').write(t); print(len(t))
h = open(S + 'out/eQMS.html').read(); assert h.count('<title>eQMS</title>') == 1
open(S + 'host/eqms_clean.html', 'w').write(h.replace('<title>eQMS</title>', '<title>eQMS</title><script>window.EQMS_SHARED=true;</script>', 1)); print('host ok')
