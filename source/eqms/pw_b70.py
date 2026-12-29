# b70: trend and comparison reports (PDF with charts, Excel with native charts) for change control and the quality modules
exec(open('/home/claude/eqms/h54.py').read())
import base64, io, zipfile, datetime
def M(pg): return pg.evaluate("()=>window.__comp.state.rptMsg||''")
def openr(pg):
    nav(pg, 'Reports'); pg.evaluate("()=>{window.__comp.tzCred={};window.__comp.setState({tzOpen:true,tzF:{},tzG:{},rptMsg:''})}"); pg.wait_for_timeout(300)
def last(pg): return pg.evaluate("()=>{const u=window.__comp.tzLastBytes;if(!u)return '';let s='';for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)}")
def gen(pg, fmt, login='headqa', pw='Sign@2026', purpose='Trend review'):
    pg.evaluate("()=>{window.__comp.tzLastBytes=null}")
    if fmt: sel(pg, '#tz-fmt', fmt)
    if purpose: sel(pg, '#tz-pur', purpose)
    fill(pg, '#tz-id', login); fill(pg, '#tz-pw', pw); click(pg, 'Generate the trend report'); pg.wait_for_timeout(1200)
def body(pg):
    signin(pg, 'headqa'); nav(pg, 'Reports')
    ok(pg.locator('button', has_text='Open the trend report').count() == 1, 'trend report card on the Reports page')
    click(pg, 'Open the trend report'); pg.wait_for_timeout(300)
    t = txt(pg)
    ok('Raised in the period' in t and 'Closed in the period' in t and 'Quality impacting, raised in the period' in t and 'Cancelled, withdrawn or rejected in the period' in t, 'preview shows raised, closed, cancelled and quality impacting')
    ok('Open at the end of the period' in t and 'Overdue at the end of the period' in t and 'Closed on time (%)' in t, 'preview shows open, overdue and on-time closure')
    ok('Emergency changes raised' in t and 'Changes with regulatory impact raised' in t, 'change control measures shown by default')
    ok('previous period' in t and 'same period last year' in t, 'comparison periods named')
    T = pg.evaluate("()=>window.__comp.tzBuild({mod:'cc',per:'This year',unit:'Month'})")
    m = {x['label']: x for x in T['metrics']}
    ids = pg.evaluate("()=>window.__comp.state.ncReqs.map(r=>window.__comp.cxN(r)).map(r=>[r.id,r.on,r.status])")
    yr = str(datetime.date.today().year)
    exp = len([r for r in ids if r[1].endswith(yr)])
    ok(m['Raised in the period']['cur'] == exp, 'raised this year matches the records', [m['Raised in the period'], ids])
    ok(m['Closed in the period']['cur'] == len([r for r in ids if r[2] == 'Closed']), 'closed this year matches', m['Closed in the period'])
    ok(m['Open at the end of the period']['cur'] == len([r for r in ids if r[2] not in ('Closed', 'Withdrawn', 'Rejected')]), 'open at end matches', m['Open at the end of the period'])
    ok(len(T['buckets']) == 12 and T['buckets'][0]['label'].startswith('Jan'), 'trend by month has 12 months', [b['label'] for b in T['buckets']])
    ok(any(b['dim'] == 'Risk classification' for b in T['breakdown']) and any(b['dim'] == 'Department' for b in T['breakdown']), 'breakdowns by classification and department')
    # cancelled: withdraw one change in state and check the count
    pg.evaluate("()=>{const c=window.__comp;const t=c.lbFmt(new Date());c.setState({ncReqs:c.state.ncReqs.map(r=>r.id!=='CC-2026-0151'?r:Object.assign({},r,{status:'Withdrawn',hist:(r.hist||[]).concat([{when:t,who:'Head of QA',text:'Withdrawn in the test.'}])}))})}")
    T2 = pg.evaluate("()=>window.__comp.tzBuild({mod:'cc',per:'This year',unit:'Month'})")
    m2 = {x['label']: x for x in T2['metrics']}
    ok(m2['Cancelled, withdrawn or rejected in the period']['cur'] == 1 and m2['Open at the end of the period']['cur'] == m['Open at the end of the period']['cur'] - 1, 'a withdrawn change counts as cancelled, not open', m2['Cancelled, withdrawn or rejected in the period'])
    # quarter and custom period with previous period
    openr(pg); sel(pg, '#tz-unit', 'Quarter'); sel(pg, '#tz-per', 'Custom range'); fill(pg, '#tz-from', yr + '-07-01'); fill(pg, '#tz-to', yr + '-12-31')
    t = txt(pg)
    ok('Q3 ' + yr in t and 'Q4 ' + yr in t, 'trend by quarter', t[-600:])
    ok('previous period 01 Jan ' + yr + ' to 30 Jun ' + yr in t, 'custom range compared with the period of the same length before it')
    fill(pg, '#tz-from', yr + '-12-31'); fill(pg, '#tz-to', yr + '-07-01')
    has(pg, 'The end of the period is before its start.', 'period end before start refused')
    openr(pg); sel(pg, '#tz-per', 'Last quarter'); T3 = pg.evaluate("()=>{const c=window.__comp;const R=c.tzRange({per:'Last quarter'});return [c.lbFmt(R.a),c.lbFmt(R.b),c.lbFmt(R.pa),c.lbFmt(R.pb),c.lbFmt(R.la),c.lbFmt(R.lb)]}")
    ok(T3[0].startswith('01') and T3[2].startswith('01') and T3[4][-4:] == str(int(T3[0][-4:]) - 1), 'last quarter: previous quarter and same quarter last year', T3)
    # every module
    for k, lab, word in [('dvr', 'Deviations', 'Repeat deviations raised'), ('crr', 'CAPA', 'Raised in the period'), ('inv', 'Investigations', 'Major, raised in the period'), ('oos', 'Out of specification (OOS)', 'Invalidated OOS rate (%)'), ('oot', 'OOT and OOL', 'Action level raised'), ('lin', 'Laboratory investigations', 'Major, raised in the period'), ('mc', 'Complaints', 'Adverse events reported'), ('rc', 'Recalls', 'Class III recalls')]:
        openr(pg); sel(pg, '#tz-mod', lab); ok(word in txt(pg), lab + ': trend measures shown')
    openr(pg); sel(pg, '#tz-mod', 'All quality modules (summary for management review)')
    t = txt(pg); ok('Raised in the period (all modules)' in t and 'Change control' in t and 'Recalls' in t, 'all modules summary with one line per module')
    # download: refusals
    openr(pg)
    gen(pg, None, purpose=None); ok('Select the format' in M(pg), 'format needed', M(pg))
    gen(pg, 'PDF report with charts, not editable', purpose=None); ok('Select the purpose' in M(pg), 'purpose needed', M(pg))
    gen(pg, 'PDF report with charts, not editable', pw='wrong'); ok('Failed attempt 1 of 3' in M(pg) and not last(pg), 'wrong password refused, nothing generated', M(pg))
    n0 = pg.evaluate("()=>(window.__comp.state.rptDl||[]).length")
    gen(pg, 'PDF report with charts, not editable')
    ok('Trend and comparison report: Change control downloaded as PDF with charts' in M(pg), 'PDF generated and recorded', M(pg))
    b = base64.b64decode(last(pg)); open('/tmp/b70.pdf', 'wb').write(b)
    ok(b[:5] == b'%PDF-' and b'/Encrypt' in b and len(b) > 5000, 'protected PDF produced', len(b))
    dl = pg.evaluate("()=>{const d=window.__comp.state.rptDl;return d[d.length-1]}")
    ok(pg.evaluate("()=>(window.__comp.state.rptDl||[]).length") == n0 + 1 and dl['report'] == 'tq-cc' and dl['purpose'] == 'Trend review' and len(dl['hash']) == 64 and 'Period' in dl['filters'], 'download register entry with purpose, period and SHA-256', dl)
    import subprocess
    tx = subprocess.run(['pdftotext', '-layout', '/tmp/b70.pdf', '-'], capture_output=True, text=True).stdout
    for w in ['1. Key figures and comparison', '2. Trend by month', '3. Breakdown', '4. Records in the period', '5. Basis and definitions', '6. Review and approval', 'EU GMP Part I, Chapter 1, section 1.10', '21 CFR 211.180(e)', 'Same period last year', 'Quality impacting, raised in the period', 'CC-2026-0139']:
        ok(w in tx, 'PDF contains: ' + w)
    pg.evaluate("()=>{window.__comp.tzCred={}}")
    sel(pg, '#tz-mod', 'All quality modules (summary for management review)')
    gen(pg, 'Excel workbook with charts and all records, protected', purpose='Management review')
    ok('downloaded as Excel workbook with charts' in M(pg), 'Excel generated', M(pg))
    b = base64.b64decode(last(pg)); open('/tmp/b70.xlsx', 'wb').write(b)
    z = zipfile.ZipFile(io.BytesIO(b)); names = z.namelist()
    ok('xl/charts/chart1.xml' in names and 'xl/charts/chart2.xml' in names and 'xl/drawings/drawing1.xml' in names, 'workbook carries two native charts', names)
    import openpyxl
    wb = openpyxl.load_workbook('/tmp/b70.xlsx')
    ok(wb.sheetnames == ['Summary', 'Trend', 'Breakdown', 'Records', 'Charts', 'Basis'], 'sheets Summary, Trend, Breakdown, Records, Charts (from b71), Basis', wb.sheetnames)
    ok(all(wb[s].protection.sheet for s in wb.sheetnames) and wb.security.lockStructure, 'every sheet and the structure are protected')
    ok(wb['Records'].auto_filter.ref is not None and not wb['Records'].protection.autoFilter, 'Records sheet allows filter and sort')
    vals = [c.value for c in wb['Records'][wb['Records'].auto_filter.ref.split(':')[0][1:] and int(wb['Records'].auto_filter.ref.split(':')[0][1:])]]
    ok('Module' in vals and 'Quality impacting' in vals and 'Closed in period' in vals, 'records sheet has module, quality impacting and period flags', vals)
    s1 = '\n'.join(str(c.value) for row in wb['Summary'].iter_rows() for c in row if c.value)
    ok('Modules compared' in s1 and 'Deviations' in s1 and 'DL-' in s1 and 'Management review' in s1, 'summary has the module comparison and the download stamp')
    au = pg.evaluate("()=>window.__comp.auditLive.filter(a=>/Trend and comparison report/.test(a.change)).length")
    ok(au >= 2, 'audit trail records the trend downloads', au)
    # who may download
    signin(pg, 'arao'); openr(pg)
    t = txt(pg); ok('cannot download' in t and pg.locator('#tz-pw').count() == 0, 'a person without the Export permission can view the trend but not download')
    # the existing register downloads still work
    signin(pg, 'headqa'); nav(pg, 'Reports')
    r = pg.evaluate("()=>{const c=window.__comp;const d=c.rptDefs(c.state,new Date());const s=d.find(x=>x.id==='cc1');const u=c.rptPdf({id:'X',title:'t',desc:'d',who:'w',when:'n',notice:'x',info:[]},s.cols,s.rows);const v=c.rptXlsx({id:'X',title:'t',desc:'d',who:'w',when:'n',notice:'x',info:[]},s.cols,s.rows);return [u.length>1000,v.length>1000]}")
    ok(r == [True, True], 'register PDF and Excel still generated after the shared builder change', r)
run(body)
