# data dictionary for b79: Word editor columns on documents and document templates
import openpyxl, copy, re
from playwright.sync_api import sync_playwright
OUT = '/home/claude/eqms/out/eQMS_data_dictionary.xlsx'; SRC = '/tmp/dd_b78_backup.xlsx'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto('file:///home/claude/eqms/o79/eQMS.html'); pg.wait_for_selector('#lg-id')
    SPEC = pg.evaluate("()=>{const s=window.__comp.sbSpec();return {dcDocs:s.dcDocs, tpRecs:s.tpRecs}}"); b.close()
TS = {'int': 'BIGINT', 'num': 'DECIMAL(19,4)', 'bool': 'BIT', 'date': 'DATE', 'datetime': 'DATETIME2(0)'}
wb = openpyxl.load_workbook(SRC); T = wb['Tables']; C = wb['Columns']; R = wb['Rules']
cst = [copy.copy(C.cell(row=2, column=i)._style) for i in range(1, 8)]
rows = [list(r) for r in C.iter_rows(min_row=2, values_only=True) if r[0]]
NEW = {'eqms.documents': ('dcDocs', ['file_made_with', 'file_history']), 'eqms.documents_effective': ('dcDocs', ['file_made_with', 'file_history']), 'eqms.document_templates': ('tpRecs', ['word_file', 'word_sha256', 'word_edited_by', 'word_edited_at', 'word_history'])}
for view, (key, names) in NEW.items():
    have = [r for r in rows if r[0] == view]
    if not have or any(r[2] == names[0] for r in have): continue
    k = max(r[1] for r in have); last = max(i for i, r in enumerate(rows) if r[0] == view)
    cols = [c for c in SPEC[key] if c['name'] in names]
    add = [[view, k + i + 1, c['name'], TS.get(c['t'], 'NVARCHAR(MAX)'), '$.' + '.'.join(c['path']), None, 'b79: Word editor'] for i, c in enumerate(cols)]
    rows = rows[:last + 1] + add + rows[last + 1:]
C.delete_rows(2, C.max_row)
for i, r in enumerate(rows):
    for j, v in enumerate(r):
        cell = C.cell(row=2 + i, column=j + 1); cell.value = v; cell._style = copy.copy(cst[j])
C.auto_filter.ref = 'A1:G%d' % (1 + len(rows))
cnt = {}
for r in rows: cnt[r[0]] = cnt.get(r[0], 0) + 1
for r in T.iter_rows(min_row=2):
    if r[1].value in cnt: r[5].value = cnt[r[1].value]
rst = [copy.copy(R.cell(row=2, column=i)._style) for i in range(1, 4)]
for rule in [('Word files are edited only on drafts, by the author, and every save is a new signed file version', 'App: the Word editor opens the .docx of a draft DMS version (author only) or of a draft template (author only); each save writes a new .docx with its SHA-256, a PDF rendition and an electronic signature; the earlier file is kept in file_history (word_history for templates); the history says how many paragraphs, tables and rows changed. Unchanged paragraphs keep their original Word XML; pictures, fields, hyperlinks, content controls and tracked changes are kept unchanged. Effective versions are changed only through a revision.', 'EU GMP Chapter 4.1, 4.3 and 4.5; EU GMP Annex 11 sections 9 and 14; 21 CFR 211.100 and 11.10(e)')]:
    if any(r[0].value == rule[0] for r in R.iter_rows(min_row=2)): continue
    R.append(list(rule)); rr = R.max_row
    for j in range(3): R.cell(row=rr, column=j + 1)._style = copy.copy(rst[j])
nviews = len(cnt); ncols = len(rows)
for row in wb['Read me'].iter_rows():
    for cell in row:
        if isinstance(cell.value, str): cell.value = re.sub(r'\b\d+ views, [\d,]+ columns', f'{nviews} views, {ncols:,} columns', cell.value)
wb.save(OUT); print('views', nviews, 'columns', ncols)
