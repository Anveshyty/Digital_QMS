#!/usr/bin/env python3
"""Checks the record store API on a TEST copy with an empty database. It creates accounts and records.

    python3 server/test/api_test.py http://localhost:8099 path/to/eqms-first-password.txt
"""
import concurrent.futures
import hashlib
import json
import re
import sys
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
ok(saved(put(ann, doc('R', 'dvRecs', 'DEV-1', {**text, 'status': 'Review'}, 1))), 'an update is saved')
stale = put(sa, doc('R', 'dvRecs', 'DEV-1', {**text, 'status': 'Closed'}, 1))
ok(refused(stale) and json.loads(stale[1]['conflicts'][0]['j'])['status'] == 'Review', 'a change based on an old version is refused and the newer one returned')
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

lb = {'id': 'LB-1', 'ver': '1.0', 'status': 'QA approval', 'by': 'Ann', 'qa': '', 'hist': [{'who': 'Ann', 'text': 'Drafted'}]}
ok(saved(put(ann, doc('R', 'cbProt', 'LB-1', lb))), 'an author saves a draft')
good = {**lb, 'status': 'Effective', 'qa': 'Quinn', 'hist': lb['hist'] + [{'who': 'Quinn', 'text': 'Approved'}]}
ok('Quinn' in why(put(ann, doc('R', 'cbProt', 'LB-1', good, 1))), "a user cannot approve in someone else's name")
ok('permission' in why(put(ann, doc('R', 'cbProt', 'LB-1', {**good, 'qa': 'Ann', 'hist': lb['hist']}, 1))), 'a user without the QA permission cannot give the QA approval')
ok('signature' in why(put(ike, doc('R', 'cbProt', 'LB-1', {**lb, 'status': 'Effective'}, 1))), 'a record cannot be made effective without a signature')
ok('signature' in why(put(quinn, doc('R', 'cbProt', 'LB-1', good, 1))), 'a QA approver must sign, too')
ok(sign(quinn, 'Quinn', 'wrong') == 401 and refused(put(quinn, doc('R', 'cbProt', 'LB-1', good, 1))), 'a wrong password does not sign')
ok(refused(put(quinn, log('Quinn', 1))), 'a signature cannot be written to the log without a password check')
ok(sign(quinn, 'Quinn', 'Pass#Word1') == 200 and refused(put(ike, doc('R', 'cbProt', 'LB-1', good, 1))), "a signature does not work in someone else's session")
ok(saved(put(quinn, doc('R', 'cbProt', 'LB-1', good, 1), log('Quinn', 2))), 'after signing, the approval and its log entry are saved')
ok(refused(put(quinn, log('Quinn', 3))), 'one password check gives one signature')
ok(refused(put(quinn, doc('L', 'alSigLog', '2', {'kind': 'Signed', 'who': 'Quinn', 'text': 'x'}, 1))), 'a signature in the log cannot be changed')
own = {**lb, 'id': 'LB-2', 'by': 'Quinn', 'hist': []}
ok(saved(put(quinn, doc('R', 'cbProt', 'LB-2', own))) and 'author' in why(put(quinn, doc('R', 'cbProt', 'LB-2', {**own, 'status': 'Effective', 'qa': 'Quinn'}, 1))), 'an author cannot approve their own record')
ok('permission' in why(put(dee, doc('R', 'jds', 'JD-1', {'id': 'JD-1', 'prep': 'Ann', 'qa': 'Dee'}))), 'a department approver cannot give the QA approval')
ok(sign(dee, 'Dee', 'Pass#Word1') == 200 and saved(put(dee, doc('R', 'jds', 'JD-1', {'id': 'JD-1', 'prep': 'Ann', 'dh': 'Dee'}))), 'but signs for the department')
ok(sign(ike, 'Quinn', 'Pass#Word1') == 200 and saved(put(ike, doc('R', 'bpBatch', 'B-1', {'id': 'B-1', 'steps': [{'done': {'by': 'Ike', 'ver': {'by': 'Quinn'}}}]}))), 'a second person signs at the same screen')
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

ok(put(ann, doc('R', 'dvRecs', 'X', '{bad'))[0] == 400, 'invalid JSON is refused')
ok(put(ann, {**doc('R', 'dvRecs', 'X', {}), 'k': 'rmUsers'})[0] == 400, 'a row whose ID and collection differ is refused')

before = call('GET', '/docs?since=0', token=sa)[1]['seq']
with concurrent.futures.ThreadPoolExecutor(8) as pool:
    same = list(pool.map(lambda i: put(ann, doc('R', 'dvRecs', 'RACE', {'i': i})), range(16)))
    many = list(pool.map(lambda i: put(ann, doc('R', 'dvRecs', f'P-{i}', {'i': i})), range(40)))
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
print('FAILED: %d' % failed)
sys.exit(bool(failed))
