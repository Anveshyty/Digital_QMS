// ===== b76: demo version: every account on the sign-in page, demo bar, demo master data
demoOn() { try { return this.fxOn() && !!window.EQMS_DEMO; } catch (e) { return false; } }
demoTry() {
return {
headqa: 'Approve change controls and CAPA, sign the audit trail review, approve document templates',
kreddy: 'Review documents and templates, disposition unusual audit trail entries, review OOS',
arao: 'Raise a deviation or change request, create a document template',
pnair: 'Run an OOS investigation, write a standard test procedure template',
smenon: 'Author SOPs and validation protocol templates, raise CAPA',
riyer: 'Review batch records and deviations in Production',
headprod: 'Approve production records and department documents',
mdas: 'Make approved documents and templates effective, issue controlled copies',
nkapoor: 'Assign and track training, withdraw assignments',
vpinnamaneni: 'Second QA approver: approve what Head of QA authored or reviewed',
itadmin: 'Configure masters, numbering, master data types and the lifecycle designer',
auditor: 'Read-only external view: effective documents and reports only',
sitehead: 'Senior management: dashboards, trend reports and management review',
superadmin: 'Create and reset user accounts, roles and starter packs'
};
}
demoVals(c) {
const s = this.state; const out = { lgDemo: false, demoBar: false, lgMaxW: '420px' };
if (!this.demoOn()) return out;
const users = (s.rmUsers || []).filter((u) => u.active);
const roleName = (u) => (u.roles || []).map((r) => ((s.rmRoles || []).find((x) => x.id === r) || { name: r }).name).join(', ');
const pw = (u) => ((u.roles || []).indexOf('superadmin') >= 0 ? 'Super@2026' : 'Sign@2026');
const go = (u) => () => { this.lgTxt = { id: u.login, pw: pw(u) }; this.setState({ dmQ: '' }); const v = this.renderVals(); if (v && v.lgSignIn) v.lgSignIn(); };
const T = this.demoTry(); const F = s.dmF || {}; const q = String((this.dmTxt || {}).q || '').trim().toLowerCase();
out.lgDemo = !s.auth;
out.lgMaxW = '1180px';
out.dmFeatured = Object.keys(T).map((k) => users.find((u) => u.login === k)).filter(Boolean).map((u) => ({ name: u.name, role: roleName(u), dept: u.dept, login: u.login, pw: pw(u), tryIt: T[u.login], go: go(u), id: 'dm-go-' + u.login }));
const depts = Array.from(new Set(users.map((u) => u.dept))).sort();
out.dmDeptOpts = [{ value: '', label: 'All departments', selected: !F.dept }].concat(depts.map((d) => ({ value: d, label: d, selected: F.dept === d })));
const roles = Array.from(new Set(users.map(roleName))).sort();
out.dmRoleOpts = [{ value: '', label: 'All roles', selected: !F.role }].concat(roles.map((r) => ({ value: r, label: r, selected: F.role === r })));
out.dmSetDept = (e) => { this.setState({ dmF: Object.assign({}, this.state.dmF || {}, { dept: e.target.value }) }); };
out.dmSetRole = (e) => { this.setState({ dmF: Object.assign({}, this.state.dmF || {}, { role: e.target.value }) }); };
out.dmQVal = (this.dmTxt || {}).q || ''; out.dmSetQ = (e) => { this.dmTxt = Object.assign({}, this.dmTxt || {}, { q: e.target.value }); this.setState({ dmQ: e.target.value }); };
const list = users.filter((u) => (!F.dept || u.dept === F.dept) && (!F.role || roleName(u) === F.role) && (!q || (u.name + ' ' + u.login + ' ' + u.dept + ' ' + roleName(u)).toLowerCase().indexOf(q) >= 0))
.sort((a, b) => (a.dept + a.name).localeCompare(b.dept + b.name));
out.dmRows = list.map((u) => ({ name: u.name, role: roleName(u), dept: u.dept, login: u.login, pw: pw(u), go: go(u), id: 'dm-row-' + u.login }));
out.dmCount = 'Showing ' + list.length + ' of ' + users.length + ' accounts in ' + depts.length + ' departments.';
out.dmNone = list.length === 0;
const cu = this.uaCur ? this.uaCur() : null;
out.demoBar = !!s.auth && !!cu;
out.demoBarText = cu ? 'Demo version with example data. Signed in as ' + cu.name + ' (' + roleName(cu) + ', ' + cu.dept + '). Nothing is kept after the page is reloaded or closed.' : '';
return out;
}
demoMdTypes(base) {
if (!this.demoOn()) return base;
const H = (when, who, text) => ({ when, who, text });
const F = (key, label, kind, o) => Object.assign({ key, label, kind, opts: [], list: '', req: false }, o || {});
const T = (id, name, code, desc, links, fields) => ({ id, name, code, desc, approval: true, show: 'codename', status: 'Active', by: 'IT administrator', qa: 'Head of QA', eff: '10 Feb 2026', links, fields, hist: [H('08 Feb 2026', 'IT administrator', 'Type created with ' + fields.length + ' fields.'), H('10 Feb 2026', 'Head of QA', 'Approved. Active.')] });
const out = base.map((t) => (t.id !== 'MDT-002' ? t : Object.assign({}, t, { approval: true, status: 'Active', links: [], qa: 'Head of QA', eff: '25 Oct 2026', fields: t.fields.concat([F('f2', 'Room', 'text'), F('f3', 'Bench or position', 'text', { req: true })]), hist: t.hist.concat([H('22 Oct 2026', 'IT administrator', 'Fields Room and Bench or position added.'), H('25 Oct 2026', 'Head of QA', 'Approved. Active.')]) })));
return out.concat([
T('MDT-003', 'Product master', 'PRD', 'Products with dosage form, strength, market, shelf life and storage. Active products appear in the Products list of change control.', ['ms:products'],
[F('f1', 'Product code', 'text', { req: true }), F('f2', 'Dosage form', 'options', { opts: ['Liquid injectable, vial', 'Prefilled syringe', 'Lyophilised injectable, vial', 'Cartridge'], req: true }), F('f3', 'Strength', 'text', { req: true }), F('f4', 'Market', 'list', { list: 'invMarket', req: true }), F('f5', 'Shelf life (months)', 'number', { req: true }), F('f6', 'Storage condition', 'options', { opts: ['2 to 8 °C', 'Below 25 °C', '-20 °C', 'Below -60 °C'], req: true }), F('f7', 'Product owner', 'employee')]),
T('MDT-004', 'Instrument master', 'INS', 'Laboratory instruments with make, model, location and calibration due date.', [],
[F('f1', 'Instrument type', 'options', { opts: ['HPLC', 'GC', 'UV-visible spectrophotometer', 'Karl Fischer titrator', 'pH meter', 'Analytical balance', 'Dissolution tester', 'TOC analyser', 'Endotoxin reader', 'Particle counter'], req: true }), F('f2', 'Make', 'text', { req: true }), F('f3', 'Model', 'text'), F('f4', 'Location', 'text', { req: true }), F('f5', 'Calibration due', 'date', { req: true }), F('f6', 'Instrument owner', 'employee')]),
T('MDT-005', 'Test method master', 'TM', 'Analytical test methods with technique, reference and validation status. Active methods appear in the Tests list of OOS.', ['ms:ooTest'],
[F('f1', 'Method number', 'text', { req: true }), F('f2', 'Technique', 'options', { opts: ['HPLC', 'GC', 'Titration', 'Spectrophotometry', 'Bioassay', 'Microbiology', 'Physical'], req: true }), F('f3', 'Reference', 'options', { opts: ['Ph. Eur.', 'USP', 'IP', 'In-house'], req: true }), F('f4', 'Validated', 'options', { opts: ['Yes', 'Verification only', 'No'], req: true })]),
T('MDT-006', 'Stability storage condition', 'STC', 'ICH storage conditions used for stability studies, with limits.', [],
[F('f1', 'ICH zone or purpose', 'options', { opts: ['Long term', 'Intermediate', 'Accelerated', 'Refrigerated', 'Frozen', 'Photostability'], req: true }), F('f2', 'Temperature (°C)', 'text', { req: true }), F('f3', 'Relative humidity (%)', 'text'), F('f4', 'Chamber', 'text')]),
T('MDT-007', 'Customer and distributor master', 'CUS', 'Customers and distributors that receive released batches; used for complaints and recalls.', [],
[F('f1', 'Kind', 'options', { opts: ['Distributor', 'Hospital', 'Government tender', 'Export partner'], req: true }), F('f2', 'City', 'text', { req: true }), F('f3', 'Country', 'text', { req: true }), F('f4', 'Market', 'list', { list: 'invMarket', req: true }), F('f5', 'Licence number', 'text')])
]);
}
demoMdRecs(base) {
if (!this.demoOn()) return base;
const H = (when, who, text) => ({ when, who, text });
const R = (type, id, name, vals) => ({ id, type, name, vals, status: 'Active', by: 'S. Menon', ap: 'Head of QA', when: '12 Feb 2026', hist: [H('12 Feb 2026', 'S. Menon', 'Created.'), H('12 Feb 2026', 'Head of QA', 'Approved.')] });
return base.concat([
R('MDT-002', 'LOC-0001', 'QC chemistry, HPLC bench 1', { f1: 'QC chemistry', f2: 'QL-204', f3: 'Bench 1' }),
R('MDT-002', 'LOC-0002', 'QC chemistry, HPLC bench 2', { f1: 'QC chemistry', f2: 'QL-204', f3: 'Bench 2' }),
R('MDT-002', 'LOC-0003', 'QC chemistry, wet bench', { f1: 'QC chemistry', f2: 'QL-205', f3: 'Wet bench 3' }),
R('MDT-002', 'LOC-0004', 'QC microbiology, endotoxin bench', { f1: 'QC microbiology', f2: 'QM-110', f3: 'Bench 2' }),
R('MDT-002', 'LOC-0005', 'QC microbiology, laminar air flow 1', { f1: 'QC microbiology', f2: 'QM-112', f3: 'LAF 1' }),
R('MDT-002', 'LOC-0006', 'Stability, chamber room', { f1: 'Stability', f2: 'ST-020', f3: 'Chamber row A' }),
R('MDT-003', 'PRD-0001', 'Insulin glargine injection 100 IU/mL', { f1: 'FP-1101', f2: 'Cartridge', f3: '100 IU/mL', f4: 'Domestic', f5: '24', f6: '2 to 8 °C', f7: 'EMP-00006' }),
R('MDT-003', 'PRD-0002', 'Pegfilgrastim injection 6 mg/0.6 mL', { f1: 'FP-1205', f2: 'Prefilled syringe', f3: '6 mg/0.6 mL', f4: 'Export', f5: '36', f6: '2 to 8 °C', f7: 'EMP-00006' }),
R('MDT-003', 'PRD-0003', 'Trastuzumab for injection 150 mg', { f1: 'FP-2101', f2: 'Lyophilised injectable, vial', f3: '150 mg/vial', f4: 'Global', f5: '36', f6: '2 to 8 °C', f7: 'EMP-00006' }),
R('MDT-003', 'PRD-0004', 'Enoxaparin sodium injection 40 mg/0.4 mL', { f1: 'FP-1108', f2: 'Prefilled syringe', f3: '40 mg/0.4 mL', f4: 'Domestic', f5: '24', f6: 'Below 25 °C', f7: 'EMP-00006' }),
R('MDT-003', 'PRD-0005', 'Rabies vaccine (Vero cell), freeze-dried', { f1: 'FP-2106', f2: 'Lyophilised injectable, vial', f3: '2.5 IU/dose', f4: 'Export', f5: '36', f6: '2 to 8 °C', f7: 'EMP-00006' }),
R('MDT-003', 'PRD-0006', 'Erythropoietin injection 4000 IU/mL', { f1: 'FP-1112', f2: 'Liquid injectable, vial', f3: '4000 IU/mL', f4: 'Domestic', f5: '24', f6: '2 to 8 °C', f7: 'EMP-00006' }),
R('MDT-004', 'INS-0001', 'HPLC QC/HPLC/01', { f1: 'HPLC', f2: 'Waters', f3: 'Alliance e2695', f4: 'LOC-0001', f5: '15 Mar 2027', f6: 'EMP-00002' }),
R('MDT-004', 'INS-0002', 'HPLC QC/HPLC/02', { f1: 'HPLC', f2: 'Agilent', f3: '1260 Infinity II', f4: 'LOC-0002', f5: '02 Feb 2027', f6: 'EMP-00002' }),
R('MDT-004', 'INS-0003', 'GC QC/GC/01', { f1: 'GC', f2: 'Agilent', f3: '8890', f4: 'LOC-0003', f5: '20 Jan 2027', f6: 'EMP-00002' }),
R('MDT-004', 'INS-0004', 'UV-visible spectrophotometer QC/UV/01', { f1: 'UV-visible spectrophotometer', f2: 'Shimadzu', f3: 'UV-1900i', f4: 'LOC-0003', f5: '10 Apr 2027', f6: 'EMP-00004' }),
R('MDT-004', 'INS-0005', 'Karl Fischer titrator QC/KF/01', { f1: 'Karl Fischer titrator', f2: 'Metrohm', f3: '917 Coulometer', f4: 'LOC-0003', f5: '05 Jan 2027', f6: 'EMP-00004' }),
R('MDT-004', 'INS-0006', 'Analytical balance QC/BAL/03', { f1: 'Analytical balance', f2: 'Mettler Toledo', f3: 'XPR205', f4: 'LOC-0003', f5: '31 Jan 2027', f6: 'EMP-00004' }),
R('MDT-004', 'INS-0007', 'Endotoxin reader QM/LAL/01', { f1: 'Endotoxin reader', f2: 'Charles River', f3: 'Endosafe nexgen-PTS', f4: 'LOC-0004', f5: '28 Feb 2027', f6: 'EMP-00004' }),
R('MDT-004', 'INS-0008', 'Particle counter QC/PC/01', { f1: 'Particle counter', f2: 'Beckman Coulter', f3: 'HIAC 9703+', f4: 'LOC-0002', f5: '12 Mar 2027', f6: 'EMP-00002' }),
R('MDT-005', 'TM-0001', 'Assay by HPLC', { f1: 'STP-QC-FP-001', f2: 'HPLC', f3: 'In-house', f4: 'Yes' }),
R('MDT-005', 'TM-0002', 'Related substances by HPLC', { f1: 'STP-QC-FP-002', f2: 'HPLC', f3: 'In-house', f4: 'Yes' }),
R('MDT-005', 'TM-0003', 'Size exclusion purity (SEC-HPLC)', { f1: 'STP-QC-FP-003', f2: 'HPLC', f3: 'In-house', f4: 'Yes' }),
R('MDT-005', 'TM-0004', 'Bacterial endotoxin (kinetic chromogenic)', { f1: 'STP-QC-MB-004', f2: 'Microbiology', f3: 'Ph. Eur.', f4: 'Verification only' }),
R('MDT-005', 'TM-0005', 'Sterility test', { f1: 'STP-QC-MB-005', f2: 'Microbiology', f3: 'USP', f4: 'Verification only' }),
R('MDT-005', 'TM-0006', 'Potency by cell-based bioassay', { f1: 'STP-QC-BA-006', f2: 'Bioassay', f3: 'In-house', f4: 'Yes' }),
R('MDT-005', 'TM-0007', 'Residual solvents by GC', { f1: 'STP-QC-RM-007', f2: 'GC', f3: 'USP', f4: 'Verification only' }),
R('MDT-005', 'TM-0008', 'Sub-visible particles (light obscuration)', { f1: 'STP-QC-FP-008', f2: 'Physical', f3: 'USP', f4: 'Verification only' }),
R('MDT-006', 'STC-0001', 'Long term 25 °C / 60% RH', { f1: 'Long term', f2: '25 ± 2', f3: '60 ± 5', f4: 'SC-01' }),
R('MDT-006', 'STC-0002', 'Intermediate 30 °C / 65% RH', { f1: 'Intermediate', f2: '30 ± 2', f3: '65 ± 5', f4: 'SC-02' }),
R('MDT-006', 'STC-0003', 'Accelerated 40 °C / 75% RH', { f1: 'Accelerated', f2: '40 ± 2', f3: '75 ± 5', f4: 'SC-03' }),
R('MDT-006', 'STC-0004', 'Refrigerated 5 °C', { f1: 'Refrigerated', f2: '5 ± 3', f3: '', f4: 'SC-04' }),
R('MDT-006', 'STC-0005', 'Frozen -20 °C', { f1: 'Frozen', f2: '-20 ± 5', f3: '', f4: 'SC-05' }),
R('MDT-007', 'CUS-0001', 'MedLine Distributors, Hyderabad', { f1: 'Distributor', f2: 'Hyderabad', f3: 'India', f4: 'Domestic', f5: 'TS/HYD/20B/2021/114' }),
R('MDT-007', 'CUS-0002', 'Apollo Hospitals pharmacy, Chennai', { f1: 'Hospital', f2: 'Chennai', f3: 'India', f4: 'Domestic', f5: 'TN/CHN/21B/2019/552' }),
R('MDT-007', 'CUS-0003', 'State medical services corporation, Telangana', { f1: 'Government tender', f2: 'Hyderabad', f3: 'India', f4: 'Domestic', f5: '' }),
R('MDT-007', 'CUS-0004', 'BioPharm Partners, Nairobi', { f1: 'Export partner', f2: 'Nairobi', f3: 'Kenya', f4: 'Export', f5: 'PPB/IMP/2024/0381' }),
R('MDT-007', 'CUS-0005', 'Andean Health Supplies, Lima', { f1: 'Export partner', f2: 'Lima', f3: 'Peru', f4: 'Export', f5: 'DIGEMID-2025-117' })
]);
}
