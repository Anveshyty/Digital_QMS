#!/usr/bin/env python3
"""Checks that the record store accepts the b75 records of the app (audit trail review, unusual entry dispositions,
detection rules, document templates) and still refuses names nobody signed for. Run on a TEST copy with an empty database:

    python3 server/test/b75_test.py http://localhost:8099 path/to/eqms-first-password.txt
"""
import hashlib
import json
import re
import sys
import urllib.error
import urllib.request

import re
BASE, FIRST = sys.argv[1], sys.argv[2]
failed = 0


def ok(condition, label):
    global failed
    failed += not condition
    print(('PASS ' if condition else 'FAIL ') + label)


def call(method, path, body=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    request = urllib.request.Request(BASE + '/api' + path, None if body is None else json.dumps(body).encode(), headers, method=method)
    try:
        with urllib.request.urlopen(request) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, json.load(e)


def pw_hash(login, password):
    return hashlib.sha256(f'eqms|{login}|{password}'.encode()).hexdigest()


def enc(key):
    """As the app's rsEnc: a record key with more than one part (id|ver) is encoded in the document id, and kept as it is in r."""
    return re.sub(r'[^A-Za-z0-9._-]', lambda m: '_%x_' % ord(m.group(0)), key)


def doc(kind, coll, record, value, base=0, **more):
    return {'id': f'{kind}~{coll}' + (f'~{enc(record)}' if record else ''), 'k': coll, 't': kind, 'r': record if kind == 'R' else None,
            'j': value if isinstance(value, str) else json.dumps(value), 'n': 0, 'del': False, 'base': base, **more}


def put(token, *docs):
    return call('PUT', '/docs', {'docs': list(docs)}, token)


def saved(answer):
    return answer[0] == 200 and answer[1]['docs'] and not answer[1]['conflicts']


def why(answer):
    return answer[1]['refused'][0]['reason'] if answer[0] == 200 and not answer[1]['docs'] and answer[1].get('refused') else ''


def session(login, password='Pass#Word1'):
    return call('POST', '/session', {'login': login, 'password': password})[1]['token']


def sign(token, name):
    return call('POST', '/sign', {'name': name, 'password': 'Pass#Word1'}, token)[0] == 200


def user(login, name, role):
    return {'name': name, 'login': login, 'dept': 'Quality Assurance', 'roles': [role], 'active': True, 'pwH': pw_hash(login, 'Pass#Word1'), 'pwHist': []}


sa = session('superadmin', re.search(r'Temporary password: (\S+)', open(FIRST).read())[1])
rows = call('GET', '/docs?since=0', token=sa)[1]
account = json.loads(next(d for d in rows['docs'] if d['id'] == 'R~rmUsers~superadmin')['j'])
account.update(pwH=pw_hash('superadmin', 'Admin#B75test'), pwHist=[account['pwH']], mustChange=False)
ok(saved(put(sa, doc('R', 'rmUsers', 'superadmin', account, 1))), 'first password of the super administrator changed')
ok(saved(put(sa, doc('R', 'rmRoles', 'b75author', {'id': 'b75author', 'perms': {'view': True, 'raise': True, 'edit': True}}),
             doc('R', 'rmRoles', 'b75rev', {'id': 'b75rev', 'perms': {'view': True, 'review': True}}),
             doc('R', 'rmRoles', 'b75qa', {'id': 'b75qa', 'perms': {'view': True, 'review': True, 'approveQa': True, 'export': True}}),
             doc('R', 'rmRoles', 'b75dc', {'id': 'b75dc', 'perms': {'view': True, 'docControl': True}}),
             doc('R', 'rmUsers', 'b75ann', user('b75ann', 'Ann Author', 'b75author')),
             doc('R', 'rmUsers', 'b75rita', user('b75rita', 'Rita Reviewer', 'b75rev')),
             doc('R', 'rmUsers', 'b75quinn', user('b75quinn', 'Quinn QA', 'b75qa')),
             doc('R', 'rmUsers', 'b75dora', user('b75dora', 'Dora Controller', 'b75dc')))), 'b75 roles and accounts created')
ann, rita, quinn, dora = (session(n) for n in ('b75ann', 'b75rita', 'b75quinn', 'b75dora'))

# ---- unusual audit trail entries: the disposition names the person who acted as actor, and the signer as by
flag = {'id': 'ATF-2026-001', 'key': 'AT-R03|17 Oct 2026 23:52:40|Ann Author|SPC-1|Edited', 'rule': 'AT-R03', 'sev': 'Medium', 'when': '17 Oct 2026 23:52:40',
        'actor': 'Ann Author', 'record': 'SPC-1', 'mod': 'DMS', 'action': 'Edited', 'why': 'Edited at 23:52, outside working hours.', 'disp': 'Justified', 'dev': '',
        'note': 'Correction confirmed in the shift log', 'by': 'Rita Reviewer', 'at': '29 Dec 2026 14:00:00', 'meaning': 'Reviewed and found suitable', 'comment': 'ok'}
old_shape = {**flag, 'who': flag.pop('actor')}
flag['actor'] = 'Ann Author'
ok(sign(rita, 'Rita Reviewer') and 'Ann Author' in why(put(rita, doc('R', 'awFlg', 'ATF-2026-000', {**old_shape, 'id': 'ATF-2026-000'}))),
   'a field called who naming the person who acted would be read as an action by that person and refused')
ok(saved(put(rita, doc('R', 'awFlg', 'ATF-2026-001', flag))), 'the disposition of an unusual entry is saved by the reviewer')
ok('Rita Reviewer' in why(put(ann, doc('R', 'awFlg', 'ATF-2026-002', {**flag, 'id': 'ATF-2026-002'}))), "a disposition cannot be saved in the reviewer's name by someone else")

# ---- detection rules: the delivered set names no person; a change names the QA approver who signed it
rules = [{'id': 'AT-R0%d' % i, 'name': 'Rule %d' % i, 'sev': 'High', 'live': True, 'ver': 1, 'by': 'eQMS (delivered rule set)', 'when': '29 Dec 2026',
          'hist': [{'when': '29 Dec 2026 10:00', 'who': 'eQMS', 'text': 'Version 1 delivered with build b75.'}]} for i in range(1, 4)]
changed = {**rules[2], 'ver': 2, 'from': '06:00', 'to': '22:00', 'by': 'Quinn QA', 'hist': rules[2]['hist'] + [{'when': '29 Dec 2026 14:10', 'who': 'Quinn QA', 'text': 'Version 2'}]}
ok('Quinn QA' in why(put(rita, doc('V', 'awRules', None, rules[:2] + [changed]))), "a rule change cannot be saved in the QA approver's name by someone else")
ok(sign(quinn, 'Quinn QA') and saved(put(quinn, doc('V', 'awRules', None, rules[:2] + [changed]))), 'the rule change is saved after the QA approver signs')

# ---- periodic audit trail review
review = {'id': 'ATR-2026-901', 'mod': 'All modules', 'from': '01 Oct 2026', 'to': '31 Oct 2026', 'entries': 16, 'out': 'No unexplained entries', 'dev': '',
          'note': 'All October entries read and explained', 'by': 'Quinn QA', 'when': '29 Dec 2026', 'src': 'Audit trail', 'flags': 9, 'just': 9, 'devFlags': 0,
          'refused': 3, 'meaning': 'Reviewed and found suitable', 'comment': 'ok', 'at': '29 Dec 2026 14:20:00'}
ok('Quinn QA' in why(put(rita, doc('R', 'alRev', 'ATR-2026-901', review))), "a review cannot be saved in the QA approver's name by someone else")
ok(sign(quinn, 'Quinn QA') and saved(put(quinn, doc('R', 'alRev', 'ATR-2026-901', review))), 'the periodic review is saved by the QA approver')

# ---- document templates: draft, submit, review, QA approval, make effective
t = {'id': 'TPL-SOP-901', 'ver': '1.0', 'type': 'sop', 'title': 'Cleaning procedure template', 'dept': 'Quality Assurance', 'purpose': 'Common layout for cleaning SOPs',
     'status': 'Draft', 'author': 'Ann Author', 'reviewer': '', 'approver': '', 'on': '29 Dec 2026', 'eff': '', 'next': '', 'cc': '', 'reason': 'New template.', 'prev': '',
     'sections': [{'no': '1', 'head': 'Purpose', 'guide': 'Why the procedure exists.', 'req': True}],
     'layout': {'hdr': ['Document number', 'Version', 'Effective date'], 'ftr': ['Page x of y', 'Format number of this template'], 'sig': ['Prepared by', 'Reviewed by', 'Approved by (QA)']},
     'sigs': [], 'hist': [{'when': '29 Dec 2026 14:30', 'who': 'Ann Author', 'text': 'Draft created.'}]}
rid = 'TPL-SOP-901|1.0'
ok(saved(put(ann, doc('R', 'tpRecs', rid, t))), 'the author saves a new template draft')
t1 = {**t, 'status': 'In review', 'reviewer': 'Rita Reviewer', 'sigs': [{'step': 'Submitted', 'who': 'Ann Author', 'meaning': 'Authored and submitted', 'comment': 'ok', 'stamp': 's1'}],
      'hist': t['hist'] + [{'when': '29 Dec 2026 14:31', 'who': 'Ann Author', 'text': 'Submitted for review to Rita Reviewer.'}]}
ok(saved(put(ann, doc('R', 'tpRecs', rid, t1, 1))), 'the author submits it for review')
t2 = {**t1, 'status': 'In QA approval', 'sigs': t1['sigs'] + [{'step': 'Reviewed', 'who': 'Rita Reviewer', 'meaning': 'Reviewed and found suitable', 'comment': 'ok', 'stamp': 's2'}],
      'hist': t1['hist'] + [{'when': '29 Dec 2026 14:32', 'who': 'Rita Reviewer', 'text': 'Review approved.'}]}
ok('Rita Reviewer' in why(put(ann, doc('R', 'tpRecs', rid, t2, 2))), "the author cannot record the reviewer's review")
ok(saved(put(rita, doc('R', 'tpRecs', rid, t2, 2))), 'the reviewer approves the review')
t3 = {**t2, 'status': 'Approved', 'approver': 'Quinn QA', 'sigs': t2['sigs'] + [{'step': 'QA approved', 'who': 'Quinn QA', 'meaning': 'Approved for use', 'comment': 'ok', 'stamp': 's3'}],
      'hist': t2['hist'] + [{'when': '29 Dec 2026 14:33', 'who': 'Quinn QA', 'text': 'Approved by QA.'}]}
ok(sign(quinn, 'Quinn QA') and saved(put(quinn, doc('R', 'tpRecs', rid, t3, 3))), 'the QA approver approves after signing')
t4 = {**t3, 'status': 'Effective', 'eff': '29 Dec 2026', 'effBy': 'Dora Controller', 'next': '29 Dec 2028',
      'sigs': t3['sigs'] + [{'step': 'Made effective', 'who': 'Dora Controller', 'meaning': 'Performed and recorded', 'comment': 'ok', 'stamp': 's4'}],
      'hist': t3['hist'] + [{'when': '29 Dec 2026 14:34', 'who': 'Dora Controller', 'text': 'Made effective.'}]}
ok('signature' in why(put(dora, doc('R', 'tpRecs', rid, t4, 4))), 'making a template effective needs a signature')
ok(sign(dora, 'Dora Controller') and saved(put(dora, doc('R', 'tpRecs', rid, t4, 4))), 'the document controller makes it effective after signing')
rows = call('GET', '/docs?since=0', token=quinn)[1]['docs']
back = json.loads(next(d for d in rows if d['id'] == 'R~tpRecs~' + enc(rid))['j'])
ok(back['status'] == 'Effective' and len(back['sigs']) == 4, 'the effective template is read back with its four signatures')
print('FAILED:', failed)
sys.exit(1 if failed else 0)
