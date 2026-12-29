exec(open('/home/claude/eqms/h54.py').read())
def msg(pg): return pg.evaluate("()=>window.__comp.state.bpMsg||''")
def body(pg):
    signin(pg,'arao'); nav(pg,'eBMR and eBPR')
    for t in ['Process orders (ERP)','Material lots','Equipment status','Batch records','Master records','Dashboard']:
        click(pg,t); pg.wait_for_timeout(300); print(t, '|', txt(pg,'body')[:0])
    click(pg,'Process orders (ERP)'); print(pg.inner_text('body')[pg.inner_text('body').find('Process orders from the ERP'):][:600])
    click(pg,'Material lots'); b=pg.inner_text('body'); print(b[b.find('Material lots\n'):][:900])
    click(pg,'Equipment status'); b=pg.inner_text('body'); print(b[b.find('Equipment status for'):][:900])
    click(pg,'Batch records'); b=pg.inner_text('body'); print(b[b.find('Steps\n'):][:300])
run(body)
