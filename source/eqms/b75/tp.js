// ===== b75: document templates (creation, review, QA approval, effective, revision, periodic review, retirement)
tpHdrOpts() { return ['Company name and logo', 'Document title', 'Document number', 'Version', 'Effective date', 'Next review date', 'Department', 'Supersedes', 'Page x of y']; }
tpFtrOpts() { return ['Page x of y', 'Format number of this template', 'Controlled copy stamp', 'Print date and time', 'Confidential']; }
tpSigOpts() { return ['Prepared by', 'Reviewed by', 'Approved by (QA)', 'Authorised by (Head of department)', 'Executed by', 'Checked by']; }
tpNeed() { return { hdr: ['Document number', 'Version', 'Effective date'], ftr: ['Page x of y', 'Format number of this template'], sig: ['Prepared by', 'Reviewed by', 'Approved by (QA)'] }; }
tpSkel(type) {
const S = (head, guide, req) => ({ head, guide, req: req !== false });
const K = {
sop: [S('Purpose', 'State why the procedure exists, in one or two sentences.'), S('Scope', 'Say where, to what and to whom the procedure applies, and what is excluded.'), S('Responsibility', 'List each role and what it does under this procedure.'), S('Definitions and abbreviations', 'Define terms and abbreviations used in the procedure.'), S('Procedure', 'Write numbered steps in the order they are done. One action per step.'), S('Safety and precautions', 'Hazards, personal protective equipment and precautions.', false), S('References', 'Guidelines, SOPs and documents referred to.'), S('Annexures and formats', 'List the formats and appendices bound to this SOP with their numbers.'), S('Revision history', 'Version, change control number, summary of change and date.')],
pol: [S('Purpose', 'Why the policy exists.'), S('Scope', 'Sites, functions and people covered.'), S('Policy statement', 'What the company commits to.'), S('Responsibilities', 'Who is accountable for each part of the policy.'), S('Compliance and monitoring', 'How compliance is checked and reported.'), S('References', 'Regulations and guidelines.'), S('Revision history', 'Version, change control number, summary of change and date.')],
spc: [S('Product or material details', 'Name, code, grade, pack and storage condition.'), S('Specification table', 'Test, method reference and limit for each test.'), S('Sampling', 'Sampling plan and quantity.'), S('Storage and retest', 'Storage condition and retest or expiry period.'), S('References', 'Pharmacopoeia and method references.'), S('Revision history', 'Version, change control number, summary of change and date.')],
stp: [S('Purpose', 'What the test measures.'), S('Scope', 'Materials or products the test applies to.'), S('Principle', 'The principle of the method.'), S('Apparatus and reagents', 'Instruments, columns, reagents and standards.'), S('Preparation of solutions', 'How each solution is prepared.'), S('Procedure', 'Numbered steps of the test, including system suitability.'), S('Calculation', 'Formulae with every term defined.'), S('Acceptance criteria', 'Limits the result is compared against.'), S('Safety', 'Hazards and precautions.', false), S('References', 'Pharmacopoeia and validation report references.'), S('Revision history', 'Version, change control number, summary of change and date.')],
bmr: [S('Product details and batch size', 'Product name, code, strength, batch size and shelf life.'), S('Bill of materials', 'Each material with code, quantity per batch and unit.'), S('Equipment list', 'Equipment ID and cleaning status checks.'), S('Line clearance', 'Line clearance checks before starting, with performed and checked by.'), S('Manufacturing steps and in-process controls', 'Each step with parameters, limits, performed by and checked by.'), S('Yield and reconciliation', 'Theoretical and actual yield with limits.'), S('Deviations recorded', 'Deviation numbers raised during the batch.'), S('Batch record review', 'Production and QA review before release.')],
bpr: [S('Product and pack details', 'Product, pack size and market.'), S('Packing materials', 'Each packing material with code and quantity.'), S('Line clearance', 'Line clearance before packing, with performed and checked by.'), S('Packing steps', 'Each packing step with performed by and checked by.'), S('In-process checks', 'Coding, sealing, leak and weight checks with limits.'), S('Reconciliation of packing materials', 'Issued, used, destroyed and returned quantities with limits.'), S('Batch record review', 'Production and QA review before release.')],
prt: [S('Objective', 'What the validation or qualification demonstrates.'), S('Scope', 'System, equipment or process covered, and what is excluded.'), S('Responsibility', 'Roles for execution, review and approval.'), S('System or equipment description', 'Make, model, ID, location and key functions.'), S('Prerequisites', 'Documents, calibration, training and utilities needed before execution.'), S('Test procedures and acceptance criteria', 'Each test with method, expected result and acceptance criteria.'), S('Deviation handling', 'How deviations during execution are recorded and assessed.'), S('Documentation', 'Raw data and attachments to be kept.'), S('Approval of the protocol', 'Prepared, reviewed and approved before execution.')],
rpt: [S('Objective', 'What the report concludes on, with the protocol number.'), S('Summary of execution', 'Dates, people and the tests carried out.'), S('Results against acceptance criteria', 'Each result next to its acceptance criterion.'), S('Deviations and their impact', 'Each deviation with its assessment and closure.'), S('Conclusion', 'Whether the system, equipment or process is qualified or validated.'), S('Recommendations', 'Follow-up actions, revalidation or monitoring.', false), S('Approval of the report', 'Prepared, reviewed and approved.')],
fmt: [S('Format title and number', 'Title, format number and version, and the parent SOP.'), S('Fields and columns', 'Each field or column with its unit and limit.'), S('Instructions for completion', 'How to fill the format, including corrections in good documentation practice.'), S('Performed and checked by', 'Signature and date columns for the person who records and the person who checks.')],
app: [S('Title', 'Title and number of the appendix, and the parent document.'), S('Content', 'The tables, figures or lists of the appendix.'), S('Reference to the parent document', 'Section of the parent document that refers to this appendix.')]
};
return (K[type] || [S('Purpose', 'Why the document exists.'), S('Content', 'The main content of the document.'), S('References', 'Documents referred to.'), S('Revision history', 'Version, change control number, summary of change and date.')]).map((x, i) => Object.assign({ no: String(i + 1) }, x));
}
tpSeed() {
const N = this.tpNeed(); const lay = (sig) => ({ hdr: ['Company name and logo', 'Document title'].concat(N.hdr).concat(['Next review date', 'Department']), ftr: N.ftr.concat(['Controlled copy stamp']), sig: sig || N.sig.slice() });
const H = (when, who, text) => ({ when, who, text });
const sg = (step, who, meaning, comment, stamp) => ({ step, who, meaning, comment, stamp });
const T = (id, type, title, dept, purpose, status, author, reviewer, approver, on, eff, next, hist, sigs, extra) => Object.assign({ id, ver: '1.0', type, title, dept, purpose, status, author, reviewer, approver, on, eff, next, cc: '', reason: 'New template.', prev: '', sections: this.tpSkel(type), layout: lay(type === 'bmr' || type === 'bpr' || type === 'fmt' ? ['Prepared by', 'Reviewed by', 'Approved by (QA)', 'Executed by', 'Checked by'] : null), sigs, hist }, extra || {});
return [
T('TPL-SOP-001', 'sop', 'Standard operating procedure template', 'Quality Assurance', 'One layout and section order for every SOP of the site, so that procedures read the same way and meet the documentation SOP.', 'Effective', 'S. Menon', 'K. Reddy', 'Head of QA', '10 Feb 2026', '02 Mar 2026', '02 Mar 2028', [H('10 Feb 2026 10:12', 'S. Menon', 'Draft created.'), H('12 Feb 2026 15:40', 'S. Menon', 'Submitted for review to K. Reddy. Signed: Authored and submitted.'), H('16 Feb 2026 11:05', 'K. Reddy', 'Review approved. Signed: Reviewed and found suitable.'), H('25 Feb 2026 09:30', 'Head of QA', 'Approved by QA. Signed: Approved for use.'), H('02 Mar 2026 09:00', 'M. Das', 'Made effective on 02 Mar 2026. Signed: Performed and recorded.')], [sg('Submitted', 'S. Menon', 'Authored and submitted', 'Template for all SOPs', '12 Feb 2026 15:40:11'), sg('Reviewed', 'K. Reddy', 'Reviewed and found suitable', 'Sections match the documentation SOP', '16 Feb 2026 11:05:42'), sg('QA approved', 'Head of QA', 'Approved for use', 'Approved for use across the site', '25 Feb 2026 09:30:03'), sg('Made effective', 'M. Das', 'Performed and recorded', 'Issued with SOP-QA-GEN-001', '02 Mar 2026 09:00:15')], { effBy: 'M. Das' }),
T('TPL-FMT-001', 'fmt', 'Format template', 'Quality Assurance', 'Common layout for formats bound to SOPs, with performed and checked by columns.', 'Effective', 'S. Menon', 'K. Reddy', 'Head of QA', '10 Feb 2026', '02 Mar 2026', '02 Mar 2029', [H('10 Feb 2026 10:30', 'S. Menon', 'Draft created.'), H('02 Mar 2026 09:02', 'M. Das', 'Made effective on 02 Mar 2026. Signed: Performed and recorded.')], [sg('Made effective', 'M. Das', 'Performed and recorded', 'Issued with TPL-SOP-001', '02 Mar 2026 09:02:40')], { effBy: 'M. Das' }),
T('TPL-BMR-001', 'bmr', 'Batch manufacturing record template', 'Production', 'Standard layout for batch manufacturing records with line clearance, in-process controls, yield and review.', 'Effective', 'R. Iyer', 'K. Reddy', 'Head of QA', '02 Jul 2026', '05 Aug 2026', '05 Aug 2028', [H('02 Jul 2026 11:00', 'R. Iyer', 'Draft created.'), H('05 Aug 2026 10:00', 'M. Das', 'Made effective on 05 Aug 2026. Signed: Performed and recorded.')], [sg('Made effective', 'M. Das', 'Performed and recorded', 'Issued for new batch records', '05 Aug 2026 10:00:21')], { effBy: 'M. Das' }),
T('TPL-SPC-001', 'spc', 'Specification template', 'Quality Control', 'Standard layout for raw material, intermediate and finished product specifications.', 'Effective', 'P. Nair', 'K. Reddy', 'Head of QA', '05 Jan 2024', '10 Jan 2024', '10 Jan 2026', [H('05 Jan 2024 10:00', 'P. Nair', 'Draft created.'), H('10 Jan 2024 10:00', 'M. Das', 'Made effective on 10 Jan 2024. Signed: Performed and recorded.')], [sg('Made effective', 'M. Das', 'Performed and recorded', 'Issued for specifications', '10 Jan 2024 10:00:09')], { effBy: 'M. Das' }),
T('TPL-STP-001', 'stp', 'Standard test procedure template', 'Quality Control', 'Standard layout for analytical test procedures, with principle, calculation and acceptance criteria.', 'In review', 'P. Nair', 'K. Reddy', '', '14 Dec 2026', '', '', [H('14 Dec 2026 10:20', 'P. Nair', 'Draft created.'), H('16 Dec 2026 12:05', 'P. Nair', 'Submitted for review to K. Reddy. Signed: Authored and submitted.')], [sg('Submitted', 'P. Nair', 'Authored and submitted', 'Ready for review', '16 Dec 2026 12:05:33')]),
T('TPL-PRT-001', 'prt', 'Validation and qualification protocol template', 'Quality Assurance', 'Standard layout for IQ, OQ, PQ and process validation protocols used in eProtocol.', 'Draft', 'S. Menon', '', '', '21 Dec 2026', '', '', [H('21 Dec 2026 14:10', 'S. Menon', 'Draft created.')], []),
T('TPL-RPT-001', 'rpt', 'Validation and qualification report template', 'Quality Assurance', 'Standard layout for validation and qualification reports with results against acceptance criteria.', 'In QA approval', 'S. Menon', 'K. Reddy', '', '15 Dec 2026', '', '', [H('15 Dec 2026 11:00', 'S. Menon', 'Draft created.'), H('17 Dec 2026 16:20', 'S. Menon', 'Submitted for review to K. Reddy. Signed: Authored and submitted.'), H('22 Dec 2026 10:45', 'K. Reddy', 'Review approved. Signed: Reviewed and found suitable.')], [sg('Submitted', 'S. Menon', 'Authored and submitted', 'Ready for review', '17 Dec 2026 16:20:02'), sg('Reviewed', 'K. Reddy', 'Reviewed and found suitable', 'Matches the validation master plan', '22 Dec 2026 10:45:58')])
];
}
tpFor(typeId) { const l = (this.state.tpRecs || []).filter((t) => t.type === typeId && t.status === 'Effective').sort((a, b) => { const x = this.awT(a.eff); const y = this.awT(b.eff); return (y ? y.getTime() : 0) - (x ? x.getTime() : 0); })[0]; return l ? l.id + ' v' + l.ver : ''; }
tpPut(q) { const g = this.axLastSig; if (g && typeof q.tpMsg === 'string' && !/^Blocked/.test(q.tpMsg)) { this.axLastSig = null; q.tpMsg = q.tpMsg + ' Signed electronically by ' + g.who + ' on ' + g.stamp + ': ' + g.meaning + '.'; q.alSigLog = (this.state.alSigLog || []).concat([{ when: g.stamp, who: g.who, mod: 'Document templates', kind: 'Signed', text: g.meaning + '. ' + q.tpMsg.slice(0, 140) }]); } this.setState(q); }
tpCheck(t) {
const N = this.tpNeed(); const L = t.layout || {}; const e = [];
if (String(t.title || '').trim().length < 8) e.push('the title has fewer than 8 characters');
if (String(t.purpose || '').trim().length < 15) e.push('the purpose has fewer than 15 characters');
const req = this.tpSkel(t.type).filter((x) => x.req).map((x) => x.head);
const miss = req.filter((h) => !(t.sections || []).some((x) => x.head === h)); if (miss.length) e.push('required sections are missing: ' + miss.join(', '));
const thin = (t.sections || []).filter((x) => String(x.head || '').trim().length < 3 || String(x.guide || '').trim().length < 5).map((x) => x.no); if (thin.length) e.push('sections ' + thin.join(', ') + ' need a heading and guidance text');
const heads = (t.sections || []).map((x) => String(x.head || '').trim().toLowerCase()); const dup = heads.filter((h, i) => h && heads.indexOf(h) !== i); if (dup.length) e.push('a section heading is used twice: ' + dup[0]);
['hdr', 'ftr', 'sig'].forEach((k) => { const m = N[k].filter((v) => (L[k] || []).indexOf(v) < 0); if (m.length) e.push(({ hdr: 'the header', ftr: 'the footer', sig: 'the signature block' })[k] + ' must include ' + m.join(', ')); });
return e;
}
tpDocx(t, typeName) {
const x = (v) => String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const L = t.layout || {}; const run = (v, o) => { o = o || {}; return '<w:r><w:rPr>' + (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.c ? '<w:color w:val="' + o.c + '"/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + x(v) + '</w:t></w:r>'; };
const p = (inner, o) => { o = o || {}; return '<w:p><w:pPr>' + (o.st ? '<w:pStyle w:val="' + o.st + '"/>' : '') + (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '') + '<w:spacing w:after="' + (o.after === undefined ? 80 : o.after) + '"/></w:pPr>' + inner + '</w:p>'; };
const fld = (code, ph) => '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ' + code + ' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>' + ph + '</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
const bd = '<w:tblBorders><w:top w:val="single" w:sz="4" w:color="8FA39D"/><w:left w:val="single" w:sz="4" w:color="8FA39D"/><w:bottom w:val="single" w:sz="4" w:color="8FA39D"/><w:right w:val="single" w:sz="4" w:color="8FA39D"/><w:insideH w:val="single" w:sz="4" w:color="8FA39D"/><w:insideV w:val="single" w:sz="4" w:color="8FA39D"/></w:tblBorders>';
const tc = (inner, w, fill) => '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + fill + '"/>' : '') + '</w:tcPr>' + inner + '</w:tc>';
const tbl = (rows, widths) => '<w:tbl><w:tblPr><w:tblW w:w="' + widths.reduce((a, b) => a + b, 0) + '" w:type="dxa"/>' + bd + '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + widths.map((w) => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>' + rows.join('') + '</w:tbl>';
const ph = { 'Company name and logo': '[Company name and logo]', 'Document title': '[Document title]', 'Document number': '[Document number]', Version: '[Version]', 'Effective date': '[DD Mon YYYY]', 'Next review date': '[DD Mon YYYY]', Department: '[Department]', Supersedes: '[Version superseded]' };
const hdrF = (L.hdr || []).filter((v) => v !== 'Page x of y');
const hRows = []; for (let i = 0; i < hdrF.length; i += 2) { const a = hdrF[i]; const b = hdrF[i + 1]; hRows.push('<w:tr>' + tc(p(run(a, { b: true, sz: 16 }), { after: 0 }), 1700, 'DCEEEA') + tc(p(run(ph[a] || '[' + a + ']', { sz: 16 }), { after: 0 }), 2900) + (b ? tc(p(run(b, { b: true, sz: 16 }), { after: 0 }), 1700, 'DCEEEA') + tc(p(run(ph[b] || '[' + b + ']', { sz: 16 }), { after: 0 }), 2900) : tc(p('', { after: 0 }), 1700) + tc(p((L.hdr || []).indexOf('Page x of y') >= 0 ? run('Page ', { sz: 16 }) + fld('PAGE', '1') + run(' of ', { sz: 16 }) + fld('NUMPAGES', '1') : '', { after: 0 }), 2900)) + '</w:tr>'); }
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' + tbl(hRows, [1700, 2900, 1700, 2900]) + p('', { after: 0 }) + '</w:hdr>';
const ftrT = (L.ftr || []).map((v) => (v === 'Page x of y' ? run('Page ', { sz: 16 }) + fld('PAGE', '1') + run(' of ', { sz: 16 }) + fld('NUMPAGES', '1') : (v === 'Format number of this template' ? run(t.id + ' v' + t.ver, { sz: 16 }) : (v === 'Print date and time' ? run('Printed ', { sz: 16 }) + fld('PRINTDATE \\@ "dd MMM yyyy HH:mm"', '[print date]') : run(v === 'Controlled copy stamp' ? 'CONTROLLED COPY' : v.toUpperCase(), { sz: 16, b: true }))))).join(run('   |   ', { sz: 16, c: '8FA39D' }));
const footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' + p(ftrT, { jc: 'center', after: 0 }) + '</w:ftr>';
const body = [];
body.push(p(run('[Document title]', { b: true, sz: 32 }), { jc: 'center', after: 120 }));
body.push(p(run('Made from template ' + t.id + ' v' + t.ver + ' (' + typeName + '). Replace the text in brackets and the grey guidance, then delete the guidance.', { i: true, c: '7A8A85', sz: 18 }), { jc: 'center', after: 240 }));
(t.sections || []).forEach((sx) => { body.push(p(run(sx.no + '. ' + sx.head, { b: true, sz: 24, c: '0E6B5B' }), { st: 'Heading1', after: 60 })); body.push(p(run(sx.guide, { i: true, c: '7A8A85' }), { after: 200 })); });
if ((L.sig || []).length) { body.push(p(run('Signatures', { b: true, sz: 24, c: '0E6B5B' }), { after: 80 })); body.push(tbl(['<w:tr>' + ['Role', 'Name', 'Signature', 'Date'].map((h, i) => tc(p(run(h, { b: true, sz: 18 }), { after: 0 }), [2600, 2600, 2400, 1600][i], 'DCEEEA')).join('') + '</w:tr>'].concat((L.sig || []).map((r) => '<w:tr><w:trPr><w:trHeight w:val="560"/></w:trPr>' + tc(p(run(r, { sz: 18 }), { after: 0 }), 2600) + tc(p('', { after: 0 }), 2600) + tc(p('', { after: 0 }), 2400) + tc(p('', { after: 0 }), 1600) + '</w:tr>')), [2600, 2600, 2400, 1600])); }
const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + body.join('') + '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1900" w:right="1100" w:bottom="1300" w:left="1100" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>';
const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style></w:styles>';
const R = (id, type, target) => '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + type + '" Target="' + target + '"/>';
const rels = (inner) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + inner + '</Relationships>';
const iso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
return this.rptZip([
{ name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
{ name: '_rels/.rels', data: rels(R('rId1', 'officeDocument', 'word/document.xml') + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>') },
{ name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + x(t.title) + '</dc:title><dc:subject>' + x(t.id + ' v' + t.ver) + '</dc:subject><dc:creator>eQMS</dc:creator><cp:keywords>' + x('eQMS template ' + t.id + ' v' + t.ver) + '</cp:keywords><cp:contentStatus>Effective</cp:contentStatus><dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created></cp:coreProperties>' },
{ name: 'word/document.xml', data: doc },
{ name: 'word/styles.xml', data: styles },
{ name: 'word/header1.xml', data: header },
{ name: 'word/footer1.xml', data: footer },
{ name: 'word/_rels/document.xml.rels', data: rels(R('rId1', 'styles', 'styles.xml') + R('rId2', 'header', 'header1.xml') + R('rId3', 'footer', 'footer1.xml')) }
]);
}
tpVals(c) {
const { actor, can } = c; const s = this.state; const out = {};
const ok = 'background:#D9F0E1;color:#14562F'; const warn = 'background:#FBEBD3;color:#7A3A06'; const info = 'background:#DEE8F6;color:#1F4478'; const grey = 'background:#E6ECE9;color:#3E4B47'; const crit = 'background:#F8DAD5;color:#8A2E12';
const chipSel = 'background:#DCEEEA;color:#0A4F43;border-color:#0E6B5B';
const recs = s.tpRecs || []; const types = (s.lcTypes || []).filter((t) => t && t.id); const tName = (id) => (types.find((t) => t.id === id) || { name: id }).name; const tCode = (id) => (types.find((t) => t.id === id) || { code: String(id).toUpperCase() }).code;
const tx = this.tpTxt || (this.tpTxt = {}); const F = s.tpF || {};
const today = this.awDay(new Date()); const fmt = (d) => this.lbFmt(d);
const say = (m, good) => this.tpPut({ tpMsg: m, tpOk: good !== false }); const block = (m) => say('Blocked. ' + m, false);
const internal = !!actor && actor.dept !== 'External';
const users = (s.rmUsers || []).filter((u) => u.active && u.dept !== 'External');
const stSt = (v) => ({ Draft: grey, Returned: warn, 'In review': info, 'In QA approval': info, Approved: info, Effective: ok, Superseded: grey, Retired: grey, Withdrawn: grey })[v] || grey;
const key = (t) => t.id + '|' + t.ver; const sel = recs.find((t) => key(t) === s.tpSel) || null;
const dueOf = (t) => { const n = this.awT(t.next); return t.status === 'Effective' && n && this.awDay(n) <= new Date(today.getTime() + 30 * 86400000); };
const used = (t) => (s.dcDocs || []).filter((d) => d && d.tpl === t.id + ' v' + t.ver).length;
const setT = (t, patch, text, msg, extra) => { const all = recs.map((r) => (key(r) === key(t) ? Object.assign({}, r, patch, { hist: (r.hist || []).concat([{ when: this.alStamp(), who: actor.name, text }]) }) : r)); this.tpTxt = {}; this.tpPut(Object.assign({ tpRecs: all, tpMsg: msg, tpOk: true }, extra || {})); };
const sigOf = (t, step, sg) => (t.sigs || []).concat([{ step, who: sg.who, meaning: sg.meaning, comment: sg.comment, stamp: sg.stamp }]);
Object.assign(out, { tpHasMsg: !!s.tpMsg, tpMsgText: s.tpMsg || '', tpMsgStyle: s.tpOk === false ? warn : ok });
out.tpTiles = [{ label: 'Effective templates', value: String(recs.filter((t) => t.status === 'Effective').length) }, { label: 'In review or QA approval', value: String(recs.filter((t) => ['In review', 'In QA approval', 'Approved'].indexOf(t.status) >= 0).length) }, { label: 'Drafts and returned', value: String(recs.filter((t) => t.status === 'Draft' || t.status === 'Returned').length) }, { label: 'Periodic review due', value: String(recs.filter(dueOf).length), color: recs.some(dueOf) ? 'color:#7A3A06' : '' }];
out.tpFlow = [['Draft', 'Author writes the sections and layout'], ['In review', 'Reviewer checks content'], ['In QA approval', 'QA approver approves'], ['Approved', 'Waiting to be made effective'], ['Effective', 'Used for new documents']].map((x) => ({ name: x[0], text: x[1], style: sel ? (sel.status === x[0] ? 'border-color:#0E6B5B;background:#DCEEEA' : '') : '' }));
// register
const fl = recs.filter((t) => (!F.type || t.type === F.type) && (!F.st || (F.st === 'Open' ? ['Draft', 'Returned', 'In review', 'In QA approval', 'Approved'].indexOf(t.status) >= 0 : t.status === F.st)));
out.tpTypeOpts = [{ value: '', label: 'All types', selected: !F.type }].concat(types.map((t) => ({ value: t.id, label: t.name, selected: F.type === t.id })));
out.tpStOpts = [['', 'All statuses'], ['Open', 'In workflow'], ['Effective', 'Effective'], ['Superseded', 'Superseded'], ['Retired', 'Retired']].map((x) => ({ value: x[0], label: x[1], selected: (F.st || '') === x[0] }));
out.tpSetFType = (e) => { this.setState({ tpF: Object.assign({}, this.state.tpF || {}, { type: e.target.value }) }); };
out.tpSetFSt = (e) => { this.setState({ tpF: Object.assign({}, this.state.tpF || {}, { st: e.target.value }) }); };
out.tpRows = fl.map((t) => ({ id: t.id + ' v' + t.ver, title: t.title, meta: tName(t.type) + ' · ' + t.dept + ' · author ' + t.author + (t.eff ? ' · effective ' + t.eff : '') + (t.status === 'Effective' && t.next ? ' · review by ' + t.next : '') + (used(t) ? ' · ' + used(t) + ' document' + (used(t) === 1 ? '' : 's') + ' made from it' : ''), status: t.status + (dueOf(t) ? ', review due' : ''), style: dueOf(t) ? warn : stSt(t.status), box: sel && key(sel) === key(t) ? 'border-color:#0E6B5B;background:#F2F8F6' : '', go: () => { this.tpTxt = {}; this.setState({ tpSel: key(t), tpW: null, tpMsg: '', tpF: Object.assign({}, this.state.tpF || {}, { pr: '', rv: '' }) }); } }));
out.tpNone = fl.length === 0;
out.tpCoverRows = types.map((ty) => { const e = recs.filter((t) => t.type === ty.id && t.status === 'Effective'); const o = recs.filter((t) => t.type === ty.id && ['Draft', 'Returned', 'In review', 'In QA approval', 'Approved'].indexOf(t.status) >= 0); return { name: ty.name, code: ty.code, line: e.length ? e.map((t) => t.id + ' v' + t.ver).join(', ') : 'No effective template', open: o.length ? o.map((t) => t.id + ' v' + t.ver + ' ' + t.status.toLowerCase().replace('qa ', 'QA ')).join(', ') : '', style: e.length ? ok : warn, status: e.length ? 'Covered' : 'Missing' }; });
// new template
const mayAuthor = internal && (can(actor, 'raise') || can(actor, 'edit')) && !can(actor, 'superadmin');
out.tpNewShow = mayAuthor;
out.tpNTypeOpts = [{ value: '', label: 'Select the document type', selected: !F.nt }].concat(types.map((t) => ({ value: t.id, label: t.name + ' (' + t.code + ')', selected: F.nt === t.id })));
out.tpSetNType = (e) => { this.setState({ tpF: Object.assign({}, this.state.tpF || {}, { nt: e.target.value }) }); };
out.tpNTitleVal = tx.nt || ''; out.tpSetNTitle = (e) => { this.tpTxt.nt = e.target.value; };
out.tpNPurVal = tx.np || ''; out.tpSetNPur = (e) => { this.tpTxt.np = e.target.value; };
out.tpCreate = () => {
const F2 = this.state.tpF || {};
if (!actor) return;
if (!mayAuthor) { block(actor.name + ' cannot create templates. It needs the Raise or Edit permission and an internal account.'); return; }
if (!F2.nt) { block('Select the document type of the template.'); return; }
const ttl = String(this.tpTxt.nt || '').trim(); if (ttl.length < 8) { block('Enter the template title, at least 8 characters.'); return; }
const pur = String(this.tpTxt.np || '').trim(); if (pur.length < 15) { block('Write the purpose of the template, at least 15 characters.'); return; }
const dupl = recs.find((t) => t.type === F2.nt && t.title.toLowerCase() === ttl.toLowerCase() && ['Retired', 'Withdrawn', 'Superseded'].indexOf(t.status) < 0); if (dupl) { block(dupl.id + ' v' + dupl.ver + ' already has this title for ' + tName(F2.nt) + ' (' + dupl.status.toLowerCase().replace('qa ', 'QA ') + '). Revise it instead of making a second one.'); return; }
const sg = this.axSign(actor, 'Authored and submitted', false, (m, g) => say(m, g)); if (!sg) return;
const code = tCode(F2.nt); const nx = Object.assign({}, s.tpNext || {}); const n = nx[code] || 1; nx[code] = n + 1;
const id = 'TPL-' + code + '-' + ('00' + n).slice(-3); const N = this.tpNeed();
const t = { id, ver: '1.0', type: F2.nt, title: ttl, dept: actor.dept || '', purpose: pur, status: 'Draft', author: actor.name, reviewer: '', approver: '', on: fmt(today), eff: '', next: '', cc: '', reason: 'New template.', prev: '', sections: this.tpSkel(F2.nt), layout: { hdr: ['Company name and logo', 'Document title'].concat(N.hdr).concat(['Next review date']), ftr: N.ftr.slice(), sig: N.sig.slice() }, sigs: [], hist: [{ when: sg.when, who: actor.name, text: 'Draft created with the standard sections of ' + tName(F2.nt) + '.' }] };
this.tpTxt = {};
this.tpPut({ tpRecs: recs.concat([t]), tpNext: nx, tpSel: key(t), tpW: null, tpF: Object.assign({}, F2, { nt: '' }), tpMsg: id + ' v1.0 ' + ttl + ' created as a draft by ' + actor.name + ' with ' + t.sections.length + ' standard sections of ' + tName(F2.nt) + '.', tpOk: true });
};
// selected template
out.tpSelShow = !!sel;
if (!sel) return out;
const isAuthor = !!actor && sel.author === actor.name;
const editable = (sel.status === 'Draft' || sel.status === 'Returned');
const W = s.tpW && s.tpW.k === key(sel) ? s.tpW : { k: key(sel), title: sel.title, purpose: sel.purpose, sections: (sel.sections || []).map((x) => Object.assign({}, x)), layout: { hdr: (sel.layout.hdr || []).slice(), ftr: (sel.layout.ftr || []).slice(), sig: (sel.layout.sig || []).slice() } };
const setW = (w) => { this.setState({ tpW: Object.assign({}, w, { k: key(sel) }) }); };
const renum = (arr) => arr.map((x, i) => Object.assign({}, x, { no: String(i + 1) }));
const reqHeads = this.tpSkel(sel.type).filter((x) => x.req).map((x) => x.head);
Object.assign(out, { tpSelId: sel.id + ' v' + sel.ver, tpSelTitle: sel.title, tpSelStatus: sel.status + (dueOf(sel) ? ', periodic review due' : ''), tpSelStyle: dueOf(sel) ? warn : stSt(sel.status), tpSelType: tName(sel.type) + ' (' + tCode(sel.type) + ')', tpSelPurpose: sel.purpose });
out.tpSelFacts = [['Department', sel.dept], ['Author', sel.author], ['Reviewer', sel.reviewer || 'Not yet assigned'], ['QA approver', sel.approver || 'Not yet approved'], ['Effective', sel.eff ? sel.eff + (sel.effBy ? ' by ' + sel.effBy : '') : 'Not effective'], ['Next periodic review', sel.next || '-'], ['Change control', sel.cc || (sel.ver === '1.0' ? 'Not needed for a new template' : '-')], ['Reason', sel.reason || '-'], ['Documents made from this version', String(used(sel))]].map((x) => ({ k: x[0], v: x[1] }));
out.tpSigRows = (sel.sigs || []).map((g) => ({ step: g.step, line: g.who + ' · ' + g.meaning + ' · ' + g.stamp, comment: g.comment }));
out.tpSigNone = !(sel.sigs || []).length;
out.tpHistRows = (sel.hist || []).slice().reverse().map((h) => ({ when: h.when, who: h.who, text: h.text }));
// preview
const Lw = editable ? W.layout : sel.layout; const Sw = editable ? W.sections : sel.sections;
out.tpPrevHdr = (Lw.hdr || []).map((v) => ({ v })); out.tpPrevFtr = (Lw.ftr || []).join('  ·  '); out.tpPrevSig = (Lw.sig || []).map((v) => ({ v }));
out.tpPrevSecs = (Sw || []).map((x) => ({ head: x.no + '. ' + x.head, guide: x.guide, req: x.req ? 'Required' : 'Optional', reqStyle: x.req ? info : grey }));
// draft editing
out.tpEditShow = editable && isAuthor;
out.tpEditNote = editable && !isAuthor ? 'Only the author, ' + sel.author + ', edits this ' + sel.status.toLowerCase().replace('qa ', 'QA ') + ' template.' : '';
out.tpReturned = sel.status === 'Returned' ? 'Returned: ' + ((sel.sigs || []).filter((g) => /returned/i.test(g.meaning)).slice(-1)[0] || { comment: '' }).comment : '';
out.tpRetShow = !!out.tpReturned; out.tpEditNoteShow = !!out.tpEditNote;
out.tpWTitle = W.title; out.tpWPurpose = W.purpose;
out.tpSetWTitle = (e) => setW(Object.assign({}, W, { title: e.target.value })); out.tpSetWPurpose = (e) => setW(Object.assign({}, W, { purpose: e.target.value }));
out.tpWSecs = W.sections.map((x, i) => ({ no: x.no, head: x.head, guide: x.guide, req: reqHeads.indexOf(x.head) >= 0, opt: reqHeads.indexOf(x.head) < 0, reqText: reqHeads.indexOf(x.head) >= 0 ? 'Required' : 'Optional', reqStyle: reqHeads.indexOf(x.head) >= 0 ? info : grey, hid: 'tp-sh-' + i, gid: 'tp-sg-' + i,
setHead: (e) => { const a = W.sections.map((y) => Object.assign({}, y)); if (reqHeads.indexOf(a[i].head) >= 0) { this.setState({ tpMsg: 'Blocked. ' + a[i].head + ' is a required section of ' + tName(sel.type) + '. Its heading cannot be changed.', tpOk: false }); return; } a[i].head = e.target.value; setW(Object.assign({}, W, { sections: a })); },
setGuide: (e) => { const a = W.sections.map((y) => Object.assign({}, y)); a[i].guide = e.target.value; setW(Object.assign({}, W, { sections: a })); },
up: () => { if (i === 0) return; const a = W.sections.slice(); const t0 = a[i - 1]; a[i - 1] = a[i]; a[i] = t0; setW(Object.assign({}, W, { sections: renum(a) })); },
del: () => { if (reqHeads.indexOf(x.head) >= 0) { this.setState({ tpMsg: 'Blocked. ' + x.head + ' is a required section of ' + tName(sel.type) + ' and cannot be removed.', tpOk: false }); return; } setW(Object.assign({}, W, { sections: renum(W.sections.filter((y, j) => j !== i)) })); } }));
out.tpAddHeadVal = tx.ah || ''; out.tpSetAddHead = (e) => { this.tpTxt.ah = e.target.value; }; out.tpAddGuideVal = tx.ag || ''; out.tpSetAddGuide = (e) => { this.tpTxt.ag = e.target.value; };
out.tpAddSec = () => { const h = String(this.tpTxt.ah || '').trim(); const g = String(this.tpTxt.ag || '').trim(); if (h.length < 3) { this.setState({ tpMsg: 'Blocked. Enter the heading of the new section, at least 3 characters.', tpOk: false }); return; } if (W.sections.some((y) => y.head.toLowerCase() === h.toLowerCase())) { this.setState({ tpMsg: 'Blocked. A section called ' + h + ' is already in the template.', tpOk: false }); return; } this.tpTxt.ah = ''; this.tpTxt.ag = ''; setW(Object.assign({}, W, { sections: renum(W.sections.concat([{ head: h, guide: g, req: false }])) })); };
const N = this.tpNeed();
const chips = (k, list) => list.map((v) => { const on = (W.layout[k] || []).indexOf(v) >= 0; const need = N[k].indexOf(v) >= 0; return { label: v + (need ? ' (required)' : ''), style: on ? chipSel : '', go: () => { if (need && on) { this.setState({ tpMsg: 'Blocked. ' + v + ' is required in ' + ({ hdr: 'the header', ftr: 'the footer', sig: 'the signature block' })[k] + ' of every template.', tpOk: false }); return; } const L2 = Object.assign({}, W.layout); L2[k] = on ? L2[k].filter((y) => y !== v) : L2[k].concat([v]); setW(Object.assign({}, W, { layout: L2 })); } }; });
out.tpHdrChips = chips('hdr', this.tpHdrOpts()); out.tpFtrChips = chips('ftr', this.tpFtrOpts()); out.tpSigChips = chips('sig', this.tpSigOpts());
const changed = editable && (W.title !== sel.title || W.purpose !== sel.purpose || JSON.stringify(W.sections) !== JSON.stringify(sel.sections) || JSON.stringify(W.layout) !== JSON.stringify(sel.layout));
out.tpUnsaved = changed ? 'Changes not saved yet.' : '';
out.tpSave = () => {
if (!editable || !isAuthor) { block('Only the author edits a draft or returned template.'); return; }
if (!changed) { block('Nothing was changed.'); return; }
const sg = this.axSign(actor, 'Authored and submitted', false, (m, g) => say(m, g)); if (!sg) return;
const what = []; if (W.title !== sel.title) what.push('title'); if (W.purpose !== sel.purpose) what.push('purpose'); if (JSON.stringify(W.sections) !== JSON.stringify(sel.sections)) what.push('sections (' + W.sections.length + ')'); if (JSON.stringify(W.layout) !== JSON.stringify(sel.layout)) what.push('header, footer and signature block');
setT(sel, { title: W.title.trim(), purpose: W.purpose.trim(), sections: W.sections.map((y) => Object.assign({}, y, { head: String(y.head).trim(), guide: String(y.guide).trim(), req: reqHeads.indexOf(y.head) >= 0 })), layout: W.layout }, 'Draft saved: ' + what.join(', ') + '.', sel.id + ' v' + sel.ver + ' draft saved by ' + actor.name + ': ' + what.join(', ') + '.', { tpW: null });
};
out.tpRvOpts = [{ value: '', label: 'Select the reviewer', selected: !F.rv }].concat(users.filter((u) => u.name !== sel.author && (can(u, 'review'))).map((u) => ({ value: u.name, label: u.name + ' (' + u.dept + ')', selected: F.rv === u.name })));
out.tpSetRv = (e) => { this.setState({ tpF: Object.assign({}, this.state.tpF || {}, { rv: e.target.value }) }); };
out.tpSubmit = () => {
const F2 = this.state.tpF || {};
if (!editable) { block(sel.id + ' v' + sel.ver + ' is ' + sel.status.toLowerCase().replace('qa ', 'QA ') + '. Only a draft or returned template is submitted.'); return; }
if (!isAuthor) { block('Only the author, ' + sel.author + ', submits the template for review.'); return; }
if (changed) { block('Save the draft first. The reviewer sees the saved version only.'); return; }
const e = this.tpCheck(sel); if (e.length) { block('The template is not complete: ' + e.join('; ') + '.'); return; }
if (sel.ver !== '1.0' && !sel.cc) { block('A revision needs its change control number.'); return; }
if (!F2.rv) { block('Select the reviewer.'); return; }
const ru = users.find((u) => u.name === F2.rv); if (!ru || !can(ru, 'review')) { block(F2.rv + ' cannot review templates. The reviewer needs the Review permission.'); return; }
if (F2.rv === sel.author) { block('The author cannot review their own template.'); return; }
const sg = this.axSign(actor, 'Authored and submitted', true, (m, g) => say(m, g)); if (!sg) return;
setT(sel, { status: 'In review', reviewer: F2.rv, approver: '', sigs: sigOf(sel, 'Submitted', sg) }, 'Submitted for review to ' + F2.rv + '. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, sel.id + ' v' + sel.ver + ' submitted for review to ' + F2.rv + ' by ' + actor.name + '.', { tpF: Object.assign({}, F2, { rv: '' }) });
};
out.tpWithdrawShow = editable && (isAuthor || can(actor, 'approveQa'));
out.tpWdVal = tx.wd || ''; out.tpSetWd = (e) => { this.tpTxt.wd = e.target.value; };
out.tpWithdraw = () => {
if (!editable) { block('Only a draft or returned template is withdrawn.'); return; }
if (!(isAuthor || can(actor, 'approveQa'))) { block('Only the author or a QA approver withdraws a draft.'); return; }
const w = String(this.tpTxt.wd || '').trim(); if (w.length < 10) { block('Write why the draft is withdrawn, at least 10 characters.'); return; }
const sg = this.axSign(actor, 'Reviewed and returned', true, (m, g) => say(m, g)); if (!sg) return;
setT(sel, { status: 'Withdrawn', sigs: sigOf(sel, 'Withdrawn', sg) }, 'Withdrawn. Reason: ' + w + '. Signed: ' + sg.meaning + '.', sel.id + ' v' + sel.ver + ' withdrawn by ' + actor.name + '. Reason: ' + w + '.');
};
// review
out.tpRevShow = sel.status === 'In review';
out.tpRevNote = sel.status === 'In review' ? 'Waiting for review by ' + sel.reviewer + '. The reviewer checks that the sections, guidance, header, footer and signature block fit the document type and the documentation SOP.' : '';
out.tpRevOk = () => {
if (sel.status !== 'In review') { block(sel.id + ' v' + sel.ver + ' is not in review.'); return; }
if (!actor || actor.name !== sel.reviewer) { block('Only the assigned reviewer, ' + sel.reviewer + ', signs the review.'); return; }
if (actor.name === sel.author) { block('The author cannot review their own template.'); return; }
const sg = this.axSign(actor, 'Reviewed and found suitable', true, (m, g) => say(m, g)); if (!sg) return;
setT(sel, { status: 'In QA approval', sigs: sigOf(sel, 'Reviewed', sg) }, 'Review approved. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, sel.id + ' v' + sel.ver + ' review approved by ' + actor.name + '. Waiting for QA approval.');
};
const ret = (stepName, allowed, why) => () => {
if (!allowed()) { block(why); return; }
const sg = this.axSign(actor, 'Reviewed and returned', true, (m, g) => say(m, g)); if (!sg) return;
setT(sel, { status: 'Returned', sigs: sigOf(sel, stepName, sg) }, 'Returned to the author. Reason: ' + sg.comment + '. Signed: ' + sg.meaning + '.', sel.id + ' v' + sel.ver + ' returned to ' + sel.author + ' by ' + actor.name + '. Reason: ' + sg.comment);
};
out.tpRevRet = ret('Returned by the reviewer', () => sel.status === 'In review' && !!actor && actor.name === sel.reviewer, 'Only the assigned reviewer, ' + sel.reviewer + ', returns the template at review.');
// QA approval
out.tpQaShow = sel.status === 'In QA approval';
const qaOk = () => !!actor && internal && can(actor, 'approveQa') && actor.name !== sel.author && actor.name !== sel.reviewer;
const qaWhy = () => (!actor || !can(actor, 'approveQa') ? (actor ? actor.name : 'This account') + ' cannot approve templates. It needs the QA approver role.' : actor.name + (actor.name === sel.author ? ' wrote ' : ' reviewed ') + sel.id + ' v' + sel.ver + ' and cannot also approve it.');
out.tpQaOk = () => {
if (sel.status !== 'In QA approval') { block(sel.id + ' v' + sel.ver + ' is not waiting for QA approval.'); return; }
if (!qaOk()) { block(qaWhy()); return; }
const e = this.tpCheck(sel); if (e.length) { block('The template is not complete: ' + e.join('; ') + '.'); return; }
const sg = this.axSign(actor, 'Approved for use', true, (m, g) => say(m, g)); if (!sg) return;
setT(sel, { status: 'Approved', approver: actor.name, sigs: sigOf(sel, 'QA approved', sg) }, 'Approved by QA. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, sel.id + ' v' + sel.ver + ' approved by ' + actor.name + '. A document controller or QA approver makes it effective.');
};
out.tpQaRet = ret('Returned by QA', () => sel.status === 'In QA approval' && qaOk(), sel.status !== 'In QA approval' ? 'The template is not waiting for QA approval.' : qaWhy());
// make effective
out.tpEffShow = sel.status === 'Approved';
const effOk = () => !!actor && internal && (can(actor, 'docControl') || can(actor, 'approveQa')) && actor.name !== sel.author;
out.tpMakeEff = () => {
if (sel.status !== 'Approved') { block(sel.id + ' v' + sel.ver + ' is ' + sel.status.toLowerCase().replace('qa ', 'QA ') + '. Only an approved template is made effective.'); return; }
if (!effOk()) { block(!actor || !(can(actor, 'docControl') || can(actor, 'approveQa')) ? (actor ? actor.name : 'This account') + ' cannot make templates effective. It needs the Document controller or QA approver role.' : 'The author cannot make their own template effective.'); return; }
const sg = this.axSign(actor, 'Performed and recorded', true, (m, g) => say(m, g)); if (!sg) return;
const ty = types.find((t) => t.id === sel.type) || {}; const yrs = ty.review > 0 ? ty.review : 2; const nx = new Date(today.getTime()); nx.setFullYear(nx.getFullYear() + yrs);
const prev = recs.find((r) => r.id === sel.id && r.status === 'Effective');
const all = recs.map((r) => { if (key(r) === key(sel)) return Object.assign({}, r, { status: 'Effective', eff: fmt(today), effBy: actor.name, next: fmt(nx), sigs: sigOf(r, 'Made effective', sg), hist: (r.hist || []).concat([{ when: sg.when, who: actor.name, text: 'Made effective on ' + fmt(today) + ', next periodic review by ' + fmt(nx) + '. Signed: ' + sg.meaning + '.' }]) }); if (prev && key(r) === key(prev)) return Object.assign({}, r, { status: 'Superseded', hist: (r.hist || []).concat([{ when: sg.when, who: actor.name, text: 'Superseded by version ' + sel.ver + '.' }]) }); return r; });
this.tpTxt = {};
this.tpPut({ tpRecs: all, tpMsg: sel.id + ' v' + sel.ver + ' made effective on ' + fmt(today) + ' by ' + actor.name + (prev ? '. Version ' + prev.ver + ' is superseded' : '') + '. New ' + tName(sel.type).toLowerCase() + ' documents are made from it. Next periodic review by ' + fmt(nx) + '.', tpOk: true });
};
// effective: download, periodic review, revision, retirement
out.tpEffActShow = sel.status === 'Effective';
const openRev = recs.find((r) => r.id === sel.id && ['Draft', 'Returned', 'In review', 'In QA approval', 'Approved'].indexOf(r.status) >= 0);
out.tpOpenRev = sel.status === 'Effective' && openRev ? 'Revision ' + openRev.ver + ' is ' + openRev.status.toLowerCase().replace('qa ', 'QA ') + '.' : '';
out.tpDownload = async () => {
if (!actor) return;
if (!internal) { block('External accounts cannot download templates.'); return; }
if (sel.status !== 'Effective') { block('Only the effective version of a template is issued for use. ' + sel.id + ' v' + sel.ver + ' is ' + sel.status.toLowerCase().replace('qa ', 'QA ') + '.'); return; }
if (!(can(actor, 'raise') || can(actor, 'edit') || can(actor, 'docControl'))) { block(actor.name + ' cannot download templates. It needs the Raise, Edit or Document controller permission.'); return; }
let bytes; try { bytes = this.tpDocx(sel, tName(sel.type)); } catch (er) { block('The Word template could not be made (' + (er && er.message ? er.message : 'error') + ').'); return; }
this.tpLastBytes = bytes;
const fn = sel.id + '_v' + sel.ver + '_' + sel.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) + '.docx';
const r = await this.rptSaveBin(fn, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes);
if (r !== 'saved') { this.setState({ tpMsg: r === 'cancelled' ? 'Download cancelled. Nothing was recorded.' : 'Blocked. The file could not be saved. Try again.', tpOk: false }); return; }
this.setState({ tpMsg: sel.id + ' v' + sel.ver + ' downloaded as a Word template (' + fn + ', ' + sel.sections.length + ' sections) by ' + actor.name + '.', tpOk: true });
};
out.tpPrOpts = [{ value: '', label: 'Select the outcome', selected: !F.pr }].concat(['No change needed', 'Revision needed'].map((v) => ({ value: v, label: v, selected: F.pr === v })));
out.tpSetPr = (e) => { this.setState({ tpF: Object.assign({}, this.state.tpF || {}, { pr: e.target.value }) }); };
out.tpPeriodic = () => {
const F2 = this.state.tpF || {};
if (sel.status !== 'Effective') { block('Only an effective template has a periodic review.'); return; }
if (!actor || !internal || !(can(actor, 'approveQa') || can(actor, 'docControl'))) { block((actor ? actor.name : 'This account') + ' cannot sign periodic reviews of templates. It needs the QA approver or Document controller role.'); return; }
if (!F2.pr) { block('Select the outcome of the periodic review.'); return; }
const nxt = this.awT(sel.next); if (nxt && this.awDay(nxt) > new Date(today.getTime() + 90 * 86400000)) { block('The periodic review of ' + sel.id + ' v' + sel.ver + ' is due on ' + sel.next + '. It opens 90 days before.'); return; }
if (F2.pr === 'Revision needed' && openRev) { block('Revision ' + openRev.ver + ' is already open.'); return; }
const sg = this.axSign(actor, 'Reviewed and found suitable', true, (m, g) => say(m, g)); if (!sg) return;
const ty = types.find((t) => t.id === sel.type) || {}; const yrs = ty.review > 0 ? ty.review : 2; const nx = new Date(today.getTime()); nx.setFullYear(nx.getFullYear() + yrs);
if (F2.pr === 'No change needed') setT(sel, { next: fmt(nx), sigs: sigOf(sel, 'Periodic review', sg) }, 'Periodic review: no change needed. Next review by ' + fmt(nx) + '. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, sel.id + ' v' + sel.ver + ' periodic review signed by ' + actor.name + ': no change needed. Next review by ' + fmt(nx) + '.', { tpF: Object.assign({}, F2, { pr: '' }) });
else setT(sel, { next: fmt(new Date(today.getTime() + 90 * 86400000)), sigs: sigOf(sel, 'Periodic review', sg) }, 'Periodic review: revision needed. Start the revision under change control within 90 days. Signed: ' + sg.meaning + '. Comment: ' + sg.comment, sel.id + ' v' + sel.ver + ' periodic review signed by ' + actor.name + ': revision needed. Start the revision under change control.', { tpF: Object.assign({}, F2, { pr: '' }) });
};
out.tpCcVal = tx.cc || ''; out.tpSetCc = (e) => { this.tpTxt.cc = e.target.value; }; out.tpWhyVal = tx.why || ''; out.tpSetWhy = (e) => { this.tpTxt.why = e.target.value; };
out.tpRevise = () => {
if (sel.status !== 'Effective') { block('Only the effective version is revised.'); return; }
if (!mayAuthor) { block((actor ? actor.name : 'This account') + ' cannot revise templates. It needs the Raise or Edit permission.'); return; }
if (openRev) { block('Revision ' + openRev.ver + ' of ' + sel.id + ' is already ' + openRev.status.toLowerCase().replace('qa ', 'QA ') + '. Only one revision is open at a time.'); return; }
const cc = String(this.tpTxt.cc || '').trim().toUpperCase(); if (!cc) { block('Enter the change control number that approves the revision.'); return; }
const ccr = (s.ncReqs || []).find((r) => r.id === cc); if (!ccr) { block(cc + ' is not a change control in Change control.'); return; }
if (/cancel|reject/i.test(String(ccr.status || ''))) { block(cc + ' is ' + String(ccr.status).toLowerCase() + ' and cannot carry a revision.'); return; }
const why = String(this.tpTxt.why || '').trim(); if (why.length < 10) { block('Write what changes and why, at least 10 characters.'); return; }
const sg = this.axSign(actor, 'Authored and submitted', true, (m, g) => say(m, g)); if (!sg) return;
const nv = (parseInt(sel.ver, 10) + 1) + '.0';
const t = Object.assign({}, sel, { ver: nv, status: 'Draft', author: actor.name, reviewer: '', approver: '', on: fmt(today), eff: '', effBy: '', next: '', cc, reason: why, prev: sel.ver, sections: sel.sections.map((y) => Object.assign({}, y)), layout: { hdr: sel.layout.hdr.slice(), ftr: sel.layout.ftr.slice(), sig: sel.layout.sig.slice() }, sigs: [{ step: 'Revision started', who: sg.who, meaning: sg.meaning, comment: sg.comment, stamp: sg.stamp }], hist: [{ when: sg.when, who: actor.name, text: 'Revision ' + nv + ' started from version ' + sel.ver + ' under ' + cc + '. Reason: ' + why + '.' }] });
this.tpTxt = {};
this.tpPut({ tpRecs: recs.concat([t]), tpSel: key(t), tpW: null, tpMsg: sel.id + ' revision ' + nv + ' started as a draft by ' + actor.name + ' under ' + cc + '. Version ' + sel.ver + ' stays effective until ' + nv + ' is made effective.', tpOk: true });
};
out.tpRetVal = tx.ret || ''; out.tpSetRet = (e) => { this.tpTxt.ret = e.target.value; };
out.tpRetire = () => {
if (sel.status !== 'Effective') { block('Only an effective template is retired.'); return; }
if (!actor || !internal || !can(actor, 'approveQa')) { block((actor ? actor.name : 'This account') + ' cannot retire templates. It needs the QA approver role.'); return; }
if (openRev) { block('Revision ' + openRev.ver + ' is open. Withdraw it or finish it before retiring ' + sel.id + '.'); return; }
const w = String(this.tpTxt.ret || '').trim(); if (w.length < 10) { block('Write why the template is retired, at least 10 characters.'); return; }
const sg = this.axSign(actor, 'Approved for use', true, (m, g) => say(m, g)); if (!sg) return;
const left = recs.filter((r) => r.type === sel.type && r.status === 'Effective' && key(r) !== key(sel)).length;
setT(sel, { status: 'Retired', sigs: sigOf(sel, 'Retired', sg) }, 'Retired. Reason: ' + w + '. Signed: ' + sg.meaning + '.', sel.id + ' v' + sel.ver + ' retired by ' + actor.name + '. Reason: ' + w + '.' + (left ? '' : ' ' + tName(sel.type) + ' has no effective template now.'));
};
return out;
}
