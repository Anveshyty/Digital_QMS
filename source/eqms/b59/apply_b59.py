# b59: example data. 5 to 6 users per department covering every role, employee master records, and the master lists that name people
import sys
sys.path.insert(0, '/home/claude/eqms/b59')
from users import NEW, HEAD
P = '/home/claude/eqms/'
q = lambda s: "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"

def emp_ids():
    n = 23; ids = {}
    for x in NEW:
        if x[2] != 'External': ids[x[0]] = 'EMP-%05d' % n; n += 1
    return ids
EI = emp_ids()
ROOMS = ''.join(", R(%s, %s, { f1: %s, f2: %s, f3: '25', f4: '60', f5: %s }, 'Active', 'S. Menon', 'Head of QA', '01 Dec 2026')" % (q(i), q(nm), q(bk), q(gr), q(EI[o])) for i, nm, bk, gr, o in [
    ('ROOM-0005', 'QC instrumental laboratory QL-204', 'Block-III', 'Unclassified', 'hchintalapudi'),
    ('ROOM-0006', 'Cold room 1, warehouse WH-011', 'Block-I', 'Unclassified', 'rbathini'),
    ('ROOM-0007', 'Engineering workshop EN-002', 'Block-I', 'Unclassified', 'sgaddam'),
    ('ROOM-0008', 'Formulation development laboratory PD-101', 'New block extension', 'Grade D', 'cvelpula'),
    ('ROOM-0009', 'Clinical supplies store CS-003', 'New block extension', 'Unclassified', 'akamineni'),
    ('ROOM-0010', 'Server room IT-001', 'Block-III', 'Unclassified', 'rjonnalagadda'),
    ('ROOM-0011', 'Regulatory archive room RA-005', 'Block-III', 'Unclassified', 'praghavan')])
N = {x[0]: x[1] for x in NEW}
def jd(i, title, dept, qual, exp, resp, mods, prep, rev, dh):
    H = lambda w, who, tx: "H(%s, %s, %s)" % (q(w), q(who), q(tx))
    hist = '[' + ', '.join([H('10 Nov 2026', N[prep], 'Prepared.'), H('14 Nov 2026', N[rev], 'Reviewed.'), H('20 Nov 2026', N[dh], 'Approved as department head.'), H('01 Dec 2026', 'Head of QA', 'QA approval. Made effective.')]) + ']'
    return ",\nJ(%s, %s, %s, %s, %s, %s, [%s], [%s], 'Effective', %s, %s, %s, 'Head of QA', '01 Dec 2026', %s)" % (q(i), q(title), q(dept), q(N[dh]), q(qual), q(exp), ', '.join(q(r) for r in resp), ', '.join(q(x) for x in mods), q(N[prep]), q(N[rev]), q(N[dh]), hist)
JDS = ''.join([
    jd('JD-ENG-001', 'Engineer, maintenance and utilities', 'Engineering', 'B.Tech or Diploma in Engineering', '2 years in pharmaceutical engineering', ['Carry out preventive maintenance as scheduled', 'Record breakdowns and work orders at the time of work', 'Support qualification of equipment and utilities'], ['M-IND-01', 'M-IND-02', 'M-OJT-04', 'M-PER-02'], 'ajakkula', 'pthota', 'sgaddam'),
    jd('JD-WH-001', 'Warehouse executive, receipt and dispensing', 'Warehouse', 'B.Sc or B.Pharm', '2 years in a GMP warehouse', ['Receive materials into quarantine', 'Dispense against the batch record, first expiry first out', 'Monitor storage conditions'], ['M-IND-01', 'M-IND-02', 'M-OJT-01', 'M-PER-01'], 'sbanavath', 'mpothula', 'rbathini'),
    jd('JD-RA-001', 'Regulatory affairs executive', 'Regulatory Affairs', 'M.Pharm or Pharm.D', '2 years in regulatory submissions', ['Compile dossier sections in CTD format', 'Assess changes for regulatory impact', 'Track commitments and queries'], ['M-IND-01', 'M-IND-04', 'M-PER-04'], 'hkotha', 'asiripurapu', 'praghavan'),
    jd('JD-PD-001', 'Formulation scientist', 'Product Development', 'M.Pharm or M.Sc', '2 years in formulation development', ['Design and run development batches', 'Record experiments in the laboratory notebook', 'Write development reports'], ['M-IND-01', 'M-IND-03', 'M-PER-03'], 'apenmetsa', 'bmallu', 'cvelpula'),
    jd('JD-CO-001', 'Clinical research associate', 'Clinical Operations', 'Pharm.D or M.Sc life sciences', '1 year in clinical monitoring (ICH E6)', ['Monitor sites against the protocol', 'Verify source data', 'Report serious adverse events within the timelines'], ['M-IND-01', 'M-IND-04', 'M-PER-04'], 'dkosaraju', 'vatluri', 'akamineni'),
    jd('JD-IT-001', 'IT executive, computerised systems', 'IT', 'B.Tech or MCA', '2 years supporting GxP computerised systems', ['Manage user access by approved request', 'Run and verify backups', 'Support computerised system validation'], ['M-IND-01', 'M-IND-02', 'M-PER-02'], 'sgattu', 'ballam', 'rjonnalagadda')])

def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        n = m.count(a)
        if n != cnt: print('COUNT', n, 'for', a[:150]); sys.exit(1)
        m = m.replace(a, b)
    # users
    us = ', '.join("U(%s, %s, %s)" % (q(n), q(d), q(r)) for (l, n, d, r, *_x) in NEW)
    rep("U('Site head', 'Production', 'smgmt'), U('V. Kumar', 'IT', 'reviewer')];", "U('Site head', 'Production', 'smgmt'), U('V. Kumar', 'IT', 'reviewer'), " + us + "];")
    lg = ', '.join("%s: %s" % (q(n), q(l)) for (l, n, *_x) in NEW)
    rep("'V. Kumar': 'vkumar', 'Super administrator': 'superadmin' }; }", "'V. Kumar': 'vkumar', " + lg + ", 'Super administrator': 'superadmin' }; }")
    rep("kind: u.name === 'Super administrator' ? 'System account' : (u.name === 'External auditor' ? 'External account' : 'Employee account')",
        "kind: u.name === 'Super administrator' ? 'System account' : (u.name === 'External auditor' || u.dept === 'External' ? 'External account' : 'Employee account')")
    # employee master: department heads first, the others report to them
    emp = []; n = 23; head = dict(HEAD)
    rows = [x for x in NEW if x[2] != 'External']
    ids = {}
    for x in rows:
        ids[x[0]] = 'EMP-%05d' % n; n += 1
    for x in rows:
        if x[8]: head[x[2]] = ids[x[0]]
    for (l, nm, d, r, desig, doj, qual, ex, isHead) in rows:
        mgr = 'EMP-00011' if isHead else (head.get(d) or 'EMP-00011')
        emp.append("E(%s, %s, %s, %s, %s, %s, %d, %s, %s)" % (q(ids[l]), q(nm), q(d), q(desig), q(doj), q(qual), ex, q(mgr), q(nm)))
    rep("E('EMP-00022', 'T. Varma', 'Quality Assurance', 'Senior manager', '19 Oct 2026', 'M.Pharm', 15, 'EMP-00007', '')\n];",
        "E('EMP-00022', 'T. Varma', 'Quality Assurance', 'Senior manager', '19 Oct 2026', 'M.Pharm', 15, 'EMP-00007', ''),\n" + ',\n'.join(emp) + "\n];")
    # master lists that name people
    rep("vpOwner: M(['K. Reddy', 'R. Iyer', 'Head of Production', 'M. Das'])", "vpOwner: M(['K. Reddy', 'R. Iyer', 'Head of Production', 'M. Das', 'Lakshmi Prasanna Gorantla', 'Mohammed Faisal Qureshi', 'Praveen Kumar Thota', 'Raghavendra Rao Jonnalagadda', 'Bhavana Reddy Mallu'])")
    rep("otOwner: M(['K. Reddy', 'R. Iyer', 'M. Das', 'N. Kapoor'])", "otOwner: M(['K. Reddy', 'R. Iyer', 'M. Das', 'N. Kapoor', 'Mohammed Faisal Qureshi', 'Hemalatha Chintalapudi', 'Ramesh Babu Vemula', 'Lakshmi Prasanna Gorantla'])")
    rep("ooAnalyst: M(['P. Nair', 'A. Rao', 'S. Menon'])", "ooAnalyst: M(['P. Nair', 'A. Rao', 'S. Menon', 'Sravani Bandi', 'Mohammed Faisal Qureshi', 'V. Sharma'])")
    rep("mdDesig: M(['Operator', 'Operator, aseptic area', 'Operator, visual inspection', 'Officer', 'Executive', 'Senior executive', 'Assistant manager', 'Deputy manager', 'Manager', 'Senior manager', 'General manager', 'Site head'])",
        "mdDesig: M(['Trainee', 'Operator', 'Operator, aseptic area', 'Operator, visual inspection', 'Officer', 'Executive', 'Senior executive', 'Assistant manager', 'Deputy manager', 'Manager', 'Senior manager', 'General manager', 'Senior general manager', 'Site head'])")
    rep("mdQual: M(['ITI', 'Diploma in Pharmacy', 'B.Sc', 'M.Sc', 'B.Pharm', 'M.Pharm', 'B.Tech', 'Ph.D', 'MBA'])",
        "mdQual: M(['ITI', 'Diploma in Pharmacy', 'Diploma in Engineering', 'B.Sc', 'M.Sc', 'B.Pharm', 'M.Pharm', 'Pharm.D', 'B.Tech', 'M.Tech', 'MCA', 'MBBS', 'Ph.D', 'MBA'])")
    # department-related master lists: every department is covered
    rep("fgroup: M(['Production', 'Quality Control', 'Quality Assurance', 'Engineering', 'Warehouse', 'Regulatory Affairs'])", "fgroup: M(['Production', 'Quality Control', 'Quality Assurance', 'Engineering', 'Warehouse', 'Regulatory Affairs', 'Product Development', 'Clinical Operations', 'IT'])")
    rep("'Utilities', 'Equipment and facility', 'Documentation', 'Computerised system'])", "'Utilities', 'Equipment and facility', 'Documentation', 'Computerised system', 'Regulatory submission', 'Product development', 'Clinical trial supplies'])")
    rep("'Packaging', 'QC laboratory', 'Warehouse', 'Utilities'])", "'Packaging', 'QC laboratory', 'Warehouse', 'Utilities', 'Engineering workshop', 'Product development laboratory', 'Clinical supplies store', 'Server room'])")
    rep("'Microbiology laboratory', 'Warehouse', 'Utilities', 'Quality Assurance'])", "'Microbiology laboratory', 'Warehouse', 'Utilities', 'Quality Assurance', 'Engineering', 'Regulatory Affairs', 'Product Development', 'Clinical Operations', 'IT'])")
    rep("'Cleaning and sanitization', 'Line clearance', 'Utilities', 'Laboratory'])", "'Cleaning and sanitization', 'Line clearance', 'Utilities', 'Laboratory', 'Engineering and maintenance', 'Warehouse and stores', 'Computerised systems'])")
    # equipment register: warehouse equipment owned by the warehouse
    rep("E('EQ-WH-003', 'Cold room 1', 'Storage', 'Direct impact', 'Warehouse', 'Warehouse', 'K. Reddy',", "E('EQ-WH-003', 'Cold room 1', 'Storage', 'Direct impact', 'Warehouse', 'Warehouse', 'Manjula Devi Pothula',")
    # room master: rooms of the other departments, owned by their heads
    E = {x[0]: None for x in NEW}
    rep("'S. Menon', '', '20 Oct 2026')];\n}\nmdtVals(c) {", "'S. Menon', '', '20 Oct 2026')" + ROOMS + "];\n}\nmdtVals(c) {")
    # job descriptions: one effective per department
    rep("[H('21 Oct 2026', 'P. Nair', 'Draft started.')])\n];\n}\ntrainVals(c) {", "[H('21 Oct 2026', 'P. Nair', 'Draft started.')])" + JDS + "\n];\n}\ntrainVals(c) {")
    return m

for src, dst in [(P + 'Main_b58.html', P + 'Main_b59.html'), (P + 'eQMS_full_b58.html', P + 'eQMS_full_b59.html')]:
    m = open(src).read(); m = patch(m); open(dst, 'w').write(m); print('patched', dst, len(m))
