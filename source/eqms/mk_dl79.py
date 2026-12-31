import re, base64
S='/home/claude/eqms/'
t=open('/tmp/dl_b75_page.html').read()
def rep(a,b):
    global t
    assert t.count(a)==1,a; t=t.replace(a,b)
rep("1353 test cases","1391 test cases")
rep("document templates with review, QA approval, release, revision and periodic review, and the checks","document templates with review, QA approval, release, revision and periodic review, the demo version with every account on the sign-in page, eBMR and eBPR designed by AI from a draft BMR or BPR (uploaded or pushed from DMS) with the bill of materials mapped from approved records, native Word editing of draft documents and templates, and the checks")
rep("87 collections, 1,665 columns with their SQL Server types","102 views, 1,967 columns with their SQL Server types")
rep("106 relational views","108 relational views")
rep('<button type="button" id="b1">Download</button></div>\n','<button type="button" id="b1">Download</button></div>\n<div class="f"><div><b>eQMS_demo.html</b><span>The demo version: example data in every module, all masters and master data, and the 55 demo accounts listed on the sign-in page. Press Sign in on any account (password Sign@2026; superadmin Super@2026). A yellow bar shows who is signed in, with Switch user. Nothing is kept after the page is reloaded or closed.</span></div><button type="button" id="b8">Download</button></div>\n')
rep('const S5="','const DM="";\nconst SD="";\nconst S5="')
rep("document.getElementById('b7').addEventListener('click',()=>save('eQMS_data_dictionary.xlsx',S5));","document.getElementById('b7').addEventListener('click',()=>save('eQMS_data_dictionary.xlsx',S5));\ndocument.getElementById('b8').addEventListener('click',()=>save('eQMS_demo.html',DM));\ndocument.getElementById('b9').addEventListener('click',()=>save('eQMS_sample_draft_BMR_BPR.zip',SD));")
rep('<button type="button" id="b7">Download</button></div>\n','<button type="button" id="b7">Download</button></div>\n<div class="f"><div><b>eQMS_sample_draft_BMR_BPR.zip</b><span>Three draft batch records to try the AI designer in eBMR and eBPR, Design from draft (AI): a Word BMR for LIQ on line L1V (its bill of materials is still a draft, so it is linked when QA approves it), a PDF BMR for the media fill on L2P (mapped to the effective bill of materials) and a Word BPR for vial packaging on PK1.</span></div><button type="button" id="b9">Download</button></div>\n')
F={'H':'out/eQMS.html','DM':'out/eQMS_demo.html','SD':'out/eQMS_sample_draft_BMR_BPR.zip','X':'out/eQMS_UAT_test_cases.xlsx','S1':'out/eQMS_SQLServer_schema.sql','S2':'out/eQMS_SQLServer_example_data.sql','S3':'out/eQMS_example.sqlite','S4':'out/eqms-server.zip','S5':'out/eQMS_data_dictionary.xlsx'}
for k,f in F.items():
    b=base64.b64encode(open(S+f,'rb').read()).decode()
    t,n=re.subn(r'const '+k+r'="[A-Za-z0-9+/=]*";', lambda m: 'const '+k+'="'+b+'";', t)
    assert n==1,k
open(S+'dl/page.html','w').write(t); print(len(t))
h=open(S+'out/eQMS.html').read(); assert h.count('<title>eQMS</title>')==1
open(S+'host/eqms_clean.html','w').write(h.replace('<title>eQMS</title>','<title>eQMS</title><script>window.EQMS_SHARED=true;</script>',1)); print('host ok')
