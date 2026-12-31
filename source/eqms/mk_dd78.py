# data dictionary for b78: AI designs of eBMR and eBPR, their steps, and the new master record columns
import openpyxl, copy, re
from playwright.sync_api import sync_playwright
OUT = '/home/claude/eqms/out/eQMS_data_dictionary.xlsx'
SRC = '/tmp/dd_b77_backup.xlsx'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto('file:///home/claude/eqms/o78/eQMS.html'); pg.wait_for_selector('#lg-id')
    SPEC = pg.evaluate("()=>{const s=window.__comp.sbSpec();return {bdRecs:s.bdRecs, bpMbr:s.bpMbr}}"); STD = pg.evaluate("()=>window.__comp.sbStd78(window.__comp.state)[0].cols"); b.close()
TS = {'int': 'BIGINT', 'num': 'DECIMAL(19,4)', 'bool': 'BIT', 'date': 'DATE', 'datetime': 'DATETIME2(0)'}
wb = openpyxl.load_workbook(SRC); T = wb['Tables']; C = wb['Columns']; R = wb['Rules']
cst = [copy.copy(C.cell(row=2, column=i)._style) for i in range(1, 8)]; tst = [copy.copy(T.cell(row=2, column=i)._style) for i in range(1, 8)]
rows = [list(r) for r in C.iter_rows(min_row=2, values_only=True) if r[0]]
mb = [r for r in rows if r[0] == 'eqms.master_batch_records']
newmb = [c for c in SPEC['bpMbr'] if c['name'] in ('ai_design_id', 'source_document', 'bom_auto_mapping')]
if mb and not any(r[2] == 'ai_design_id' for r in mb):
    k = max(r[1] for r in mb); last = max(i for i, r in enumerate(rows) if r[0] == 'eqms.master_batch_records')
    add = [['eqms.master_batch_records', k + i + 1, c['name'], TS.get(c['t'], 'NVARCHAR(MAX)'), '$.' + '.'.join(c['path']), None, 'b78: eBMR designed by AI from a draft; BOM linked automatically on approval'] for i, c in enumerate(newmb)]
    rows = rows[:last + 1] + add + rows[last + 1:]
have = set(r[0] for r in rows)
bd = [['eqms.batch_record_designs', i + 1, c['name'], TS.get(c['t'], 'NVARCHAR(MAX)'), '$.' + '.'.join(c['path']), 'Yes' if c['name'] == 'id' else None, 'b78'] for i, c in enumerate(SPEC['bdRecs'])]
st = [['eqms.batch_record_design_steps', i + 1, c['name'], TS.get(c['t'], 'NVARCHAR(MAX)'), ('$.steps[n].' + c['name']) if c['name'] not in ('step_key', 'design_id', 'seq') else ('record_id | n' if c['name'] == 'step_key' else ('$.id' if c['name'] == 'design_id' else 'n')), 'Yes' if c['name'] == 'step_key' else None, 'b78'] for i, c in enumerate(STD)]
NEWV = {'eqms.batch_record_designs': ('eBMR and eBPR', 'bdRecs', 'One row per AI design of an eBMR or eBPR made from a draft document (uploaded or pushed from DMS), with the source file SHA-256, the AI used, the bill of materials mapping and the master record made from it', 'id', bd),
        'eqms.batch_record_design_steps': ('eBMR and eBPR', 'bdRecs (steps)', 'One row per step proposed by the AI designer, with type, limits, material, confidence, source reference and whether the reviewer included it', 'step_key', st)}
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
    T.append([mod, name, coll, store, key, cnt.get(name, 0), 'Master record created, Discarded' if name == 'eqms.batch_record_designs' else None]); rr = T.max_row
    for j in range(7): T.cell(row=rr, column=j + 1)._style = copy.copy(tst[j])
T.auto_filter.ref = 'A1:G%d' % T.max_row
rst = [copy.copy(R.cell(row=2, column=i)._style) for i in range(1, 4)]
for rule in [('AI proposes an eBMR or eBPR; a person reviews every step and signs before a master record exists', 'App: the AI design is a proposal (status Proposed); creating the draft master record needs the Raise permission and an electronic signature Reviewed and found suitable with a comment; the master record then needs review and QA approval by other people. The source file is kept with its SHA-256. Stored in batch_record_designs and master_batch_records.ai_design_id.', 'EU GMP Annex 11 sections 4 and 14; EU GMP Chapter 4.15 to 4.18; 21 CFR 211.186 and 11.10; ICH Q9(R1)'),
             ('Bill of materials is mapped only from approved records', 'App: only an effective bill of materials and QA-approved materials are mapped; a bill of materials in approval is linked to the master record automatically when QA approves it, with a history entry; QA approval of the master record is blocked until then. Stored in master_batch_records.bom_auto_mapping.', '21 CFR 211.186(b)(2) and (3); EU GMP Chapter 4.14; Schedule M')]:
    if any(r[0].value == rule[0] for r in R.iter_rows(min_row=2)): continue
    R.append(list(rule)); rr = R.max_row
    for j in range(3): R.cell(row=rr, column=j + 1)._style = copy.copy(rst[j])
RM = wb['Read me']
nviews = len(cnt); ncols = len(rows)
for row in RM.iter_rows():
    for cell in row:
        if isinstance(cell.value, str): cell.value = re.sub(r'\b\d+ views, [\d,]+ columns', f'{nviews} views, {ncols:,} columns', cell.value)
wb.save(OUT); print('views', nviews, 'columns', ncols)
