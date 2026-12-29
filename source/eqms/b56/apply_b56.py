# eBMR: MES capabilities (design and setup, execution and compliance, materials and dispensing, monitoring and release)
import sys, json
P = '/home/claude/eqms/'
B = P + 'b56/'
METHODS = open(B + 'mes_methods.js').read() + open(B + 'mes_vals.js').read()

def patch_js(m):
    def rep(a, b, cnt=1):
        nonlocal m
        n = m.count(a)
        if n != cnt: print('JS COUNT', n, 'for', a[:150]); sys.exit(1)
        m = m.replace(a, b)
    rep("bpVals(c) {", METHODS + "bpVals(c) {")
    rep("bpAttn: attn, bpHasAttn: attn.length > 0\n});\nreturn out;\n}",
        "bpAttn: attn, bpHasAttn: attn.length > 0\n});\n"
        "Object.assign(out, this.bpMes({ c, out, b, cur, signOk, sigDone, block, setB, today, nowT, num, limOf, optsOf, opts, L, DEPT, canRaise, canRev, canQa, involved, recCalc, batches, mbrs, tab, chipSel, ok, warn, info, grey, actor, can }));\n"
        "out.bpSteps = this.bpMesRows({ out, b, cur, ok, grey, limOf }, out);\n"
        "Object.assign(out, this.bpMesMbr({ out, msel, SF, num, block, chipSel, L, limOf }));\n"
        "return out;\n}")
    rep("mat: o.mat || '', mdt: o.mdt || '' }; }", "mat: o.mat || '', mdt: o.mdt || '', cond: o.cond || '', tw: o.tw || null, adj: !!o.adj, bal: !!o.bal, ipc: o.ipc || null, hold: o.hold || '' }; }")
    rep("const st = this.bpStep(msel.steps.length + 1, title, instr, SF.t, o);", "Object.assign(o, this.bpXtra || {}); const st = this.bpStep(msel.steps.length + 1, title, instr, SF.t, o);")
    rep("bpVen: '', bpNext: this.bpSeedNext(),", "bpVen: '', bpLots: this.bpLotSeed(), bpEqSt: this.bpEqSeed(), bpPo: this.bpPoSeed(), bpLotF: {}, bpEqF: {}, bpPoF: {}, bpExcOnly: false, bpTick: 0, bpNext: this.bpSeedNext(),")
    rep("bpBatch: ['batch_records', 'eBMR and eBPR'],", "bpBatch: ['batch_records', 'eBMR and eBPR'], bpLots: ['material_lots', 'eBMR and eBPR'], bpEqSt: ['equipment_cleaning_status', 'eBMR and eBPR'], bpPo: ['process_orders', 'eBMR and eBPR'],")
    C = lambda p, n, t, l: {"path": p, "name": n, "t": t, "len": l}
    J = lambda arr: ','.join(json.dumps(x, separators=(',', ':')) for x in arr)
    lots = [C(["id"], "lot_no", "text", 25), C(["mat"], "material_id", "text", 12), C(["ven"], "vendor_id", "text", 12), C(["qty"], "qty_received", "num", 12), C(["left"], "qty_left", "num", 12), C(["uom"], "uom", "text", 8), C(["mfg"], "mfg_date", "date", 11), C(["exp"], "expiry_date", "date", 11), C(["status"], "status", "text", 12), C(["ar"], "qc_report_no", "text", 20), C(["potency"], "potency_pct", "text", 8), C(["rel", "by"], "released_by", "text", 40), C(["rel", "when"], "released_on", "datetime", 17), C(["by"], "received_by", "text", 40), C(["use"], "consumption", "json", 2000), C(["hist"], "history", "json", 2000)]
    eqs = [C(["id"], "equipment_id", "text", 15), C(["hold"], "clean_hold_hours", "int", 4), C(["camp"], "campaign_batches", "int", 3), C(["last"], "last_cleaned_ms", "text", 14), C(["type"], "last_cleaning_type", "text", 30), C(["by"], "cleaned_by", "text", 40), C(["used"], "campaign_batches_used", "json", 400), C(["hist"], "history", "json", 2000)]
    pos = [C(["id"], "id", "text", 24), C(["po"], "process_order", "text", 20), C(["pcode"], "product_code", "text", 10), C(["line"], "line_code", "text", 10), C(["batchNo"], "batch_no", "text", 20), C(["size"], "qty", "num", 12), C(["unit"], "unit", "text", 12), C(["start"], "planned_start", "date", 11), C(["src"], "source", "text", 40), C(["status"], "status", "text", 22), C(["rel", "by"], "released_by", "text", 40), C(["rel", "when"], "released_on", "datetime", 17), C(["bid"], "batch_record", "text", 13), C(["why"], "reject_reason", "text", 200), C(["by"], "entered_by", "text", 40), C(["when"], "entered_on", "date", 11), C(["hist"], "history", "json", 2000)]
    rep('"bpBatch":[', '"bpLots":[' + J(lots) + '],"bpEqSt":[' + J(eqs) + '],"bpPo":[' + J(pos) + '],"bpBatch":[')
    addB = [C(["po"], "process_order", "text", 20), C(["recon", "auto"], "recon_dev_auto", "text", 5), C(["excRev", "by"], "exceptions_reviewed_by", "text", 40), C(["excRev", "when"], "exceptions_reviewed_on", "datetime", 17), C(["excRev", "n"], "exceptions_reviewed", "int", 4)]
    rep('{"path":["docNo"],"name":"doc_no","t":"text","len":18}]', '{"path":["docNo"],"name":"doc_no","t":"text","len":18},' + J(addB) + ']')
    # reports
    rep("add('bp4', 'eBMR and eBPR', 'Flagged batch steps', 'Steps recorded outside their limits with the remark and the deviation number.', ['Record', 'Batch', 'Step', 'Title', 'Flag', 'Remark', 'Deviation', 'Done by'], bf);",
        "add('bp4', 'eBMR and eBPR', 'Flagged batch steps', 'Steps recorded outside their limits with the remark and the deviation number.', ['Record', 'Batch', 'Step', 'Title', 'Flag', 'Remark', 'Deviation', 'Done by'], bf);\n"
        "{ const lots = s.bpLots || []; const mt = (id) => (s.supMat || []).find((x) => x.id === id) || {};\n"
        "add('bp11', 'eBMR and eBPR', 'Material lots and FEFO', 'Every lot received for dispensing with its status, QC report, potency, expiry and what is left, in first expiry first out order per material, and every quantity dispensed from it.', ['Lot', 'Material', 'Vendor', 'Received', 'Left', 'Unit', 'Manufactured', 'Expiry', 'Status', 'QC report', 'Potency', 'Released by', 'Dispensed to'], lots.slice().sort((a, z) => String(a.mat).localeCompare(z.mat) || this.lbParse(a.exp) - this.lbParse(z.exp)).map((l) => [l.id, (mt(l.mat).item || l.mat) + ' ' + (mt(l.mat).name || ''), l.ven, l.qty, l.left, l.uom, l.mfg, l.exp, l.status, l.ar, l.potency, l.rel ? l.rel.by + ', ' + l.rel.when : '', (l.use || []).map((u) => u.bid + ' step ' + u.step + ': ' + u.qty + ' ' + u.unit).join('; ')]));\n"
        "add('bp12', 'eBMR and eBPR', 'Process orders from the ERP', 'Process orders received from the ERP, imported or entered, with the QA release and the batch record created from each.', ['Process order', 'Product code', 'Line', 'Batch', 'Quantity', 'Planned start', 'Source', 'Status', 'Released by', 'Batch record', 'Reason rejected'], (s.bpPo || []).map((p) => [p.po, p.pcode, p.line, p.batchNo, p.size + ' ' + p.unit, p.start, p.src, p.status, p.rel ? p.rel.by + ', ' + p.rel.when : '', p.bid, p.why || '']));\n"
        "add('bp13', 'eBMR and eBPR', 'Review by exception', 'Every exception of each batch record: values out of limit, remarks, steps not applicable or skipped by a condition, corrections, typed weights, FEFO overrides, time windows missed, in-process checks and yields, with who reviewed them.', ['Batch record', 'Batch', 'Status', 'Kind', 'Exception', 'Reviewed by'], [].concat.apply([], (s.bpBatch || []).map((b) => this.bpExceptions(b).map((x) => [b.id, b.batchNo, b.status, x.kind, x.text, b.excRev ? b.excRev.by + ', ' + b.excRev.when : '']))));\n"
        "add('bp14', 'eBMR and eBPR', 'Equipment cleaning, hold time and campaign', 'Process equipment with the last cleaning, the clean hold time left and the batches made in the campaign since the full cleaning.', ['Equipment', 'Last cleaning', 'Type', 'By', 'Clean hold time (h)', 'Campaign (batches)', 'Batches in the campaign', 'Ready'], (s.bpEqSt || []).map((x) => { const r = this.bpEqReady(x.id, ''); return [x.id, x.last ? this.bpTs(x.last) : '', x.type, x.by, x.hold, x.camp, (x.used || []).join(', '), r.ok ? 'Yes' : 'No: ' + r.why]; })); }")
    return m

# ---------------- template
def lab(i, l): return f'<label for="{i}" class="lbl">{l}</label>'
def fld(i, l, val, st, ph='', flex='1 1 180px', typ='text'):
    return f'<div style="flex:{flex};min-width:0;display:flex;flex-direction:column;gap:4px">{lab(i, l)}<input id="{i}" type="{typ}" class="inp" placeholder="{ph}" value="{{{{{val}}}}}" onChange="{{{{{st}}}}}"></div>'
def sel(i, l, opts, st, flex='1 1 220px'):
    return f'<div style="flex:{flex};min-width:0;display:flex;flex-direction:column;gap:4px">{lab(i, l)}<select id="{i}" class="inp" onChange="{{{{{st}}}}}"><sc-for list="{{{{{opts}}}}}" as="o" hint-placeholder-count="4"><option value="{{{{o.value}}}}" selected="{{{{o.selected}}}}">{{{{o.label}}}}</option></sc-for></select></div>'
def iff(k, body): return f'<sc-if value="{{{{{k}}}}}" hint-placeholder-val="{{{{false}}}}">{body}</sc-if>'
def line(val, style='background:#EEF3F1'): return f'<div style="flex:1 1 100%;padding:10px 12px;border-radius:8px;font-size:13px;{style}">{{{{{val}}}}}</div>'
def btn(lbl, h, p=True): return f'<button type="button" class="{"btnp" if p else "btn"}" onClick="{{{{{h}}}}}">{lbl}</button>'
def card(title, note, body, extra=''):
    return f'<div class="card pad" style="display:flex;flex-direction:column;gap:12px{extra}"><h2 class="h2">{title}</h2>' + (f'<div class="muted" style="font-size:13px">{note}</div>' if note else '') + body + '</div>'
def row(body): return f'<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">{body}</div>'
def chips(lst): return f'<sc-for list="{{{{{lst}}}}}" as="m" hint-placeholder-count="2"><button type="button" class="btn" style="height:34px;font-size:12px;{{{{m.style}}}}" onClick="{{{{m.go}}}}">{{{{m.label}}}}</button></sc-for>'
WARN = 'background:#FBEBD3;color:#7A3A06'

EXEC = (iff('bpTwShow', line('bpTwLine', '{{bpTwStyle}}'))
        + iff('bpExecIsAck', line('bpAckLine'))
        + iff('bpExecIsIpc', line('bpIpcLine', '{{bpIpcStyle}}'))
        + iff('bpExecLotReg', sel('bp-lsel', 'Lot (QA released, in date, first expiry first out)', 'bpLotSelOpts', 'bpSetLotSel', '3 1 100%') + line('bpFefoLine')
              + iff('bpFefoNeed', fld('bp-fefo', 'Reason to use this lot before the first expiring lot (flagged for QA)', 'bpFefoVal', 'bpSetFefo', '', '3 1 100%')))
        + iff('bpTargetShow', line('bpTargetLine'))
        + iff('bpExecBal', sel('bp-bal', 'Balance', 'bpBalOpts', 'bpSetBal', '2 1 260px')
              + '<div style="display:flex;gap:8px;align-items:flex-end">' + btn('Read the tare from the balance', 'bpBalTare', False) + btn('Read the gross from the balance', 'bpBalGross', False) + '</div>'
              + line('bpBalLine')
              + '<div class="muted" style="flex:1 1 100%;font-size:12px">If the balance cannot be reached, type both weights and give the reason. Typed weights are an exception: a second person checks the step and QA reviews it.</div>'
              + fld('bp-wt', 'Tare typed in', 'bpMtVal', 'bpSetMt', '', '1 1 120px') + fld('bp-wg', 'Gross typed in', 'bpMgVal', 'bpSetMg', '', '1 1 120px') + fld('bp-wr', 'Reason the balance was not read', 'bpMrVal', 'bpSetMr', '', '3 1 300px'))
        + iff('bpExecIsClean', sel('bp-ctype', 'Type of cleaning', 'bpCTypeOpts', 'bpSetCType'))
        + iff('bpEqLineShow', line('bpEqLine'))
        + iff('bpExecIsPou', line('bpPouLine') + fld('bp-scan', 'Scan the container label', 'bpScanVal', 'bpSetScan', 'Scan with the barcode scanner', '3 1 100%')
              + '<div style="flex:1 1 100%;display:flex;flex-direction:column;gap:4px"><sc-for list="{{bpPouRows}}" as="p" hint-placeholder-count="2"><div class="row"><div style="flex:1 1 300px;min-width:0;font-size:13px">{{p.text}}</div><span class="chip" style="{{p.style}}">{{p.state}}</span></div></sc-for></div>'))

LABELS = iff('bpHasLabels', card('Dispensing labels', 'Each dispensed container carries this code as a Code 128 barcode. It is scanned at the point of use to confirm the material, the lot, the quantity and the hold time.',
              '<div><sc-for list="{{bpLabels}}" as="l" hint-placeholder-count="2"><div class="row"><div style="flex:1 1 260px;min-width:0;font-size:13px">{{l.text}}</div><span class="mono" style="font-size:12px">{{l.code}}</span></div></sc-for></div><div>' + btn('Print the labels', 'bpPrintLabels', False) + '</div>'))
VERIFY = iff('bpVfShow', card('Second-person check in this session', 'The checker enters their own login ID and password here, without signing anyone out. The checker cannot be the person who did the step and needs the Review permission. Signature meaning: Checked, data is accurate and complete.',
              row(sel('bp-vfs', 'Step to check', 'bpVfOpts', 'bpSetVfs', '3 1 100%') + fld('bp-vfl', 'Checker login ID', 'bpVflVal', 'bpSetVfl', '', '1 1 160px') + fld('bp-vfp', 'Checker password', 'bpVfpVal', 'bpSetVfp', '', '1 1 160px', 'password') + fld('bp-vfc', 'Checker comment', 'bpVfcVal', 'bpSetVfc', 'Weight and lot checked against the label', '2 1 260px') + btn('Check and sign as the second person', 'bpVerifyHere')), ';border-left:4px solid #0E6B5B'))
PICK = iff('bpPickShow', card('Pick list (bill of materials, first expiry first out)', 'Only lots released by QA, in date and with stock are listed, first expiry first.',
              '<div><sc-for list="{{bpPickRows}}" as="p" hint-placeholder-count="3"><div class="row" style="align-items:flex-start"><div style="flex:1 1 280px;min-width:0"><div style="font-weight:500;font-size:13px">{{p.text}}</div><div class="muted" style="font-size:12px">{{p.lots}}</div></div></div></sc-for></div>'))
EXC = iff('bpExcShow', card('Review by exception', '{{bpExcLine}}',
              '<div><sc-for list="{{bpExcRows}}" as="x" hint-placeholder-count="3"><div class="row" style="align-items:flex-start"><span class="chip" style="' + WARN + ';flex:0 0 auto">{{x.kind}}</span><div style="flex:1 1 300px;min-width:0;font-size:13px">{{x.text}}</div></div></sc-for></div>'
              + iff('bpExcReviewShow', '<div>' + btn('Sign the review of the exceptions', 'bpExcReview') + '</div>'), ';border-left:4px solid #B45309'))
AUDIT = (card('Reports of this batch record', 'Electronic batch record as PDF: the full record, the critical process parameters, the exceptions, or the yield summary.',
              '<div style="display:flex;flex-wrap:wrap;gap:8px">' + btn('Full record (PDF)', 'bpPdfFull', False) + btn('Critical parameters (PDF)', 'bpPdfCpp', False) + btn('Exceptions (PDF)', 'bpPdfExc', False) + btn('Yield summary (PDF)', 'bpPdfYield', False) + '</div>')
         + '<div class="card pad"><h2 class="h2" style="margin-bottom:4px">Audit trail of this batch record</h2><div class="muted" style="font-size:13px;margin-bottom:6px">Saved automatically with every change: who, when, what and the old and new value. It cannot be edited.</div>'
         + iff('bpAudNone', '<div class="muted" style="font-size:13px">No change recorded in this session yet.</div>')
         + '<sc-for list="{{bpAudRows}}" as="l" hint-placeholder-count="3"><div class="row"><div class="mono" style="flex:0 0 130px;font-size:12px">{{l.when}}</div><div style="flex:0 0 140px;font-weight:500">{{l.who}}</div><div style="flex:1 1 200px;min-width:0;font-size:13px">{{l.text}}</div></div></sc-for></div>')
EXCBTN = '<div style="display:flex;flex-wrap:wrap;gap:8px">' + chips('bpExcBtn') + '</div>'

PO = iff('bpIsPo', '<div style="display:flex;flex-direction:column;gap:16px">'
    + card('Process orders from the ERP', 'SAP S/4HANA, or another ERP, sends process orders to eQMS through the interface POST /api/erp/process-orders; you can also import the ERP export as CSV or enter one by hand. When QA releases a process order, eQMS creates the executable batch record from the effective master record of the product code and line, with its bill of materials.',
        '<div><sc-for list="{{bpPoRows}}" as="p" hint-placeholder-count="2"><div class="row" style="align-items:flex-start"><span class="mono" style="flex:0 0 110px;font-size:12px">{{p.id}}</span><div style="flex:1 1 280px;min-width:0"><div style="font-weight:500;font-size:13px">{{p.line}}</div><div class="muted" style="font-size:12px">{{p.note}}</div></div><span class="chip" style="{{p.style}}">{{p.status}}</span>'
        + '<sc-if value="{{p.canRel}}" hint-placeholder-val="{{false}}"><button type="button" class="btnp" style="height:32px;font-size:12px" onClick="{{p.release}}">{{p.relLabel}}</button><button type="button" class="btn" style="height:32px;font-size:12px" onClick="{{p.reject}}">{{p.rejLabel}}</button></sc-if></div></sc-for></div>'
        + iff('bpPoNone', '<div class="muted" style="font-size:13px">No process order yet.</div>')
        + row(fld('bp-porj', 'Reason, if a process order is rejected', 'bpPorjVal', 'bpSetPorj', 'Wrong batch size in the ERP', '3 1 100%')))
    + card('Enter or import process orders', 'The CSV export needs the columns Process order, Product code, Line, Batch, Quantity, Unit and Start date.',
        row(fld('bp-pon', 'Process order', 'bpPoNVal', 'bpSetPoN', '1000045822', '1 1 160px') + sel('bp-popc', 'Product code', 'bpPoPcOpts', 'bpSetPoPc', '1 1 200px') + sel('bp-poln', 'Line', 'bpPoLnOpts', 'bpSetPoLn', '1 1 160px') + fld('bp-pob', 'Batch number', 'bpPoBVal', 'bpSetPoB', 'APS-L2P-005-26', '1 1 160px') + fld('bp-pos', 'Quantity', 'bpPoSVal', 'bpSetPoS', '', '1 1 120px') + sel('bp-pou', 'Unit', 'bpPoUOpts', 'bpSetPoU', '1 1 120px') + fld('bp-pod', 'Planned start', 'bpPoDVal', 'bpSetPoD', '', '1 1 160px', 'date') + btn('Enter the process order', 'bpPoAdd'))
        + row('<div style="flex:2 1 300px;min-width:0;display:flex;flex-direction:column;gap:4px">' + lab('bp-pof', 'Import the ERP export (CSV)') + '<input id="bp-pof" type="file" accept=".csv,.txt" class="inp" style="height:auto;padding:8px" onChange="{{bpPoFile}}"></div>'))
    + '</div>')
LOTS = iff('bpIsLots', '<div style="display:flex;flex-direction:column;gap:16px">'
    + card('Material lots', 'A lot is received into quarantine and can be dispensed only after QA releases it with the QC report and, for an active substance, its potency. Expired lots and lots without stock are never offered. Dispensing uses the first expiring lot first.',
        '<div><sc-for list="{{bpLotRows}}" as="l" hint-placeholder-count="4"><div class="row" style="align-items:flex-start"><span class="mono" style="flex:0 0 110px;font-size:12px">{{l.id}}</span><div style="flex:1 1 300px;min-width:0;font-size:13px">{{l.line}}</div><span class="chip" style="{{l.style}}">{{l.status}}</span></div></sc-for></div>')
    + card('Receive a lot into quarantine', '', row(sel('bp-lmat', 'Material', 'bpLotMatOpts', 'bpSetLotMat', '2 1 260px') + sel('bp-lven', 'Vendor', 'bpLotVenOpts', 'bpSetLotVen', '2 1 260px') + fld('bp-lnum', 'Lot number', 'bpLnVal', 'bpSetLn', 'MCC-2607', '1 1 160px') + fld('bp-lq', 'Quantity received', 'bpLqVal', 'bpSetLq', '', '1 1 120px') + fld('bp-lm', 'Date of manufacture', 'bpLmVal', 'bpSetLm', '', '1 1 160px', 'date') + fld('bp-le', 'Expiry or retest date', 'bpLeVal', 'bpSetLe', '', '1 1 160px', 'date') + btn('Sign the receipt into quarantine', 'bpLotReceive')))
    + card('QA release of a lot', 'QA enters the analytical report from the LIMS and the potency (assay, as is) used to adjust the quantity to dispense.', row(sel('bp-qlot', 'Lot in quarantine', 'bpQLotOpts', 'bpSetQLot', '2 1 260px') + sel('bp-qdec', 'Decision', 'bpQDecOpts', 'bpSetQDec', '1 1 160px') + fld('bp-la', 'QC analytical report', 'bpLaVal', 'bpSetLa', 'AR-26-0901', '1 1 160px') + fld('bp-lp', 'Potency, percent (if assayed)', 'bpLpVal', 'bpSetLp', '99.0', '1 1 140px') + btn('Sign the lot decision', 'bpLotDecide')))
    + '</div>')
EQST = iff('bpIsEqst', '<div style="display:flex;flex-direction:column;gap:16px">'
    + card('Equipment status for batch execution', 'Before an equipment step is recorded, eQMS checks calibration and maintenance (Equipment), the cleaning record, the clean hold time and the campaign length. Equipment that fails any check blocks the step.',
        '<div><sc-for list="{{bpEqRows}}" as="e" hint-placeholder-count="4"><div class="row" style="align-items:flex-start"><span class="mono" style="flex:0 0 110px;font-size:12px">{{e.id}}</span><div style="flex:1 1 300px;min-width:0"><div style="font-size:13px">{{e.line}}</div><div class="muted" style="font-size:12px">{{e.note}}</div></div><span class="chip" style="{{e.style}}">{{e.status}}</span></div></sc-for></div>')
    + card('Cleaning rule', 'The validated clean hold time and campaign length. Cleaning itself is recorded as a cleaning step in a batch record.', row(sel('bp-eqs', 'Equipment', 'bpEqSelOpts', 'bpSetEqSel', '2 1 280px') + fld('bp-eh', 'Clean hold time, hours', 'bpEhVal', 'bpSetEh', '72', '1 1 140px') + fld('bp-ec', 'Campaign length, batches', 'bpEcVal', 'bpSetEc', '3', '1 1 140px') + btn('Sign the cleaning rule', 'bpEqRule')))
    + '</div>')
DESIGN = (iff('bpSIsIpc', fld('bp-ipe', 'Check every (minutes)', 'bpSIpeVal', 'bpSetSIpe', '30', '1 1 140px') + fld('bp-ipn', 'Number of readings', 'bpSIpnVal', 'bpSetSIpn', '4', '1 1 140px'))
          + iff('bpSIsPou', fld('bp-phold', 'Dispensing hold time (hours)', 'bpSHoldVal', 'bpSetSHold', '24', '1 1 180px'))
          + chips('bpSMatX')
          + '<div style="flex:3 1 100%;min-width:0;display:flex;flex-wrap:wrap;gap:12px">' + fld('bp-scond', 'Run only if (condition on an earlier key, optional)', 'bpSCondVal', 'bpSetSCond', 'A3 > 7.2', '2 1 260px') + fld('bp-twr', 'Time window from key', 'bpSTwrVal', 'bpSetSTwr', 'A2', '1 1 120px') + fld('bp-twn', 'Not before (minutes)', 'bpSTwnVal', 'bpSetSTwn', '', '1 1 120px') + fld('bp-twx', 'Within (minutes)', 'bpSTwxVal', 'bpSetSTwx', '', '1 1 120px') + '</div>')

def patch_tpl(m):
    a = m.index('<sc-if value="{{isBpr}}"')
    b = m.index('<sc-if value="{{bpIsDash}}"', a)
    t = m[a:b]
    def rep(x, y):
        nonlocal t
        n = t.count(x)
        if n != 1: print('TPL COUNT', n, x[:120]); sys.exit(1)
        t = t.replace(x, y)
    rep('<sc-if value="{{bpExecIsSel}}"', EXEC + '<sc-if value="{{bpExecIsSel}}"')
    rep('<sc-if value="{{bpCorrShow}}"', LABELS + VERIFY + '<sc-if value="{{bpCorrShow}}"')
    rep('<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><h2 class="h2">Steps</h2><div class="muted" style="font-size:13px">Steps marked * are critical. A second person checks them.</div>',
        PICK + '<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><h2 class="h2">Steps</h2><div class="muted" style="font-size:13px">Steps marked * are critical. A second person checks them. Typed weights are checked too. Steps whose condition is not met are skipped automatically and shown as skipped.</div>' + EXCBTN)
    rep('<sc-if value="{{bpDecideShow}}"', EXC + '<sc-if value="{{bpDecideShow}}"')
    i = t.index('<sc-for list="{{bpHist}}"'); j = t.index('</sc-for></div>', i) + len('</sc-for></div>')
    t = t[:j] + AUDIT + t[j:]
    rep('<sc-if value="{{bpIsMbr}}"', PO + LOTS + EQST + '<sc-if value="{{bpIsMbr}}"')
    rep('<sc-for list="{{bpSCrit}}"', DESIGN + '<sc-for list="{{bpSCrit}}"')
    rep('onClick="{{r.verify}}">Check and sign</button>', 'onClick="{{r.verify}}">Check and sign step {{r.no}}</button>')
    return m[:a] + t + m[b:]

if __name__ == '__main__':
    for src, dst in [(P + 'Main_b55.html', P + 'Main_b56.html'), (P + 'eQMS_full_b55.html', P + 'eQMS_full_b56.html')]:
        m = open(src).read(); m = patch_js(m); m = patch_tpl(m); open(dst, 'w').write(m); print('patched', dst, len(m))
