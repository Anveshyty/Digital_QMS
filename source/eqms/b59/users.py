# New example users: 5 to 6 per department, every role covered. (login, name, dept, role, desig, doj, qual, exp, head)
# head=True marks the department head (manager of the others in the department; reports to the site head)
NEW = [
# Quality Assurance (with S. Menon, Head of QA, M. Das, N. Kapoor)
('lgorantla', 'Lakshmi Prasanna Gorantla', 'Quality Assurance', 'reviewer', 'Deputy manager', '04 Jul 2016', 'M.Pharm', 11, False),
('vpinnamaneni', 'Venkata Ramana Pinnamaneni', 'Quality Assurance', 'qa', 'Manager', '21 Feb 2013', 'M.Pharm', 15, False),
# Quality Control (with P. Nair, K. Reddy)
('hchintalapudi', 'Hemalatha Chintalapudi', 'Quality Control', 'approver', 'General manager', '09 Jun 2008', 'Ph.D', 21, True),
('mqureshi', 'Mohammed Faisal Qureshi', 'Quality Control', 'reviewer', 'Senior executive', '17 Sep 2018', 'M.Sc', 9, False),
('sbandi', 'Sravani Bandi', 'Quality Control', 'initiator', 'Executive', '02 Aug 2022', 'M.Sc', 4, False),
('kyadav', 'Kiran Kumar Yadav', 'Quality Control', 'doccontrol', 'Officer', '15 Mar 2021', 'B.Sc', 5, False),
# Production (with A. Rao, R. Iyer, Head of Production, Site head)
('nbollineni', 'Naveen Chowdary Bollineni', 'Production', 'initiator', 'Executive', '11 Jan 2021', 'B.Pharm', 6, False),
('skasireddy', 'Swathi Reddy Kasireddy', 'Production', 'trcoord', 'Officer', '06 Oct 2020', 'M.Pharm', 6, False),
# Engineering
('sgaddam', 'Srinivas Rao Gaddam', 'Engineering', 'approver', 'General manager', '12 Apr 2009', 'B.Tech', 20, True),
('pthota', 'Praveen Kumar Thota', 'Engineering', 'reviewer', 'Assistant manager', '03 Jan 2015', 'B.Tech', 12, False),
('rvemula', 'Ramesh Babu Vemula', 'Engineering', 'reviewer', 'Deputy manager', '19 Aug 2012', 'M.Tech', 15, False),
('ajakkula', 'Anil Kumar Jakkula', 'Engineering', 'initiator', 'Executive', '25 May 2019', 'Diploma in Engineering', 8, False),
('snalla', 'Sai Krishna Nalla', 'Engineering', 'initiator', 'Officer', '14 Nov 2022', 'B.Tech', 4, False),
('dmekala', 'Divya Teja Mekala', 'Engineering', 'viewer', 'Trainee', '01 Jul 2026', 'B.Tech', 0, False),
# Warehouse
('rbathini', 'Rajesh Goud Bathini', 'Warehouse', 'approver', 'Manager', '08 Feb 2011', 'MBA', 17, True),
('mpothula', 'Manjula Devi Pothula', 'Warehouse', 'reviewer', 'Assistant manager', '27 Jun 2016', 'B.Sc', 11, False),
('sbanavath', 'Suresh Naik Banavath', 'Warehouse', 'initiator', 'Executive', '13 Mar 2019', 'B.Pharm', 7, False),
('kpeddinti', 'Kalyani Peddinti', 'Warehouse', 'initiator', 'Officer', '30 Sep 2021', 'B.Sc', 5, False),
('ykurva', 'Yadagiri Kurva', 'Warehouse', 'viewer', 'Operator', '05 Dec 2017', 'ITI', 9, False),
# Regulatory Affairs
('praghavan', 'Padmaja Raghavan', 'Regulatory Affairs', 'approver', 'Senior manager', '18 Oct 2010', 'M.Pharm', 18, True),
('asiripurapu', 'Arun Kumar Siripurapu', 'Regulatory Affairs', 'reviewer', 'Deputy manager', '22 Jul 2014', 'M.Pharm', 13, False),
('tvadlamudi', 'Tejaswini Vadlamudi', 'Regulatory Affairs', 'reviewer', 'Assistant manager', '10 Jan 2017', 'Pharm.D', 10, False),
('hkotha', 'Harsha Vardhan Kotha', 'Regulatory Affairs', 'initiator', 'Executive', '04 Apr 2022', 'M.Pharm', 4, False),
('nsunkara', 'Nikhila Sunkara', 'Regulatory Affairs', 'doccontrol', 'Officer', '19 Feb 2023', 'B.Pharm', 3, False),
# Product Development
('cvelpula', 'Chandrasekhar Velpula', 'Product Development', 'approver', 'General manager', '02 May 2007', 'Ph.D', 23, True),
('bmallu', 'Bhavana Reddy Mallu', 'Product Development', 'reviewer', 'Manager', '15 Sep 2013', 'Ph.D', 14, False),
('apenmetsa', 'Akhil Varma Penmetsa', 'Product Development', 'initiator', 'Senior executive', '07 Jun 2019', 'M.Pharm', 7, False),
('sganta', 'Sowmya Ganta', 'Product Development', 'initiator', 'Executive', '23 Aug 2021', 'M.Sc', 5, False),
('pduggirala', 'Pavan Kalyan Duggirala', 'Product Development', 'viewer', 'Trainee', '15 Jul 2026', 'M.Pharm', 0, False),
# Clinical Operations
('akamineni', 'Anitha Rao Kamineni', 'Clinical Operations', 'approver', 'Senior manager', '11 Nov 2011', 'MBBS', 17, True),
('vatluri', 'Vamsi Krishna Atluri', 'Clinical Operations', 'reviewer', 'Manager', '28 Feb 2015', 'Pharm.D', 12, False),
('dkosaraju', 'Deepthi Kosaraju', 'Clinical Operations', 'initiator', 'Executive', '16 Jan 2020', 'Pharm.D', 6, False),
('rinturi', 'Rahul Chandra Inturi', 'Clinical Operations', 'initiator', 'Executive', '09 Sep 2021', 'M.Sc', 5, False),
('syerramsetti', 'Spandana Yerramsetti', 'Clinical Operations', 'viewer', 'Trainee', '03 Aug 2026', 'Pharm.D', 0, False),
# IT (with IT administrator, V. Kumar, Super administrator)
('rjonnalagadda', 'Raghavendra Rao Jonnalagadda', 'IT', 'approver', 'Senior manager', '14 Jan 2012', 'MCA', 16, True),
('ballam', 'Bhargavi Allam', 'IT', 'admin', 'Officer', '21 Jun 2021', 'B.Tech', 5, False),
('sgattu', 'Sandeep Gattu', 'IT', 'initiator', 'Executive', '12 Dec 2019', 'B.Tech', 7, False),
# External (with External auditor): no employee record
('msundaram', 'Meenakshi Sundaram', 'External', 'viewer', '', '', '', 0, False),
('avaradarajan', 'Ashok Varadarajan', 'External', 'viewer', '', '', '', 0, False),
('pramachandran', 'Priya Ramachandran', 'External', 'viewer', '', '', '', 0, False),
('ksubramanian', 'Karthik Subramanian', 'External', 'viewer', '', '', '', 0, False),
]
# heads already in the example data
HEAD = {'Quality Assurance': 'EMP-00007', 'Production': 'EMP-00006', 'IT': 'EMP-00008', 'Quality Control': None, 'Engineering': None, 'Warehouse': None, 'Regulatory Affairs': None, 'Product Development': None, 'Clinical Operations': None}
EXT_NOTE = {'msundaram': 'GMP consultant, gap assessment', 'avaradarajan': 'Customer auditor', 'pramachandran': 'Clinical research organisation monitor', 'ksubramanian': 'Contract laboratory QA'}
