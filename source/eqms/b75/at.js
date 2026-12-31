// ===== b75: audit trail review, unusual entries and the audit trail report
awMon() { return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; }
awT(v) { const m = String(v || '').match(/^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4}),?(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?/); if (!m) return null; const i = this.awMon().indexOf(m[2]); if (i < 0) return null; const d = new Date(+m[3], i, +m[1], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0); return isNaN(d.getTime()) ? null : d; }
awIso(v) { const p = String(v || '').split('-'); if (p.length !== 3 || p[0].length !== 4) return null; const d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d.getTime()) ? null : d; }
awIsoOf(d) { const two = (n) => ('0' + n).slice(-2); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
awDay(d) { const x = new Date(d.getTime()); x.setHours(0, 0, 0, 0); return x; }
awModOf(e) {
if (e && e.mod) return e.mod;
const r = String((e && e.record) || '');
const P = [[/^DEV-/, 'Deviations'], [/^INV-/, 'Investigations'], [/^CAPA-/, 'CAPA'], [/^CC-/, 'Change control'], [/^OOS-/, 'Out of specification'], [/^TPL-/, 'Document templates'], [/^(SOP|POL|SPC|STP|BMR|BPR|FMT|APP|PRT|RPT|QA)-/, 'DMS'], [/^(User |Sign-in|EMP-)/, 'Users and roles']];
const f = P.find((p) => p[0].test(r)); return f ? f[1] : 'Other';
}
awSeedRules() {
const R = (id, name, sev, p) => Object.assign({ id, name, sev, live: true, ver: 1, by: 'eQMS (delivered rule set)', when: '29 Dec 2026', hist: [{ when: '29 Dec 2026 10:00', who: 'eQMS', text: 'Version 1 delivered with build b75. Confirm the thresholds with QA before GMP use; each change is approved by a QA approver.' }] }, p || {});
return [
R('AT-R01', 'Repeated refused actions', 'High', { n: 3, m: 15 }),
R('AT-R02', 'Failed sign-in, failed signature password or locked account', 'High'),
R('AT-R03', 'Changes outside working hours', 'Medium', { from: '07:00', to: '20:00', wk: true }),
R('AT-R04', 'Deletion or removal', 'High'),
R('AT-R05', 'Role, permission or account change', 'Medium'),
R('AT-R06', 'Many changes by one person in a short time', 'Medium', { n: 10, m: 10 }),
R('AT-R07', 'Self-approval', 'High'),
R('AT-R08', 'Entry out of time order (possible clock change or backdating)', 'High'),
R('AT-R09', 'Many exports, downloads or prints by one person in a day', 'Low', { n: 5 }),
R('AT-R10', 'Action by an external, inactive or unknown account', 'High')
];
}
awRulesNow() { const a = this.state.awRules; return Array.isArray(a) && a.length ? a : this.awSeedRules(); }
awRuleText(r) {
const T = {
'AT-R01': 'The same person has ' + (r.n || 3) + ' or more refused (Blocked) actions within ' + (r.m || 15) + ' minutes.',
'AT-R02': 'A failed sign-in, a signature with a wrong password, or an account locked after failed attempts.',
'AT-R03': 'A change, signature, approval or deletion by a person before ' + (r.from || '07:00') + ' or after ' + (r.to || '20:00') + (r.wk ? ', or on a Saturday or Sunday.' : '.'),
'AT-R04': 'A record, file, line or entry was deleted, removed or voided.',
'AT-R05': 'A role, permission, account status, unlock or password reset was changed.',
'AT-R06': 'The same person made ' + (r.n || 10) + ' or more changes within ' + (r.m || 10) + ' minutes.',
'AT-R07': 'The person who created a record later approved the same record.',
'AT-R08': 'An entry carries a time more than one minute earlier than the entry recorded before it.',
'AT-R09': 'The same person made ' + (r.n || 5) + ' or more exports, downloads or prints on one day.',
'AT-R10': 'An external account (auditor or inspector) changed something, or an inactive or unknown account acted.'
};
return T[r.id] || '';
}
awFind(all) {
const rules = {}; this.awRulesNow().forEach((r) => { rules[r.id] = r; });
const on = (id) => rules[id] && rules[id].live !== false;
const users = this.state.rmUsers || [];
const L = (all || []).map((e, i) => ({ e, i, t: this.awT(e.when), who: String(e.who || ''), act: String(e.action || ''), mod: this.awModOf(e), ch: String(e.change || '') }));
const out = []; const seen = {};
const add = (rid, x, why, n) => { const R = rules[rid]; const key = rid + '|' + x.e.when + '|' + x.who + '|' + (x.e.record || '') + '|' + x.act; if (seen[key]) return; seen[key] = 1; out.push({ key, rule: rid, name: R.name, sev: R.sev, when: x.e.when, t: x.t, who: x.who, level: x.e.level || '', record: x.e.record || '', mod: x.mod, action: x.act, change: x.ch, why, n: n || 1 }); };
const sys = (x) => /^(System|eQMS)/.test(x.who) || x.e.level === 'Automatic';
const CHG = ['Created', 'Edited', 'Modified', 'Deleted', 'Approved', 'Signed', 'Issued', 'Returned', 'Rejected', 'Role changed'];
const hm = (v, d) => { const m = String(v || '').match(/^(\d{1,2}):(\d{2})$/); return m ? (+m[1]) * 60 + (+m[2]) : d; };
const groups = (list, n, w, rid, txt) => { const by = {}; list.forEach((x) => { (by[x.who] = by[x.who] || []).push(x); }); Object.keys(by).forEach((u) => { const a = by[u].slice().sort((p, q) => p.t - q.t); let i = 0; while (i < a.length) { let j = i; while (j + 1 < a.length && a[j + 1].t - a[i].t <= w) j++; if (j - i + 1 >= n) { add(rid, a[i], txt(j - i + 1, u, a[i].e.when, a[j].e.when), j - i + 1); i = j + 1; } else i++; } }); };
if (on('AT-R01')) { const R = rules['AT-R01']; groups(L.filter((x) => x.act === 'Blocked' && x.t), Math.max(2, +R.n || 3), Math.max(1, +R.m || 15) * 60000, 'AT-R01', (k, u, a, b) => k + ' refused actions by ' + u + ' from ' + a + ' to ' + b + '.'); }
if (on('AT-R02')) L.forEach((x) => { if (x.act === 'Failed sign-in') add('AT-R02', x, 'Failed sign-in.'); else if (/password is not correct|signature failed|now locked|locked after|account locked/i.test(x.ch)) add('AT-R02', x, /locked/i.test(x.ch) ? 'Account locked after failed attempts.' : 'Signature or download refused for a wrong password.'); });
if (on('AT-R03')) { const R = rules['AT-R03']; const a = hm(R.from, 420); const b = hm(R.to, 1200); const dn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
L.forEach((x) => { if (!x.t || sys(x) || CHG.indexOf(x.act) < 0) return; const mm = x.t.getHours() * 60 + x.t.getMinutes(); const wkd = x.t.getDay() === 0 || x.t.getDay() === 6; const late = mm < a || mm >= b; if (late || (R.wk && wkd)) add('AT-R03', x, x.act + ' ' + (late ? 'at ' + String(x.e.when).slice(12, 17) + ', outside working hours ' + (R.from || '07:00') + ' to ' + (R.to || '20:00') : 'within working hours') + (R.wk && wkd ? ', on a ' + dn[x.t.getDay()] : '') + '.'); }); }
if (on('AT-R04')) L.forEach((x) => { if (x.act === 'Blocked') return; if (x.act === 'Deleted' || (/\b(deleted|removed|voided|purged)\b/i.test(x.ch) && !/cannot|not allowed|no level can|tried to|nothing was/i.test(x.ch))) add('AT-R04', x, 'Something was deleted or removed: ' + x.ch.slice(0, 120)); });
if (on('AT-R05')) L.forEach((x) => { if (x.act === 'Blocked') return; if (x.act === 'Role changed' || /\b(permission|roles? (given|taken away|changed)|unlocked|deactivated|made inactive|active again|password (was )?reset|reset the password)\b/i.test(x.ch)) add('AT-R05', x, 'Access changed: ' + x.ch.slice(0, 120)); });
if (on('AT-R06')) { const R = rules['AT-R06']; groups(L.filter((x) => x.t && !sys(x) && CHG.indexOf(x.act) >= 0), Math.max(3, +R.n || 10), Math.max(1, +R.m || 10) * 60000, 'AT-R06', (k, u, a, b) => k + ' changes by ' + u + ' from ' + a + ' to ' + b + '.'); }
if (on('AT-R07')) L.forEach((x) => { if (x.act !== 'Approved' || !x.e.record || sys(x)) return; const c = L.find((y) => y.i > x.i && y.act === 'Created' && y.who === x.who && y.e.record === x.e.record); if (c) add('AT-R07', x, x.who + ' created ' + x.e.record + ' on ' + c.e.when + ' and approved it on ' + x.e.when + '.'); });
if (on('AT-R08')) for (let i = 0; i + 1 < L.length; i++) { const a = L[i]; const b = L[i + 1]; if (a.t && b.t && a.t.getTime() < b.t.getTime() - 60000) add('AT-R08', a, 'Recorded at ' + a.e.when + ', earlier than the entry recorded before it (' + b.e.when + ').'); }
if (on('AT-R09')) { const R = rules['AT-R09']; const n = Math.max(2, +R.n || 5); const by = {}; L.filter((x) => x.t && x.act !== 'Blocked' && /\b(downloaded|exported|printed|opened for print|export as)\b/i.test(x.ch)).forEach((x) => { const k = x.who + '|' + String(x.e.when).slice(0, 11); (by[k] = by[k] || []).push(x); }); Object.keys(by).forEach((k) => { const a = by[k]; if (a.length >= n) { const f = a[a.length - 1]; add('AT-R09', f, a.length + ' exports or downloads by ' + f.who + ' on ' + String(f.e.when).slice(0, 11) + '.', a.length); } }); }
if (on('AT-R10')) L.forEach((x) => { if (sys(x) || x.e.level === 'Not signed in' || x.act === 'Failed sign-in') return; const u = users.find((q) => q.name === x.who); if (u && u.dept === 'External' && CHG.indexOf(x.act) >= 0) add('AT-R10', x, 'External account ' + x.who + ' ' + x.act.toLowerCase() + ' a record.'); else if (u && !u.active) add('AT-R10', x, x.who + ' is an inactive account.'); else if (!u && x.who !== 'Not signed in') add('AT-R10', x, x.who + ' is not an account in User accounts.'); });
return out.sort((p, q) => (q.t ? q.t.getTime() : 0) - (p.t ? p.t.getTime() : 0));
}
awScopeOk(f, scope, a, b) { if (scope && scope !== 'All modules' && f.mod !== scope) return false; if (!f.t) return !a && !b; const d = this.awDay(f.t); if (a && d < a) return false; if (b && d > b) return false; return true; }
awPut(q) { const g = this.axLastSig; if (g && typeof q.awMsg === 'string' && !/^Blocked/.test(q.awMsg)) { this.axLastSig = null; q.awMsg = q.awMsg + ' Signed electronically by ' + g.who + ' on ' + g.stamp + ': ' + g.meaning + '.'; q.alSigLog = (this.state.alSigLog || []).concat([{ when: g.stamp, who: g.who, mod: 'Audit trail', kind: 'Signed', text: g.meaning + '. ' + q.awMsg.slice(0, 140) }]); } this.setState(q); }
awVals(c) {
const { actor, can } = c; const all = c.audAll || []; const s = this.state;
const ok = 'background:#D9F0E1;color:#14562F'; const warn = 'background:#FBEBD3;color:#7A3A06'; const info = 'background:#DEE8F6;color:#1F4478'; const grey = 'background:#E6ECE9;color:#3E4B47'; const crit = 'background:#F8DAD5;color:#8A2E12';
const chipSel = 'background:#DCEEEA;color:#0A4F43;border-color:#0E6B5B';
const sevSt = (v) => (v === 'High' ? crit : (v === 'Medium' ? warn : info));
const tab = s.awTab || 'ent'; const tx = this.awTxt || (this.awTxt = {});
const say = (m, good) => this.awPut({ awMsg: m, awOk: good !== false });
const block = (m) => say('Blocked. ' + m, false);
const flags = this.awFind(all); const D = {}; (s.awFlg || []).forEach((d) => { D[d.key] = d; });
const open = flags.filter((f) => !D[f.key]);
const today = this.awDay(new Date()); const fmt = (d) => this.lbFmt(d);
const internal = !!actor && actor.dept !== 'External';
const rev = s.alRev || [];
const mods = ['All modules'].concat(Array.from(new Set(this.alAudMods().concat(all.map((e) => this.awModOf(e))))).sort());
const opts = (arr, cur, ph) => [{ value: '', label: ph, selected: !cur }].concat(arr.map((v) => ({ value: v, label: v, selected: v === cur })));
const out = {};
out.awTabs = [['ent', 'Entries'], ['flg', 'Unusual entries' + (open.length ? ' (' + open.length + ' open)' : '')], ['rev', 'Audit trail review'], ['rules', 'Detection rules'], ['rpt', 'Audit trail report']].map((x) => ({ label: x[1], style: tab === x[0] ? chipSel : '', go: () => { this.setState({ awTab: x[0], awMsg: '' }); } }));
Object.assign(out, { awIsEnt: tab === 'ent', awIsFlg: tab === 'flg', awIsRev: tab === 'rev', awIsRules: tab === 'rules', awIsRpt: tab === 'rpt', awHasMsg: !!s.awMsg, awMsgText: s.awMsg || '', awMsgStyle: s.awOk === false ? warn : ok });
// ---- unusual entries
const F = s.awF || {};
const fl = flags.filter((f) => (!F.sev || f.sev === F.sev) && (!F.rule || f.rule === F.rule) && (F.st === 'All' ? true : (F.st === 'Dispositioned' ? !!D[f.key] : !D[f.key])));
const selF = flags.find((f) => f.key === F.key) || null;
out.awFlgTiles = [{ label: 'Unusual entries found', value: String(flags.length), color: '' }, { label: 'Open', value: String(open.length), color: open.length ? 'color:#7A3A06' : 'color:#0E6B5B' }, { label: 'High severity open', value: String(open.filter((f) => f.sev === 'High').length), color: open.some((f) => f.sev === 'High') ? 'color:#8A2E12' : '' }, { label: 'Justified', value: String(flags.filter((f) => D[f.key] && D[f.key].disp === 'Justified').length), color: '' }, { label: 'Raised as a deviation', value: String(flags.filter((f) => D[f.key] && D[f.key].disp === 'Raised as a deviation').length), color: '' }];
out.awSevOpts = opts(['High', 'Medium', 'Low'], F.sev || '', 'All severities');
out.awStOpts = [['', 'Open'], ['Dispositioned', 'Dispositioned'], ['All', 'All']].map((x) => ({ value: x[0], label: x[1], selected: (F.st || '') === x[0] }));
out.awRuleOpts = [{ value: '', label: 'All rules', selected: !F.rule }].concat(this.awRulesNow().map((r) => ({ value: r.id, label: r.id + ' ' + r.name, selected: F.rule === r.id })));
out.awSetSev = (e) => { this.setState({ awF: Object.assign({}, this.state.awF || {}, { sev: e.target.value }) }); };
out.awSetSt = (e) => { this.setState({ awF: Object.assign({}, this.state.awF || {}, { st: e.target.value }) }); };
out.awSetRule = (e) => { this.setState({ awF: Object.assign({}, this.state.awF || {}, { rule: e.target.value }) }); };
out.awFlgNone = fl.length === 0; out.awFlgCount = 'Showing ' + fl.length + ' of ' + flags.length + ' unusual entries. Entries are checked by the detection rules each time the trail is shown; nothing in the trail is changed.';
out.awFlgRows = fl.map((f) => { const d = D[f.key]; return { when: f.when, who: f.who, rec: f.record || '-', rule: f.rule + ' ' + f.name, sev: f.sev, sevStyle: sevSt(f.sev), why: f.why, change: f.change, status: d ? (d.disp === 'Justified' ? 'Justified' : 'Deviation ' + d.dev) : 'Open', stStyle: d ? (d.disp === 'Justified' ? ok : info) : warn, by: d ? d.id + ' by ' + d.by + ', ' + d.at + ': ' + d.note : '', box: selF && selF.key === f.key ? 'border-color:#0E6B5B;background:#F2F8F6' : '', go: () => { this.awTxt = {}; this.setState({ awF: Object.assign({}, this.state.awF || {}, { key: f.key }), awMsg: '' }); } }; });
out.awSelShow = !!selF; out.awSelOpen = !!selF && !D[selF.key];
out.awSelHead = selF ? selF.rule + ' ' + selF.name + ' · ' + selF.sev : ''; out.awSelSevStyle = selF ? sevSt(selF.sev) : '';
out.awSelLine = selF ? selF.when + ' · ' + selF.who + (selF.level ? ' (' + selF.level + ')' : '') + ' · ' + (selF.record || 'no record') + ' · ' + selF.mod + ' · ' + selF.action : '';
out.awSelWhy = selF ? selF.why : ''; out.awSelChange = selF ? selF.change : '';
out.awSelDone = selF && D[selF.key] ? D[selF.key].id + ': ' + D[selF.key].disp + (D[selF.key].dev ? ' (' + D[selF.key].dev + ')' : '') + ' by ' + D[selF.key].by + ' on ' + D[selF.key].at + '. ' + D[selF.key].note : '';
out.awSelDoneShow = !!out.awSelDone;
out.awDispOpts = opts(['Justified', 'Raised as a deviation'], F.disp || '', 'Select the disposition');
out.awSetDisp = (e) => { this.setState({ awF: Object.assign({}, this.state.awF || {}, { disp: e.target.value }) }); };
out.awDevVal = tx.dev || ''; out.awSetDev = (e) => { this.awTxt.dev = e.target.value; };
out.awNoteVal = tx.note || ''; out.awSetNote = (e) => { this.awTxt.note = e.target.value; };
out.awDispose = () => {
const f = flags.find((q) => q.key === (this.state.awF || {}).key); const F2 = this.state.awF || {};
if (!actor) return;
if (!internal || !(can(actor, 'review') || can(actor, 'approveQa'))) { block(actor.name + ' cannot disposition unusual entries. It needs the Review or QA approver permission and an internal account.'); return; }
if (!f) { block('Select the unusual entry.'); return; }
if (D[f.key]) { block('This entry was already dispositioned in ' + D[f.key].id + '. A disposition cannot be changed.'); return; }
if (f.who === actor.name) { block('The entry is an action of ' + actor.name + '. Another reviewer must disposition it (no review of your own actions).'); return; }
if (!F2.disp) { block('Select the disposition: Justified or Raised as a deviation.'); return; }
const dv = String(this.awTxt.dev || '').trim().toUpperCase();
if (F2.disp === 'Raised as a deviation') { if (!dv) { block('Enter the deviation that carries this finding.'); return; } if (!(s.dvRecs || []).some((x) => x.id === dv)) { block(dv + ' is not a deviation in Deviations. Raise it there first.'); return; } }
const nt = String(this.awTxt.note || '').trim(); if (nt.length < 15) { block('Write the justification or the finding, at least 15 characters.'); return; }
if (f.sev === 'High' && F2.disp === 'Justified' && !/[A-Z]{2,}-\d|evidence|record|log|ticket|approved|confirmed/i.test(nt)) { block('A High severity entry is justified only with the evidence: name the record, log or approval that explains it.'); return; }
const sg = this.axSign(actor, 'Reviewed and found suitable', true, (m, g) => say(m, g)); if (!sg) return;
const nx = s.awNext || 1; const id = this.yrId('ATF', this.b6Pad(nx, 3));
this.awTxt = {};
this.awPut({ awFlg: (s.awFlg || []).concat([{ id, key: f.key, rule: f.rule, sev: f.sev, when: f.when, actor: f.who, record: f.record, mod: f.mod, action: f.action, why: f.why, disp: F2.disp, dev: F2.disp === 'Raised as a deviation' ? dv : '', note: nt, by: actor.name, at: sg.when, meaning: sg.meaning, comment: sg.comment }]), awNext: nx + 1, awF: Object.assign({}, F2, { disp: '' }), awMsg: id + ': unusual entry ' + f.rule + ' of ' + f.who + (f.record ? ' on ' + f.record : '') + ' (' + f.when + ') dispositioned as ' + (F2.disp === 'Justified' ? 'justified' : 'raised as deviation ' + dv) + ' by ' + actor.name + '.', awOk: true });
};
// ---- periodic review
const R = s.awR || {};
const ra = this.awIso(R.from); const rb = this.awIso(R.to); const scope = R.scope || '';
const inScope = (e) => { if (scope && scope !== 'All modules' && this.awModOf(e) !== scope) return false; const t = this.awT(e.when); if (!t) return false; const d = this.awDay(t); return (!ra || d >= ra) && (!rb || d <= rb); };
const rEnt = scope && ra && rb ? all.filter(inScope) : [];
const rFl = scope && ra && rb ? flags.filter((f) => this.awScopeOk(f, scope, ra, rb)) : [];
const rOpen = rFl.filter((f) => !D[f.key]); const rDev = Array.from(new Set(rFl.filter((f) => D[f.key] && D[f.key].dev).map((f) => D[f.key].dev)));
const lastOf = (m) => rev.filter((r) => r.mod === m || (m !== 'All modules' && r.mod === 'All modules')).slice().sort((p, q) => { const a = this.awT(p.to); const b = this.awT(q.to); return (a ? a.getTime() : 0) - (b ? b.getTime() : 0); }).slice(-1)[0];
const lastR = scope ? lastOf(scope) : null;
out.awScopeOpts = opts(mods, scope, 'Select the scope');
out.awSetScope = (e) => { const v = e.target.value; const l = v ? lastOf(v) : null; const lt = l ? this.awT(l.to) : null; const nf = lt ? new Date(lt.getTime() + 86400000) : null; this.setState({ awR: Object.assign({}, this.state.awR || {}, { scope: v, from: nf ? this.awIsoOf(nf) : ((this.state.awR || {}).from || ''), to: (this.state.awR || {}).to || this.awIsoOf(today) }) }); };
out.awRFrom = R.from || ''; out.awRTo = R.to || '';
out.awSetRFrom = (e) => { this.setState({ awR: Object.assign({}, this.state.awR || {}, { from: e.target.value }) }); };
out.awSetRTo = (e) => { this.setState({ awR: Object.assign({}, this.state.awR || {}, { to: e.target.value }) }); };
out.awRNoteVal = tx.rnote || ''; out.awSetRNote = (e) => { this.awTxt.rnote = e.target.value; };
out.awRLast = scope ? (lastR ? 'Last review of ' + (lastR.mod === scope ? scope : scope + ' (inside a review of all modules)') + ': ' + lastR.id + ', ' + lastR.from + ' to ' + lastR.to + ', by ' + lastR.by + '.' : 'No earlier review of ' + scope + '. Start the period at the first entry or the go-live date.') : 'Select the scope to see the last review.';
out.awRPrevShow = !!(scope && ra && rb);
out.awRPrev = [{ label: 'Entries in the period', value: String(rEnt.length) }, { label: 'Signatures and approvals', value: String(rEnt.filter((e) => e.action === 'Signed' || e.action === 'Approved').length) }, { label: 'Refused actions', value: String(rEnt.filter((e) => e.action === 'Blocked').length) }, { label: 'Unusual entries', value: String(rFl.length) }, { label: 'Still open', value: String(rOpen.length) }];
out.awROut = rOpen.length ? 'Outcome not available: ' + rOpen.length + ' unusual entr' + (rOpen.length === 1 ? 'y is' : 'ies are') + ' still open. Disposition each one first.' : (rDev.length ? 'Outcome: Findings raised as a deviation (' + rDev.join(', ') + ').' : 'Outcome: No unexplained entries.');
out.awROutStyle = rOpen.length ? warn : (rDev.length ? info : ok);
out.awRSign = () => {
const R2 = this.state.awR || {}; const a = this.awIso(R2.from); const b = this.awIso(R2.to); const sc = R2.scope || '';
if (!actor) return;
if (!internal || !can(actor, 'approveQa')) { block(actor.name + ' cannot sign an audit trail review. The periodic review is signed by a QA approver (EU GMP Annex 11 section 9, PIC/S PI 041-1).'); return; }
if (!sc) { block('Select the scope: all modules or one module.'); return; }
if (!a || !b) { block('Enter the period: from and to dates.'); return; }
if (a > b) { block('The period starts after it ends.'); return; }
if (b > today) { block('The period cannot end in the future.'); return; }
const l = lastOf(sc); const lt = l ? this.awDay(this.awT(l.to) || today) : null;
if (l && a.getTime() > lt.getTime() + 86400000) { block('The period leaves a gap. The last review of ' + sc + ' (' + l.id + ') ended on ' + l.to + '. Start on or before ' + fmt(new Date(lt.getTime() + 86400000)) + '.'); return; }
const dup = rev.find((r) => r.mod === sc && r.from === fmt(a) && r.to === fmt(b)); if (dup) { block(sc + ' from ' + fmt(a) + ' to ' + fmt(b) + ' was already reviewed in ' + dup.id + '.'); return; }
const ent = all.filter((e) => { if (sc !== 'All modules' && this.awModOf(e) !== sc) return false; const t = this.awT(e.when); if (!t) return false; const d = this.awDay(t); return d >= a && d <= b; });
const fl2 = flags.filter((f) => this.awScopeOk(f, sc, a, b)); const op2 = fl2.filter((f) => !D[f.key]);
if (op2.length) { block(op2.length + ' unusual entr' + (op2.length === 1 ? 'y' : 'ies') + ' in the period ' + (op2.length === 1 ? 'is' : 'are') + ' open (' + op2.slice(0, 3).map((f) => f.rule + ' ' + f.when).join('; ') + (op2.length > 3 ? '; …' : '') + '). Disposition each one before signing the review.'); return; }
const nt = String(this.awTxt.rnote || '').trim(); if (nt.length < 20) { block('Write what was reviewed and found, at least 20 characters.'); return; }
const sg = this.axSign(actor, 'Reviewed and found suitable', true, (m, g) => say(m, g)); if (!sg) return;
const devs = Array.from(new Set(fl2.filter((f) => D[f.key] && D[f.key].dev).map((f) => D[f.key].dev)));
const outc = devs.length ? 'Findings raised as a deviation' : 'No unexplained entries';
const id = 'ATR-' + new Date().getFullYear() + '-' + ('00' + (rev.length + 1)).slice(-3);
this.awTxt = {};
this.awPut({ alRev: rev.concat([{ id, mod: sc, from: fmt(a), to: fmt(b), entries: ent.length, out: outc, dev: devs.join(', '), note: nt, by: actor.name, when: fmt(today), src: 'Audit trail', flags: fl2.length, just: fl2.filter((f) => D[f.key].disp === 'Justified').length, devFlags: fl2.filter((f) => D[f.key].disp !== 'Justified').length, refused: ent.filter((e) => e.action === 'Blocked').length, meaning: sg.meaning, comment: sg.comment, at: sg.stamp }]), awR: { scope: '', from: '', to: '' }, awMsg: id + ' audit trail review of ' + sc + ', ' + fmt(a) + ' to ' + fmt(b) + ', ' + ent.length + ' entries and ' + fl2.length + ' unusual entries, signed by ' + actor.name + '. ' + outc + (devs.length ? ' (' + devs.join(', ') + ')' : '') + '.', awOk: true });
};
out.awRevRows = rev.slice().reverse().map((r) => ({ id: r.id, line: r.mod + ' · ' + r.from + ' to ' + r.to + ' · ' + r.entries + ' entries' + (r.flags !== undefined ? ' · ' + r.flags + ' unusual (' + (r.just || 0) + ' justified, ' + (r.devFlags || 0) + ' to deviation)' : '') + ' · ' + r.out + (r.dev ? ' (' + r.dev + ')' : ''), who: r.by + ', ' + r.when + (r.src ? ' · from the Audit trail' : ' · from ALCOA++'), note: r.note, style: r.out === 'No unexplained entries' ? ok : info, status: r.out === 'No unexplained entries' ? 'No findings' : 'Findings' }));
out.awDueRows = mods.map((m) => { const l = lastOf(m); const lt = l ? this.awT(l.to) : null; const days = lt ? Math.round((today - this.awDay(lt)) / 86400000) : null; const due = days === null || days > 30; const n = all.filter((e) => m === 'All modules' || this.awModOf(e) === m).length; return { m, n, due, l, days }; }).filter((x) => x.m === 'All modules' || x.n > 0).map((x) => ({ id: x.m, line: (x.l ? 'Reviewed to ' + x.l.to + ' in ' + x.l.id + ' (' + x.days + ' days ago)' : 'Never reviewed') + ' · ' + x.n + (x.n === 1 ? ' entry' : ' entries') + ' in the trail', status: x.due ? 'Review due' : 'Reviewed', style: x.due ? warn : ok, box: '', go: () => { const lt = x.l ? this.awT(x.l.to) : null; const nf = lt ? new Date(lt.getTime() + 86400000) : null; this.setState({ awR: { scope: x.m, from: nf ? this.awIsoOf(nf) : '', to: this.awIsoOf(today) }, awMsg: '' }); } }));
// ---- detection rules
const RL = this.awRulesNow(); const G = s.awG || {}; const rSel = RL.find((r) => r.id === G.id);
out.awRuleRows = RL.map((r) => ({ id: r.id, name: r.name, text: this.awRuleText(r), sev: r.sev, sevStyle: sevSt(r.sev), on: r.live === false ? 'Off' : 'On', onStyle: r.live === false ? grey : ok, ver: 'Version ' + (r.ver || 1) + ((r.ver || 1) > 1 ? ', approved by ' : ', ') + (r.by || '') + ' on ' + (r.when || ''), hits: String(flags.filter((f) => f.rule === r.id).length) }));
out.awRIdOpts = [{ value: '', label: 'Select the rule', selected: !G.id }].concat(RL.map((r) => ({ value: r.id, label: r.id + ' ' + r.name, selected: G.id === r.id })));
out.awSetRId = (e) => { const r = RL.find((q) => q.id === e.target.value); this.awTxt.why = ''; this.setState({ awG: r ? { id: r.id, live: r.live === false ? 'Off' : 'On', sev: r.sev, n: r.n === undefined ? '' : String(r.n), m: r.m === undefined ? '' : String(r.m), from: r.from || '', to: r.to || '', wk: r.wk ? 'Yes' : 'No' } : {} }); };
out.awGShow = !!rSel; out.awGHasN = !!rSel && rSel.n !== undefined; out.awGHasM = !!rSel && rSel.m !== undefined; out.awGHasH = !!rSel && rSel.from !== undefined;
out.awGOnOpts = ['On', 'Off'].map((v) => ({ value: v, label: v, selected: G.live === v }));
out.awGSevOpts = ['High', 'Medium', 'Low'].map((v) => ({ value: v, label: v, selected: G.sev === v }));
out.awGWkOpts = ['Yes', 'No'].map((v) => ({ value: v, label: v, selected: G.wk === v }));
const setG = (k) => (e) => { this.setState({ awG: Object.assign({}, this.state.awG || {}, { [k]: e.target.value }) }); };
Object.assign(out, { awSetGOn: setG('live'), awSetGSev: setG('sev'), awSetGN: setG('n'), awSetGM: setG('m'), awSetGFrom: setG('from'), awSetGTo: setG('to'), awSetGWk: setG('wk'), awGN: G.n || '', awGM: G.m || '', awGFrom: G.from || '', awGTo: G.to || '', awGWhyVal: tx.why || '', awSetGWhy: (e) => { this.awTxt.why = e.target.value; } });
out.awGSave = () => {
const G2 = this.state.awG || {}; const r = RL.find((q) => q.id === G2.id);
if (!actor) return;
if (!internal || !can(actor, 'approveQa')) { block(actor.name + ' cannot change detection rules. Rule changes are approved by a QA approver.'); return; }
if (!r) { block('Select the rule.'); return; }
const p = { live: G2.live !== 'Off', sev: G2.sev || r.sev }; const ch = [];
if (r.n !== undefined) { const n = parseInt(G2.n, 10); if (!(n >= 2 && n <= 100)) { block('The count must be a whole number from 2 to 100.'); return; } p.n = n; }
if (r.m !== undefined) { const m = parseInt(G2.m, 10); if (!(m >= 1 && m <= 1440)) { block('The time window must be from 1 to 1,440 minutes.'); return; } p.m = m; }
if (r.from !== undefined) { const re = /^([01]\d|2[0-3]):[0-5]\d$/; if (!re.test(G2.from || '') || !re.test(G2.to || '')) { block('Enter the working hours as hh:mm, for example 07:00 and 20:00.'); return; } if (G2.from >= G2.to) { block('Working hours must start before they end.'); return; } p.from = G2.from; p.to = G2.to; p.wk = G2.wk === 'Yes'; }
Object.keys(p).forEach((k) => { if (p[k] !== r[k] && !(k === 'live' && (r.live !== false) === p.live)) ch.push(k === 'live' ? (p.live ? 'turned on' : 'turned off') : (k === 'sev' ? 'severity ' + r.sev + ' to ' + p.sev : (k === 'wk' ? 'weekends ' + (p.wk ? 'flagged' : 'not flagged') : k + ' ' + r[k] + ' to ' + p[k]))); });
if (!ch.length) { block('Nothing was changed in ' + r.id + '.'); return; }
const why = String(this.awTxt.why || '').trim(); if (why.length < 15) { block('Write the reason for the rule change, at least 15 characters.'); return; }
const sg = this.axSign(actor, 'Approved for use', true, (m, g) => say(m, g)); if (!sg) return;
const ver = (r.ver || 1) + 1; const nr = Object.assign({}, r, p, { ver, by: actor.name, when: this.lbFmt(today), hist: (r.hist || []).concat([{ when: sg.when, who: actor.name, text: 'Version ' + ver + ': ' + ch.join(', ') + '. Reason: ' + why + '. Signed: ' + sg.meaning + '.' }]) });
this.awTxt = {};
this.awPut({ awRules: RL.map((q) => (q.id === r.id ? nr : q)), awG: {}, awMsg: r.id + ' ' + r.name + ' changed to version ' + ver + ' by ' + actor.name + ': ' + ch.join(', ') + '. Reason: ' + why + '.', awOk: true });
};
out.awRuleHist = RL.reduce((a, r) => a.concat((r.hist || []).map((h) => ({ when: h.when, who: h.who, text: r.id + ' ' + h.text }))), []).sort((p, q) => { const a = this.awT(p.when); const b = this.awT(q.when); return (b ? b.getTime() : 0) - (a ? a.getTime() : 0); });
// ---- audit trail report
const P = s.awP || {};
const setP = (k) => (e) => { this.setState({ awP: Object.assign({}, this.state.awP || {}, { [k]: e.target.value }) }); };
Object.assign(out, { awPScopeOpts: opts(mods, P.scope || 'All modules', 'Scope'), awSetPScope: setP('scope'), awPFrom: P.from || '', awPTo: P.to || '', awSetPFrom: setP('from'), awSetPTo: setP('to'), awSetPFmt: setP('fmt'), awSetPPur: setP('purpose'), awSetPInc: setP('inc') });
out.awPFmtOpts = [['', 'Select the format'], ['pdf', 'PDF report (protected, not editable)'], ['xlsx', 'Excel workbook (protected, filter and sort allowed)']].map((x) => ({ value: x[0], label: x[1], selected: (P.fmt || '') === x[0] }));
out.awPIncOpts = [['all', 'Every entry in the period'], ['flg', 'Unusual entries only']].map((x) => ({ value: x[0], label: x[1], selected: (P.inc || 'all') === x[0] }));
out.awPPurOpts = this.b6Opts(((s.msMasters || {}).rptPurpose || []).filter((x) => x.active).map((x) => x.v), P.purpose || '', 'Purpose');
out.awPIdVal = (this.awCred || {}).id || ''; out.awSetPId = (e) => { this.awCred = Object.assign({}, this.awCred || {}, { id: e.target.value }); }; out.awSetPPw = (e) => { this.awCred = Object.assign({}, this.awCred || {}, { pw: e.target.value }); };
out.awPGo = () => { this.awReportGo(actor, can, all, flags, D); };
out.awDlRows = (s.rptDl || []).filter((x) => x.report === 'audit-trail').slice().reverse().map((x) => ({ id: x.id, line: x.when + ' · ' + x.who + ' · ' + x.fmt + ' · ' + x.filters, file: x.file + ' · ' + x.rows + ' entries · purpose: ' + x.purpose + ' · SHA-256 ' + String(x.hash || '').slice(0, 16) + '…' }));
out.awDlNone = out.awDlRows.length === 0;
return out;
}
awReportData(all, flags, D, P) {
const a = this.awIso(P.from); const b = this.awIso(P.to); const sc = P.scope || 'All modules';
const inP = (e) => { if (sc !== 'All modules' && this.awModOf(e) !== sc) return false; const t = this.awT(e.when); if (!t) return false; const d = this.awDay(t); return (!a || d >= a) && (!b || d <= b); };
const ent = all.filter(inP); const fl = flags.filter((f) => this.awScopeOk(f, sc, a, b));
const rv = (this.state.alRev || []).filter((r) => { if (sc !== 'All modules' && r.mod !== sc && r.mod !== 'All modules') return false; const f = this.awT(r.from); const t = this.awT(r.to); return (!b || !f || this.awDay(f) <= b) && (!a || !t || this.awDay(t) >= a); });
const cnt = (fn) => ent.filter(fn).length;
const acts = {}; ent.forEach((e) => { acts[e.action] = (acts[e.action] || 0) + 1; });
const byMod = {}; ent.forEach((e) => { const m = this.awModOf(e); const o = byMod[m] || (byMod[m] = { n: 0, chg: 0, sig: 0, ref: 0, fl: 0 }); o.n++; if (['Created', 'Edited', 'Modified', 'Deleted', 'Role changed'].indexOf(e.action) >= 0) o.chg++; if (e.action === 'Signed' || e.action === 'Approved') o.sig++; if (e.action === 'Blocked') o.ref++; });
fl.forEach((f) => { const o = byMod[f.mod] || (byMod[f.mod] = { n: 0, chg: 0, sig: 0, ref: 0, fl: 0 }); o.fl++; });
const st = (f) => (D[f.key] ? (D[f.key].disp === 'Justified' ? 'Justified' : 'Raised as deviation ' + D[f.key].dev) : 'Open');
const people = new Set(ent.map((e) => e.who)).size;
const sum = [['Entries in the period', ent.length], ['People who acted', people], ['Records changed or created', cnt((e) => ['Created', 'Edited', 'Modified'].indexOf(e.action) >= 0)], ['Signatures and approvals', cnt((e) => e.action === 'Signed' || e.action === 'Approved')], ['Refused actions', cnt((e) => e.action === 'Blocked')], ['Failed sign-ins', cnt((e) => e.action === 'Failed sign-in')], ['Unusual entries', fl.length], ['  High severity', fl.filter((f) => f.sev === 'High').length], ['  Medium severity', fl.filter((f) => f.sev === 'Medium').length], ['  Low severity', fl.filter((f) => f.sev === 'Low').length], ['Unusual entries still open', fl.filter((f) => !D[f.key]).length], ['Justified', fl.filter((f) => D[f.key] && D[f.key].disp === 'Justified').length], ['Raised as a deviation', fl.filter((f) => D[f.key] && D[f.key].disp !== 'Justified').length], ['Audit trail reviews covering the period', rv.length]];
return {
sc, a, b, period: (a ? this.lbFmt(a) : 'first entry') + ' to ' + (b ? this.lbFmt(b) : 'last entry'), ent, fl, rv, sum,
acts: Object.keys(acts).sort((p, q) => acts[q] - acts[p]).map((k) => [k, acts[k]]),
mods: Object.keys(byMod).sort().map((m) => [m, byMod[m].n, byMod[m].chg, byMod[m].sig, byMod[m].ref, byMod[m].fl]),
flRows: fl.map((f) => [f.when, f.who, f.record || '', f.mod, f.rule + ' ' + f.name, f.sev, f.why, st(f), D[f.key] ? D[f.key].by + ', ' + D[f.key].at : '', D[f.key] ? D[f.key].note : '']),
rvRows: rv.map((r) => [r.id, r.mod, r.from, r.to, r.entries, r.flags === undefined ? '' : r.flags, r.out, r.dev || '', r.by, r.when, r.note]),
entRows: ent.map((e) => [e.when, e.who, e.level || '', this.awModOf(e), e.record || '', e.action, e.change || '', e.reason || '', flags.filter((f) => f.when === e.when && f.who === e.who && f.record === (e.record || '') && f.action === e.action).map((f) => f.rule).join(' ')]),
ruleRows: this.awRulesNow().map((r) => [r.id, r.name, this.awRuleText(r), r.sev, r.live === false ? 'Off' : 'On', 'Version ' + (r.ver || 1), (r.by || '') + ', ' + (r.when || '')])
};
}
async awReportGo(actor, can, all, flags, D) {
const s = this.state; const P = s.awP || {}; const block = (m) => this.setState({ awMsg: 'Blocked. ' + m, awOk: false });
if (!actor) return;
const roles = (s.rmRoles || []).filter((r) => r.perms && r.perms.export).map((r) => r.name);
if (!can(actor, 'export')) { block(actor.name + ' cannot download reports. Downloads are limited to people whose role has the Export permission: ' + roles.join(', ') + '.'); return; }
const locks = s.alLock || {}; if (locks[actor.name]) { block(actor.name + ' is locked after three failed attempts (21 CFR 11.300). The IT administrator must unlock the account.'); return; }
const a = this.awIso(P.from); const b = this.awIso(P.to);
if (!a || !b) { block('Enter the period of the report: from and to dates.'); return; }
if (a > b) { block('The period starts after it ends.'); return; }
if (!P.fmt) { block('Select the format: PDF report or Excel workbook.'); return; }
if (!P.purpose) { block('Select the purpose of the download.'); return; }
const acc = (s.rmUsers || []).find((u) => u.name === actor.name) || {};
const lg = String((this.awCred || {}).id || '').trim(); const pw = String((this.awCred || {}).pw || '');
try { const el = document.getElementById('aw-ppw'); if (el) el.value = ''; } catch (er) { } this.awCred = Object.assign({}, this.awCred || {}, { pw: '' });
if (!lg || !pw) { block('Enter your login ID and password to generate the report (21 CFR 11.200).'); return; }
const now = this.alStamp(); const fails = Object.assign({}, s.alFail || {});
if (lg.toLowerCase() !== String(acc.login || '').toLowerCase() || !this.uaPwOk(actor.name, pw)) {
const n = (fails[actor.name] || 0) + 1; fails[actor.name] = n; const log = (s.alSigLog || []).concat([{ when: now, who: actor.name, mod: 'Audit trail', kind: 'Failed password', text: 'Audit trail report, attempt ' + n + ' of 3' }]);
if (n >= 3) { this.setState({ awMsg: 'Blocked. The login ID or password is not correct. Third failed attempt in a row. ' + actor.name + ' is now locked (21 CFR 11.300).', awOk: false, alFail: fails, alLock: Object.assign({}, locks, { [actor.name]: { when: now, mod: 'Audit trail' } }), alSigLog: log.concat([{ when: now, who: actor.name, mod: 'Audit trail', kind: 'Account locked', text: 'Locked after three failed passwords in a row' }]) }); return; }
this.setState({ awMsg: 'Blocked. The login ID or password is not correct. Failed attempt ' + n + ' of 3.', awOk: false, alFail: fails, alSigLog: log }); return;
}
const T = this.awReportData(all, flags, D, P); const onlyF = P.inc === 'flg';
const roleN = actor.roles.map((r) => ((s.rmRoles || []).find((x) => x.id === r) || { name: r }).name).join(', ');
const nx = s.rptDlNext || 1; const id = this.yrId('DL', this.b6Pad(nx)); const who = actor.name + ' (' + acc.login + ')';
const title = 'Audit trail report: ' + T.sc;
const meta = { id, title, desc: 'Entries of the audit trail for ' + T.period + ', with the unusual entries found by the detection rules and their dispositions, the audit trail reviews that cover the period, and the rules used. For audit trail review, internal audit and inspection.', who, when: now,
notice: P.fmt === 'pdf' ? 'Controlled copy generated by the eQMS. The PDF is protected: it can be printed, but it cannot be changed, copied or annotated.' : 'Controlled copy generated by the eQMS. The workbook and its sheets are protected and read only. The Unusual entries and Entries sheets allow filter and sort.',
info: [['Generated by', who + ', ' + roleN], ['Date and time', now + ' (system time, ' + this.alTz() + ')'], ['Download ID', id], ['Purpose', P.purpose], ['Scope', T.sc], ['Period', T.period], ['Entries', onlyF ? 'Unusual entries only (' + T.fl.length + ' of ' + T.ent.length + ')' : 'Every entry in the period (' + T.ent.length + ')']] };
let bytes; let ext; let mime;
try { if (P.fmt === 'pdf') { bytes = this.awPdf(meta, T, onlyF); ext = 'pdf'; mime = 'application/pdf'; } else { bytes = this.awXlsx(meta, T, onlyF); ext = 'xlsx'; mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; } } catch (er) { block('The file could not be generated (' + (er && er.message ? er.message : 'error') + ').'); return; }
this.awLastBytes = bytes;
let hash = ''; try { const h = await crypto.subtle.digest('SHA-256', bytes); hash = Array.prototype.map.call(new Uint8Array(h), (x) => ('0' + x.toString(16)).slice(-2)).join(''); } catch (er) { hash = ''; }
const fn = id + '_audit_trail_' + T.sc.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) + '_' + this.lbFmt(T.a).replace(/ /g, '') + '-' + this.lbFmt(T.b).replace(/ /g, '') + '.' + ext;
const r = await this.rptSaveBin(fn, mime, bytes);
if (r !== 'saved') { this.setState({ awMsg: r === 'cancelled' ? 'Download cancelled. Nothing was recorded.' : 'Blocked. The file could not be saved. Try again.', awOk: false }); return; }
if (fails[actor.name]) fails[actor.name] = 0;
const fmtL = P.fmt === 'pdf' ? 'PDF, not editable' : 'Excel workbook, protected';
const filt = 'Scope ' + T.sc + '; period ' + T.period + '; ' + (onlyF ? 'unusual entries only' : 'every entry') + '; ' + T.fl.length + ' unusual, ' + T.rv.length + ' reviews';
const entry = { id, when: now, who: actor.name, login: acc.login, role: roleN, report: 'audit-trail', title, fmt: fmtL, file: fn, rows: onlyF ? T.fl.length : T.ent.length, of: all.length, filters: filt, purpose: P.purpose, hash, size: bytes.length, charts: 0, ai: '' };
this.setState({ rptDl: (s.rptDl || []).concat([entry]), rptDlNext: nx + 1, alFail: fails, awP: Object.assign({}, P), awMsg: title + ' downloaded as ' + fmtL + ' by ' + who + ': ' + id + ', ' + filt + ', purpose: ' + P.purpose + '. SHA-256 ' + (hash ? hash.slice(0, 16) + '…' : 'not available') + '. Recorded in the download register and the audit trail.', awOk: true });
}
awPdf(meta, T, onlyF) {
const HW = this.rptHW();
const W = (codes, b, sz) => codes.reduce((a, c) => a + ((b ? HW.b : HW.r)[c - 32] || 556), 0) * sz / 1000;
const esc = (codes) => codes.map((c) => (c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : (c < 128 ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0')))).join('');
const cp = (v) => this.rptCp(v);
const wrap = (v, w, b, sz) => { const words = String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().split(' '); const lines = []; let cur = []; words.forEach((wd) => { let cw = cp(wd); while (W(cw, b, sz) > w && cw.length > 1) { let k = cw.length; while (k > 1 && W(cw.slice(0, k), b, sz) > w) k--; if (cur.length) { lines.push(cur); cur = []; } lines.push(cw.slice(0, k)); cw = cw.slice(k); } const tryL = cur.length ? cur.concat([32], cw) : cw; if (W(tryL, b, sz) <= w) cur = tryL; else { lines.push(cur); cur = cw; } }); if (cur.length || !lines.length) lines.push(cur); return lines; };
const PW = 842; const PH = 595; const M = 32; const UW = PW - 2 * M; const pages = []; let ops = []; let y = PH - M;
const txt = (x, yy, codes, b, sz) => ops.push('BT /' + (b ? 'F2' : 'F1') + ' ' + sz + ' Tf ' + x.toFixed(2) + ' ' + yy.toFixed(2) + ' Td (' + esc(codes) + ') Tj ET');
const col = (hex) => [0, 2, 4].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const newPage = () => { if (ops.length) pages.push(ops); ops = []; y = PH - M; y -= 10; txt(M, y, cp(meta.title + ' · ' + meta.id), true, 8); y -= 12; };
const ensure = (h) => { if (y - h < M + 24) newPage(); };
const para = (v, sz, b, color) => { wrap(v, UW, b, sz).forEach((l) => { ensure(sz + 3); y -= sz + 2.5; if (color) ops.push(col(color) + ' rg'); txt(M, y, l, b, sz); if (color) ops.push('0 g'); }); };
const head = (v, need) => { ensure(need || 60); y -= 8; ops.push(col('0E6B5B') + ' rg'); y -= 13; txt(M, y, cp(v), true, 11.5); ops.push('0 g'); y -= 4; };
const fills = { High: 'F8DAD5', Medium: 'FBEBD3', Low: 'DEE8F6' };
const table = (cols, rows, fr, o) => {
o = o || {}; const FS = o.fs || 7.5; const LH = FS + 1.8; const PAD = 3; const tot = fr.reduce((p, q) => p + q, 0); const cw = fr.map((f) => f * UW / tot);
const rowAt = (cells, b, fill) => { const lines = cells.map((c, i) => wrap(c, cw[i] - 2 * PAD, b, FS).slice(0, 40)); const h = Math.max(...lines.map((l) => l.length)) * LH + 2 * PAD - 1;
if (y - h < M + 24) { newPage(); if (!b) rowAt(cols, true, true); }
let x = M; if (fill) ops.push('q ' + col(fill === true ? 'DCEEEA' : fill) + ' rg ' + M.toFixed(2) + ' ' + (y - h).toFixed(2) + ' ' + UW.toFixed(2) + ' ' + h.toFixed(2) + ' re f Q');
ops.push('q 0.72 0.77 0.75 RG 0.4 w'); cw.forEach((w) => { ops.push(x.toFixed(2) + ' ' + (y - h).toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re S'); x += w; }); ops.push('Q');
x = M; lines.forEach((ls, i) => { const num = o.right && o.right.indexOf(i) >= 0; ls.forEach((l, k) => txt(num ? x + cw[i] - PAD - W(l, b, FS) : x + PAD, y - PAD - (k + 1) * LH + 2.2, l, b, FS)); x += cw[i]; }); y -= h; };
ensure(30); rowAt(cols, true, true); if (!rows.length) rowAt(cols.map((c, i) => (i === 0 ? 'None' : '')), false, false); rows.forEach((r) => rowAt(r.map((v) => (v === null || v === undefined ? '' : String(v))), false, o.sev !== undefined ? (fills[r[o.sev]] || false) : false));
y -= 6;
};
const bars = (items, color) => { if (!items.length) return; const mx = Math.max(1, ...items.map((i) => i[1])); const LW = 190; const BW = UW - LW - 50; ensure(14 * items.length + 10); items.forEach((it) => { y -= 13; txt(M, y + 2, cp(String(it[0])), false, 8); const w = BW * it[1] / mx; ops.push('q ' + col(color) + ' rg ' + (M + LW).toFixed(2) + ' ' + (y).toFixed(2) + ' ' + Math.max(1, w).toFixed(2) + ' 9 re f Q'); txt(M + LW + w + 4, y + 2, cp(String(it[1])), true, 8); }); y -= 8; };
newPage(); ops = []; y = PH - M;
wrap(meta.title, UW, true, 15).forEach((l) => { y -= 17; txt(M, y, l, true, 15); });
para(meta.desc, 8.5, false);
y -= 3; meta.info.forEach((i) => { const lab = cp(i[0] + ': '); y -= 10.5; txt(M, y, lab, true, 8); wrap(i[1], UW - W(lab, true, 8) - 4, false, 8).forEach((l, k) => { if (k) y -= 10; txt(M + W(lab, true, 8) + 2, y, l, false, 8); }); });
y -= 3; para(meta.notice, 8, true, '8A2E12');
head('1. Summary');
table(['Measure', 'Value'], T.sum, [70, 30], { right: [1], fs: 8 });
head('Entries by action', 40 + 13 * Math.min(8, T.acts.length)); bars(T.acts.slice(0, 12), '1F64B0');
head('2. Entries by module', 80);
table(['Module', 'Entries', 'Changes', 'Signatures and approvals', 'Refused', 'Unusual'], T.mods, [34, 13, 13, 16, 12, 12], { right: [1, 2, 3, 4, 5] });
head('3. Unusual entries and their disposition (' + T.flRows.length + ')', 100);
para('Each entry was checked against the detection rules in section 6. Rows are shaded by severity. An open entry has no signed disposition yet.', 7.5, false);
table(['When', 'Person', 'Record', 'Module', 'Rule', 'Severity', 'Why it was flagged', 'Disposition', 'Signed by', 'Justification or finding'], T.flRows, [9, 8, 9, 8, 13, 6, 16, 9, 9, 13], { fs: 6.5, sev: 5 });
head('4. Audit trail reviews covering the period (' + T.rvRows.length + ')', 90);
table(['Review', 'Scope', 'From', 'To', 'Entries', 'Unusual', 'Outcome', 'Deviation', 'Reviewed by', 'Signed', 'What was reviewed and found'], T.rvRows, [8, 10, 8, 8, 6, 6, 12, 8, 9, 8, 17], { fs: 6.5, right: [4, 5] });
head('5. ' + (onlyF ? 'Entries flagged as unusual' : 'Entries in the period') + ' (' + (onlyF ? T.entRows.filter((r) => r[8]).length : T.entRows.length) + ')', 90);
table(['When', 'Person', 'Role', 'Module', 'Record', 'Action', 'What changed', 'Reason or meaning', 'Rules'], onlyF ? T.entRows.filter((r) => r[8]) : T.entRows, [9, 8, 8, 8, 9, 6, 26, 18, 6], { fs: 6.5 });
head('6. Detection rules used', 100);
table(['Rule', 'Name', 'What is flagged', 'Severity', 'Status', 'Version', 'Approved'], T.ruleRows, [6, 18, 38, 7, 6, 8, 17], { fs: 7 });
head('7. Review and approval', 110);
para('Generated by ' + meta.who + ' on ' + meta.when + '. Entries are taken from the eQMS audit trail at the time of generation and cannot be edited or deleted (21 CFR 11.10(e), EU GMP Annex 11 section 9).', 8, false);
table(['Role', 'Name', 'Signature', 'Date'], [['Reviewed by (QA)', '', '', ''], ['Approved by (Head of QA)', '', '', '']], [30, 30, 25, 15], { fs: 9 });
pages.push(ops);
const N = pages.length;
pages.forEach((p, i) => { p.push('q 0.36 0.41 0.40 rg'); const f = cp('eQMS controlled report · ' + meta.id + ' · Generated by ' + meta.who + ' on ' + meta.when + ' · Not editable'); p.push('BT /F1 6.5 Tf ' + M + ' 16 Td (' + esc(f) + ') Tj ET'); const pg = cp('Page ' + (i + 1) + ' of ' + N); p.push('BT /F1 6.5 Tf ' + (PW - M - W(pg, false, 6.5)).toFixed(2) + ' 16 Td (' + esc(pg) + ') Tj ET Q'); });
return this.rptPdfPack(meta, pages);
}
awXlsx(meta, T, onlyF) {
const x = (v) => String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const colL = (i) => { let v = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; v = String.fromCharCode(65 + m) + v; i = Math.floor((i - 1) / 26); } return v; };
const pw = Array.from({ length: 16 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 56)]).join(''); const hash = this.rptXlsHash(pw);
const cell = (r, c, v, st) => { const ref = colL(c) + r; const t = String(v === undefined || v === null ? '' : v); if (/^-?\d+(\.\d+)?$/.test(t) && t.length < 15 && !/^0\d/.test(t)) return '<c r="' + ref + '" s="' + st + '"><v>' + t + '</v></c>'; if (t === '') return '<c r="' + ref + '" s="' + st + '"/>'; return '<c r="' + ref + '" s="' + st + '" t="inlineStr"><is><t xml:space="preserve">' + x(t) + '</t></is></c>'; };
const top = [[meta.title, 1], [meta.desc, 5]].concat(meta.info.map((i) => [i[0] + ': ' + i[1], 4])).concat([[meta.notice, 5]]);
const sheets = [];
const mk = (name, blocks, filter) => { let r = 0; const out = []; const widths = []; let fl = null;
top.forEach((l) => { r++; out.push('<row r="' + r + '">' + cell(r, 0, l[0], l[1]) + '</row>'); });
blocks.forEach((b) => { r++; if (b.title) { r++; out.push('<row r="' + r + '">' + cell(r, 0, b.title, 4) + '</row>'); }
r++; const hr = r; out.push('<row r="' + r + '">' + b.cols.map((c, i) => cell(r, i, c, 2)).join('') + '</row>');
b.cols.forEach((c, i) => { widths[i] = Math.max(widths[i] || 10, Math.min(50, String(c).length + 2)); });
b.rows.forEach((row) => { r++; out.push('<row r="' + r + '">' + b.cols.map((c, i) => cell(r, i, row[i], 3)).join('') + '</row>'); b.cols.forEach((c, i) => { widths[i] = Math.max(widths[i] || 10, Math.min(60, String(row[i] === undefined || row[i] === null ? '' : row[i]).length * 0.9 + 2)); }); });
if (filter && !fl) fl = { hr, last: Math.max(hr + 1, r), n: b.cols.length }; });
const last = colL(Math.max(0, widths.length - 1)) + r;
const sp = '<sheetProtection password="' + hash + '" sheet="1" objects="1" scenarios="1" formatCells="1" formatColumns="1" formatRows="1" insertColumns="1" insertRows="1" insertHyperlinks="1" deleteColumns="1" deleteRows="1" sort="' + (fl ? 0 : 1) + '" autoFilter="' + (fl ? 0 : 1) + '" pivotTables="1"/>';
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:' + last + '"/><sheetViews><sheetView workbookViewId="0"' + (sheets.length ? '' : ' tabSelected="1"') + '/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>' + widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.round(w) + '" customWidth="1"/>').join('') + '</cols><sheetData>' + out.join('') + '</sheetData>' + sp + (fl ? '<autoFilter ref="A' + fl.hr + ':' + colL(fl.n - 1) + fl.last + '"/>' : '') + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>' + x('&L' + meta.id + ' controlled copy&RPage &P of &N') + '</oddFooter></headerFooter></worksheet>';
sheets.push({ name, xml, fl }); };
mk('Summary', [{ title: 'Summary. Scope ' + T.sc + ', period ' + T.period + '.', cols: ['Measure', 'Value'], rows: T.sum }, { title: 'Entries by action', cols: ['Action', 'Entries'], rows: T.acts }, { title: 'Entries by module', cols: ['Module', 'Entries', 'Changes', 'Signatures and approvals', 'Refused', 'Unusual'], rows: T.mods }]);
mk('Unusual entries', [{ title: 'Unusual entries found by the detection rules, with their disposition. Filter and sort are allowed.', cols: ['When', 'Person', 'Record', 'Module', 'Rule', 'Severity', 'Why it was flagged', 'Disposition', 'Signed by', 'Justification or finding'], rows: T.flRows }], true);
mk('Reviews', [{ title: 'Audit trail reviews covering the period', cols: ['Review', 'Scope', 'From', 'To', 'Entries', 'Unusual', 'Outcome', 'Deviation', 'Reviewed by', 'Signed', 'What was reviewed and found'], rows: T.rvRows }]);
mk('Entries', [{ title: (onlyF ? 'Entries flagged as unusual' : 'Every entry in the period') + '. Filter and sort are allowed.', cols: ['When', 'Person', 'Role', 'Module', 'Record', 'Action', 'What changed', 'Reason or meaning', 'Rules'], rows: onlyF ? T.entRows.filter((r) => r[8]) : T.entRows }], true);
mk('Rules', [{ title: 'Detection rules used', cols: ['Rule', 'Name', 'What is flagged', 'Severity', 'Status', 'Version', 'Approved'], rows: T.ruleRows }, { title: 'Review and approval', cols: ['Role', 'Name', 'Signature', 'Date'], rows: [['Reviewed by (QA)', '', '', ''], ['Approved by (Head of QA)', '', '', '']] }]);
const q = (n) => "'" + n.replace(/'/g, "''") + "'";
const R = (id, type, target) => '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + type + '" Target="' + target + '"/>';
const rels = (inner) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + inner + '</Relationships>';
const iso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const dn = sheets.map((sh, i) => (sh.fl ? '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">' + q(sh.name) + '!$A$' + sh.fl.hr + ':$' + colL(sh.fl.n - 1) + '$' + sh.fl.last + '</definedName>' : '')).join('');
const files = [
{ name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + sheets.map((sh, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>' },
{ name: '_rels/.rels', data: rels(R('rId1', 'officeDocument', 'xl/workbook.xml') + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' + R('rId3', 'extended-properties', 'docProps/app.xml')) },
{ name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + x(meta.title) + '</dc:title><dc:subject>' + x(meta.id) + '</dc:subject><dc:creator>' + x(meta.who) + '</dc:creator><cp:keywords>' + x('eQMS controlled report ' + meta.id) + '</cp:keywords><cp:contentStatus>Final</cp:contentStatus><dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created></cp:coreProperties>' },
{ name: 'docProps/app.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>eQMS</Application><DocSecurity>4</DocSecurity></Properties>' },
{ name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><fileSharing readOnlyRecommended="1" userName="' + x(meta.who) + '"/><workbookPr/><workbookProtection workbookPassword="' + hash + '" lockStructure="1" lockWindows="1"/><bookViews><workbookView activeTab="0"/></bookViews><sheets>' + sheets.map((sh, i) => '<sheet name="' + x(sh.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>' + (dn ? '<definedNames>' + dn + '</definedNames>' : '') + '</workbook>' },
{ name: 'xl/_rels/workbook.xml.rels', data: rels(sheets.map((sh, i) => R('rId' + (i + 1), 'worksheet', 'worksheets/sheet' + (i + 1) + '.xml')).join('') + R('rId' + (sheets.length + 1), 'styles', 'styles.xml')) },
{ name: 'xl/styles.xml', data: this.rptXlsStyles() }
].concat(sheets.map((sh, i) => ({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sh.xml })));
return this.rptZip(files);
}
