tzVals(c) {
const s = this.state; if (s.view !== 'rpt') return { tzShow: false };
const { actor, can } = c; const F = Object.assign({ mod: 'cc', per: 'This year', unit: 'Month' }, s.tzF || {}); const G = s.tzG || {};
const setF = (p) => this.setState({ tzF: Object.assign({ mod: 'cc', per: 'This year', unit: 'Month' }, this.state.tzF || {}, p), rptMsg: '' });
const open = !!s.tzOpen; const out = { tzShow: true, tzOpen: open, tzToggleLabel: open ? 'Close the trend report' : 'Open the trend report', tzToggle: () => { this.setState({ tzOpen: !this.state.tzOpen }); } };
if (!open) return out;
const T = this.tzBuild(F); const ms = s.msMasters || {}; const L = (k) => (ms[k] || []).filter((x) => x.active).map((x) => x.v);
const roles = (s.rmRoles || []).filter((r) => r.perms && r.perms.export).map((r) => r.name); const allowed = !!actor && can(actor, 'export');
const sty = (d, worse) => (d === 0 || d === '' ? 'color:#5B6965' : ((d > 0) === worse ? 'color:#A3361F;font-weight:600' : 'color:#0E6B5B;font-weight:600'));
const worse = (l) => /overdue|open|cancel|quality impacting|critical|major|average days|repeat|invalidated|adverse|confirmed|class/i.test(l) && !/closed on time|effective/i.test(l);
Object.assign(out, {
tzModOpts: this.b6Opts(this.tzMods(), F.mod, 'Module'), tzSetMod: (e) => setF({ mod: e.target.value || 'cc' }),
tzPerOpts: this.b6Opts(this.tzPresets(), F.per, 'Period'), tzSetPer: (e) => setF({ per: e.target.value || 'This year' }),
tzIsCustom: F.per === 'Custom range', tzFromVal: F.from || '', tzSetFrom: (e) => setF({ from: e.target.value }), tzToVal: F.to || '', tzSetTo: (e) => setF({ to: e.target.value }),
tzUnitOpts: this.b6Opts(['Month', 'Quarter'], F.unit, 'Trend by'), tzSetUnit: (e) => setF({ unit: e.target.value || 'Month' }),
tzErr: !!T.err, tzErrText: T.err || '', tzHas: !T.err
});
if (T.err) return out;
const mxB = Math.max(1, ...T.buckets.map((b) => Math.max(b.opened, b.closed, b.canc, b.openEnd)));
const px = (v) => Math.round(110 * v / mxB) + 'px';
Object.assign(out, {
tzScope: T.name + ' · this period ' + T.period + ' · previous period ' + T.prevText + ' · same period last year ' + T.lyText + ' · ' + T.count + ' records in the module' + (T.k === 'all' ? 's' : '') + ', ' + T.detailRows.length + ' in the period.',
tzKpi: T.metrics.map((m) => { const d1 = m.cur !== null && m.prev !== null ? m.cur - m.prev : ''; const d2 = m.cur !== null && m.ly !== null ? m.cur - m.ly : ''; const w = worse(m.label); return { label: m.label, cur: this.tzFmtV(m.cur), prev: this.tzFmtV(m.prev), chg: this.tzChg(m.cur, m.prev) || '0', chgStyle: sty(d1, w), ly: this.tzFmtV(m.ly), chgLy: this.tzChg(m.cur, m.ly) || '0', chgLyStyle: sty(d2, w), guide: m.guide }; }),
tzBars: T.buckets.map((b) => ({ label: b.label, os: 'width:12px;height:' + px(b.opened) + ';background:#1F64B0;border-radius:2px 2px 0 0', cs: 'width:12px;height:' + px(b.closed) + ';background:#0E6B5B;border-radius:2px 2px 0 0', xs: 'width:12px;height:' + px(b.canc) + ';background:#D9822B;border-radius:2px 2px 0 0', o: b.opened, c: b.closed, x: b.canc, open: b.openEnd, tip: b.label + ': raised ' + b.opened + ', closed ' + b.closed + ', cancelled ' + b.canc + ', open at end ' + b.openEnd + ', quality impacting raised ' + b.qi })),
tzMods2: !!T.modRows, tzModRows: (T.modRows || []).map((r) => ({ mod: r[0], v: r.slice(1).map((m) => this.tzFmtV(m.cur) + ' (' + this.tzFmtV(m.prev) + ')').join(' · ') })),
tzBd: T.breakdown.map((bd) => ({ dim: bd.dim, rows: bd.rows.map((r) => ({ v: r[0], a: r[1], b: r[2], c: r[3], d: r[4], e: r[5] })) })),
tzDetText: T.detailRows.length + ' record' + (T.detailRows.length === 1 ? '' : 's') + ' raised, closed or cancelled in the period, or open during it. The PDF lists them; the Excel workbook carries every field (' + T.detailCols.length + ' columns) with filter and sort.',
tzCanDl: allowed, tzNoDl: !allowed, tzNoDlText: (actor ? actor.name : 'This person') + ' can view the trend but cannot download it. Downloads are limited to: ' + roles.join(', ') + '.',
tzFmtOpts: this.b6Opts([{ v: 'pdf', l: 'PDF report with charts, not editable' }, { v: 'xlsx', l: 'Excel workbook with charts and all records, protected' }], G.fmt || '', 'Format'), tzSetFmt: (e) => this.setState({ tzG: Object.assign({}, this.state.tzG || {}, { fmt: e.target.value }) }),
tzPurOpts: this.b6Opts(L('rptPurpose'), G.purpose || '', 'Purpose'), tzSetPur: (e) => this.setState({ tzG: Object.assign({}, this.state.tzG || {}, { purpose: e.target.value }) }),
tzIdVal: (this.tzCred || {}).id || '', tzSetId: (e) => { this.tzCred = Object.assign({}, this.tzCred || {}, { id: e.target.value }); }, tzSetPw: (e) => { this.tzCred = Object.assign({}, this.tzCred || {}, { pw: e.target.value }); },
tzGo: () => { this.tzGo(actor, can); }
});
return out;
}
async tzGo(actor, can) {
const s = this.state; const F = Object.assign({ mod: 'cc', per: 'This year', unit: 'Month' }, s.tzF || {}); const G = s.tzG || {}; const T = this.tzBuild(F); const block = (m) => this.setState({ rptMsg: 'Blocked. ' + m, rptOk: false });
const roles = (s.rmRoles || []).filter((r) => r.perms && r.perms.export).map((r) => r.name);
if (!actor) return;
if (!can(actor, 'export')) { block(actor.name + ' cannot download reports. Downloads are limited to people whose role has the Export permission: ' + roles.join(', ') + '.'); return; }
const locks = s.alLock || {}; if (locks[actor.name]) { block(actor.name + ' is locked after three failed attempts (21 CFR 11.300). The IT administrator must unlock the account.'); return; }
if (T.err) { block(T.err); return; }
if (!G.fmt) { block('Select the format: PDF report or Excel workbook.'); return; }
if (!G.purpose) { block('Select the purpose of the download.'); return; }
const acc = (s.rmUsers || []).find((u) => u.name === actor.name) || {};
const lg = String((this.tzCred || {}).id || '').trim(); const pw = String((this.tzCred || {}).pw || '');
try { const el = document.getElementById('tz-pw'); if (el) el.value = ''; } catch (er) { } this.tzCred = Object.assign({}, this.tzCred || {}, { pw: '' });
if (!lg || !pw) { block('Enter your login ID and password to generate the report (21 CFR 11.200).'); return; }
const now = this.alStamp(); const fails = Object.assign({}, s.alFail || {});
if (lg.toLowerCase() !== String(acc.login || '').toLowerCase() || !this.uaPwOk(actor.name, pw)) {
const n = (fails[actor.name] || 0) + 1; fails[actor.name] = n; const log = (s.alSigLog || []).concat([{ when: now, who: actor.name, mod: 'Reports', kind: 'Failed password', text: 'Trend report, attempt ' + n + ' of 3' }]);
if (n >= 3) { this.setState({ rptMsg: 'Blocked. The login ID or password is not correct. Third failed attempt in a row. ' + actor.name + ' is now locked (21 CFR 11.300).', rptOk: false, alFail: fails, alLock: Object.assign({}, locks, { [actor.name]: { when: now, mod: 'Reports' } }), alSigLog: log.concat([{ when: now, who: actor.name, mod: 'Reports', kind: 'Account locked', text: 'Locked after three failed passwords in a row' }]) }); return; }
this.setState({ rptMsg: 'Blocked. The login ID or password is not correct. Failed attempt ' + n + ' of 3.', rptOk: false, alFail: fails, alSigLog: log }); return;
}
const roleN = actor.roles.map((r) => ((s.rmRoles || []).find((x) => x.id === r) || { name: r }).name).join(', ');
const nx = s.rptDlNext || 1; const id = this.yrId('DL', this.b6Pad(nx)); const who = actor.name + ' (' + acc.login + ')';
const title = 'Trend and comparison report: ' + T.name;
const meta = { id, title, desc: 'Raised, closed, cancelled, open, overdue and quality impacting records for ' + T.period + ', by ' + T.unit.toLowerCase() + ', compared with the previous period and the same period last year, with breakdowns and every record of the period. For management review, product quality review and trend review.', who, when: now,
notice: G.fmt === 'pdf' ? 'Controlled copy generated by the eQMS. The PDF is protected: it can be printed, but it cannot be changed, copied or annotated.' : 'Controlled copy generated by the eQMS. The workbook and its sheets are protected and read only. The Records sheet allows filter and sort; the trend charts are built in.',
info: [['Generated by', who + ', ' + roleN], ['Date and time', now + ' (system time)'], ['Download ID', id], ['Purpose', G.purpose], ['Module', T.name], ['This period', T.period + ' (' + T.R.label.toLowerCase() + ')'], ['Previous period', T.prevText], ['Same period last year', T.lyText], ['Trend by', T.unit]] };
let bytes; let ext; let mime;
try { if (G.fmt === 'pdf') { bytes = this.tzPdfDoc(meta, T); ext = 'pdf'; mime = 'application/pdf'; } else { bytes = this.tzXlsxDoc(meta, T); ext = 'xlsx'; mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; } } catch (er) { block('The file could not be generated (' + (er && er.message ? er.message : 'error') + ').'); return; }
this.tzLastBytes = bytes;
let hash = ''; try { const h = await crypto.subtle.digest('SHA-256', bytes); hash = Array.prototype.map.call(new Uint8Array(h), (b) => ('0' + b.toString(16)).slice(-2)).join(''); } catch (er) { hash = ''; }
const fn = id + '_trend_' + T.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) + '_' + this.lbFmt(T.R.a).replace(/ /g, '') + '-' + this.lbFmt(T.R.b).replace(/ /g, '') + '.' + ext;
const r = await this.rptSaveBin(fn, mime, bytes);
if (r !== 'saved') { this.setState({ rptMsg: r === 'cancelled' ? 'Download cancelled. Nothing was recorded.' : 'Blocked. The file could not be saved. Try again.', rptOk: false }); return; }
if (fails[actor.name]) fails[actor.name] = 0;
const fmtL = G.fmt === 'pdf' ? 'PDF with charts, not editable' : 'Excel workbook with charts, protected';
const filt = 'Period ' + T.period + '; previous ' + T.prevText + '; last year ' + T.lyText + '; by ' + T.unit.toLowerCase();
const entry = { id, when: now, who: actor.name, login: acc.login, role: roleN, report: 'tq-' + T.k, title, fmt: fmtL, file: fn, rows: T.detailRows.length, of: T.count, filters: filt, purpose: G.purpose, hash, size: bytes.length };
this.setState({ rptDl: (s.rptDl || []).concat([entry]), rptDlNext: nx + 1, alFail: fails, tzG: { fmt: G.fmt }, rptMsg: title + ' downloaded as ' + fmtL + ' by ' + who + ': ' + id + ', ' + filt + ', ' + T.detailRows.length + ' records, purpose: ' + G.purpose + '. SHA-256 ' + (hash ? hash.slice(0, 16) + '…' : 'not available') + '. Recorded in the download register and the audit trail.', rptOk: true });
}
