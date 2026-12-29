# data dictionary for b75: audit trail review columns, unusual entry dispositions, detection rules, document templates
import openpyxl, copy, re, json
from playwright.sync_api import sync_playwright
OUT = '/home/claude/eqms/out/eQMS_data_dictionary.xlsx'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto('file:///home/claude/eqms/o75/eQMS.html'); pg.wait_for_selector('#lg-id')
    SPEC = pg.evaluate("()=>{const s=window.__comp.sbSpec();return {alRev:s.alRev, awFlg:s.awFlg, awRules:s.awRules, tpRecs:s.tpRecs}}"); b.close()
TS = {'int': 'BIGINT', 'num': 'DECIMAL(19,4)', 'bool': 'BIT', 'date': 'DATE', 'datetime': 'DATETIME2(0)'}
wb = openpyxl.load_workbook(OUT); T = wb['Tables']; C = wb['Columns']; R = wb['Rules']
cst = [copy.copy(C.cell(row=2, column=i)._style) for i in range(1, 8)]; tst = [copy.copy(T.cell(row=2, column=i)._style) for i in range(1, 8)]
rows = [list(r) for r in C.iter_rows(min_row=2, values_only=True) if r[0]]
have = set(r[0] for r in rows)
def spec_rows(view, key, keys):
    return [[view, i + 1, c['name'], TS.get(c['t'], 'NVARCHAR(MAX)'), '$.' + '.'.join(c['path']), 'Yes' if c['path'][0] in keys and len(c['path']) == 1 else None, 'b75'] for i, c in enumerate(SPEC[key])]
ar = [r for r in rows if r[0] == 'eqms.audit_trail_reviews']
if not any(r[2] == 'unusual_entries' for r in ar):
    rows += [r for r in spec_rows('eqms.audit_trail_reviews', 'alRev', ['id']) if r[2] not in [x[2] for x in ar]]
    k = len(ar)
    for r in rows:
        if r[0] == 'eqms.audit_trail_reviews' and r[6] == 'b75': k += 1; r[1] = k; r[6] = 'b75: periodic review signed in the Audit trail'
NEWV = {
 'eqms.audit_trail_flag_dispositions': ('Audit trail', 'awFlg', 'One row per signed disposition of an unusual audit trail entry', 'id', spec_rows('eqms.audit_trail_flag_dispositions', 'awFlg', ['id'])),
 'eqms.audit_trail_rules': ('Audit trail', 'awRules', 'One row per detection rule, with its thresholds and version (history in hist)', 'id', spec_rows('eqms.audit_trail_rules', 'awRules', ['id'])),
 'eqms.document_templates': ('Document templates', 'tpRecs', 'One row per template version, with its workflow status, signatures and history', 'id, ver', spec_rows('eqms.document_templates', 'tpRecs', ['id', 'ver'])),
 'eqms.document_template_sections': ('Document templates', 'tpRecs (sections)', 'One row per section of a template version', 'section_key', [['eqms.document_template_sections', i + 1, c, t, pth, 'Yes' if c == 'section_key' else None, 'b75'] for i, (c, t, pth) in enumerate([('section_key', 'NVARCHAR(MAX)', 'record_id|seq'), ('record_key', 'NVARCHAR(400)', 'record_store.record_id'), ('template_id', 'NVARCHAR(MAX)', '$.id'), ('version', 'NVARCHAR(MAX)', '$.ver'), ('type_id', 'NVARCHAR(MAX)', '$.type'), ('template_status', 'NVARCHAR(MAX)', '$.status'), ('seq', 'INT', '$.sections[] position'), ('section_no', 'NVARCHAR(10)', '$.sections[].no'), ('heading', 'NVARCHAR(200)', '$.sections[].head'), ('guidance', 'NVARCHAR(2000)', '$.sections[].guide'), ('is_required', 'BIT', '$.sections[].req'), ('changed_at', 'DATETIME2(3)', 'record_store.changed_at'), ('changed_by', 'NVARCHAR(200)', 'record_store.changed_by')])]),
 'eqms.document_template_layout': ('Document templates', 'tpRecs (layout)', 'One row per header, footer or signature block field of a template version', 'record_key + part + seq', [['eqms.document_template_layout', i + 1, c, t, pth, 'Yes' if c in ('record_key', 'part', 'seq') else None, 'b75'] for i, (c, t, pth) in enumerate([('record_key', 'NVARCHAR(400)', 'record_store.record_id'), ('template_id', 'NVARCHAR(MAX)', '$.id'), ('version', 'NVARCHAR(MAX)', '$.ver'), ('part', 'NVARCHAR(20)', 'Header, Footer or Signature block'), ('seq', 'INT', 'position in $.layout.hdr / ftr / sig'), ('field', 'NVARCHAR(MAX)', '$.layout.hdr[] / ftr[] / sig[]'), ('is_required', 'BIT', 'Document number, Version, Effective date; Page x of y, Format number; Prepared, Reviewed, Approved by (QA)'), ('changed_at', 'DATETIME2(3)', 'record_store.changed_at'), ('changed_by', 'NVARCHAR(200)', 'record_store.changed_by')])])
}
for name, v in NEWV.items():
    if name not in have: rows += v[4]
C.delete_rows(2, C.max_row)
for i, r in enumerate(rows):
    for j, v in enumerate(r):
        cell = C.cell(row=2 + i, column=j + 1); cell.value = v; cell._style = copy.copy(cst[j])
C.auto_filter.ref = 'A1:G%d' % (1 + len(rows))
cnt = {}
for r in rows: cnt[r[0]] = cnt.get(r[0], 0) + 1
tv = set()
for r in T.iter_rows(min_row=2):
    if r[1].value:
        tv.add(r[1].value)
        if r[1].value in cnt: r[5].value = cnt[r[1].value]
for name, (mod, coll, store, key, _) in NEWV.items():
    if name in tv: continue
    T.append([mod, name, coll, store, key, cnt.get(name, 0), 'Superseded, Retired, Withdrawn' if name == 'eqms.document_templates' else None]); rr = T.max_row
    for j in range(7): T.cell(row=rr, column=j + 1)._style = copy.copy(tst[j])
T.auto_filter.ref = 'A1:G%d' % T.max_row
rst = [copy.copy(R.cell(row=2, column=i)._style) for i in range(1, 4)]
for rule in [('Unusual audit trail entries are dispositioned by someone other than the person who acted', 'App: the detection rules flag entries; a disposition (justified with evidence, or raised as an existing deviation) needs the Review or QA approver permission, is signed, cannot be changed, and is refused for your own actions. Stored in audit_trail_flag_dispositions.', 'EU GMP Annex 11 section 9; PIC/S PI 041-1 section 9.4; MHRA GxP data integrity guidance 6.13'),
             ('Periodic audit trail review is signed by QA with no gap and no open unusual entries', 'App: a QA approver signs the review of all modules or one module; the period follows on from the last review; every unusual entry of the period must be dispositioned; the outcome follows the dispositions. Stored in audit_trail_reviews.', 'EU GMP Annex 11 section 9; 21 CFR 211.68 and 11.10(e); WHO TRS 1033 Annex 4'),
             ('Detection rules change only by QA with a reason and signature', 'App: each change of a detection rule makes a new version with the reason and the signature, kept in hist of audit_trail_rules.', 'EU GMP Annex 11 sections 10 and 14'),
             ('Document templates: author, reviewer, QA approver and the person who makes it effective are separate', 'App: the author cannot review, approve or make effective; the reviewer cannot approve; a QA approver approves; a document controller or QA approver with current training makes it effective; revisions need a change control; required sections and header, footer and signature fields cannot be removed.', 'EU GMP Chapter 4 (4.1 to 4.4); 21 CFR 211.100 and 11.10; ICH Q10 3.2.4')]:
    if any(r[0].value == rule[0] for r in R.iter_rows(min_row=2)): continue
    R.append(list(rule)); rr = R.max_row
    for j in range(3): R.cell(row=rr, column=j + 1)._style = copy.copy(rst[j])
RM = wb['Read me']
nviews = len(cnt); ncols = len(rows)
for row in RM.iter_rows():
    for cell in row:
        if isinstance(cell.value, str): cell.value = re.sub(r'\b\d+ views, [\d,]+ columns', f'{nviews} views, {ncols:,} columns', cell.value)
wb.save(OUT); print('views', nviews, 'columns', ncols)
