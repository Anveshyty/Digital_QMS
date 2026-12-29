import re, base64
S='/home/claude/eqms/'
t=open(S+'dl/page.html').read()
def rep(a,b):
    global t
    assert t.count(a)==1,a; t=t.replace(a,b)
rep("1318 test cases","1353 test cases")
rep("101 relational views","106 relational views")
rep("and the SQL Server auditor role), and the checks","and the SQL Server auditor role), the audit trail review with unusual entries found by detection rules, signed dispositions and the audit trail report, document templates with review, QA approval, release, revision and periodic review, and the checks")
F={'H':'out/eQMS.html','X':'out/eQMS_UAT_test_cases.xlsx','S1':'out/eQMS_SQLServer_schema.sql','S2':'out/eQMS_SQLServer_example_data.sql','S3':'out/eQMS_example.sqlite','S4':'out/eqms-server.zip','S5':'out/eQMS_data_dictionary.xlsx'}
for k,f in F.items():
    b=base64.b64encode(open(S+f,'rb').read()).decode()
    t,n=re.subn(r'const '+k+r'="[A-Za-z0-9+/=]*";', lambda m: 'const '+k+'="'+b+'";', t)
    assert n==1,k
open(S+'dl/page.html','w').write(t); print(len(t))
h=open(S+'out/eQMS.html').read(); assert h.count('<title>eQMS</title>')==1
open(S+'host/eqms_clean.html','w').write(h.replace('<title>eQMS</title>','<title>eQMS</title><script>window.EQMS_SHARED=true;</script>',1)); print('host ok')
