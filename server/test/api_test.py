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


ok(saved(put(sa, doc('R', 'rmRoles', 'admin', {'id': 'admin', 'perms': {'admin': True}}), doc('R', 'rmRoles', 'initiator', {'id': 'initiator', 'perms': {'view': True}}),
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
