#!/usr/bin/env python3
"""Checks the record store API on a TEST copy with an empty database. It creates accounts and records.

    python3 server/test/api_test.py http://localhost:8099 path/to/eqms-first-password.txt
"""
import concurrent.futures
import datetime
import hashlib
import json
import pathlib
import re
import os
import sys
import time
import urllib.error
import urllib.request

BASE = sys.argv[1]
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


def doc(kind, coll, record, value, base=0, **more):
    return {'id': f'{kind}~{coll}' + (f'~{record}' if record else ''), 'k': coll, 't': kind, 'r': record if kind == 'R' else None,
            'j': value if isinstance(value, str) else json.dumps(value), 'n': 0, 'del': False, 'base': base, **more}


def put(token, *docs):
    return call('PUT', '/docs', {'docs': list(docs)}, token)


def sign_in(login, password):
    return call('POST', '/session', {'login': login, 'password': password})


def saved(answer):
    return answer[0] == 200 and answer[1]['docs'] and not answer[1]['conflicts']


def refused(answer):
    return answer[0] == 200 and not answer[1]['docs'] and answer[1]['conflicts']


ok(call('GET', '/health')[1].get('ok') is True, 'database set up on the first request')
ok(call('GET', '/docs?since=0')[0] == 401, 'records need a session')
ok(put('0' * 64, doc('R', 'dvRecs', 'X', {}))[0] == 401, 'a made-up token is refused')
ok(sign_in('superadmin', 'Super@2026')[0] == 401, 'the published starting password is refused')
first = re.search(r'Temporary password: (\S+)', open(sys.argv[2]).read())[1]
status, session = sign_in('superadmin', first)
ok(status == 200, 'the generated first password works')
sa = session['token']
rows = call('GET', '/docs?since=0', token=sa)[1]
account = json.loads(next(d for d in rows['docs'] if d['id'] == 'R~rmUsers~superadmin')['j'])
ok(account['mustChange'] is True, 'the first password must be changed')
ok(refused(put(sa, doc('R', 'rmUsers', 'superadmin', {**account, 'pwH': pw_hash('superadmin', 'Super@2026')}, 1))), 'the published password cannot be set')
account.update(pwH=pw_hash('superadmin', 'Admin#Test2026'), pwHist=[account['pwH']], mustChange=False)
ok(saved(put(sa, doc('R', 'rmUsers', 'superadmin', account, 1))), 'own password changed')
ok(call('GET', '/docs?since=0', token=sa)[0] == 200, 'the session goes on after the change')


def user(login, role):
    return {'name': login.title(), 'login': login, 'dept': 'QA', 'roles': [role], 'active': True, 'pwH': pw_hash(login, 'Pass#Word1'), 'pwHist': []}


ok(saved(put(sa, doc('R', 'rmRoles', 'admin', {'id': 'admin', 'perms': {'admin': True}}), doc('R', 'rmRoles', 'initiator', {'id': 'initiator', 'perms': {'view': True, 'raise': True}}),
             *[doc('R', 'rmUsers', n, user(n, r)) for n, r in (('ann', 'initiator'), ('bob', 'initiator'), ('ida', 'admin'))])), 'roles and accounts created')
ann, ida = sign_in('ann', 'Pass#Word1')[1]['token'], sign_in('ida', 'Pass#Word1')[1]['token']

text = {'id': 'DEV-1', 'status': 'Draft', 'text': 'Temp 2–8 °C, "quoted" \\ / 🧪 हिन्दी', 'empty': {}, 'list': []}
body = json.dumps(text, ensure_ascii=False, separators=(',', ':'))
ok(saved(put(ann, doc('R', 'dvRecs', 'DEV-1', body))), 'a user saves a record')
back = next(d for d in call('GET', '/docs?since=0', token=sa)[1]['docs'] if d['id'] == 'R~dvRecs~DEV-1')
ok(back['j'] == body and back['by'] == 'Ann' and back['v'] == 1, 'another user reads it back unchanged, with the writer and version')
ok(saved(put(ann, doc('R', 'dvRecs', 'DEV-1', {**text, 'status': 'Initial approval'}, 1))), 'an update is saved')
stale = put(sa, doc('R', 'dvRecs', 'DEV-1', {**text, 'status': 'Closed'}, 1))
ok(refused(stale) and json.loads(stale[1]['conflicts'][0]['j'])['status'] == 'Initial approval', 'a change based on an old version is refused and the newer one returned')
put(ann, doc('L', '_audit', 'a1', {'action': 'Created'}))
ok(refused(put(sa, doc('L', '_audit', 'a1', {'action': 'Edited'}, 1))), 'an audit entry cannot be changed')
ok(refused(put(sa, doc('L', '_audit', 'a1', {'action': 'Created'}, 1, **{'del': True}))), 'an audit entry cannot be deleted')

ok(refused(put(ann, doc('R', 'rmUsers', 'ann', user('ann', 'superadmin'), 1))), 'a user cannot give themselves a role')
ok(refused(put(ann, doc('R', 'rmUsers', 'bob', {**user('bob', 'initiator'), 'pwH': pw_hash('bob', 'Stolen#99')}, 1))), "a user cannot change someone else's password")
ok(refused(put(ann, doc('R', 'rmUsers', 'eve', user('eve', 'superadmin')))), 'a user cannot create an account')
ok(refused(put(ann, doc('R', 'rmUsers', 'fake', user('superadmin', 'superadmin')))), 'an account cannot be saved under another ID')
ok(refused(put(ann, doc('R', 'rmRoles', 'initiator', {'id': 'initiator', 'perms': {'superadmin': True}}, 1))), 'a user cannot change a role')
ok(refused(put(ann, doc('V', 'rmUsers', None, '[]'))), 'the account list cannot be replaced')
ok(saved(put(ida, doc('R', 'rmUsers', 'bob', {**user('bob', 'initiator'), 'dept': 'QC'}, 1))), 'an administrator changes an account')
ok(refused(put(ida, doc('R', 'rmUsers', 'bob', user('bob', 'superadmin'), 2))), 'an administrator cannot make a super administrator')
ok(refused(put(ida, doc('R', 'rmUsers', 'superadmin', {**account, 'active': False}, 2))), 'an administrator cannot change the super administrator')
ok(refused(put(ida, doc('R', 'rmRoles', 'initiator', {'id': 'initiator', 'perms': {'superadmin': True}}, 1))), 'an administrator cannot hand out the super administrator permission')
ok(saved(put(ann, doc('V', 'uaLock', None, {'Bob': {'when': 'now'}}))) and sign_in('bob', 'Pass#Word1')[0] == 423, 'a locked account cannot sign in')
ok(refused(put(ann, doc('V', 'uaLock', None, {}, 1))), 'a user cannot unlock an account')
ok(saved(put(sa, doc('V', 'uaLock', None, {}, 1))), 'the super administrator unlocks it')

# ---- signatures and permissions
def sign(token, name, password):
    return call('POST', '/sign', {'name': name, 'password': password}, token)[0]


def log(who, n, kind='Signed'):
    return doc('L', 'alSigLog', f'{n}', {'when': 'now', 'who': who, 'mod': 'Test', 'kind': kind, 'text': str(n)})


def why(answer):
    return answer[1]['refused'][0]['reason'] if refused(answer) and answer[1].get('refused') else ''


def session(login, password='Pass#Word1'):
    return sign_in(login, password)[1]['token']


ok(saved(put(sa, doc('R', 'rmRoles', 'qa', {'id': 'qa', 'perms': {'view': True, 'raise': True, 'approveQa': True}}),
             doc('R', 'rmRoles', 'viewer', {'id': 'viewer', 'perms': {'view': True, 'export': True}}),
             doc('R', 'rmRoles', 'dept', {'id': 'dept', 'perms': {'view': True, 'review': True, 'approveDept': True}}),
             *[doc('R', 'rmUsers', n, user(n, r)) for n, r in (('quinn', 'qa'), ('val', 'viewer'), ('dee', 'dept'), ('ike', 'initiator'))],
             doc('R', 'rmUsers', 'tim', {**user('tim', 'qa'), 'mustChange': True}))), 'more roles and accounts created')
text_all = json.dumps(call('GET', '/docs?since=0', token=ann)[1])
ok(not re.search(r'[0-9a-f]{64}|\$2y\$', text_all), 'no password hash is sent to a signed-in user')
ok(put('', doc('R', 'dvRecs', 'Z', {}))[0] == 401 and call('POST', '/sign', {'name': 'Ann', 'password': 'Pass#Word1'})[0] == 401, 'saving and signing need a session')

val, quinn, dee, ike = session('val'), session('quinn'), session('dee'), session('ike')
ok('read records' in why(put(val, doc('R', 'dvRecs', 'V-1', {'id': 'V-1'}))), 'a viewer cannot save a record')
ok(refused(put(val, doc('R', 'dvRecs', 'DEV-1', text, 2, **{'del': True}))), 'a viewer cannot remove a record')
ok(saved(put(val, doc('V', 'uiPref', None, {'x': 1}))), 'a viewer keeps personal lists')
ok(refused(put(ann, doc('V', 'nmScheme', None, {'x': 1}))), 'a user without the permission cannot change the numbering')
ok('signature' in why(put(ike, doc('R', 'dvRecs', 'DEV-1', text, 2, **{'del': True}))), 'removing a record needs a signature')

lb = {'id': 'LB-1', 'ver': '1.0', 'status': 'Draft', 'by': 'Ann', 'qa': '', 'hist': [{'who': 'Ann', 'text': 'Drafted'}]}
ok(saved(put(ann, doc('R', 'cbProt', 'LB-1', lb))), 'an author saves a draft')


def walk(token, coll, record, *states, base=1):
    """Takes a record through its states, one save each."""
    for i, state in enumerate(states):
        answer = put(token, doc('R', coll, record['id'], {**record, 'status': state}, base + i))
        if not saved(answer):
            print('     walk:', record['id'], state, why(answer))
            return False
    return True


ok(walk(ann, 'cbProt', lb, 'Review', 'QA approval'), 'the record goes to review and to QA approval')
good = {**lb, 'status': 'Effective', 'qa': 'Quinn', 'hist': lb['hist'] + [{'who': 'Quinn', 'text': 'Approved'}]}
ok('Quinn' in why(put(ann, doc('R', 'cbProt', 'LB-1', good, 3))), "a user cannot approve in someone else's name")
ok('permission' in why(put(ann, doc('R', 'cbProt', 'LB-1', {**good, 'qa': 'Ann', 'hist': lb['hist']}, 3))), 'a user without the QA permission cannot give the QA approval')
ok('signature' in why(put(ike, doc('R', 'cbProt', 'LB-1', {**lb, 'status': 'Effective'}, 3))), 'a record cannot be made effective without a signature')
ok('signature' in why(put(quinn, doc('R', 'cbProt', 'LB-1', good, 3))), 'a QA approver must sign, too')
ok(sign(quinn, 'Quinn', 'wrong') == 401 and refused(put(quinn, doc('R', 'cbProt', 'LB-1', good, 3))), 'a wrong password does not sign')
ok(refused(put(quinn, log('Quinn', 1))), 'a signature cannot be written to the log without a password check')
ok(sign(quinn, 'Quinn', 'Pass#Word1') == 200 and refused(put(ike, doc('R', 'cbProt', 'LB-1', good, 3))), "a signature does not work in someone else's session")
ok(saved(put(quinn, doc('R', 'cbProt', 'LB-1', good, 3), log('Quinn', 2))), 'after signing, the approval and its log entry are saved')
ok(refused(put(quinn, log('Quinn', 3))), 'one password check gives one signature')
ok(refused(put(quinn, doc('L', 'alSigLog', '2', {'kind': 'Signed', 'who': 'Quinn', 'text': 'x'}, 1))), 'a signature in the log cannot be changed')
own = {**lb, 'id': 'LB-2', 'by': 'Quinn', 'hist': []}
ok(saved(put(quinn, doc('R', 'cbProt', 'LB-2', own))) and walk(quinn, 'cbProt', own, 'Review', 'QA approval') and 'author' in why(put(quinn, doc('R', 'cbProt', 'LB-2', {**own, 'status': 'Effective', 'qa': 'Quinn'}, 3))), 'an author cannot approve their own record')
ok('permission' in why(put(dee, doc('R', 'jds', 'JD-1', {'id': 'JD-1', 'status': 'Draft', 'prep': 'Ann', 'qa': 'Dee'}))), 'a department approver cannot give the QA approval')
ok(sign(dee, 'Dee', 'Pass#Word1') == 200 and saved(put(dee, doc('R', 'jds', 'JD-1', {'id': 'JD-1', 'status': 'Draft', 'prep': 'Ann', 'dh': 'Dee'}))), 'but signs for the department')
ok(sign(ike, 'Quinn', 'Pass#Word1') == 200 and saved(put(ike, doc('R', 'bpBatch', 'B-1', {'id': 'B-1', 'status': 'In progress', 'steps': [{'done': {'by': 'Ike', 'ver': {'by': 'Quinn'}}}]}))), 'a second person signs at the same screen')
ok(refused(put(ann, doc('L', '_audit', 'f1', {'who': 'Quinn', 'action': 'Approved'}))), "an audit entry cannot carry someone else's name")
ok(saved(put(ann, doc('L', 'alSigLog', 'x1', {'who': 'Ann', 'kind': 'Failed password'}))), 'a failed password is logged')
tim = session('tim')
ok(sign(tim, 'Tim', 'Pass#Word1') == 403 and refused(put(tim, doc('R', 'cbProt', 'LB-3', {**lb, 'id': 'LB-3', 'qa': 'Tim'}))), 'a temporary password cannot sign')
mine = {**user('tim', 'qa'), 'pwH': 'server', 'mustChange': False}
ok(refused(put(tim, doc('R', 'rmUsers', 'tim', mine, 1))), 'nor be kept')
ok(call('POST', '/password-used', {'login': 'tim', 'password': 'Pass#Word1'}, tim)[1]['used'] is True and call('POST', '/password-used', {'login': 'tim', 'password': 'New#Pass11'}, tim)[1]['used'] is False
   and call('POST', '/password-used', {'login': 'ann', 'password': 'x'}, tim)[0] == 403, 'only your own earlier passwords can be compared')
ok(saved(put(tim, doc('R', 'rmUsers', 'tim', {**mine, 'pwH': pw_hash('tim', 'New#Pass11')}, 1))) and sign(tim, 'Tim', 'New#Pass11') == 200, 'the new password signs')
ok(saved(put(sa, doc('R', 'rmUsers', 'tim', {k: v for k, v in mine.items() if k not in ('pwH', 'pwHist')}, 2))) and sign_in('tim', 'New#Pass11')[0] == 200, 'a restored account without a password keeps the one it had')
ok(refused(put(sa, doc('R', 'cbProt', 'LB-9', {**good, 'id': 'LB-9'}))), 'a super administrator cannot bring in signed records without signing')
ok(sign(sa, 'Superadmin' if account['name'] == 'Superadmin' else account['name'], 'Admin#Test2026') == 200 and saved(put(sa, doc('R', 'cbProt', 'LB-9', {**good, 'id': 'LB-9'}))), 'after signing, a backup can be restored')
ok('permission' in why(put(sa, doc('R', 'cbProt', 'LB-10', {**good, 'id': 'LB-10', 'qa': account['name'], 'hist': []}))), 'a super administrator cannot give a QA approval')

# ---- the order of the steps
day = lambda n: (datetime.date.today() + datetime.timedelta(n)).strftime('%d %b %Y')
ok(saved(put(sa, doc('R', 'rmRoles', 'exec', {'id': 'exec', 'perms': {'view': True, 'raise': True, 'execute': True, 'review': True, 'edit': True, 'train': True}}),
             doc('R', 'rmRoles', 'boss', {'id': 'boss', 'perms': {'view': True, 'review': True, 'approveQa': True, 'docControl': True, 'trainMgmt': True}}),
             *[doc('R', 'rmUsers', n, {**user(n, r), 'dept': 'Quality Assurance'}) for n, r in (('eli', 'exec'), ('ora', 'exec'), ('tom', 'exec'), ('bea', 'boss'), ('cal', 'boss'))])), 'more roles and accounts')
eli, ora, tom, bea, cal = (session(n) for n in ('eli', 'ora', 'tom', 'bea', 'cal'))
dev = {'id': 'DEV-7', 'status': 'Draft', 'by': 'Eli', 'hist': []}
ok('starts as Draft' in why(put(eli, doc('R', 'dvRecs', 'DEV-7', {**dev, 'status': 'QA review'}))), 'a new record starts at the first step')
ok(saved(put(eli, doc('R', 'dvRecs', 'DEV-7', dev))) and 'Next can be: Initial approval' in why(put(eli, doc('R', 'dvRecs', 'DEV-7', {**dev, 'status': 'QA review'}, 1))), 'a step cannot be skipped')
ok(walk(eli, 'dvRecs', dev, 'Initial approval', 'QA review') and 'cannot go' in why(put(eli, doc('R', 'dvRecs', 'DEV-7', {**dev, 'status': 'Initial approval'}, 3))), 'nor taken back, except by a return')
ok('cannot go' in why(put(eli, doc('R', 'dvRecs', 'DEV-7', {**dev, 'status': 'Whatever'}, 3))) and refused(put(eli, doc('R', 'dvRecs', 'DEV-7', {'id': 'DEV-7'}, 3))), 'nor replaced by an unknown state or by none')
ok(sign(bea, 'Bea', 'Pass#Word1') == 200 and walk(bea, 'dvRecs', dev, 'Draft', 'Initial approval', 'QA review', 'Rejected', base=3) and 'final' in why(put(bea, doc('R', 'dvRecs', 'DEV-7', dev, 7))), 'a return works, and a rejected record is final')
ok(saved(put(eli, doc('R', 'supMat', 'M-1', {'id': 'M-1', 'status': 'Active', 'ra': {'status': 'Not assessed'}}))) and
   refused(put(bea, doc('R', 'supMat', 'M-1', {'id': 'M-1', 'status': 'Active', 'ra': {'status': 'Approved', 'qaBy': 'Bea'}}, 1))) and
   saved(put(eli, doc('R', 'supMat', 'M-1', {'id': 'M-1', 'status': 'Active', 'ra': {'status': 'Pending QA approval'}}, 1))), 'a part of a record has its own steps')
val_docs = {'id': 'VP-1', 'docs': {'urs': {'ver': '1.0', 'status': 'Draft'}}, 'prots': [{'id': 'IQ', 'pre': None, 'post': {'ver': '1.0', 'status': 'Draft'}}]}
ok(saved(put(eli, doc('R', 'vpProj', 'VP-1', val_docs))) and refused(put(bea, doc('R', 'vpProj', 'VP-1', {**val_docs, 'docs': {'urs': {'ver': '1.0', 'status': 'Approved'}}}, 1))) and
   refused(put(bea, doc('R', 'vpProj', 'VP-1', {**val_docs, 'prots': [{'id': 'IQ', 'post': {'ver': '1.0', 'status': 'Approved'}}]}, 1))) and
   saved(put(eli, doc('R', 'vpProj', 'VP-1', {**val_docs, 'docs': {'urs': {'ver': '1.0', 'status': 'In review'}}}, 1))), 'so do the documents of a validation project')

quick = {'id': 'MC-1', 'status': 'Logged', 'hist': [{'who': 'Eli', 'text': 'Logged'}]}
ok(refused(put(eli, doc('R', 'mcRecs', 'MC-1', {**quick, 'status': 'Investigation'}))) and saved(put(eli, doc('R', 'mcRecs', 'MC-1', {**quick, 'status': 'Investigation', 'hist': quick['hist'] + [{'who': 'Eli', 'text': 'Triaged'}]}))),
   'two quick steps with nothing to decide between them can be saved together')
first = {'id': 'INV-1', 'status': 'Draft', 'by': 'Eli', 'hist': [{'who': 'Eli', 'text': 'Started'}, {'who': 'Eli', 'text': 'Saved'}]}
ok(saved(put(eli, doc('R', 'invRecs', 'INV-1', first))) and 'someone else' in why(put(bea, doc('R', 'invRecs', 'INV-1', {**first, 'by': 'Bea', 'hist': [{'who': 'Bea', 'text': 'Started'}]}, 1))) and
   'history' in why(put(eli, doc('R', 'invRecs', 'INV-1', {**first, 'hist': first['hist'][:1]}, 1))), 'a record with the same number does not replace the first one, and histories only grow')
two = {'id': 'BR-0', 'ver': '1.0', 'status': 'Draft', 'by': 'Ann', 'hist': []}
ok(saved(put(ann, doc('R', 'mfProt', 'BR-0', two))) and refused(put(ann, doc('R', 'mfProt', 'BR-0', {**two, 'status': 'QA approval', 'hist': [{'who': 'Ann'}, {'who': 'Ann'}]}, 1))), 'but a review cannot be passed that way')
ok(walk(ann, 'mfProt', two, 'Review', 'QA approval') and sign(ann, 'Ann', 'Pass#Word1') == 200 and
   'permission' in why(put(ann, doc('R', 'mfProt', 'BR-0', {**two, 'status': 'Effective'}, 3))) and 'permission' in why(put(ann, doc('R', 'mfProt', 'BR-0', {**two, 'status': 'Effective', 'hist': [{'who': 'Ann'}]}, 3))), 'nobody approves by leaving out who did it')

# ---- a second version of a record moves its collection into one row
v1 = {'id': 'BR-1', 'ver': '1.0', 'status': 'Draft', 'by': 'Eli', 'rev': '', 'qa': '', 'hist': [{'who': 'Eli', 'text': 'Drafted'}]}
other = {**v1, 'id': 'BR-2'}
ok(saved(put(eli, doc('R', 'bpMbr', 'BR-1', v1), doc('R', 'bpMbr', 'BR-2', other), doc('O', 'bpMbr', None, ['BR-1', 'BR-2']))) and walk(eli, 'bpMbr', v1, 'Review', 'QA approval') and
   sign(bea, 'Bea', 'Pass#Word1') == 200 and walk(bea, 'bpMbr', {**v1, 'qa': 'Bea', 'hist': v1['hist'] + [{'who': 'Bea', 'text': 'Approved'}]}, 'Effective', base=3), 'a master record is made effective')
v1 = {**v1, 'qa': 'Bea', 'status': 'Effective', 'hist': v1['hist'] + [{'who': 'Bea', 'text': 'Approved'}]}
v2 = {**v1, 'ver': '2.0', 'status': 'Draft', 'by': 'Ora', 'qa': '', 'hist': [{'who': 'Ora', 'text': 'Revision started'}]}


def convert(records, *bases):
    gone = {'del': True}
    return [doc('V', 'bpMbr', None, records), doc('R', 'bpMbr', 'BR-1', v1, bases[0], **gone), doc('R', 'bpMbr', 'BR-2', other, bases[1], **gone), doc('O', 'bpMbr', None, ['BR-1', 'BR-2'], 1, **gone)]


def rows(coll):
    return {d['id'] for d in call('GET', '/docs?since=0', token=sa)[1]['docs'] if d['k'] == coll and not d['del']}


kept = rows('bpMbr')
ok(sign(ora, 'Ora', 'Pass#Word1') == 200, 'the reviser signs, so that only the steps are in question')
ok('starts as Draft' in why(put(ora, *convert([v1, other, {**v2, 'status': 'Effective'}], 4, 1))) and rows('bpMbr') == kept, 'a new version cannot start as effective, and then nothing is moved')
ok('same time' in why(put(ora, *convert([v1, other, v2], 3, 1))) and rows('bpMbr') == kept, 'nor is anything moved over a newer change')
ok('cannot go' in why(put(ora, *convert([v1, {**other, 'status': 'QA approval'}, v2], 4, 1))), 'other records cannot be changed on the way')
ok(saved(put(ora, *convert([v1, other, v2], 4, 1))) and rows('bpMbr') == {'V~bpMbr'}, 'anyone who may work can start a second version, without signing for the first')
ok('Next can be' in why(put(ora, doc('V', 'bpMbr', None, [v1, other, {**v2, 'status': 'Effective'}], 1))), 'the steps hold in one row, too')
v2r = {**v2, 'status': 'Review'}
ok(saved(put(ora, doc('V', 'bpMbr', None, [v1, other, v2r], 1))) and 'author' in why(put(ora, doc('V', 'bpMbr', None, [v1, other, {**v2r, 'status': 'QA approval', 'rev': 'Ora'}], 2))), 'and so does the review by another person')
ok('signature' in why(put(tom, doc('V', 'bpMbr', None, [other, v2r], 2))), 'removing an effective version needs a signature')
v2q = {**v2r, 'status': 'QA approval', 'rev': 'Eli'}
ok(sign(eli, 'Eli', 'Pass#Word1') == 200 and saved(put(eli, doc('V', 'bpMbr', None, [v1, other, v2q], 2))) and sign(cal, 'Cal', 'Pass#Word1') == 200 and
   saved(put(cal, doc('V', 'bpMbr', None, [{**v1, 'status': 'Superseded'}, other, {**v2q, 'status': 'Effective', 'qa': 'Cal'}], 3))), 'the new version becomes effective and supersedes the old one')

# ---- training
qual = {'id': 'TQ-1', 'person': 'Tom', 'mods': ['M-1'], 'months': 24, 'status': 'Pending QA approval', 'qualified': '', 'by': 'Bea', 'hist': []}
quiz = {'id': 'QN-1', 'ver': '1.0', 'mod': 'M-1', 'pass': 80, 'status': 'Draft', 'author': 'Bea', 'qs': [], 'hist': []}
ok(saved(put(bea, doc('R', 'trQuals', 'TQ-1', qual), doc('R', 'qns', 'QN-1', quiz))) and walk(bea, 'qns', quiz, 'In review', 'In approval') and sign(cal, 'Cal', 'Pass#Word1') == 200 and
   walk(cal, 'qns', quiz, 'Effective', base=3) and walk(cal, 'trQuals', {**qual, 'qualified': day(0)}, 'Qualified'), 'a trainer and a questionnaire are approved')


def training(n, person, kind, due, mod='M-1', trainer=''):
    return {'id': n, 'person': person, 'kind': kind, 'mod': mod, 'trainer': trainer, 'due': due, 'step': 0, 'runs': 0, 'attempts': 0, 'score': None, 'done': '', 'by': 'Bea', 'hist': []}


def next_step(record, who, **change):
    return {**record, **change, 'hist': record['hist'] + [{'who': who, 'text': 'x'}]}


t = training('TR-1', 'Eli', 'Initial on the job', day(5), trainer='Tom')
tr = lambda r, base: doc('R', 'trRecs', r['id'], r, base)
ok('none of its steps' in why(put(bea, tr({**t, 'step': 5, 'done': day(0)}, 0))) and saved(put(bea, tr(t, 0))), 'training is assigned with no step done')
ok('one at a time' in why(put(tom, tr(next_step(t, 'Tom', step=5, done=day(0)), 1))), 'training cannot be completed in one go')
ok('assigned trainer' in why(put(eli, tr(next_step(t, 'Eli', step=1), 1))) and 'does not say who' in why(put(eli, tr({**t, 'step': 1}, 1))), 'the trainee cannot do the steps of the trainer')
t = next_step(t, 'Tom', step=1)
ok(saved(put(tom, tr(t, 1))) and 'one at a time' in why(put(tom, tr(next_step(t, 'Tom', step=2), 2))), 'the supervised runs cannot be skipped')
for run_no in (1, 2, 3):
    t = next_step(t, 'Tom', runs=run_no, step=1 + (run_no == 3))
    ok(saved(put(tom, tr(t, 1 + run_no))), f'supervised run {run_no} is logged')
ok('score' in why(put(eli, tr(next_step(t, 'Eli', step=3, score=50, attempts=1), 5))), 'a failed assessment is not a pass')
t = next_step(t, 'Eli', step=3, score=90, attempts=1)
ok(saved(put(eli, tr(t, 5))), 'the trainee passes the assessment')
t = next_step(t, 'Tom', step=4)
ok(saved(put(tom, tr(t, 6))) and 'QA approver' in why(put(tom, tr(next_step(t, 'Tom', step=5, done=day(0)), 7))), 'the trainer signs off but cannot give the QA approval')
t = next_step(t, 'Bea', step=5, done=day(0))
ok(saved(put(bea, tr(t, 7))) and 'cannot be changed' in why(put(bea, tr(next_step(t, 'Bea', step=0, done=''), 8))), 'QA completes it, and it stays completed')

late = training('TR-2', 'Ora', 'Document reading', day(-3), 'SOP-9 v1.0')
batch = {'id': 'B-7', 'status': 'In progress', 'steps': [{'done': None}], 'hist': []}
ok(saved(put(bea, tr(late, 0), doc('R', 'bpBatch', 'B-7', batch))), 'overdue training exists')
ok('due of training' in why(put(bea, tr({**late, 'due': day(30)}, 1))) and sign(ora, 'Ora', 'Pass#Word1') == 200 and 'withdrawn, not removed' in why(put(ora, doc('R', 'trRecs', 'TR-2', late, 1, **{'del': True}))), 'its due date cannot be moved, nor the record removed')
done_by = lambda who: {**batch, 'steps': [{'done': {'by': who}}]}
ok('Ora has overdue training (TR-2' in why(put(ora, doc('R', 'bpBatch', 'B-7', done_by('Ora'), 1))), 'a person with overdue training cannot record a batch step')
ok(sign(eli, 'Ora', 'Pass#Word1') == 200 and 'overdue' in why(put(eli, doc('R', 'bpBatch', 'B-7', done_by('Ora'), 1))), "nor at someone else's screen")
ok('overdue' in why(put(ora, doc('R', 'lbBook', 'BK-1', {'id': 'BK-1', 'status': 'Active', 'entries': [{'by': 'Ora', 'corrects': ''}]}))), 'nor make a logbook entry')
ok(saved(put(ora, doc('R', 'dvRecs', 'DEV-8', {**dev, 'id': 'DEV-8', 'by': 'Ora'}))), 'but can report a deviation')
ok(saved(put(eli, doc('R', 'bpBatch', 'B-7', done_by('Eli'), 1))), 'a trained person records the step')
ok('current training' in why(put(sa, doc('R', 'rmUsers', 'ora', {**user('ora', 'exec'), 'dept': 'Quality Assurance', 'roles': ['exec', 'boss']}, 1))), 'nobody with overdue training gets a role that approves')
ok(saved(put(ora, tr(next_step(late, 'Ora', step=1, done=day(0)), 1))) and sign(ora, 'Ora', 'Pass#Word1') == 200 and saved(put(ora, doc('R', 'bpBatch', 'B-7', {**batch, 'steps': [{'done': {'by': 'Eli'}}, {'done': {'by': 'Ora'}}]}, 2))), 'after the training the work goes on')

# ---- controlled documents
stage = lambda name, role, sign_as: {'name': name, 'role': role, 'sign': sign_as}
ok(saved(put(bea, doc('R', 'lcTypes', 'sop', {'id': 'sop', 'training': True, 'stages': [stage('Draft', 'Author', 'Authored'), stage('In review', 'Reviewer', 'Reviewed'), stage('In approval', 'QA approver', 'Approved'),
    stage('Approved', 'System', 'None'), stage('Effective', 'System', 'None'), stage('Obsolete', 'System', 'None')]}))), 'a document type is set up')
sop = {'num': 'SOP-1', 'ver': '1.0', 'typeId': 'sop', 'author': 'Eli', 'stage': 0, 'eff': '', 'obsolete': False, 'log': []}
sop_doc = lambda r, base: doc('R', 'dcDocs', 'SOP-1_7c_1.0', r, base)
move = lambda r, who, **change: {**r, **change, 'log': r['log'] + [{'who': who, 'text': 'x'}]}
ok('starts as a draft' in why(put(eli, sop_doc({**sop, 'stage': 4}, 0))) and saved(put(eli, sop_doc(sop, 0))), 'a document starts as a draft')
ok('next stage is In review' in why(put(eli, sop_doc(move(sop, 'Eli', stage=2), 1))) and refused(put(eli, sop_doc(move(sop, 'Eli', stage=4, eff=day(0)), 1))), 'its stages cannot be skipped')
sop = move(sop, 'Eli', stage=1)
ok(saved(put(eli, sop_doc(sop, 1))) and 'author' in why(put(eli, sop_doc(move(sop, 'Eli', stage=2), 2))), 'the author cannot review it')
sop = move(sop, 'Ora', stage=2)
ok(saved(put(ora, sop_doc(sop, 2))) and 'QA approver' in why(put(tom, sop_doc(move(sop, 'Tom', stage=3, apv={'by': 'Tom'}), 3))), 'the approval needs a QA approver')
sop = move(sop, 'Bea', stage=3, apv={'on': day(0), 'by': 'Bea', 'grp': []})
reading = training('TR-3', 'Tom', 'Document reading', day(14), 'SOP-1 v1.0')
ok(saved(put(bea, sop_doc(sop, 3), tr(reading, 0))), 'it is approved, and training is assigned')
released = move(sop, 'Cal', stage=4, eff=day(0), apv=None, effBy='Cal')
ok('training is not complete: Tom' in why(put(cal, sop_doc(released, 4))), 'it is not effective before everyone has read it')
ok(saved(put(tom, tr(next_step(reading, 'Tom', step=1, done=day(0)), 1))) and 'Document controller' in why(put(eli, sop_doc({**released, 'effBy': 'Eli', 'log': sop['log'] + [{'who': 'Eli'}]}, 4))) and
   saved(put(cal, sop_doc(released, 4))), 'after that a document controller makes it effective')
ok('new version' in why(put(cal, sop_doc(move(released, 'Cal', stage=0, eff=''), 5))), 'an effective document does not go back')

# ---- equipment
def equipment(n, **more):
    return {'id': n, 'name': n, 'lb': '', 'calFreq': 12, 'calLast': day(-30), 'pmFreq': 6, 'pmLast': day(-30), 'status': 'In use', 'oos': None, 'cals': [], 'pms': [], 'hist': [{'who': 'x', 'text': 'Created'}], **more}


eq = lambda r, base: doc('R', 'eqList', r['id'], r, base)
std = {'id': 'STD-1', 'name': 'Weights', 'valid': day(200), 'cert': 'C-1'}
ok('cannot add equipment' in why(put(eli, eq(equipment('EQ-X'), 0))) and 'cannot add' in why(put(eli, doc('R', 'eqStd', 'STD-X', {**std, 'id': 'STD-X'}))), 'only a person who keeps the masters adds equipment and standards')
ok(saved(put(sa, *[eq(equipment(n, **more), 0) for n, more in (('EQ-1', {'lb': 'BK-9'}), ('EQ-CAL', {'calLast': day(-400)}), ('EQ-PM', {'pmLast': day(-200)}), ('EQ-NONE', {'calFreq': 0, 'pmFreq': 0, 'calLast': day(-900)}), ('EQ-2', {}))],
             doc('R', 'eqStd', 'STD-1', std), doc('R', 'eqStd', 'STD-OLD', {**std, 'id': 'STD-OLD', 'valid': day(-5)}), doc('R', 'dvRecs', 'DEV-EQ', {**dev, 'id': 'DEV-EQ', 'by': 'Eli'}))), 'equipment and standards are registered')
made = {'id': 'B-8', 'status': 'In progress', 'steps': [{'no': i, 't': 'equip', 'done': None} for i in range(1, 6)] + [{'no': 6, 't': 'material', 'done': None}], 'hist': []}
ok(saved(put(eli, doc('R', 'bpBatch', 'B-8', made))), 'a batch is started')


def step_done(record, no, **done):
    return {**record, 'steps': [{**x, 'done': {'by': 'Eli', **done}} if x['no'] == no else x for x in record['steps']]}


b8 = lambda r, base: doc('R', 'bpBatch', 'B-8', r, base)
ok('calibration was due' in why(put(eli, b8(step_done(made, 1, v='EQ-CAL'), 1))) and 'maintenance was due' in why(put(eli, b8(step_done(made, 1, v='EQ-PM'), 1))), 'a batch step cannot use equipment that is overdue')
ok('calibration was due' in why(put(eli, b8(step_done(made, 6, v='10', bal='EQ-CAL'), 1))), 'nor weigh on it')
made = step_done(made, 1, v='EQ-1')
ok(saved(put(eli, b8(made, 1))) and saved(put(eli, b8(step_done(made, 2, v='EQ-NONE'), 2))), 'it can use equipment that is in date, or that needs no calibration')
made = step_done(made, 2, v='EQ-NONE')
use = {'id': 'EUL-1', 'kind': 'use', 'eq': 'EQ-CAL', 'status': 'Active', 'by': 'Eli', 'rows': [], 'hist': []}
row = lambda n, act: {'n': n, 'act': act, 'stBy': 'Eli', 'en': '', 'enBy': '', 'rev': None}
lf = lambda r, base: doc('R', 'lfRecs', r['id'], r, base)
ok(saved(put(eli, lf(use, 0))) and 'was due' in why(put(eli, lf({**use, 'rows': [row(1, 'Production (batch)')]}, 1))) and saved(put(eli, lf({**use, 'rows': [row(1, 'Calibration')]}, 1))), 'a usage log takes the calibration of overdue equipment, not production')
ok('was due' in why(put(eli, lf({'id': 'NVPC-1', 'kind': 'nvpc', 'eq': 'EQ-CAL', 'status': 'In progress', 'by': 'Eli', 'hist': []}, 0))) and 'not in the equipment register' in why(put(eli, lf({'id': 'NVPC-1', 'kind': 'nvpc', 'eq': 'ZZ', 'status': 'In progress', 'by': 'Eli', 'hist': []}, 0))), 'particle monitoring needs a counter in date')
ok('was due' in why(put(eli, doc('R', 'epRecs', 'EPR-1', {'id': 'EPR-1', 'eq': 'EQ-PM', 'status': 'In review', 'by': 'Eli', 'hist': []}))), 'a printout needs usable equipment')


def approved(coll, f):
    """Takes a format of Eli through review and QA approval."""
    steps = [(eli, {}), (eli, {'status': 'Review'}), (ora, {'status': 'QA approval', 'rev': 'Ora'}), (bea, {'status': 'Effective', 'rev': 'Ora', 'qa': 'Bea'})]
    for token, who in ((eli, 'Eli'), (ora, 'Ora'), (bea, 'Bea')):
        sign(token, who, 'Pass#Word1')
    answers = [put(token, doc('R', coll, f['id'], {**f, **change}, i)) for i, (token, change) in enumerate(steps)]
    print('     ', f['id'], [why(a) for a in answers if not saved(a)] or 'approved')
    return all(map(saved, answers))


col = lambda k, label, t, req=True, lo='', hi='', opts=(): {'k': k, 'label': label, 't': t, 'req': req, 'unit': '', 'min': lo, 'max': hi, 'opts': list(opts)}
fmt = {'id': 'F-1', 'ver': '1.0', 'status': 'Draft', 'by': 'Eli', 'dept': 'Quality Assurance', 'cap': '50', 'sign': 'done', 'fields': [{'k': 'f1', 't': 'eq', 'sec': 'c'}, {'k': 'f2', 't': 'text', 'sec': 'c'}], 'hist': []}
elog = {'id': 'ELG-1', 'fid': 'F-1', 'ver': '1.0', 'status': 'Active', 'by': 'Eli', 'head': {}, 'entries': [], 'hist': []}
line = lambda no, **vals: {'no': no, 'vals': vals, 'flags': [], 'remark': '', 'by': 'Eli', 'when': day(0) + ' 10:00', 'chk': None, 'rev': None, 'corr': []}
ok(approved('fdFmts', fmt) and saved(put(eli, doc('R', 'fdLogs', 'ELG-1', elog))) and 'was due' in why(put(eli, doc('R', 'fdLogs', 'ELG-1', {**elog, 'entries': [line(1, f1='EQ-CAL', f2='x')]}, 1))) and
   saved(put(eli, doc('R', 'fdLogs', 'ELG-1', {**elog, 'entries': [line(1, f1='EQ-1', f2='EQ-CAL')]}, 1))), 'nor can it be entered in a designed log')

plain = {'id': 'LF-0', 'ver': '1.0', 'status': 'Draft', 'by': 'Eli', 'type': 'Laboratory activity', 'cap': 50, 'cols': [col('date', 'Date', 'autod', False)], 'rules': [], 'inter': [], 'sched': {'freq': '', 'per': ''}, 'hist': []}
issued = lambda r, f, **more: {'id': r, 'rid': f['id'], 'ver': f['ver'], 'type': f['type'], 'cap': f['cap'], 'area': 'HPLC 9', 'custodian': 'Ora', 'ops': ['Eli', 'Tom'], 'sched': {'freq': '', 'per': '', 'from': ''}, 'miss': [], 'status': 'Active', 'labHold': '', 'entries': [], 'hist': [], **more}
book = issued('BK-9', plain)


def entry(n, v=None, **more):
    return {'id': f'E{n}', 'no': n, 'v': {'date': day(0), **(v or {})}, 'by': 'Eli', 'when': day(0), 'status': 'Entered', 'verBy': '', 'flags': [], 'remark': '', 'corrects': '', 'corrReason': 'Wrong entry' if more.get('corrects') else '', **more}



bk = lambda r, base: doc('R', 'lbBook', 'BK-9', r, base)
ok(approved('lbRec', plain) and saved(put(eli, bk(book, 0))) and saved(put(eli, bk({**book, 'entries': [entry(1)]}, 1))), 'the logbook of usable equipment takes entries')
book['entries'] = [entry(1)]

cal_rec = lambda n, **more: {'id': f'CAL-{n}', 'when': day(0), 'by': 'Eli', 'std': 'STD-1', 'res': 'Pass', 'cert': 'CR-26-1', 'ver': None, **more}
e1 = equipment('EQ-1', lb='BK-9')
ok('plan of EQ-1' in why(put(eli, eq(next_step(e1, 'Eli', calFreq=99), 1))) and 'second person verifies' in why(put(eli, eq(next_step(e1, 'Eli', calLast=day(0)), 1))) and 'preventive maintenance' in why(put(eli, eq(next_step(e1, 'Eli', pmLast=day(0)), 1))), 'plans and dates cannot be edited')
ok('expired' in why(put(eli, eq(next_step(e1, 'Eli', cals=[cal_rec(1, std='STD-OLD')]), 1))) and 'not in the register' in why(put(eli, eq(next_step(e1, 'Eli', cals=[cal_rec(1, std='NO')]), 1))), 'a calibration needs a standard within its validity')
ok('on the day' in why(put(eli, eq(next_step(e1, 'Eli', cals=[cal_rec(1, when=day(-9))]), 1))), 'and is not backdated')
ok('out of tolerance, so' in why(put(eli, eq(next_step(e1, 'Eli', cals=[cal_rec(1, res='Out of tolerance')]), 1))), 'equipment out of tolerance cannot stay in use')
oos = {'kind': 'cal', 'why': 'calibration CAL-1 out of tolerance', 'when': day(0), 'by': 'Eli', 'dev': '', 'impact': ''}
bad = next_step(e1, 'Eli', cals=[cal_rec(1, res='Out of tolerance')], status='Out of service', oos=oos)
b8_three = step_done(made, 3, v='EQ-1')
ok(saved(put(eli, b8(b8_three, 3), eq(bad, 1))) and len(call('GET', '/docs?since=0', token=eli)[1]['docs']) > 0, 'use just before the calibration, in the same save, still counts')
made = b8_three
ok('out of service' in why(put(eli, b8(step_done(made, 4, v='EQ-1'), 4))) and 'out of service' in why(put(eli, bk({**book, 'entries': book['entries'] + [entry(2)]}, 2))), 'after that its use is blocked, in batches and in its logbook')
ok('out of service' in why(put(eli, bk({**book, 'entries': book['entries'] + [entry(2, corrects=1)]}, 2))) and saved(put(eli, bk({**book, 'entries': [entry(1, status='Corrected'), entry(2, corrects=1)]}, 2))), 'but an earlier line can be corrected')
ok('out of service' in why(put(eli, doc('R', 'ooRec', 'OOS-1', {'id': 'OOS-1', 'status': 'Phase 1', 'by': 'Eli', 'instr': 'BK-9', 'hist': []}))), 'its result is not reported as an OOS')
ok('not issued' in why(put(eli, doc('R', 'icReqs', 'REQ-9', {'id': 'REQ-9', 'status': 'Requested', 'kind': 'Logbook', 'eq': 'EQ-1', 'requester': 'Eli'}))), 'nor a logbook issued for it')
back = lambda r, who: next_step(r, who, status='In use', oos=None, lastOos=r['oos'])
ok('QA approver' in why(put(eli, eq(back(bad, 'Eli'), 2))) and sign(bea, 'Bea', 'Pass#Word1') == 200 and 'Link the deviation' in why(put(bea, eq(back(bad, 'Bea'), 2))), 'it returns to service only by QA, after the deviation is linked')
ok('cannot be changed' in why(put(eli, eq(next_step(bad, 'Eli', oos={**oos, 'kind': 'manual'}), 2))) and 'deviation that exists' in why(put(eli, eq(next_step(bad, 'Eli', oos={**oos, 'dev': 'NO', 'impact': 'All results since May were checked'}), 2))), 'the event stays as it was, with a real deviation')
bad = next_step(bad, 'Eli', oos={**oos, 'dev': 'DEV-EQ', 'impact': 'All results since May were checked'})
ok(saved(put(eli, eq(bad, 2))) and 'needs a calibration' in why(put(bea, eq(back(bad, 'Bea'), 3))), 'and it needs a new calibration')
ok('still waiting' in why(put(eli, eq(next_step(bad, 'Eli', cals=bad['cals'] + [cal_rec(2)]), 3))), 'the earlier calibration is verified first')
ver = lambda r, who, **more: next_step(r, who, cals=r['cals'][:-1] + [{**r['cals'][-1], 'ver': {'by': who, 'when': day(0)}}], **more)
ok('second person' in why(put(eli, eq(ver(bad, 'Eli'), 3))) and sign(ora, 'Ora', 'Pass#Word1') == 200 and saved(put(ora, eq(ver(bad, 'Ora'), 3))), 'by a second person')
bad = ver(bad, 'Ora')
bad = next_step(bad, 'Eli', cals=bad['cals'] + [cal_rec(2)])
ok(saved(put(eli, eq(bad, 4))) and 'records of EQ-1 cannot be changed' in why(put(eli, eq(next_step(bad, 'Eli', cals=[{**bad['cals'][0], 'res': 'Pass'}, bad['cals'][1]]), 5))), 'a recorded result cannot be changed')
ok('second person verifies' in why(put(ora, eq(ver(bad, 'Ora'), 5))) and saved(put(ora, eq(ver(bad, 'Ora', calLast=day(0)), 5))), 'the verified pass moves the due date')
bad = ver(bad, 'Ora', calLast=day(0))
ok(saved(put(bea, eq(back(bad, 'Bea'), 6))) and saved(put(eli, b8(step_done(made, 4, v='EQ-1'), 4))), 'QA returns it to service, and it can be used again')
made = step_done(made, 4, v='EQ-1')

e2 = equipment('EQ-2')
repair = lambda kind: {'id': 'PM-1', 'when': day(0), 'by': 'Eli', 'kind': kind, 'note': 'Replaced the drive belt'}
ok('breakdown repair' in why(put(eli, eq(next_step(e2, 'Eli', pms=[repair('Breakdown repair')]), 1))), 'equipment is out of service after a repair')
broken = next_step(e2, 'Eli', pms=[repair('Breakdown repair')], status='Out of service', oos={**oos, 'kind': 'repair', 'why': 'breakdown repair PM-1'})
ok(saved(put(eli, eq(broken, 1))) and 'needs a calibration' in why(put(bea, eq(back(broken, 'Bea'), 2))) and 'altered' in why(put(bea, eq({**back(broken, 'Bea'), 'hist': []}, 2))), 'until it is calibrated')
ok('not removed' in why(put(bea, {**eq(broken, 2), 'del': True})), 'equipment is not removed from the register')
pm = next_step(equipment('EQ-PM', pmLast=day(-200)), 'Eli', pms=[repair('Preventive maintenance')], pmLast=day(0))
ok(saved(put(eli, eq(pm, 1), b8(step_done(made, 5, v='EQ-PM'), 5))), 'maintenance makes overdue equipment usable, also in the same save')
made = step_done(made, 5, v='EQ-PM')

clean = lambda **more: {'id': 'EQ-1', 'hold': 72, 'camp': 3, 'last': int(time.time() * 1000) - 80 * 3600000, 'type': 'Full cleaning', 'by': 'Eli', 'used': [], 'hist': [{'who': 'Eli', 'text': 'x'}], **more}
b9 = {'id': 'B-9', 'status': 'In progress', 'steps': [{'no': 1, 't': 'equip', 'done': None}], 'hist': []}
b9_use = doc('R', 'bpBatch', 'B-9', step_done(b9, 1, v='EQ-1'), 1)
st = lambda r, base: doc('R', 'bpEqSt', 'EQ-1', r, base)
ok(saved(put(eli, st(clean(), 0), doc('R', 'bpBatch', 'B-9', b9))) and 'hold time' in why(put(eli, b9_use)), 'equipment is used within its clean hold time')
ok('set and signed by a QA' in why(put(eli, st(next_step(clean(), 'Eli', hold=720), 1))) and 'not possible' in why(put(eli, st(next_step(clean(), 'Eli', last=int(time.time() * 1000) + 9000000), 1))), 'its hold time is set by QA, and a cleaning is not dated ahead')
# a batch step, its material and its deviation are one entry
lot = lambda left, *use: {'id': 'LOT-1', 'mat': 'M', 'uom': 'kg', 'qty': 5, 'left': left, 'status': 'Released', 'use': list(use), 'hist': [{'who': 'Eli', 'text': 'x'}] + [{'who': 'Eli', 'text': 'used'} for _ in use]}
bl = {'id': 'B-L', 'status': 'In progress', 'steps': [{'no': 1, 't': 'material', 'done': None}, {'no': 2, 't': 'equip', 'done': None}], 'hist': [{'who': 'Eli', 'text': 'x'}]}
b_l = lambda r, base: doc('R', 'bpBatch', 'B-L', r, base)
l_1 = lambda r, base: doc('R', 'bpLots', 'LOT-1', r, base)
ok(saved(put(sa, doc('R', 'bpLots', 'LOT-1', {**lot(5), 'status': 'Quarantine'}))) and saved(put(sa, b_l(bl, 0))), 'a batch and a lot')
weighed = step_done(bl, 1, v='1')
ok(saved(put(eli, b_l(next_step(bl, 'Eli', recon={'good': 1}), 1))), 'someone changes the batch')
late = put(eli, b_l(weighed, 1), l_1({**lot(4, {'bid': 'B-L', 'step': 1}), 'status': 'Quarantine'}, 1), doc('R', 'dvRecs', 'DEV-L', {'id': 'DEV-L', 'bp': 'B-L', 'by': 'Eli', 'status': 'Draft', 'hist': [{'who': 'Eli', 'text': 'x'}]}), doc('V', 'dvNext', None, 9))
ok(late[0] == 200 and not late[1]['docs'] and [c['id'] for c in late[1]['conflicts']] == ['R~bpBatch~B-L'] and sorted(late[1]['held']) == ['R~bpLots~LOT-1', 'R~dvRecs~DEV-L', 'V~dvNext'], 'a late step takes no material and raises no deviation')
bad_eq = step_done({**next_step(bl, 'Eli', recon={'good': 1})}, 2, v='EQ-1')
turned = put(eli, l_1({**lot(4, {'bid': 'B-L', 'step': 1}), 'status': 'Quarantine'}, 1), b_l(bad_eq, 2))
ok('hold time' in turned[1]['refused'][0]['reason'] and not turned[1]['docs'] and turned[1]['held'] == ['R~bpLots~LOT-1'], 'nor does a refused one')
ok(saved(put(eli, l_1({**lot(4, {'bid': 'B-L', 'step': 1}), 'status': 'Quarantine'}, 1))), 'other changes of a lot are saved as before')
# everything from one action is saved together, or waits for the app to put the changes together
one, two = (lambda v, base: doc('R', 'csProd', 'P-ONE', {'name': 'P-ONE', 'v': v}, base)), (lambda v, base: doc('R', 'csProd', 'P-TWO', {'name': 'P-TWO', 'v': v}, base))
ok(saved(put(sa, one(1, 0), two(1, 0))) and saved(put(sa, one(2, 1))), 'two records, one of them changed since')
together = lambda *docs: call('PUT', '/docs', {'docs': list(docs), 'together': True}, sa)
half = together(one(3, 1), two(3, 1), {**doc('R', 'csProd', 'P-TWO', {'name': 'P-TWO', 'v': 1}, 1), 'del': True}, doc('V', 'zzNext', None, 2))
ok(not half[1]['docs'] and [c['id'] for c in half[1]['conflicts']] == ['R~csProd~P-ONE'] and len(half[1]['held']) == 3, 'nothing of the action is saved, and nothing removed')
ok(saved(together(one(3, 2), two(3, 1))), 'then all of it')
washed = next_step(clean(), 'Eli', last=int(time.time() * 1000), used=['B-1', 'B-2', 'B-3'], type='Partial')
ok(saved(put(eli, st(washed, 1))) and 'campaign limit' in why(put(eli, b9_use)) and 'full cleaning' in why(put(eli, st(next_step(washed, 'Eli', used=[]), 2))), 'the campaign limit holds until a full cleaning')
washed = next_step(washed, 'Eli', last=int(time.time() * 1000) + 5, used=[], type='Full cleaning')
ok(saved(put(eli, st(washed, 2))) and 'not counted' in why(put(eli, b9_use)) and saved(put(eli, st(next_step(washed, 'Eli', used=['B-9']), 3), b9_use)), 'after it the use is counted and saved')

li = {'id': 'LI-1', 'status': 'Reported', 'reporter': 'Eli', 'instr': 'BK-9', 'hold': 'BK-9', 'hist': []}
held = {**book, 'entries': [entry(1, status='Corrected'), entry(2, corrects=1)], 'labHold': 'LI-1'}
ok(saved(put(eli, doc('R', 'liRec', 'LI-1', li), bk(held, 3))) and 'out of use under LI-1' in why(put(eli, bk({**held, 'entries': held['entries'] + [entry(3)]}, 4))), 'an instrument on hold by the laboratory takes no entries')
ok('until QA closes LI-1' in why(put(eli, bk({**held, 'labHold': ''}, 4))) and 'stays out of use' in why(put(eli, doc('R', 'liRec', 'LI-1', {**li, 'hold': ''}, 1))), 'and the hold ends only with the investigation')
ok(walk(bea, 'liRec', li, 'Investigation', 'QA review') and sign(bea, 'Bea', 'Pass#Word1') == 200 and saved(put(bea, bk({**held, 'labHold': ''}, 4), doc('R', 'liRec', 'LI-1', {**li, 'status': 'Closed', 'hold': ''}, 3))), 'closing it gives the instrument back')
ok(saved(put(eli, doc('R', 'vpProj', 'VP-9', {'id': 'VP-9', 'lb': 'BK-9', 'retired': '', 'docs': {k: {'status': 'Draft'} for k in ('urs', 'ra', 'rpt')}, 'prots': [], 'hist': []}))) and 'not qualified' in why(put(eli, bk({**held, 'labHold': '', 'entries': held['entries'] + [entry(3)]}, 5))), 'equipment under qualification takes no entries')

# the entries of a logbook: fields, limits, rules, corrections and verification
temp = {**plain, 'id': 'LF-1', 'type': 'Temperature monitoring', 'cap': 4, 'inter': ['oolv'],
        'cols': [col('date', 'Date', 'autod', False), col('tm', 'Time', 'time'), col('tp', 'Temperature', 'number', lo=2, hi=8), col('pt', 'Point', 'sel', opts=['Morning', 'Evening']),
                 col('al', 'Alarm working', 'yn'), col('dv', 'Deviation', 'text', False), col('note', 'Note', 'text', False)],
        'rules': [{'id': 'R1', 'f': 'al', 'op': 'is', 'val': 'No', 'act': 'block', 'tgt': '', 'msg': 'Alarm not working. Do not record'}, {'id': 'R2', 'f': 'pt', 'op': 'is', 'val': 'Evening', 'act': 'flag', 'tgt': '', 'msg': ''},
                  {'id': 'R3', 'f': 'tp', 'op': 'is above', 'val': '6', 'act': 'show', 'tgt': 'dv', 'msg': ''}, {'id': 'R4', 'f': 'tp', 'op': 'is above', 'val': '6', 'act': 'require', 'tgt': 'dv', 'msg': ''}]}
good = {'tm': '09:30', 'tp': '5.0', 'pt': 'Morning', 'al': 'Yes', 'dv': '', 'note': ''}
tb = issued('BK-T', temp)
bt = lambda r, base, token=None: put(token or eli, doc('R', 'lbBook', 'BK-T', r, base))
adds = lambda *lines, **more: {**tb, 'entries': tb['entries'] + list(lines), **more}
refuses = lambda v, base=1, **more: why(bt(adds(entry(len(tb['entries']) + 1, {**good, **v}, **more)), base))
ok('effective format' in why(bt(tb, 0)) and approved('lbRec', temp) and 'number of lines' in why(bt({**tb, 'cap': 500}, 0)) and saved(bt(tb, 0)), 'a logbook is issued on an effective format')
ok('no longer a draft' in why(put(eli, doc('R', 'lbRec', 'LF-1', {**temp, 'status': 'Effective', 'rev': 'Ora', 'qa': 'Bea', 'cols': temp['cols'][:2]}, 4))), 'whose limits cannot be edited')
ok('must be a number' in refuses({'tp': '5,0'}) and 'such as 14:30' in refuses({'tm': '9.30'}) and 'not one of the values' in refuses({'pt': 'Noon'}) and 'not one of the values' in refuses({'al': 'Maybe'}), 'values must fit their field')
ok('complete Temperature' in refuses({'tp': ' '}) and 'not in the format' in refuses({'xx': '1'}) and 'day of the entry' in refuses({'date': day(-1)}) and 'day of the work' in refuses({'date': day(-9)}, when=day(-9)), 'required fields are filled, on the day')
ok('Do not record' in refuses({'al': 'No'}), 'a rule can stop a line')
ok('Temperature 1.9 is outside the limit' in refuses({'tp': '1.9'}) and 'Enter a remark' in refuses({'tp': '1.9'}, flags=['Temperature 1.9 is outside 2 to 8']) and 'Evening, flag the line' in refuses({'pt': 'Evening'}), 'a value out of limits must be flagged and explained')
ok('does not apply' in refuses({'dv': 'DEV-1'}) and 'complete Deviation' in refuses({'tp': '7.0'}), 'a field shown or required by a rule follows the rule')
ok(sign(eli, 'Bea', 'Pass#Word1') == 200 and 'not an operator' in refuses({}, by='Bea') and 'number 1' in why(bt(adds(entry(2, good)), 1)) and 'marked as Entered' in refuses({}, status='Verified'), 'only an operator adds the next line, not yet verified')
sign(ora, 'Ora', 'Pass#Word1')
high = entry(2, {**good, 'tp': '1.9'}, flags=['Temperature 1.9 is outside 2 to 8'], remark='Door was open')
tb = adds(entry(1, good), high)
ok(saved(bt(tb, 1)), 'good lines are saved, and flagged ones with a remark')
ok('waiting for verification' in refuses({}, 2), 'a flagged line holds up the next one')
verify = lambda who, i=1, **more: {**tb, 'entries': [{**e, 'status': 'Verified', 'verBy': who, 'verSig': {'who': who}, **more} if n == i else e for n, e in enumerate(tb['entries'])]}
ok('cannot verify it' in why(bt(verify('Eli'), 2)) and 'cannot be changed' in why(bt(verify('Ora', v=good), 2, ora)) and saved(bt(verify('Ora'), 2, ora)), 'until a second person verifies it, as it was entered')
tb = verify('Ora')
ok('cannot be changed' in why(bt({**tb, 'entries': [entry(1, {**good, 'tp': '6.0'}), tb['entries'][1]]}, 3)) and 'not removed' in why(bt({**tb, 'entries': tb['entries'][:1]}, 3)), 'saved lines are not edited or removed')
ok('marked as corrected' in refuses({}, 3, corrects=1), 'a corrected line is marked')
fixed = {**tb, 'entries': [{**tb['entries'][0], 'status': 'Corrected'}, tb['entries'][1], entry(3, {**good, 'tp': '5.5'}, corrects=1)]}
ok('and the reason' in why(bt({**fixed, 'entries': fixed['entries'][:2] + [{**fixed['entries'][2], 'corrReason': ''}]}, 3)) and 'is outside the limit' in why(bt({**fixed, 'entries': fixed['entries'][:2] + [entry(3, {**good, 'tp': '1'}, corrects=1)]}, 3)) and saved(bt(fixed, 3)), 'its correction has a reason, and is checked like any line')
tb = fixed
ok('not corrected yet' in refuses({}, 4, corrects=1), 'a line is corrected once')
tb = adds(entry(4, good), entry(5, good))
ok(saved(bt(tb, 4)) and 'is full' in refuses({}, 5), 'the book takes as many lines as the format says')
shut = lambda who, why_, r=None: {**(r or tb), 'status': 'Closed', 'closedBy': who, 'closeReason': why_, 'closeSig': {'who': who}}
sign(bea, 'Bea', 'Pass#Word1')
ok('must be verified' in why(bt(shut('Bea', 'Book full'), 5, bea)) and 'cannot be changed after' in why(bt({**tb, 'ops': ['Bea']}, 5, bea)), 'it is closed when all lines are verified, and keeps its operators')
for n in (2, 3, 4):
    tb = verify('Ora', n)
ok('is not closed, so BK-T2 cannot replace it' in why(put(eli, doc('R', 'lbBook', 'BK-T2', {**issued('BK-T2', temp), 'prev': 'BK-T'}))), 'an open logbook has no successor')
ok(saved(bt(tb, 5, ora)) and 'not been revised' in why(bt(shut('Bea', 'Format revised'), 6, bea)) and saved(bt(shut('Bea', 'Book full'), 6, bea)) and 'takes no more' in why(bt(adds(entry(6, good), status='Closed'), 7)), 'then it takes no more')
ok(saved(put(eli, doc('R', 'lbBook', 'BK-T2', {**issued('BK-T2', temp), 'prev': 'BK-T'}))), 'and is replaced by the next book')

use_fmt = {**plain, 'id': 'LF-2', 'type': 'Equipment usage', 'inter': ['prev', 'miss'], 'sched': {'freq': 'Daily', 'per': '1'}, 'cols': [col('date', 'Date', 'autod', False), col('act', 'Activity', 'sel', opts=['Analysis', 'Cleaning']), col('cl', 'Cleaned', 'yn')]}
ub = issued('BK-U', use_fmt, sched={'freq': 'Daily', 'per': '1', 'from': day(-3)})
bu = lambda r, base, token=None: why(put(token or eli, doc('R', 'lbBook', 'BK-U', r, base))) or 'saved'
ran = lambda n, act, cl, **more: entry(n, {'act': act, 'cl': cl}, **more)
ok(approved('lbRec', use_fmt) and bu(ub, 0) == 'saved' and 'Record the reason first' in bu({**ub, 'entries': [ran(1, 'Analysis', 'No')]}, 1), 'a missed scheduled activity holds up the next line')
missing = [{'key': day(-n), 'reason': 'Holiday', 'note': 'Closed', 'by': 'Eli', 'when': day(0)} for n in (3, 2, 1)]
ok('needs a reason' in bu({**ub, 'miss': [{**missing[0], 'note': ''}]}, 1) and bu({**ub, 'miss': missing, 'entries': [ran(1, 'Analysis', 'No')]}, 1) == 'saved', 'until its reason is recorded')
ub = {**ub, 'miss': missing, 'entries': [ran(1, 'Analysis', 'No')]}
ok('not followed by cleaning' in bu({**ub, 'entries': ub['entries'] + [ran(2, 'Analysis', 'Yes')]}, 2) and 'must be verified' in bu({**ub, 'entries': ub['entries'] + [ran(2, 'Cleaning', 'Yes')]}, 2), 'use without cleaning is followed by a cleaning, after the line is verified')

# designed logs
field = lambda k, label, t, sec='c', **more: {'k': k, 'sec': sec, 'label': label, 't': t, 'req': True, 'opts': [], 'src': '', 'unit': '', 'min': '', 'max': '', 'dec': '', 'exp': '', **more}
press = {'id': 'F-2', 'ver': '01', 'status': 'Draft', 'by': 'Eli', 'dept': 'Quality Assurance', 'cap': '2', 'sign': 'check', 'hist': [],
         'fields': [field('f1', 'Target', 'num', 'h', min='1', max='5'), field('f2', 'Signed at', 'auto', req=False), field('f3', 'Pressure', 'num', unit='Pa', min='10', max='45', dec='1'), field('f4', 'Doors closed', 'yn', exp='Yes'),
                    field('f5', 'Shift', 'dd', opts=['A', 'B']), field('f6', 'Seen on', 'date', req=False)]}
pl = {'id': 'ELG-2', 'fid': 'F-2', 'ver': '01', 'status': 'Active', 'by': 'Eli', 'head': {'f1': '3'}, 'entries': [], 'hist': []}
lp = lambda r, base, token=None: why(put(token or eli, doc('R', 'fdLogs', 'ELG-2', r, base))) or 'saved'
row_ = lambda n, vals=None, **more: {**line(n, f2=day(0) + ' 10:00', **{'f3': '15.0', 'f4': 'Yes', 'f5': 'A', 'f6': '', **(vals or {})}), **more}
one = lambda vals=None, **more: lp({**pl, 'entries': [row_(1, vals, **more)]}, 1)
ok(approved('fdFmts', press) and 'within its limit' in lp({**pl, 'head': {'f1': '9'}}, 0) and lp(pl, 0) == 'saved', 'a designed log is issued with a header within limits')
ok('decimal' in one({'f3': '15.05'}) and 'must be a number' in one({'f3': 'x'}) and 'complete Pressure' in one({'f3': ''}) and 'not an active value' in one({'f5': 'C'}) and 'date such as' in one({'f6': '1/2/26'}) and 'future' in one({'f6': day(9)}), 'its values must fit their field')
ok('must be flagged' in one({'f3': '8.0'}) and 'at least 10' in one({'f3': '8.0'}, flags=['Pressure 8.0 Pa is outside 10 to 45 Pa'], remark='low') and 'expected Yes' in one({'f4': 'No'}), 'and out of limits is flagged and explained')
pl['entries'] = [row_(1), row_(2)]
ok('is full' in lp({**pl, 'entries': pl['entries'] + [row_(3)]}, 1) and lp(pl, 1) == 'saved', 'the log takes as many lines as the format says')
fix = lambda nv, **more: {**pl['entries'][0], 'vals': {**pl['entries'][0]['vals'], 'f3': nv}, 'corr': [{'label': 'Pressure', 'old': '15.0', 'nv': nv, 'why': 'Misread the gauge', 'by': 'Eli', 'when': 'x', **more}]}
swap = lambda e, **more: {**pl, 'entries': [e, pl['entries'][1]], **more}
ok('recorded before' in lp(swap({**fix('16.0'), 'corr': []}), 2) and 'recorded before' in lp(swap(fix('16.0', old='14.0')), 2) and 'must be flagged' in lp(swap(fix('9.0')), 2) and lp(swap(fix('16.0')), 2) == 'saved', 'a correction keeps the first value and is checked again')
pl['entries'][0] = fix('16.0')
sign(ora, 'Ora', 'Pass#Word1'), sign(bea, 'Bea', 'Pass#Word1')
chk = lambda who, **more: {**pl['entries'][0], 'chk': {'by': who, 'when': 'x'}, **more}
ok('second person' in lp(swap(chk('Eli')), 3) and 'before it is reviewed' in lp(swap({**pl['entries'][0], 'rev': {'by': 'Bea'}}), 3, bea) and lp(swap(chk('Ora')), 3, ora) == 'saved' and 'did not record or check' in lp(swap(chk('Ora', rev={'by': 'Ora'})), 4, ora), 'a second person checks a line, and a third reviews it')
ok(lp(swap(chk('Ora', rev={'by': 'Bea', 'when': 'x'})), 4, bea) == 'saved' and 'reviewed before it is closed' in lp(swap(chk('Ora', rev={'by': 'Bea', 'when': 'x'}), status='Closed', closeWhy='Full', hist=[{'who': 'Bea', 'text': 'x'}]), 5, bea), 'and a log with open lines is not closed')

# particle monitoring
nv = {'id': 'NVPC-2', 'kind': 'nvpc', 'cond': 'In operation', 'eq': 'EQ-NONE', 'status': 'In progress', 'by': 'Eli', 'locs': {}, 'exc': '', 'dev': '', 'hist': []}
reading = lambda small, large, e, **more: {'v05': small, 'v50': large, 'e': e, 'by': 'Eli', 'when': 'x', 'corr': [], **more}
at = lambda code, **r: {**nv, 'locs': {**nv['locs'], code: {'s': 'Y', 'why': '', 'r': r}}}
pv = lambda r, base: why(put(eli, lf(r, base))) or 'saved'
ok(pv(nv, 0) == 'saved' and 'above the action level' in pv(at('L155', ini=reading(3600, 5, 'Within')), 1) and 'above the alert level' in pv(at('L141', ini=reading(300000, 5, 'Within')), 1) and 'whole numbers' in pv(at('L141', ini=reading(1.5, 5, 'Within')), 1), 'particle counts are judged by the limits of the location')
ok(pv(at('L141', ini=reading(3600, 5, 'Within')), 1) == 'saved' and 'keeps the first reading' in pv(at('L141', ini=reading(3700, 5, 'Within')), 2) and 'Every location' in pv({**at('L141', ini=reading(3600, 5, 'Within')), 'status': 'Data exported'}, 2), 'a reading is corrected with a reason, and the data exported when complete')
ok('not removed' in why(put(eli, {**lf(nv, 2), 'del': True})), 'and the record is not removed')

# cleaning and sanitization: the order of the steps
rooms = json.load(open(pathlib.Path(__file__).parent.parent / 'cleaning.json'))
now = lambda m=0: (datetime.datetime.now() + datetime.timedelta(minutes=m)).strftime('%d %b %Y %H:%M')
today = now()[:11]
sign(eli, 'Eli', 'Pass#Word1'), sign(ora, 'Ora', 'Pass#Word1'), sign(bea, 'Bea', 'Pass#Word1')
cl = {'id': 'CSR-9', 'kind': 'cln', 'fmt': 'PF008/F29.04', 'date': today, 'area': 'Line 03', 'bl': {}, 'status': 'In progress', 'by': 'Eli', 'hist': [{'when': now(), 'who': 'Eli', 'text': 'Started.'}]}


def block(record, key, ticks=0, who='Eli', **fields):
    r = rooms['rooms'][int(key.split('.')[0])]
    b = r['blocks'][int(key.split('.')[1])]
    lines = [{'when': now(), 'who': who, 'text': f"{r['room']}, {b['title']}: ticked item."} for _ in range(ticks)]
    return {**record, 'bl': {**record['bl'], key: {**record['bl'].get(key, {}), **fields}}, 'hist': record['hist'] + lines}


def stage(n, end='', by='', start=None):
    return {'n': n, 'start': start or began, 'end': end, 'by': by}


began = now()


def cv(r, base, who=None):
    answer = put(who or eli, lf(r, base))
    return 'saved' if saved(answer) else why(answer) or 'conflict'



old = {**cl, 'id': 'CSR-8', 'date': day(-1), 'bl': {'0.1': {'dis': rooms['disinfectants'][0]}}, 'status': 'Completed'}
sign(sa, 'Super administrator', 'Admin#Test2026')
ok(saved(put(sa, lf(old, 0))), 'the record of yesterday is restored by a super administrator')
ok('only be started for today' in cv({**cl, 'date': day(-9)}, 0) and cv(cl, 0) == 'saved' and 'already the cleaning record' in cv({**cl, 'id': 'CSR-10'}, 0), 'one cleaning record a day, started on that day')
ok(cv({**cl, 'kind': 'use'}, 1) != 'saved' and 'no block' in cv({**cl, 'bl': {'9.9': {'st': [stage(1)]}}}, 1) and 'cannot be taken back' in cv({**cl, 'date': day(-1)}, 1), 'its kind, date and blocks are fixed')
ok('one by one' in cv(block(cl, '0.0', 1, st=[stage(3)]), 1) and 'tick every item' in cv(block(cl, '0.0', 2, st=[stage(2, now(), 'Eli')]), 1) and 'on the day' in cv(block(cl, '0.0', 1, st=[stage(1, start=day(-1) + ' 09:00')]), 1), 'items are ticked one by one, on the day, and all of them before signing')
ok('WFI before' in cv(block(cl, '0.1', 1, st=[stage(1)], dis=rooms['disinfectants'][1], dlot='DS-1'), 1) and 'confirm first' in cv(block(cl, '0.2', 1, st=[stage(1)], pre=''), 1) and 'other cleaning of the room' in cv(block(cl, '0.8', 1, st=[stage(1)]), 1) and 'finish stage 1' in cv(block(cl, '0.3', 6, st=[stage(5), stage(1)]), 1), 'no disinfection before WFI, no LAF with the lights on, no floor before the rest, no second stage before the first')
cl = block(cl, '0.0', 3, st=[stage(3)])
ok(cv(cl, 1) == 'saved' and 'not waiting for a check' in cv(block(cl, '0.0', chk={'by': 'Ora', 'when': now()}), 2, ora) and 'cannot be changed' in cv(block(cl, '0.0', st=[stage(2)]), 2), 'ticked items stay, and are checked after signing')
cl = block(cl, '0.0', st=[stage(3, now(), 'Eli')])
ok(cv(cl, 2) == 'saved' and 'cannot check it' in cv(block(cl, '0.0', chk={'by': 'Eli', 'when': now()}), 3), 'the person who cleaned does not check it')
dis = lambda agent, **more: block(cl, '0.1', 1, st=[stage(1)], dis=agent, **more)
ok('batch number' in cv(dis(rooms['disinfectants'][1], dlot=''), 3) and 'batch number' in cv(dis('Water', dlot='DS-1'), 3) and 'Rotate' in cv(dis(rooms['disinfectants'][0], dlot='DS-1', disWhy='same'), 3), 'the disinfectant is on the list, with its batch, and rotated')
cl = dis(rooms['disinfectants'][0], dlot='DS-1', disWhy='The other two are not in stock')
ok(cv(cl, 3) == 'saved' and 'at the start' in cv(block(cl, '0.1', dlot='DS-2'), 4), 'or used again with a reason, and then not changed')
cl = block(cl, '0.0', chk={'by': 'Ora', 'when': now()})
ok(cv(cl, 4, ora) == 'saved' and 'already checked' in cv(block(cl, '0.0', st=[stage(3, now(5), 'Eli')]), 5) and 'cannot be taken back' in cv({**cl, 'bl': {}}, 5), 'a checked block is closed')
no = {'why': 'Not in use, under maintenance', 'by': 'Eli', 'when': now()}
ok('Area cleaning is always done' in cv(block(cl, '1.0', na=no), 5) and 'give the reason' in cv(block(cl, '0.4', na={**no, 'why': 'x'}), 5) and cv(block(cl, '0.4', na=no), 5) == 'saved', 'only equipment is not applicable, with a reason')
cl = block(cl, '0.4', na=no)
ok('is completed when every block' in cv({**cl, 'status': 'Completed'}, 6), 'and an open record is not completed')
base = 6
for i in range(7):  # the rest of the record, room by room, as the app saves it
    for j, b in enumerate(rooms['rooms'][i]['blocks']):
        key = f'{i}.{j}'
        x = cl['bl'].get(key, {})
        if x.get('chk') or x.get('na'):
            continue
        cl = block(cl, key, b['items'] * b['stages'] - len(x.get('st', [])), st=[stage(b['items'], now(), 'Eli') for _ in range(b['stages'])], **({'pre': 'Yes'} if b['confirm'] else {}),
                   **({'dis': rooms['disinfectants'][1], 'dlot': 'DS-1'} if b['t'] == 'dis' and not x else {}))
        a = cv(cl, base)
        cl = block(cl, key, chk={'by': 'Ora', 'when': now()})
        last = i == 6 and b['t'] == 'fin'
        c = cv({**cl, 'status': 'Completed'} if last else cl, base + 1, ora)
        base += 2
        if (a, c) != ('saved', 'saved'):
            ok(False, f'{key}: {a} / {c}')
ok(cv({**cl, 'status': 'Completed', 'by': 'Ora'}, base, ora) != 'saved' and next(json.loads(d['j'])['status'] for d in call('GET', '/docs?since=0', token=sa)[1]['docs'] if d['id'] == 'R~lfRecs~CSR-9') == 'Completed', 'all 42 blocks in order complete the record')

# lines stopped by a rule: one row per note, also from a tab opened before that
stop = lambda who, text: {'when': day(0), 'book': 'BK-T', 'who': who, 'kind': 'Rule', 'text': text}
stops = lambda: sorted(json.loads(d['j'])['text'] for d in call('GET', '/docs?since=0', token=sa)[1]['docs'] if d['k'] == 'lbBlk' and d['t'] == 'L')
ok(saved(put(eli, doc('V', 'lbBlk', '', [stop('Eli', 'a')]))) and saved(put(ora, doc('V', 'lbBlk', '', [stop('Ora', 'b')]))) and saved(put(eli, doc('V', 'lbBlk', '', [stop('Eli', 'a'), stop('Ora', 'x'), stop('Eli', 'a'), stop('Eli', 'c µ')]))), 'old tabs still save their stopped lines')
ok(stops() == ['a', 'a', 'b', 'c µ'], "each keeps its own notes, and nobody writes someone else's")

ok(put(ann, doc('R', 'dvRecs', 'X', '{bad'))[0] == 400, 'invalid JSON is refused')
ok(put(ann, {**doc('R', 'dvRecs', 'X', {}), 'k': 'rmUsers'})[0] == 400, 'a row whose ID and collection differ is refused')

before = call('GET', '/docs?since=0', token=sa)[1]['seq']
with concurrent.futures.ThreadPoolExecutor(8) as pool:
    same = list(pool.map(lambda i: put(ann, doc('R', 'dvRecs', 'RACE', {'status': 'Draft', 'i': i})), range(16)))
    many = list(pool.map(lambda i: put(ann, doc('R', 'dvRecs', f'P-{i}', {'status': 'Draft', 'i': i})), range(40)))
ok(sum(map(bool, map(saved, same))) == 1 and sum(map(bool, map(refused, same))) == 15, 'of 16 simultaneous writes to one record, one is saved and 15 are told')
ok(all(map(saved, many)) and call('GET', '/docs?since=0', token=sa)[1]['seq'] == before + 41, '40 simultaneous records are all saved, numbered without gaps')
part = json.dumps({'data': 'x' * 192000})
big = put(ann, *[doc('R', 'fsBin', f'F-{i}', part) for i in range(30)])
ok(saved(big) and len(big[1]['docs']) == 30, 'a 6 MB batch of file parts is saved')

ok(call('POST', '/reset-request', {'login': 'ann'})[0] == 200 and call('POST', '/reset-request', {'login': 'nobody'})[0] == 200, 'reset requests give the same answer for known and unknown IDs')
call('POST', '/reset-request', {'login': 'ann'})
call('POST', '/reset-request', {'login': 'ann'})
ok(call('POST', '/reset-request', {'login': 'ann'})[0] == 429, 'at most three reset requests a day')
ok(call('POST', '/mail', {}, sa)[0] == 503, 'email is reported as not set up')

ok(saved(put(sa, doc('R', 'rmUsers', 'ann', {**user('ann', 'initiator'), 'active': False}, 1))) and call('GET', '/docs?since=0', token=ann)[0] == 401, 'deactivating an account ends its session')
call('DELETE', '/session', token=ida)
ok(call('GET', '/docs?since=0', token=ida)[0] == 401, 'signing out ends the session')
for _ in range(5):
    sign_in('ida', 'wrong')
ok(sign_in('ida', 'Pass#Word1')[0] == 423, 'five wrong passwords lock the login ID')

# nobody knows the superadmin password: a file in the private folder gives a new temporary one, once
ask = os.path.join(os.path.dirname(sys.argv[2]), 'eqms-reset-superadmin.txt')
docs_now = lambda t: {d['id']: d for d in call('GET', '/docs?since=0', token=t)[1]['docs']}
was = docs_now(sa)
acct = was['R~rmUsers~superadmin']
lock = was.get('V~uaLock')
name = json.loads(acct['j'])['name']
saved(put(sa, doc('V', 'uaLock', '', {name: {'when': 'x'}, 'Someone': {'when': 'x'}}, lock['v'] if lock else 0)))
for _ in range(6):
    locked = sign_in('superadmin', 'wrong')
ok(locked[0] == 423, 'the superadmin is locked')
open(ask, 'w').close()
with concurrent.futures.ThreadPoolExecutor(8) as pool:
    health = list(pool.map(lambda i: call('GET', '/health')[0], range(16)))
ok(set(health) == {200} and not os.path.exists(ask), 'the file is used and removed')
fresh = re.search(r'Temporary password: (\S+)', open(sys.argv[2]).read())[1]
ok(fresh != first and call('GET', '/docs?since=0', token=sa)[0] == 401, 'a new password, and the open sessions end')
got = sign_in('superadmin', fresh)
ok(got[0] == 200, 'the new password works at once, although the account was locked')
now = docs_now(got[1]['token'])
u = json.loads(now['R~rmUsers~superadmin']['j'])
ok(u['mustChange'] and now['R~rmUsers~superadmin']['v'] == acct['v'] + 1 and u['hist'][-1]['text'].startswith('Password reset by the owner'), 'reset once, in the history, and it must be changed')
ok(list(json.loads(now['V~uaLock']['j'])) == ['Someone'], 'other locked accounts stay locked')
changed = {k for k in now if k not in was or was[k]['v'] != now[k]['v']}
ok(all(k in ('R~rmUsers~superadmin', 'V~uaLock') or k.startswith('L~uaLog~') for k in changed) and set(was) <= set(now), 'no other record changed')
call('GET', '/health')
ok(sign_in('superadmin', fresh)[0] == 200, 'without the file nothing is reset')
print('FAILED: %d' % failed)
sys.exit(bool(failed))
