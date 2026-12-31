# sample draft documents for the AI designer: two Word files and a PDF
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
O = '/home/claude/eqms/samples78/'
def tbl(d, rows, widths=None):
    t = d.add_table(rows=len(rows), cols=len(rows[0])); t.style = 'Table Grid'
    for i, r in enumerate(rows):
        for j, c in enumerate(r):
            cell = t.cell(i, j); cell.text = str(c)
            if i == 0:
                for p in cell.paragraphs:
                    for run in p.runs: run.bold = True
    d.add_paragraph('')
def bmr():
    d = Document(); d.styles['Normal'].font.name = 'Calibri'; d.styles['Normal'].font.size = Pt(10)
    d.add_heading('Batch Manufacturing Record (DRAFT)', 0)
    d.add_paragraph('Liquid injectable bulk solution, 100 L. Draft for conversion to an electronic batch record. Not for use.')
    tbl(d, [['Field', 'Value'], ['Product name', 'Liquid injectable, vial'], ['Product code', 'LIQ'], ['Manufacturing line', 'L1V'], ['Standard batch size', '100 L'], ['Minimum yield', '95 %'], ['Department', 'Production'], ['Document no.', 'QA-BMR-007, version 6.0 (draft)']])
    d.add_heading('Bill of materials', 1)
    tbl(d, [['S. No.', 'Material', 'Item code', 'Quantity per batch', 'Stage'], ['1', 'Sodium chloride', '', '0.9 kg', 'Dispensing'], ['2', 'Water for injection', '10000417', '100 kg', 'Compounding'], ['3', 'Glass vial, 2 mL', '', '8800 nos', 'Filling']])
    d.add_heading('Equipment', 1)
    tbl(d, [['Equipment ID', 'Equipment', 'Use'], ['PF-MVL-2002', 'Mixing vessel 30 L, manufacturing', 'Compounding'], ['PF-FIM-0005', 'Filter integrity tester', 'Filtration'], ['PF-PHM-0001', 'pH meter, compounding', 'In-process control']])
    d.add_heading('1 Line clearance', 1)
    tbl(d, [['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['1', 'Line clearance of the manufacturing room: room and equipment clean, no material or document of the previous batch', 'Satisfactory / Not satisfactory', 'Production', 'IPQA'], ['2', 'Check the differential pressure of the room', 'NLT 10 Pa', 'Production', 'IPQA']])
    d.add_heading('2 Dispensing', 1)
    tbl(d, [['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['3', 'Weigh 0.9 kg of sodium chloride. Record the lot number and the quantity', '0.9 kg ± 2 %', 'Warehouse', 'IPQA']])
    d.add_heading('3 Compounding', 1)
    tbl(d, [['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['4', 'Record the equipment ID of the mixing vessel PF-MVL-2002', '', 'Production', ''], ['5', 'Add water for injection to the vessel up to the marked volume', '98 to 102 L', 'Production', ''], ['6', 'Mix the solution at the set speed and record the speed', '200 to 300 rpm', 'Production', ''], ['7', 'Record the mixing time', 'NLT 30 minutes', 'Production', ''], ['8', 'Check the pH of the solution', 'pH 6.8 to 7.2', 'Production', 'IPQA']])
    d.add_heading('4 Filtration and filling', 1)
    d.add_paragraph('1. Perform the filter integrity test (bubble point) before filtration. Limit NLT 3.2 bar. Checked by IPQA. (critical)')
    d.add_paragraph('2. Check the fill volume of 10 vials every 30 minutes: 2.0 to 2.2 mL.')
    d.add_paragraph('3. Record the number of vials filled.')
    d.add_heading('5 Yield', 1)
    tbl(d, [['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['9', 'Calculate the yield of the batch', 'NLT 95 %', 'Production', 'IPQA'], ['10', 'Record any observation during manufacture', '', 'Production', '']])
    d.add_paragraph('Prepared by: ____________   Reviewed by: ____________   Approved by (QA): ____________')
    d.save(O + 'Draft_BMR_Liquid_injectable_LIQ_L1V.docx')
def bpr():
    d = Document(); d.styles['Normal'].font.size = Pt(10)
    d.add_heading('Batch Packing Record (DRAFT): vial packaging', 0)
    tbl(d, [['Field', 'Value'], ['Product name', 'Liquid injectable, vial'], ['Product code', 'LIQ'], ['Packing line', 'PK1'], ['Batch size', '8800 vials'], ['Minimum yield', '98 %'], ['Record type', 'Batch packing record']])
    d.add_heading('1 Line clearance', 1)
    tbl(d, [['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['1', 'Line clearance of the packing line: no material, printed matter or product of the previous batch', 'Satisfactory / Not satisfactory', 'Production', 'IPQA'], ['2', 'Check the printed batch number, manufacturing date and expiry on the carton against this record', 'Complies', 'Production', 'IPQA']])
    d.add_heading('2 Packing', 1)
    tbl(d, [['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['3', 'Check the weight of ten filled cartons and record the average', '118 to 126 g', 'Production', 'IPQA'], ['4', 'Confirm that a leaflet is placed in every carton of the sample of 20 cartons', 'Yes / No', 'Production', 'IPQA'], ['5', 'Record the number of cartons packed', 'NLT 1 cartons', 'Production', '']])
    d.add_heading('3 Reconciliation', 1)
    tbl(d, [['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['6', 'Calculate the packing yield and the reconciliation of printed cartons', 'NLT 98 %', 'Production', 'IPQA'], ['7', 'Record any observation during packing', '', 'Production', '']])
    d.save(O + 'Draft_BPR_Vial_packaging_LIQ_PK1.docx')
def aps():
    st = getSampleStyleSheet(); doc = SimpleDocTemplate(O + 'Draft_BMR_Media_fill_APS_L2P.pdf', pagesize=A4, leftMargin=40, rightMargin=40)
    def T(rows, w):
        t = Table(rows, colWidths=w); t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, colors.grey), ('FONTSIZE', (0, 0), (-1, -1), 8.5), ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#DCEEEA'))])); return t
    E = [Paragraph('Batch Manufacturing Record (DRAFT): aseptic process simulation, Line-2', st['Title']),
         T([['Product name', 'Aseptic process simulation (media fill)'], ['Product code', 'APS'], ['Line', 'L2P'], ['Standard batch size', '10000 PFS'], ['Minimum yield', '90 %']], [180, 300]), Spacer(1, 10),
         Paragraph('1 Line clearance', st['Heading2']),
         T([['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['1', 'Line clearance of the dispensing area and booth', 'Satisfactory / Not satisfactory', 'Warehouse', 'IPQA']], [35, 230, 120, 60, 60]), Spacer(1, 8),
         Paragraph('2 Dispensing', st['Heading2']),
         T([['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['2', 'Weigh 0.6 kg of Soyabean HiVeg medium', '0.6 kg ± 1 %', 'Warehouse', 'IPQA'], ['3', 'Dispense 4 g of sodium hydroxide', '4 g ± 2 %', 'Warehouse', 'IPQA']], [35, 230, 120, 60, 60]), Spacer(1, 8),
         Paragraph('3 Compounding and filtration', st['Heading2']),
         T([['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['4', 'Check the pH of the medium', 'pH 7.1 to 7.5', 'Production', 'IPQA'], ['5', 'Filter integrity test of the product filter after use', 'NLT 3.4 bar', 'Production', 'IPQA']], [35, 230, 120, 60, 60]), Spacer(1, 8),
         Paragraph('4 Yield', st['Heading2']),
         T([['S. No.', 'Activity', 'Acceptance criteria', 'Done by', 'Checked by'], ['6', 'Calculate the yield of filled syringes', 'NLT 90 %', 'Production', 'IPQA']], [35, 230, 120, 60, 60])]
    doc.build(E)
bmr(); bpr(); aps(); print('samples ok')
