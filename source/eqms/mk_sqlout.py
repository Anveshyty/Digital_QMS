# exports the SQLite file and the SQL Server scripts from the app with the example data (signed, as Head of QA)
exec(open('/home/claude/eqms/h54.py').read())
import shutil
OUTS={'sb-x-sqlite':'out/eQMS_example.sqlite','sb-x-ddl':'out/eQMS_SQLServer_schema.sql','sb-x-data':'out/eQMS_SQLServer_example_data.sql'}
def body(pg):
    signin(pg,'headqa'); nav(pg,'SQL database'); pg.wait_for_timeout(4000)
    for bid,dst in OUTS.items():
        fill(pg,'#sb-why','Example database for the eQMS downloads page')
        with pg.expect_download(timeout=120000) as d:
            pg.locator('#'+bid).click(); pg.wait_for_timeout(400); sign(pg,comment='Example database extract')
        d.value.save_as(S+'/'+dst); ok(os.path.getsize(S+'/'+dst)>1000,'exported '+dst+' '+str(os.path.getsize(S+'/'+dst)))
import os
run(body)
