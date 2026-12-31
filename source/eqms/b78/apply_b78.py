# b78: design an eBMR or eBPR from a draft BMR or BPR (upload, or push from DMS) with AI; BOM mapped from approved records, linked automatically on approval
P = '/home/claude/eqms/'
JS = open(P + 'b78/bd.js').read().strip()
UI = open(P + 'b78/bd.html').read().strip()
SPEC_BD = ('"bdRecs":[{"path":["id"],"name":"id","t":"text","len":15},{"path":["kind"],"name":"kind","t":"text","len":4},{"path":["title"],"name":"title","t":"text","len":120},'
 '{"path":["product"],"name":"product","t":"text","len":60},{"path":["pcode"],"name":"pcode","t":"text","len":6},{"path":["line"],"name":"line","t":"text","len":6},{"path":["dept"],"name":"dept","t":"text","len":30},'
 '{"path":["minY"],"name":"min_yield","t":"num","len":5},{"path":["std"],"name":"std","t":"num","len":8},{"path":["status"],"name":"status","t":"text","len":25},{"path":["engine"],"name":"engine","t":"text","len":20},'
 '{"path":["model"],"name":"model","t":"text","len":80},{"path":["by"],"name":"by_user","t":"text","len":40},{"path":["at"],"name":"created_at","t":"text","len":20},{"path":["src","how"],"name":"source_kind","t":"text","len":8},'
 '{"path":["src","name"],"name":"source_file","t":"text","len":200},{"path":["src","hash"],"name":"source_sha256","t":"text","len":64},{"path":["src","fid"],"name":"source_file_id","t":"text","len":30},'
 '{"path":["src","dms","num"],"name":"dms_document","t":"text","len":30},{"path":["src","dms","ver"],"name":"dms_version","t":"text","len":6},{"path":["map","bomId"],"name":"bom_id","t":"text","len":20},'
 '{"path":["map","bomVer"],"name":"bom_version","t":"text","len":6},{"path":["map","bomAuto"],"name":"bom_auto_mapping","t":"json","len":300},{"path":["mbr"],"name":"master_record","t":"text","len":30},'
 '{"path":["steps"],"name":"steps","t":"json","len":4000},{"path":["warn"],"name":"warnings","t":"json","len":2000},{"path":["hdr"],"name":"header_fields","t":"json","len":1000},{"path":["bomDoc"],"name":"draft_materials","t":"json","len":1000},'
 '{"path":["equip"],"name":"draft_equipment","t":"json","len":600},{"path":["map"],"name":"bom_mapping","t":"json","len":2000},{"path":["trace"],"name":"ai_trace","t":"json","len":1000},{"path":["text"],"name":"source_text","t":"json","len":20000},{"path":["sigs"],"name":"sigs","t":"json","len":600}]')

def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:160])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + JS + "\nfsSig(name, u8) {")
    rep('<sc-if value="{{bpIsMbr}}"', UI + '\n<sc-if value="{{bpIsMbr}}"')
    rep("['eqst', 'Equipment status'], ['mbr', 'Master records'], ['dash', 'Dashboard']];", "['eqst', 'Equipment status'], ['mbr', 'Master records'], ['ai', 'Design from draft (AI)'], ['dash', 'Dashboard']];")
    rep("Object.assign(out, this.bpMes({ c, out, b, cur, signOk, sigDone, block, setB, today, nowT, num, limOf, optsOf, opts, L, DEPT, canRaise, canRev, canQa, involved, recCalc, batches, mbrs, tab, chipSel, ok, warn, info, grey, actor, can }));",
        "Object.assign(out, this.bpMes({ c, out, b, cur, signOk, sigDone, block, setB, today, nowT, num, limOf, optsOf, opts, L, DEPT, canRaise, canRev, canQa, involved, recCalc, batches, mbrs, tab, chipSel, ok, warn, info, grey, actor, can }));\n"
        "Object.assign(out, this.bdVals({ block, L, canRaise, mbrs, tab, chipSel, ok, warn, info, grey, actor, today, setM, msel }));\nout.bpMFacts = (out.bpMFacts || []).concat(this.bdMbrFacts(msel));")
    rep("if (mown || actor.name === msel.rev) { block('The author and the reviewer cannot give QA approval. Sign in as another person.'); return; }",
        "if (mown || actor.name === msel.rev) { block('The author and the reviewer cannot give QA approval. Sign in as another person.'); return; }\n"
        "if (msel.bomAuto && !msel.bomId) { block('The bill of materials of ' + msel.id + ' is not approved yet: ' + (msel.bomAuto.id ? msel.bomAuto.id + ' v' + msel.bomAuto.ver + ' is in ' + msel.bomAuto.status : 'there is no bill of materials for ' + msel.bomAuto.pcode + ' on ' + msel.bomAuto.line) + '. It is linked automatically when QA approves it; then give QA approval to the master record.'); return; }")
    rep("this.setState({ mdBom: nb, mdMsg: b.id + ' v' + b.ver + ' approved by ' + actor.name + ' and is now effective.', mdOk: true });",
        "const bm = this.bdBomApproved(b, actor, this.state.bpMbr || []); this.setState(Object.assign({ mdBom: nb, mdMsg: b.id + ' v' + b.ver + ' approved by ' + actor.name + ' and is now effective.' + (bm.done.length ? ' Linked automatically to master record ' + bm.done.join(', ') + '.' : ''), mdOk: true }, bm.done.length ? { bpMbr: bm.mbrs } : {}));")
    rep("awTab: 'ent',", "awTab: 'ent', bdRecs: [], bdNext: 1, bdSel: '', bdW: null, bdStep: 0, bdBrain: 'auto', bdKind: '', bdRunMsg: '', bdSec: '',")
    rep('<button type="button" class="btn" style="height:32px;font-size:12px" onClick="{{dcPrintHdr}}">Print with header</button></div></div>',
        '<button type="button" class="btn" style="height:32px;font-size:12px" onClick="{{dcPrintHdr}}">Print with header</button></div><sc-if value="{{bdDcShow}}" hint-placeholder-val="{{false}}"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#EEF3F1;border-radius:8px;padding:8px 12px"><button type="button" id="bd-push" class="btnp" style="height:32px;font-size:12px" onClick="{{bdDcPush}}">Push to eBMR / eBPR</button><div class="muted" style="font-size:12px;flex:1 1 260px">{{bdDcNote}}</div></div></sc-if></div>')
    rep("...this.tpVals({ actor: dcActor, can: dcCan }),", "...this.tpVals({ actor: dcActor, can: dcCan }),\n...this.bdDcVals({ actor: dcActor, can: dcCan, doc: dcSelDoc && dcSelDoc.num ? dcSelDoc : null, rel: dcSelDoc && dcSelDoc.num ? dcReleased(dcSelDoc) : false }),")
    rep("bpMbr: ['master_batch_records', 'eBMR and eBPR'],", "bpMbr: ['master_batch_records', 'eBMR and eBPR'], bdRecs: ['batch_record_designs', 'eBMR and eBPR'],")
    rep("sbPk() { return { tpRecs: ['id', 'ver'],", "sbPk() { return { bdRecs: ['id'], tpRecs: ['id', 'ver'],")
    rep('{"path":["enc"],"name":"enc","t":"json","len":436}]', '{"path":["enc"],"name":"enc","t":"json","len":436},{"path":["aiDesign"],"name":"ai_design_id","t":"text","len":15},{"path":["srcDoc"],"name":"source_document","t":"json","len":400},{"path":["bomAuto"],"name":"bom_auto_mapping","t":"json","len":300}],' + SPEC_BD)
    rep("].concat(this.sbStd74(s)).concat(this.sbStd75(s));", "].concat(this.sbStd74(s)).concat(this.sbStd75(s)).concat(this.sbStd78(s));")
    rep("add('bp9', 'eBMR and eBPR', 'Master record content',",
        "add('bp10', 'eBMR and eBPR', 'AI designs of batch records', 'Every eBMR and eBPR designed by AI from a draft document: the source file or DMS document with its SHA-256, the AI used, the steps proposed and included, the bill of materials mapping and the master record made from it.', ['Design', 'Type', 'Title', 'Source', 'DMS document', 'File SHA-256', 'Designed by', 'Started by', 'Started', 'Status', 'Steps proposed', 'Steps included', 'Bill of materials', 'Master record'], (s.bdRecs || []).map((d) => [d.id, d.kind, d.title, d.src.name, d.src.dms ? d.src.dms.num + ' v' + d.src.dms.ver : '', d.src.hash || '', d.engine + ' (' + d.model + ')', d.by, d.at, d.status, d.steps.length, d.steps.filter((x) => x.inc).length, d.map ? (d.map.bomId ? d.map.bomId + ' v' + d.map.bomVer + ' (effective)' : (d.map.bomAuto && d.map.bomAuto.id ? d.map.bomAuto.id + ' (' + d.map.bomAuto.status + ', linked on approval)' : 'None yet, linked on approval')) : '', d.mbr || '']));\n"
        "add('bp9', 'eBMR and eBPR', 'Master record content',")
    return m

for a, b in [('Main_b77.html', 'Main_b78.html'), ('eQMS_full_b77.html', 'eQMS_full_b78.html')]:
    m = open(P + a).read(); m = patch(m); open(P + b, 'w').write(m); print(b, len(m))
