// ================= b80: SERVER-SIDE SECURITY in the app: single sign-on, the server audit trail, the signature register =================
// On the eQMS server the server checks every permission, step and signature password, and writes its own audit trail with its own time.
// These methods show that audit trail to QA (Audit trail, Server audit trail), verify its hash chain, list the signature register,
// and start single sign-on (Sign in with Microsoft) when the server has it set up.
svFmt(iso) { const t = new Date(iso); if (isNaN(t)) return String(iso || ''); const p = (n) => ('0' + n).slice(-2); return p(t.getDate()) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getMonth()] + ' ' + t.getFullYear() + ' ' + p(t.getHours()) + ':' + p(t.getMinutes()) + ':' + p(t.getSeconds()); }
svChanges(list) { const a = Array.isArray(list) ? list : []; return a.slice(0, 8).map((c) => (c.f === '(record)' ? (c.n === 'created' ? 'Created' : 'Removed') : c.f === '(more)' ? c.n : c.f + ': ' + (c.o === null || c.o === undefined ? '(none)' : String(c.o).slice(0, 60)) + ' → ' + (c.n === null || c.n === undefined ? '(none)' : String(c.n).slice(0, 60)))).join('; ') + (a.length > 8 ? '; ' + (a.length - 8) + ' more' : ''); }
async svCall(path) { const be = this.rsB; if (!be || !be.call) throw new Error('The eQMS server is not connected.'); return be.call('GET', path); }
svSay(msg, ok) { const S = this.svS; S.msg = msg; S.ok = ok !== false; this.setState({ svTick: (this.state.svTick || 0) + 1 }); }
async svLoad() {
const S = this.svS; const rec = String(S.rec || '').trim();
const q = rec ? (/^[RVLO]~/.test(rec) ? '?doc=' + encodeURIComponent(rec) : '?record=' + encodeURIComponent(rec)) : '?latest=1&limit=200';
this.svSay('Reading the server audit trail...', true);
try { const j = await this.svCall('/audit' + q); S.rows = j.rows || []; S.mode = 'rows'; S.loaded = true; this.svSay(S.rows.length ? S.rows.length + ' rows' + (rec ? ' for ' + rec : ' (the latest changes)') + ', in the order the server wrote them.' : 'The server audit trail has no rows' + (rec ? ' for ' + rec : '') + '.', true); }
catch (e) { this.svSay((e.code === 403 ? 'Only QA approvers and administrators read the server audit trail.' : 'The server audit trail could not be read: ' + (e.message || e)), false); }
}
async svSigs() {
const S = this.svS; const rec = String(S.rec || '').trim();
this.svSay('Reading the signature register...', true);
try { const j = await this.svCall('/signatures' + (/^L~alSigLog~/.test(rec) ? '?doc=' + encodeURIComponent(rec) : '')); S.sigs = j.rows || []; S.mode = 'sigs'; this.svSay(S.sigs.length + ' password checks for electronic signatures, newest first. Each used one names the log entry, its meaning and the SHA-256 of every record saved with it.', true); }
catch (e) { this.svSay((e.code === 403 ? 'Only QA approvers and administrators read the signature register.' : 'The signature register could not be read: ' + (e.message || e)), false); }
}
async svVerify() {
this.svSay('Verifying the hash chain of the server audit trail...', true);
try {
const j = await this.svCall('/audit/verify');
const cu = this.uaCur() || {}; const res = j.ok ? 'Intact' : 'Broken at row ' + j.broken.audit_id;
this.auditLive = [{ when: this.alStamp(), who: cu.name || 'System', level: 'QA', module: 'Audit trail', record: 'Server audit trail', action: 'Verified', change: 'Hash chain of the server audit trail verified: ' + res + ' (' + j.rows + ' rows checked).', reason: '' }].concat(this.auditLive || []);
this.svSay(j.ok ? 'The chain of ' + j.rows + ' rows is intact. No row was changed or removed outside eQMS. Last hash ' + String(j.last).slice(0, 16) + '...' : 'Row ' + j.broken.audit_id + ' (' + j.broken.doc_id + ', ' + this.svFmt(j.broken.at) + ') does not match its hash: it was changed outside eQMS. ' + j.rows + ' rows before it are intact. Raise a deviation and inform IT.', j.ok);
} catch (e) { this.svSay((e.code === 403 ? 'Only QA approvers and administrators verify the server audit trail.' : 'The check could not run: ' + (e.message || e)), false); }
}
svVals(o) {
const api = this.rsModeNow === 'api' && !!this.rsTok;
const out = { svOn: api, awIsSrv: o.tab === 'srv' && api };
if (!out.awIsSrv) return out;
const S = this.svS || (this.svS = { rows: [], sigs: [], msg: '', ok: true, mode: 'rows', rec: '', loaded: false });
if (!S.loaded && !S.busy) { S.busy = 1; setTimeout(() => { S.busy = 0; this.svLoad(); }, 0); }
const rows = S.rows.slice().reverse().map((r) => ({ when: this.svFmt(r.at), who: r.user_name + ' (' + r.user_login + ')', rec: r.record_id || r.doc_id, coll: r.coll, ver: String(r.version), act: r.action, what: this.svChanges(r.changes), sig: r.signature_ids ? 'Signature ' + r.signature_ids : '', hash: String(r.row_hash || '').slice(0, 12) }));
const sigs = S.sigs.map((r) => ({ id: String(r.signature_id), when: this.svFmt(r.at), who: r.signer_name + ' (' + r.signer_login + ')' + (r.session_login && r.session_login !== r.signer_login ? ', at the screen of ' + r.session_login : ''), meaning: r.meaning || (r.used_at ? '' : 'Not used'), used: r.used_at ? this.svFmt(r.used_at) : '', recs: (Array.isArray(r.signed_docs) ? r.signed_docs : []).map((d) => d.id.replace(/^[RV]~/, '') + ' v' + d.v + ' ' + String(d.sha256 || '').slice(0, 10)).join(', ') }));
return Object.assign(out, {
svRec: S.rec, svSetRec: (e) => { S.rec = e.target.value; },
svLoad: () => { this.svLoad(); }, svSigsGo: () => { this.svSigs(); }, svVerify: () => { this.svVerify(); },
svCsv: () => {
const cu = this.uaCur() || { name: 'Unknown', roles: [] }; const RR = this.state.rmRoles || []; const can = (cu.roles || []).some((r) => r === 'superadmin' || !!((RR.find((x) => x.id === r) || {}).perms || {}).export);
if (S.mode === 'sigs') { this.rptExport('csv', 'Signature register (eQMS server)', ['Signature', 'Password checked', 'Signer', 'Meaning', 'Used', 'Records signed'], sigs.map((r) => [r.id, r.when, r.who, r.meaning, r.used, r.recs]), cu.name, can); return; }
this.rptExport('csv', 'Server audit trail', ['Server time', 'Person', 'Record', 'Collection', 'Version', 'Action', 'What changed', 'Signature', 'Row hash'], rows.map((r) => [r.when, r.who, r.rec, r.coll, r.ver, r.act, r.what, r.sig, r.hash]), cu.name, can);
},
svHasMsg: !!S.msg, svMsgText: S.msg, svMsgStyle: S.ok ? 'background:#D9F0E1;color:#14562F' : 'background:#FBEBD3;color:#7A3A06',
svIsRows: S.mode === 'rows' && rows.length > 0, svRows: rows, svIsSigs: S.mode === 'sigs' && sigs.length > 0, svSigRows: sigs
});
}
// ---- single sign-on: the server sends the browser back with a one-time code (#sso=...) or a reason (#sso_error=...)
svSsoCheck() {
if (this.rsModeNow !== 'api' || this.svSsoSeen) return;
let h = ''; try { h = String(location.hash || ''); } catch (e) { h = ''; }
if (!/^#sso(_error)?=/.test(h)) return;
this.svSsoSeen = 1;
try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
setTimeout(() => this.svSsoStart(h), 0);
}
async svSsoStart(h) {
const val = decodeURIComponent(h.replace(/^#sso(_error)?=/, ''));
if (/^#sso_error=/.test(h)) { this.setState({ lgMsg: 'Sign in with Microsoft did not work: ' + val, lgOk: false }); return; }
this.setState({ lgMsg: 'Signing in with your company account...', lgOk: true });
try {
let n = 0; while (!this.rsB && n++ < 100) await new Promise((r) => setTimeout(r, 50));
const j = await this.rsB.call('POST', '/oidc/session', { code: val });
const mark = 'sso:' + Math.random().toString(36).slice(2) + Date.now();
this.rsTok = j.token; this.rsWho = j.login; this.rsMailOn = !!j.mail; this.rsSso = true; this.rsLgH = this.uaHash(j.login, mark);
await this.rsOpen('the eQMS server');
if (!this.rsReady) { this.setState({ lgMsg: 'Connected, but the records could not be loaded.', lgOk: false }); return; }
this.lgTxt = { id: j.login, pw: mark }; this.renderVals().lgSignIn();
} catch (e) { this.rsTok = null; this.setState({ lgMsg: (e.body && e.body.error) || 'Sign in with Microsoft did not work. Sign in again.', lgOk: false }); }
}
svSsoVals() { return { lgSso: this.rsModeNow === 'api' && !!window.EQMS_SSO && !this.uaCur(), lgSsoGo: () => { try { location.href = String(window.EQMS_API || '/api').replace(/\/$/, '') + '/oidc/login'; } catch (e) { } } }; }
