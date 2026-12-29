import sys, json
P='/home/claude/eqms/'
def apply(m):
    def rep(a,b,cnt=1):
        nonlocal m
        n=m.count(a)
        if n!=cnt: print('COUNT',n,'for',a[:160]); sys.exit(1)
        m=m.replace(a,b)
    # 1 template
    old=open(P+'oos_tpl.html').read(); new=open(P+'b54/oos_tpl_new.html').read()
    rep(old,new)
    # 2 methods
    a=m.index('ooChecklist() {\nreturn [')
    b=m.index('return o;\n}\n',m.index('\nooVals(c) {',a))+len('return o;\n}\n')
    seg=m[a:b]; assert 'ooSeedRec' in seg and 'otSev' not in seg, 'bad segment'
    m=m[:a]+open(P+'b54/oos.js').read()+m[b:]
    # 3 masters
    rep("'Method or laboratory, not found in Phase I', 'Not assignable']),\nooDisp: M(['OOS invalidated, batch can proceed', 'OOS confirmed, batch rejected', 'OOS confirmed, reprocess under change control', 'OOS confirmed, material returned to supplier', 'Inconclusive, batch stays on hold']),",
        "'Method or laboratory, found in Phase 3', 'Not assignable']),\nooDisp: M(['Invalidated (OOS not confirmed), batch can proceed', 'Inconclusive, batch rejected', 'Inconclusive, batch released on QA risk assessment', 'Inconclusive, batch stays on hold', 'Confirmed OOS, batch rejected', 'Confirmed OOS, reprocess under change control', 'Confirmed OOS, material returned to supplier']),")
    rep("used: 'Type of assignable laboratory error in Phase I.' }","used: 'Type of laboratory error in the Phase 1 decision and the Phase 2 evaluation.' }")
    rep("used: 'Root cause category in Phase II.' }","used: 'Root cause category of the Phase 3 full-scale investigation. A laboratory or method category allows invalidation.' }")
    rep("used: 'Decision QA takes to close an OOS.' }","used: 'Dispositions of the final decision. Each starts with Invalidated, Inconclusive or Confirmed OOS, and only the matching ones are offered.' }")
    # 4 module dashboard stages
    rep("['due1'], ['released'], ['Phase I', 'Phase II', 'Closed'], ['Closed'])","['due1', 'due2'], ['released'], ['Phase 1', 'Phase 2', 'Phase 3', 'Final decision', 'Closed'], ['Closed'])")
    # 5 my tasks
    rep("module: 'OOS', stage: r.status, due: pd(r.status === 'Phase I' ? r.due1 : (r.due2 || r.due1)),","module: 'OOS', stage: this.ooSt(r), due: pd(this.ooSt(r) === 'Phase 1' ? r.due1 : (r.due2 || r.due1)),")
    # 6 analytics
    rep("const oopn = (x) => x.status !== 'Closed'; const t1 = new Date(); t1.setHours(0, 0, 0, 0); const oodue = (x) => x.status === 'Phase I' && this.lbParse(x.due1) < t1;",
        "const oopn = (x) => x.status !== 'Closed'; const t1 = new Date(); t1.setHours(0, 0, 0, 0); const oodue = (x) => this.ooSt(x) === 'Phase 1' && this.lbParse(x.due1) < t1; const oofin = (x) => (this.ooNorm(x).fin || {}).outcome || '';")
    rep("tile('Invalidated (lab error)', count(oor, (x) => x.disp === 'OOS invalidated, batch can proceed'), 'Assignable error, retest within limits'), tile('Confirmed OOS', count(oor, (x) => !!x.p2), 'Went through Phase II')]",
        "tile('Invalidated', count(oor, (x) => /^Invalidated/.test(oofin(x))), 'Proven laboratory error, closed with CAPA'), tile('Inconclusive', count(oor, (x) => oofin(x) === 'Inconclusive'), 'QA risk-based disposition'), tile('Confirmed OOS', count(oor, (x) => oofin(x) === 'Confirmed OOS'), 'True OOS, batch impact assessed')]")
    rep("colChart('OOS by stage', ['Phase I', 'Phase I review', 'Retest', 'Phase II', 'QA decision', 'Closed'].map((n) => ({ label: n, value: count(oor, (x) => x.status === n) })), BLUE, 'Where each OOS sits now.'), donut('Phase I conclusion', topBy(oor.filter((x) => x.p1 && x.p1.cause), (x) => x.p1.cause, 4), [BLUE, ORANGE, AQUA, YELLOW], 'OOS')",
        "colChart('OOS by stage', ['Phase 1', 'Phase 2', 'Phase 3', 'Final decision', 'Closed'].map((n) => ({ label: n, value: count(oor, (x) => this.ooSt(x) === n) })), BLUE, 'Where each OOS sits now.'), donut('Final decision', topBy(oor.filter((x) => oofin(x)), (x) => oofin(x).replace(' (OOS not confirmed)', ''), 4), [BLUE, ORANGE, AQUA, YELLOW], 'OOS')")
    # 7 reports
    rep("['OOS', 'Source', 'Product', 'Batch', 'Test', 'Specification', 'Reported result', 'Analyst', 'Reported', 'Status', 'Phase I conclusion', 'Root cause', 'Investigation', 'Deviation', 'CAPA', 'Change control', 'Disposition'], oor.map((x) => [x.id, x.src, x.product, x.batchNo, x.test, oospec(x), x.results[0].value, x.analyst, x.reported, x.status, x.p1 ? x.p1.cause : '', x.p2 ? x.p2.rc : '', x.inv, x.dev, x.capa, x.cc, x.disp]));",
        "['OOS', 'Source', 'Product', 'Batch', 'Test', 'Specification', 'Reported result', 'Analyst', 'Reported', 'Stage', 'Phase 1: assignable laboratory error', 'Phase 2: complies', 'Phase 3 root cause', 'Resampling', 'Final decision', 'Investigation', 'Deviation', 'CAPA', 'Change control', 'Disposition'], oor.map((x0) => { const x = this.ooNorm(x0); return [x.id, x.src, x.product, x.batchNo, x.test, oospec(x), x.results[0].value, x.analyst, x.reported, x.status, x.p1 ? (x.p1.cause === 'Assignable laboratory error' ? 'Yes, ' + x.p1.err : 'No') : '', x.ev ? x.ev.complies : '', x.p2 ? x.p2.rc : '', x.rs ? x.rs.req : '', x.fin ? x.fin.outcome : '', x.inv, x.dev, x.capa, x.cc, x.disp]; }));")
    rep("const oor3 = []; oor.forEach((x) => x.checks.forEach((y, i) => { if (y.a) oor3.push([x.id, i + 1, y.q, y.a, y.note]); }));\nadd('oos3', 'Out of specification', 'OOS Phase I checklists', 'Answers to the Phase I laboratory checklist, with the notes for each finding.', ['OOS', 'Item', 'Check', 'Answer', 'Note'], oor3);",
        "const oor3 = []; oor.forEach((x0) => { const x = this.ooNorm(x0); [['Step 1, analyst raw data review', (x.rv1 && x.rv1.items) || []], ['Step 2, supervisor review', x.rv2 ? x.checks : []], ['Step 5, scientific evaluation', (x.ev && x.ev.items) || []], ['Step 6, full-scale investigation', (x.p2 && x.p2.items) || []]].forEach((g) => g[1].forEach((y, i) => { if (y.a) oor3.push([x.id, g[0], i + 1, y.q, y.a, y.note]); })); });\nadd('oos3', 'Out of specification', 'OOS investigation checklists', 'Answers to the checklists of the raw data review, the supervisor review, the scientific evaluation and the full-scale investigation, with the notes for each finding.', ['OOS', 'Step', 'Item', 'Check', 'Answer', 'Note'], oor3);")
    # 8 flows, overview demo, compliance text
    rep("['Result entered', 'Laboratory phase', 'Retest or resample', 'Full investigation', 'QA decision', 'Closure'], 'Retest and resample are allowed only under an approved plan. No result can be deleted or hidden.'",
        "['Result entered', 'Phase 1: laboratory investigation', 'Phase 2: confirmatory analysis and evaluation', 'Phase 3: full investigation and batch impact', 'Final decision', 'Closure'], 'A laboratory error proven in Phase 1 or 2 closes as invalidated with a CAPA. Resampling needs QA and Quality Head approval. No result can be deleted, replaced or averaged.'")
    rep("oosStages: [st('Result entered', 'Done', barDone, ''), st('Laboratory phase', 'In progress', barNow, 'color:#1F4478'), st('Retest or resample', 'Needs approved plan', barTodo, 'color:#5B6965'), st('Full investigation', 'Not started', barTodo, 'color:#5B6965'), st('QA decision', 'Not started', barTodo, 'color:#5B6965'), st('Closure', 'Not started', barTodo, 'color:#5B6965')]",
        "oosStages: [st('Result entered', 'Done', barDone, ''), st('Phase 1: laboratory investigation', 'In progress', barNow, 'color:#1F4478'), st('Phase 2: confirmatory analysis', 'Not started', barTodo, 'color:#5B6965'), st('Phase 3: full investigation', 'Not started', barTodo, 'color:#5B6965'), st('Final decision', 'Not started', barTodo, 'color:#5B6965'), st('Closure', 'Not started', barTodo, 'color:#5B6965')]")
    rep("'Phase I checklist, QA agreement before retest, results never averaged or deleted, batch hold, Phase II investigation with CAPA,",
        "'Three phases: analyst raw data review, supervisor review and supervised re-analysis; second analyst or confirmatory analysis with scientific evaluation; full-scale investigation with batch impact. Resampling only with QA and Quality Head approval. Results never replaced, averaged or deleted, batch hold, invalidation only for a proven laboratory error with CAPA, inconclusive results to a QA risk-based disposition,")
    # 9 SQL catalogue: new columns of the OOS record
    C=lambda p,n,t,l: {"path":p,"name":n,"t":t,"len":l}
    add=[C(["due2"],"due2","date",11),C(["from"],"decided_from","text",14),
         C(["rv1","by"],"raw_review_by","text",40),C(["rv1","when"],"raw_review_when","date",11),C(["rv1","items"],"raw_review_items","json",1200),
         C(["rv2","by"],"supervisor_review_by","text",40),C(["rv2","when"],"supervisor_review_when","date",11),
         C(["sra","type"],"reanalysis_type","text",50),C(["sra","n"],"reanalysis_n","int",1),C(["sra","reason"],"reanalysis_reason","text",200),C(["sra","sup"],"reanalysis_supervisor","text",40),C(["sra","when"],"reanalysis_when","date",11),C(["sra","done"],"reanalysis_done","bool",5),
         C(["plan","review"],"plan_review","text",300),
         C(["ev","complies"],"eval_complies","text",3),C(["ev","err"],"eval_err","text",40),C(["ev","desc"],"eval_desc","text",300),C(["ev","by"],"eval_by","text",40),C(["ev","when"],"eval_when","date",11),C(["ev","items"],"eval_items","json",1200),
         C(["rs","req"],"resampling","text",3),C(["rs","why"],"resampling_why","text",300),C(["rs","n"],"resampling_n","int",1),C(["rs","analyst"],"resampling_analyst","text",40),C(["rs","qaBy"],"resampling_qa_by","text",40),C(["rs","qaWhen"],"resampling_qa_when","date",11),C(["rs","headBy"],"resampling_head_by","text",40),C(["rs","headWhen"],"resampling_head_when","date",11),C(["rs","done"],"resampling_done","bool",5),
         C(["fin","outcome"],"final_decision","text",32),C(["fin","risk"],"final_risk","text",400),C(["fin","by"],"final_by","text",40),C(["fin","when"],"final_when","date",11)]
    a='{"path":["results"],"name":"results","t":"json","len":383}]'
    rep(a,'{"path":["results"],"name":"results","t":"json","len":383},'+','.join(json.dumps(x,separators=(',',':')) for x in add)+']')
    rep('{"path":["status"],"name":"status","t":"text","len":8},{"path":["checks"]','{"path":["status"],"name":"status","t":"text","len":14},{"path":["checks"]')
    return m
if __name__=='__main__':
    for src,dst in [(P+'Main_b53.html',P+'Main_b54.html'),(P+'eQMS_full.html',P+'eQMS_full_b54.html')]:
        open(dst,'w').write(apply(open(src).read())); print('patched',dst)
