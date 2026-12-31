# UAT: audit trail review and document templates (b78)
import openpyxl, copy
OUT = '/home/claude/eqms/out/eQMS_UAT_test_cases.xlsx'
wb = openpyxl.load_workbook(OUT); ws = wb['Test cases']; last = ws.max_row
st = [copy.copy(ws.cell(row=last, column=c)._style) for c in range(1, 10)]
n = int(ws.cell(row=last, column=1).value.split('-')[1])
C = [
('eBMR and eBPR designer (AI)', 'Upload a draft BMR in Word', 'As S. Menon open eBMR and eBPR, Design from draft (AI). Choose Draft_BMR_Liquid_injectable_LIQ_L1V.docx and press Design with AI; sign when asked.', 'A design BRD-yyyy-nnnn is made by the built-in designer (or Claude in the hosted app) with 13 steps in sections 01 to 05; product, product code LIQ, line L1V, minimum yield 95 and batch 100 are read from the header table.'),
('eBMR and eBPR designer (AI)', 'Step types from the draft', 'Look at the proposed steps of the LIQ draft.', 'Line clearance is a critical confirmation checked by IPQA; sodium chloride is a material weighing (0.9 kg ± 2 percent, done by the warehouse); pH is 6.8 to 7.2; filter integrity NLT 3.2 bar is critical; yield is 95 to 100 percent; the equipment step allows PF-MVL-2002 only.'),
('eBMR and eBPR designer (AI)', 'Source and confidence of each step', 'Read a step: its confidence chip, the source (table and row, or paragraph) and the notes. Open What the AI read and How the AI worked.', 'Each step names where in the draft it came from and how sure the AI is; low-confidence steps are marked; the text read from the document and the steps of the AI are shown.'),
('eBMR and eBPR designer (AI)', 'File kept with its SHA-256', 'Read the facts of the design.', 'The uploaded file is kept in the file store; its SHA-256 is shown and matches the file; the history names the file, the AI and the result.'),
('eBMR and eBPR designer (AI)', 'Only Word, PDF or text files', 'Try to design from an Excel file, and press Design with AI with no file.', 'Both are blocked with a message; nothing is created.'),
('eBMR and eBPR designer (AI)', 'Edit, add, move and leave out steps', 'Pick a step, change the type, limits, unit, material, who does it, who checks it and critical; apply. Leave a step out. Add a step and move it.', 'Each change is checked (limits in order, material QA-approved, equipment registered, at least two options) and the step is marked as edited by the person.'),
('eBMR and eBPR designer (AI)', 'Create the draft master record with a signature', 'Press Create the draft master record. Try without a minimum yield, then sign with Reviewed and found suitable and a comment.', 'The missing yield blocks; the panel offers only Reviewed and found suitable and needs a comment; the draft master record (for example LIQ-BMR-L1V-001 v1.0) is made with the included steps and the design shows Master record created.'),
('eBMR and eBPR designer (AI)', 'Discard a design', 'Discard a design with the signature Reviewed and returned and a reason.', 'The design is Discarded and cannot be changed or used.'),
('eBMR and eBPR designer (AI)', 'Push from DMS', 'In DMS open QA-BMR-007 v5.0 and press Push to eBMR / eBPR. Open an SOP.', 'The batch record is designed as a new AI design and opens in eBMR and eBPR; the DMS document log records the push and the document shows the design made from it. An SOP has no push button.'),
('eBMR and eBPR designer (AI)', 'BOM mapped from the effective BOM', 'Design from Draft_BMR_Media_fill_APS_L2P.pdf (APS on L2P).', 'BOM-APS-L2P-001 v1.0 (effective) is mapped; the weighing of Soyabean HiVeg medium and sodium hydroxide are linked to their BOM lines and materials; hydrochloric acid, a dispensing line of the BOM not weighed in the draft, is added as a marked step after line clearance.'),
('eBMR and eBPR designer (AI)', 'BOM in approval links automatically', 'Create the master record from the LIQ draft (BOM-LIQ-L1V-001 is a draft). Submit, review, then try QA approval. Approve BOM-LIQ-L1V-001 in Master data, then give QA approval.', 'QA approval of the master record is blocked while the BOM is not approved; on QA approval of the BOM the message says it was linked automatically to the master record, the master record shows the link and its history; then QA approval of the master record succeeds.'),
('eBMR and eBPR designer (AI)', 'No BOM yet', 'Design from Draft_BPR_Vial_packaging_LIQ_PK1.docx.', 'An eBPR is proposed (Complies dropdown, carton weight 118 to 126 g, Yes / No, reconciliation); the BOM text says there is no BOM for LIQ on PK1 and that one is linked automatically when approved.'),
('eBMR and eBPR designer (AI)', 'Claude in the hosted app', 'In the hosted app (or with the eQMS server) design from a draft with AI set to Automatic.', 'Claude designs the record; its proposal is checked by the same rules (limits in order, materials mapped from approved records, missing tolerances proposed) and its warnings are shown; if Claude is not reachable or replies with nothing usable, the built-in designer is used and the trace says so.'),
('eBMR and eBPR designer (AI)', 'Permission', 'Sign in as the external auditor and try to design a record.', 'Blocked: the Raise permission is needed.'),
('eBMR and eBPR designer (AI)', 'Report and SQL', 'Open Reports, eBMR and eBPR, AI designs of batch records; open the SQL database page.', 'The report lists each design with source, SHA-256, AI, status, steps and the BOM; batch_record_designs and batch_record_design_steps are on the SQL page and in the server scripts (03_upgrade_b78.sql).')
]
for i, (mod, t, s, e) in enumerate(C):
    for c, v in enumerate(['TC-%04d' % (n + 1 + i), mod, t, s, e, None, None, None, None]):
        cell = ws.cell(row=last + 1 + i, column=c + 1); cell.value = v; cell._style = copy.copy(st[c])
new_last = last + len(C)
for row in wb['Summary'].iter_rows():
    for c in row:
        if isinstance(c.value, str) and str(last) in c.value: c.value = c.value.replace(str(last), str(new_last))
wb.save(OUT); print('cases', new_last - 1, 'added', len(C))
