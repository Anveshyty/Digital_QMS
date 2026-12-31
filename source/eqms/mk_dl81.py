import re, base64
S = '/home/claude/eqms/'
t = open(S + 'dl/page.html').read()
def rep(a, b):
    global t
    assert t.count(a) == 1, a; t = t.replace(a, b)
rep("1415 test cases", "1425 test cases")
rep("and Docker set-up. Existing databases: run sql/03_upgrade_b80.sql before starting the b80 server. Start with README.md.",
    "and Docker set-up. Existing databases: run sql/03_upgrade_b80.sql before starting the b80 server. From b81 it also runs on Hostinger web hosting (SQLite, entry file src/start.js) and copies the records of the website's PHP store once. Start with README.md.")
F = {'X': 'out/eQMS_UAT_test_cases.xlsx', 'S4': 'out/eqms-server.zip'}
for k, f in F.items():
    b = base64.b64encode(open(S + f, 'rb').read()).decode()
    t, n = re.subn(r'const ' + k + r'="[A-Za-z0-9+/=]*";', lambda m: 'const ' + k + '="' + b + '";', t)
    assert n == 1, k
open(S + 'dl/page.html', 'w').write(t); print(len(t))
