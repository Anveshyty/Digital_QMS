# Colourful, editable Word flowchart: creation and approval of document templates (b75)
import zipfile, datetime
from xml.sax.saxutils import escape
CM = 360000
OUT = '/home/claude/eqms/out/Document_template_flowchart.docx'
ids = [100]
def nid(): ids[0] += 1; return ids[0]
def run(t, b=False, sz=16, color='1B2A27', i=False):
    return '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + ('<w:b/>' if b else '') + ('<w:i/>' if i else '') + '<w:color w:val="' + color + '"/><w:sz w:val="' + str(sz) + '"/><w:szCs w:val="' + str(sz) + '"/></w:rPr><w:t xml:space="preserve">' + escape(t) + '</w:t></w:r>'
def para(runs, jc='center', after=0):
    return '<w:p><w:pPr><w:spacing w:before="0" w:after="' + str(after) + '" w:line="228" w:lineRule="auto"/><w:jc w:val="' + jc + '"/></w:pPr>' + runs + '</w:p>'
def anchor(x, y, w, h, inner, z):
    i = nid()
    return ('<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="' + str(z) + '" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">'
            '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' + str(int(x)) + '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>' + str(int(y)) + '</wp:posOffset></wp:positionV>'
            '<wp:extent cx="' + str(int(w)) + '" cy="' + str(int(h)) + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="' + str(i) + '" name="Shape ' + str(i) + '"/><wp:cNvGraphicFramePr/>'
            '<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">' + inner + '</a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>')
def box(x, y, w, h, lines, fill, line, geom='roundRect', tc='FFFFFF', z=10, bold_first=True, sz=15):
    x, y, w, h = x * CM, y * CM, w * CM, h * CM
    ps = ''.join(para(run(t, b=(bold_first and k == 0), sz=sz, color=tc)) for k, t in enumerate(lines))
    sp = ('<wps:wsp><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + str(int(w)) + '" cy="' + str(int(h)) + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>'
          + ('<a:solidFill><a:srgbClr val="' + fill + '"/></a:solidFill>' if fill else '<a:noFill/>')
          + ('<a:ln w="12700"><a:solidFill><a:srgbClr val="' + line + '"/></a:solidFill></a:ln>' if line else '<a:ln><a:noFill/></a:ln>')
          + '</wps:spPr><wps:txbx><w:txbxContent>' + ps + '</w:txbxContent></wps:txbx><wps:bodyPr rot="0" vert="horz" wrap="square" lIns="54000" tIns="18000" rIns="54000" bIns="18000" anchor="ctr" anchorCtr="0"><a:noAutofit/></wps:bodyPr></wps:wsp>')
    return anchor(x, y, w, h, sp, z)
def arrow(pts, color='3E4B47', z=5, head=True):
    xs = [p[0] * CM for p in pts]; ys = [p[1] * CM for p in pts]
    x0, y0 = min(xs), min(ys); w = max(max(xs) - x0, 12700); h = max(max(ys) - y0, 12700)
    path = '<a:moveTo><a:pt x="' + str(int(xs[0] - x0)) + '" y="' + str(int(ys[0] - y0)) + '"/></a:moveTo>' + ''.join('<a:lnTo><a:pt x="' + str(int(a - x0)) + '" y="' + str(int(b - y0)) + '"/></a:lnTo>' for a, b in zip(xs[1:], ys[1:]))
    sp = ('<wps:wsp><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + str(int(w)) + '" cy="' + str(int(h)) + '"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="' + str(int(w)) + '" h="' + str(int(h)) + '" fill="none">' + path + '</a:path></a:pathLst></a:custGeom><a:noFill/>'
          '<a:ln w="19050"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill>' + ('<a:tailEnd type="triangle" w="med" len="med"/>' if head else '') + '</a:ln></wps:spPr><wps:bodyPr/></wps:wsp>')
    return anchor(x0, y0, w, h, sp, z)
def label(x, y, w, t, color='3E4B47', sz=13, h=0.45):
    return box(x, y, w, h, [t], 'FFFFFF', None, geom='rect', tc=color, z=20, bold_first=True, sz=sz)
# ---------------- page 1: swimlanes
L0 = 3.0; LH = 3.2; LX = 0.9; LW = 27.9
LANES = [('Author', 'E3EEFB', '1F64B0'), ('Reviewer', 'EFE8FB', '6D4AE0'), ('QA approver', 'E2F3EC', '0E6B5B'), ('Document controller\nor QA approver', 'FDF0E1', 'C66A12'), ('eQMS (system)', 'EEF1F0', '5B6965')]
COLX = [3.75 + k * 3.6 for k in range(7)]; BW = 3.1; BH = 2.35
def cy(l): return L0 + l * LH + (LH - BH) / 2
def cx(c): return COLX[c]
s1 = []
for k, (nm, fill, col) in enumerate(LANES):
    s1.append(box(LX, L0 + k * LH, LW, LH, [''], fill, 'C9D6D2', geom='rect', z=1))
    s1.append(box(LX + 0.1, L0 + k * LH + 0.15, 2.45, LH - 0.3, nm.split('\n'), col, None, geom='roundRect', z=2, sz=16))
def B(l, c, lines, geom='roundRect', fill=None, tc='FFFFFF'):
    s1.append(box(cx(c), cy(l), BW, BH, lines, fill or LANES[l][2], None, geom=geom, tc=tc, z=10))
def D(l, c, lines):
    s1.append(box(cx(c) - 0.1, cy(l) - 0.15, BW + 0.2, BH + 0.3, lines, 'F6C342', 'B8860B', geom='diamond', tc='1B2A27', z=10, sz=14))
B(0, 0, ['Start', 'Template needed'], geom='flowChartTerminator', fill='14562F')
B(0, 1, ['Create the draft', 'Type, title, purpose', 'Standard sections loaded', 'e-signature'])
B(0, 2, ['Edit and save', 'Sections, guidance, header, footer, signatures', 'e-signature'])
D(0, 3, ['Complete?'])
B(0, 4, ['Submit for review', 'To a named reviewer', 'Authored and submitted'])
B(1, 4, ['Review', 'Fits the type and the documentation SOP'])
D(1, 5, ['Suitable?'])
B(2, 5, ['QA approval', 'Not the author or the reviewer'])
D(2, 6, ['Approve?'])
B(3, 6, ['Make effective', 'Trained, not the author', 'Performed and recorded'])
B(4, 6, ['Effective', 'Old version superseded', 'Review date set'])
B(4, 5, ['In use', 'New documents record it', 'Word template issued'])
B(4, 4, ['End', 'Audit trail and signature log'], geom='flowChartTerminator', fill='14562F')
mid = lambda l: cy(l) + BH / 2
A = lambda pts, **k: s1.append(arrow(pts, **k))
A([(cx(0) + BW, mid(0)), (cx(1), mid(0))]); A([(cx(1) + BW, mid(0)), (cx(2), mid(0))]); A([(cx(2) + BW, mid(0)), (cx(3) - 0.1, mid(0))])
A([(cx(3) + BW + 0.1, mid(0)), (cx(4), mid(0))]); s1.append(label(cx(3) + BW - 0.05, mid(0) - 0.62, 0.9, 'Yes', '14562F', h=0.5))
A([(cx(3) + BW / 2, cy(0) - 0.15), (cx(3) + BW / 2, L0 + 0.12), (cx(2) + BW / 2, L0 + 0.12), (cx(2) + BW / 2, cy(0))], color='C0392B'); s1.append(label(cx(2) + BW + 0.1, L0 + 0.15, 2.4, 'No: complete it', 'C0392B', h=0.5))
A([(cx(4) + BW / 2, cy(0) + BH), (cx(4) + BW / 2, cy(1))])
A([(cx(4) + BW, mid(1)), (cx(5) - 0.1, mid(1))])
A([(cx(5) + BW / 2, cy(1) + BH + 0.15), (cx(5) + BW / 2, cy(2))]); s1.append(label(cx(5) + BW / 2 + 0.1, cy(1) + BH + 0.15, 0.9, 'Yes', '14562F', h=0.5))
A([(cx(5) + BW + 0.1, mid(1)), (cx(6) + 1.3, mid(1)), (cx(6) + 1.3, L0 + LH + 0.12), (cx(2) + BW - 0.4, L0 + LH + 0.12), (cx(2) + BW - 0.4, cy(0) + BH)], color='C0392B')
s1.append(label(cx(5) + 0.1, L0 + LH - 0.62, 3.9, 'No: returned with the reason', 'C0392B', h=0.5))
A([(cx(5) + BW, mid(2)), (cx(6) - 0.1, mid(2))])
A([(cx(6) + BW / 2, cy(2) + BH + 0.15), (cx(6) + BW / 2, cy(3))]); s1.append(label(cx(6) + BW / 2 + 0.1, cy(2) + BH + 0.15, 1.9, 'Yes: approved', '14562F', h=0.5))
A([(cx(6) + BW + 0.1, mid(2)), (cx(6) + BW + 0.45, mid(2)), (cx(6) + BW + 0.45, L0 + 2 * LH + 0.12), (cx(2) + BW - 0.15, L0 + 2 * LH + 0.12), (cx(2) + BW - 0.15, cy(0) + BH)], color='C0392B')
s1.append(label(cx(3) - 0.2, L0 + 2 * LH + 0.15, 3.6, 'No: returned to the author', 'C0392B', h=0.5))
A([(cx(6) + BW / 2, cy(3) + BH), (cx(6) + BW / 2, cy(4))])
A([(cx(6), mid(4)), (cx(5) + BW, mid(4))]); A([(cx(5), mid(4)), (cx(4) + BW, mid(4))])
title1 = para(run('Document templates: creation, review and approval', b=True, sz=34, color='0E6B5B'), jc='left', after=40) + para(run('eQMS · Document control > Document templates · every step is signed electronically with the meaning shown (21 CFR Part 11, EU GMP Annex 11, EU GMP Chapter 4)', sz=17, color='5B6965'), jc='left', after=0)
legend = [box(0.9, 19.35, 0.5, 0.35, [''], '1F64B0', None, geom='roundRect', z=10), label(1.45, 19.3, 2.4, 'Step (lane colour)', sz=13, h=0.5), box(3.9, 19.3, 0.6, 0.45, [''], 'F6C342', 'B8860B', geom='diamond', z=10), label(4.55, 19.3, 1.6, 'Decision', sz=13, h=0.5),
          box(6.3, 19.35, 0.6, 0.35, [''], '14562F', None, geom='flowChartTerminator', z=10), label(6.95, 19.3, 1.9, 'Start or end', sz=13, h=0.5), arrow([(9.0, 19.52), (9.9, 19.52)], color='C0392B'), label(10.0, 19.3, 3.2, 'Return to the author', sz=13, h=0.5), label(13.5, 19.25, 15.2, 'For SOPs, policies, specifications, STPs, batch manufacturing and packing records, validation protocols and reports, formats and appendices. A draft can be withdrawn by its author or QA with a reason.', sz=12, h=0.8)]
page1 = title1 + '<w:p>' + ''.join(s1) + ''.join(legend) + '</w:p>'
# ---------------- page 2: after it is effective
s2 = []
def B2(x, y, lines, fill, w=3.6, h=2.1, geom='roundRect', tc='FFFFFF'): s2.append(box(x, y, w, h, lines, fill, None, geom=geom, tc=tc, z=10))
def D2(x, y, lines): s2.append(box(x - 0.1, y - 0.15, 3.8, 2.4, lines, 'F6C342', 'B8860B', geom='diamond', tc='1B2A27', z=10, sz=14))
Y = 4.2
B2(1.0, Y, ['Effective template', 'Used for new documents of its type'], '0E6B5B')
B2(5.6, Y, ['Periodic review due', 'Every 2 to 3 years by document type; opens 90 days before'], 'C66A12')
D2(10.2, Y, ['Change needed?'])
B2(15.0, Y, ['No change needed', 'QA approver or document controller signs; next review date moves'], '14562F')
B2(10.2, Y + 4.0, ['Start a revision', 'Change control number (must exist) and reason; e-signature'], '1F64B0')
B2(15.0, Y + 4.0, ['New version as a draft', 'Copy of sections and layout; old version stays effective'], '1F64B0')
B2(19.8, Y + 4.0, ['Creation and approval flow', 'Edit, review, QA approval, make effective (page 1)'], '6D4AE0')
B2(24.4, Y + 4.0, ['Old version superseded', 'when the new version is made effective'], '5B6965', w=3.5)
B2(5.6, Y + 8.2, ['Retire the template', 'QA approver, reason, e-signature; refused while a revision is open'], '8A2E12')
B2(10.2, Y + 8.2, ['Retired', 'Not used for new documents; coverage shows the type as missing if no other template'], '5B6965')
A2 = lambda pts, **k: s2.append(arrow(pts, **k))
A2([(4.6, Y + 1.05), (5.6, Y + 1.05)]); A2([(9.2, Y + 1.05), (10.1, Y + 1.05)]); A2([(13.9, Y + 1.05), (15.0, Y + 1.05)]); s2.append(label(13.95, Y + 0.45, 0.8, 'No', '14562F'))
A2([(12.0, Y + 2.25), (12.0, Y + 4.0)]); s2.append(label(12.1, Y + 2.6, 0.8, 'Yes', 'C0392B'))
A2([(13.8, Y + 5.05), (15.0, Y + 5.05)]); A2([(18.6, Y + 5.05), (19.8, Y + 5.05)]); A2([(23.4, Y + 5.05), (24.4, Y + 5.05)])
A2([(16.8, Y), (16.8, Y - 0.6), (2.8, Y - 0.6), (2.8, Y)], color='14562F'); s2.append(label(7.0, Y - 1.1, 5.0, 'back to Effective until the next review', '14562F'))
A2([(2.8, Y + 2.1), (2.8, Y + 9.25), (5.6, Y + 9.25)], color='8A2E12'); s2.append(label(0.95, Y + 6.0, 1.8, 'When no longer needed', '8A2E12', h=0.8))
A2([(9.2, Y + 9.25), (10.2, Y + 9.25)])
title2 = para(run('After a template is effective: periodic review, revision and retirement', b=True, sz=30, color='0E6B5B'), jc='left', after=40) + para(run('Only one revision of a template is open at a time. The download of the Word template is the effective version only.', sz=17, color='5B6965'), jc='left', after=0)
page2 = title2 + '<w:p>' + ''.join(s2) + '</w:p>'
# ---------------- page 3: roles, signatures and interlocks (tables)
def cell(t, w, fill=None, b=False, color='1B2A27'):
    return '<w:tc><w:tcPr><w:tcW w:w="' + str(w) + '" w:type="dxa"/>' + ('<w:shd w:val="clear" w:color="auto" w:fill="' + fill + '"/>' if fill else '') + '<w:tcMar><w:top w:w="60" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/></w:tcMar></w:tcPr>' + para(run(t, b=b, sz=17, color=color), jc='left') + '</w:tc>'
def table(head, rows, widths, hfill='0E6B5B', zebra='F2F8F6', first=None):
    bd = '<w:tblBorders>' + ''.join('<w:' + k + ' w:val="single" w:sz="4" w:color="C9D6D2"/>' for k in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']) + '</w:tblBorders>'
    out = '<w:tbl><w:tblPr><w:tblW w:w="' + str(sum(widths)) + '" w:type="dxa"/>' + bd + '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + ''.join('<w:gridCol w:w="' + str(w) + '"/>' for w in widths) + '</w:tblGrid>'
    out += '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + ''.join(cell(h, widths[i], hfill, True, 'FFFFFF') for i, h in enumerate(head)) + '</w:tr>'
    for k, r in enumerate(rows):
        out += '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + ''.join(cell(v, widths[i], (first[k] if (first and i == 0) else (zebra if k % 2 else None)), i == 0, 'FFFFFF' if (first and i == 0) else '1B2A27') for i, v in enumerate(r)) + '</w:tr>'
    return out + '</w:tbl>'
roles = [('Author', 'Creates the draft, edits sections and layout, saves, submits, resubmits after a return, starts a revision, may withdraw own draft', 'Raise or Edit permission, internal account', 'Authored and submitted'),
         ('Reviewer', 'Reviews the content; approves the review or returns it with the reason', 'Named by the author; Review permission; not the author', 'Reviewed and found suitable / Reviewed and returned'),
         ('QA approver', 'Approves the template for use or returns it; retires templates; signs periodic reviews', 'QA approver role; not the author or the reviewer', 'Approved for use / Reviewed and returned'),
         ('Document controller or QA approver', 'Makes the approved template effective; signs periodic reviews', 'Document controller or QA approver role; not the author; training current', 'Performed and recorded / Reviewed and found suitable'),
         ('eQMS', 'Loads the standard sections, checks completeness, supersedes the old version, sets the review date, stamps new documents, keeps audit trail and signature log', 'Automatic', '-')]
inter = [('Required content', 'Required sections of the type cannot be removed or renamed; every section needs a heading and guidance; the header keeps Document number, Version and Effective date; the footer keeps Page x of y and the template number; the signature block keeps Prepared, Reviewed and Approved by (QA).'),
         ('Unsaved changes', 'A draft with changes not saved cannot be submitted; the reviewer sees the saved version only.'),
         ('Segregation of duties', 'The author cannot review, approve or make effective; the reviewer cannot approve; four signatures by four different people are normal.'),
         ('Training', 'A person with overdue training cannot make a template effective (Performed and recorded).'),
         ('Duplicates', 'A second active template with the same title for the same type is refused; revise the existing one.'),
         ('Change control', 'A revision needs a change control number that exists and is not cancelled or rejected; only one revision is open at a time.'),
         ('Periodic review', 'Opens 90 days before the due date; No change needed moves the date by the review period of the type; Revision needed asks for a revision within 90 days.'),
         ('Retirement', 'Only a QA approver retires, with a reason; refused while a revision is open.'),
         ('Use and download', 'Only the effective version is downloaded as a Word template, by internal people with Raise, Edit or Document controller permission; external accounts cannot download.'),
         ('Records', 'Every step is in the template history, the audit trail and the signature log; SQL views document_templates, document_template_sections and document_template_layout; reports Template register and Template sections and signatures.')]
page3 = (para(run('Roles, signatures and interlocks', b=True, sz=30, color='0E6B5B'), jc='left', after=120)
         + table(['Role', 'What they do', 'Who may', 'Signature meaning'], [list(r) for r in roles], [2600, 6200, 3600, 3400], first=['1F64B0', '6D4AE0', '0E6B5B', 'C66A12', '5B6965'])
         + para('', after=200) + table(['Interlock', 'Rule'], [list(r) for r in inter], [3000, 12800], hfill='8A2E12'))
br = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
sect = '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="567" w:right="567" w:bottom="567" w:left="567" w:header="300" w:footer="300" w:gutter="0"/></w:sectPr>'
NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
      'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable=""')
doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ' + NS + '><w:body>' + page1 + br + page2 + br + page3 + sect + '</w:body></w:document>'
styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>'
iso = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>')
    z.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>')
    z.writestr('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Document templates: creation, review and approval</dc:title><dc:creator>eQMS</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created></cp:coreProperties>')
    z.writestr('word/document.xml', doc)
    z.writestr('word/styles.xml', styles)
    z.writestr('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
print(OUT)
