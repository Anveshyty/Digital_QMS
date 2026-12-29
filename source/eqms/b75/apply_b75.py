# b75: audit trail review, unusual entries and report; document templates
import sys, json
P = '/home/claude/eqms/'
JS = '\n'.join(open(P + 'b75/' + f).read().strip() for f in ['at.js', 'tp.js', 'glue.js'])
AT_TABS = open(P + 'b75/at_tabs.html').read().strip()
AT_MORE = open(P + 'b75/at_more.html').read().strip()
TP = open(P + 'b75/tp.html').read().strip()

def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:160])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + JS + "\nfsSig(name, u8) {")
    # ---- audit trail markup: tabs, entries tab wrapped, new tabs
    i = m.index('<sc-if value="{{isAudit}}"'); j = m.index('\n</sc-if>\n\n<sc-if value="{{isCcOld}}"', i)
    blk = m[i:j]
    k = blk.index('<sc-if value="{{rptHasMsg}}"'); k2 = blk.index('</sc-if>', k) + len('</sc-if>')
    blk = blk[:k2] + '\n' + AT_TABS + blk[k2:]
    f0 = blk.index('<div class="card" style="padding:16px 20px;display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">')
    end = blk.rindex('</div>')  # closes the page column
    blk = blk[:f0] + '<sc-if value="{{awIsEnt}}" hint-placeholder-val="{{true}}"><div style="display:flex;flex-direction:column;gap:24px">\n' + blk[f0:end] + '</div></sc-if>\n' + AT_MORE + '\n' + blk[end:]
    m = m[:i] + TP + '\n' + blk + m[j:]
    # view flag, nav item
    rep("isAudit: view === 'audit',", "isAudit: view === 'audit', isTpl: view === 'tpl',")
    rep("navItem('Lifecycle designer', 'lifecycle'), navItem('Training', 'tms')", "navItem('Lifecycle designer', 'lifecycle'), navItem('Document templates', 'tpl'), navItem('Training', 'tms')")
    # vals
    rep("...this.sbVals({ actor: dcActor, can: dcCan, ok, warn, info, grey, audAll }),", "...this.sbVals({ actor: dcActor, can: dcCan, ok, warn, info, grey, audAll }),\n...this.awVals({ actor: dcActor, can: dcCan, audAll }),\n...this.tpVals({ actor: dcActor, can: dcCan }),")
    # state
    rep("alTab: 'score', alRev: this.alSeedRev(),", "alTab: 'score', awTab: 'ent', awRules: this.awSeedRules(), awFlg: [], awNext: 1, awF: {}, awR: {}, awG: {}, awP: {}, awMsg: '', awOk: true, tpRecs: this.tpSeed(), tpNext: { SOP: 2, FMT: 2, BMR: 2, SPC: 2, STP: 2, PRT: 2, RPT: 2 }, tpSel: '', tpF: {}, tpW: null, tpMsg: '', tpOk: true, alRev: this.alSeedRev(),")
    # messages into the audit trail
    rep("return { agMsg: ['AI assistant', 'agOk'],", "return { awMsg: ['Audit trail', 'awOk'], tpMsg: ['Document templates', 'tpOk'], agMsg: ['AI assistant', 'agOk'],")
    # ALCOA++: a review of all modules counts for each module
    rep("const lastRev = (m) => rev.filter((r) => r.mod === m).", "const lastRev = (m) => rev.filter((r) => r.mod === m || r.mod === 'All modules').")
    # SQL catalogue, keys and column specs
    rep("alRev: ['audit_trail_reviews', 'ALCOA++ data integrity'],", "alRev: ['audit_trail_reviews', 'ALCOA++ data integrity'], awFlg: ['audit_trail_flag_dispositions', 'Audit trail'], awRules: ['audit_trail_rules', 'Audit trail'], tpRecs: ['document_templates', 'Document templates'],")
    rep("sbPk() { return { dcDocs: ['num', 'ver'],", "sbPk() { return { tpRecs: ['id', 'ver'], dcDocs: ['num', 'ver'],")
    rep('{"path":["by"],"name":"by_user","t":"text","len":8},{"path":["when"],"name":"when_at","t":"date","len":11}],"nmCfgLog"',
        '{"path":["by"],"name":"by_user","t":"text","len":8},{"path":["when"],"name":"when_at","t":"date","len":11},{"path":["src"],"name":"source","t":"text","len":20},{"path":["flags"],"name":"unusual_entries","t":"int","len":4},{"path":["just"],"name":"justified","t":"int","len":4},{"path":["devFlags"],"name":"raised_as_deviation","t":"int","len":4},{"path":["refused"],"name":"refused_actions","t":"int","len":4},{"path":["meaning"],"name":"signature_meaning","t":"text","len":40},{"path":["comment"],"name":"signature_comment","t":"text","len":200},{"path":["at"],"name":"signed_at","t":"text","len":20}],'
        + '"awFlg":[{"path":["id"],"name":"id","t":"text","len":12},{"path":["key"],"name":"flag_key","t":"text","len":300},{"path":["rule"],"name":"rule_id","t":"text","len":6},{"path":["sev"],"name":"severity","t":"text","len":6},{"path":["when"],"name":"entry_at","t":"datetime","len":20},{"path":["actor"],"name":"entry_user","t":"text","len":40},{"path":["record"],"name":"record_ref","t":"text","len":40},{"path":["mod"],"name":"module","t":"text","len":40},{"path":["action"],"name":"action","t":"text","len":20},{"path":["why"],"name":"why_flagged","t":"text","len":300},{"path":["disp"],"name":"disposition","t":"text","len":24},{"path":["dev"],"name":"deviation_id","t":"text","len":13},{"path":["note"],"name":"justification","t":"text","len":400},{"path":["by"],"name":"by_user","t":"text","len":40},{"path":["at"],"name":"signed_at","t":"text","len":20},{"path":["meaning"],"name":"signature_meaning","t":"text","len":40},{"path":["comment"],"name":"signature_comment","t":"text","len":200}],'
        + '"awRules":[{"path":["id"],"name":"id","t":"text","len":6},{"path":["name"],"name":"name","t":"text","len":70},{"path":["sev"],"name":"severity","t":"text","len":6},{"path":["live"],"name":"is_on","t":"bool","len":5},{"path":["n"],"name":"count_limit","t":"int","len":3},{"path":["m"],"name":"window_minutes","t":"int","len":4},{"path":["from"],"name":"from_date","t":"text","len":5},{"path":["to"],"name":"to_date","t":"text","len":5},{"path":["wk"],"name":"flag_weekends","t":"bool","len":5},{"path":["ver"],"name":"ver","t":"int","len":3},{"path":["by"],"name":"by_user","t":"text","len":40},{"path":["when"],"name":"when_at","t":"date","len":11},{"path":["hist"],"name":"hist","t":"json","len":400}],'
        + '"tpRecs":[{"path":["id"],"name":"id","t":"text","len":12},{"path":["ver"],"name":"ver","t":"text","len":4},{"path":["type"],"name":"type","t":"text","len":4},{"path":["title"],"name":"title","t":"text","len":60},{"path":["dept"],"name":"dept","t":"text","len":20},{"path":["purpose"],"name":"purpose","t":"text","len":200},{"path":["status"],"name":"status","t":"text","len":14},{"path":["author"],"name":"author","t":"text","len":40},{"path":["reviewer"],"name":"reviewer","t":"text","len":40},{"path":["approver"],"name":"approver","t":"text","len":40},{"path":["on"],"name":"on_date","t":"date","len":11},{"path":["eff"],"name":"eff","t":"date","len":11},{"path":["effBy"],"name":"eff_by","t":"text","len":40},{"path":["next"],"name":"next","t":"date","len":11},{"path":["cc"],"name":"cc","t":"text","len":13},{"path":["reason"],"name":"reason","t":"text","len":200},{"path":["prev"],"name":"prev","t":"text","len":4},{"path":["sections"],"name":"sections","t":"json","len":2000},{"path":["layout","hdr"],"name":"layout_hdr","t":"json","len":300},{"path":["layout","ftr"],"name":"layout_ftr","t":"json","len":200},{"path":["layout","sig"],"name":"layout_sig","t":"json","len":200},{"path":["sigs"],"name":"sigs","t":"json","len":1000},{"path":["hist"],"name":"hist","t":"json","len":1000}],"nmCfgLog"')
    rep("].concat(this.sbStd74(s));", "].concat(this.sbStd74(s)).concat(this.sbStd75(s));")
    # documents record the effective template they were made from
    rep("const doc = { num, sub: dcSubUse.slice(), ver: '1.0', typeId: dcNewType.id, title: ttl, dept: dcDeptName, author: dcActor.name, stage: 0, eff: '', obsolete: false, needsFile: true, comments: [], binds: [], log: [{ when: dcToday(), who: dcActor.name, text: 'Draft created.' }] };",
        "const doc = { num, sub: dcSubUse.slice(), ver: '1.0', typeId: dcNewType.id, title: ttl, dept: dcDeptName, author: dcActor.name, stage: 0, eff: '', obsolete: false, needsFile: true, comments: [], binds: [], tpl: this.tpFor(dcNewType.id), log: [{ when: dcToday(), who: dcActor.name, text: 'Draft created.' }] };")
    rep("const doc = { num, sub: r.subs.slice(), ver: '1.0', typeId: t.id, title: r.title, dept: r.dept, author: r.author, stage: 0, eff: '', obsolete: false, needsFile: true, comments: [], binds: [],",
        "const doc = { num, sub: r.subs.slice(), ver: '1.0', typeId: t.id, title: r.title, dept: r.dept, author: r.author, stage: 0, eff: '', obsolete: false, needsFile: true, comments: [], binds: [], tpl: this.tpFor(t.id),")
    rep("const nd = { num, sub: dcSelDoc.sub, ver: '1.0', typeId: tid, title: ttl, dept: dcSelDoc.dept, author: dcActor.name, stage: 0, eff: '', obsolete: false, needsFile: true, comments: [], binds: [],",
        "const nd = { num, sub: dcSelDoc.sub, ver: '1.0', typeId: tid, title: ttl, dept: dcSelDoc.dept, author: dcActor.name, stage: 0, eff: '', obsolete: false, needsFile: true, comments: [], binds: [], tpl: this.tpFor(tid),")
    # reports
    rep("add('aud1', 'Audit trail', 'Audit trail of this session',",
        "add('aud2', 'Audit trail', 'Unusual audit trail entries', 'Entries found by the detection rules, with severity, why each was flagged and its signed disposition.', ['When', 'Person', 'Record', 'Module', 'Rule', 'Severity', 'Why it was flagged', 'Disposition', 'Deviation', 'Signed by', 'Justification'], (() => { const D = {}; (s.awFlg || []).forEach((d) => { D[d.key] = d; }); return this.awFind(this.sbAudAll || this.auditLive || []).map((f) => [f.when, f.who, f.record, f.mod, f.rule + ' ' + f.name, f.sev, f.why, D[f.key] ? D[f.key].disp : 'Open', D[f.key] ? D[f.key].dev : '', D[f.key] ? D[f.key].by + ', ' + D[f.key].at : '', D[f.key] ? D[f.key].note : '']); })());\n"
        "add('aud3', 'Audit trail', 'Audit trail detection rules', 'Each detection rule with what it flags, severity, status, version and approval.', ['Rule', 'Name', 'What is flagged', 'Severity', 'Status', 'Version', 'Approved by', 'Approved on'], this.awRulesNow().map((r) => [r.id, r.name, this.awRuleText(r), r.sev, r.live === false ? 'Off' : 'On', r.ver || 1, r.by, r.when]));\n"
        "add('tp1', 'Document templates', 'Template register', 'Every document template with its version, type, status, author, reviewer, QA approver, effective date, next periodic review and change control.', ['Template', 'Version', 'Type', 'Title', 'Status', 'Author', 'Reviewer', 'QA approver', 'Effective', 'Next review', 'Change control', 'Sections', 'Documents made from it'], (s.tpRecs || []).map((t) => [t.id, t.ver, ((s.lcTypes || []).find((y) => y.id === t.type) || { name: t.type }).name, t.title, t.status, t.author, t.reviewer, t.approver, t.eff, t.next, t.cc, (t.sections || []).length, (s.dcDocs || []).filter((d) => d && d.tpl === t.id + ' v' + t.ver).length]));\n"
        "add('tp2', 'Document templates', 'Template sections and signatures', 'Sections of each template with guidance, and the signatures of each step.', ['Template', 'Version', 'Status', 'No.', 'Section', 'Required', 'Guidance'], (s.tpRecs || []).reduce((a, t) => a.concat((t.sections || []).map((x) => [t.id, t.ver, t.status, x.no, x.head, x.req ? 'Yes' : 'No', x.guide])).concat((t.sigs || []).map((g) => [t.id, t.ver, t.status, 'Signature', g.step, g.meaning, g.who + ', ' + g.stamp + ': ' + g.comment])), []));\n"
        "add('aud1', 'Audit trail', 'Audit trail of this session',")
    # example entries that the detection rules find
    rep("e('15 Oct 2026 00:00:04', 'System', 'Automatic', 'DEV-2026-0142', 'Escalated', crit,",
        "e('17 Oct 2026 23:52:40', 'P. Nair', 'Initiator', 'SPC-QC-FP-USP-001', 'Edited', info, 'Limit for assay: 95.0 to 105.0 % became 90.0 to 110.0 %.', 'Typing error corrected.'),\n"
        "e('17 Oct 2026 02:14:05', 'IT administrator', 'Administrator', 'User P. Nair', 'Role changed', warn, 'Level: Initiator became QA approver, Quality Control.', 'Requested by email.'),\n"
        "e('16 Oct 2026 10:02:11', 'K. Reddy', 'Reviewer', 'CAPA-2026-0019', 'Approved', ok, 'Stage: Coordinator approval became Approved.', 'Meaning: approved.'),\n"
        "e('16 Oct 2026 09:40:30', 'K. Reddy', 'Reviewer', 'CAPA-2026-0019', 'Created', ok, 'CAPA raised for DEV-2026-0142.', 'Module: CAPA.'),\n"
        "e('15 Oct 2026 18:20:00', 'S. Menon', 'Initiator', 'SOP-QA-GEN-014 v4.0', 'Deleted', warn, 'Attachment draft_v4_old.docx removed from the draft.', 'Wrong file attached.'),\n"
        "e('15 Oct 2026 00:00:04', 'System', 'Automatic', 'DEV-2026-0142', 'Escalated', crit,")
    rep("e('14 Oct 2026 09:41:57', 'a.rao', 'Not signed in',", "e('13 Oct 2026 09:15:00', 'R. Iyer', 'Reviewer', 'DEV-2026-0142', 'Edited', info, 'Investigation summary saved.', 'Module: Deviations.'),\ne('14 Oct 2026 09:41:57', 'a.rao', 'Not signed in',")
    rep("e('13 Oct 2026 12:48:30', 'R. Iyer', 'Reviewer', 'OOS-2026-0031', 'Blocked',",
        "e('13 Oct 2026 12:55:47', 'R. Iyer', 'Reviewer', 'OOS-2026-0031', 'Blocked', warn, 'Tried to change a result. Not allowed; the result is unchanged.', 'No level can change a reported result.'),\n"
        "e('13 Oct 2026 12:51:02', 'R. Iyer', 'Reviewer', 'OOS-2026-0031', 'Blocked', warn, 'Tried to hide a result. Not allowed; the result is unchanged.', 'No level can delete or hide a result.'),\n"
        "e('13 Oct 2026 12:48:30', 'R. Iyer', 'Reviewer', 'OOS-2026-0031', 'Blocked',")
    return m

for a, b in [('Main_b74.html', 'Main_b75.html'), ('eQMS_full_b74.html', 'eQMS_full_b75.html')]:
    m = open(P + a).read(); m = patch(m); open(P + b, 'w').write(m); print(b, len(m))
