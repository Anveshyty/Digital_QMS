'use strict';
// What may be entered in a logbook, a designed log, a particle monitoring record or a cleaning record (port of
// server/logbooks.php, b80): the fields, limits, rules and order of the approved format.
const fs = require('fs');
const path = require('path');
const P = require('./php');
const { g, has, text, isArr, isStr, count, same, inList, values, parseDay, dayEq, int, float, empty, mbLen, column, diffKey, union, keys, entries, isNumeric } = P;

const NUMBER = /^-?\d+(\.\d+)?$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const BOOK = ['rid', 'ver', 'type', 'title', 'area', 'dept', 'custodian', 'ops', 'issued', 'cap', 'sched', 'prev'];
const FORMAT = ['type', 'title', 'dept', 'line', 'cap', 'cols', 'rules', 'inter', 'sched', 'sign', 'instr', 'fields'];
const REST = [[2816, 3520], [23, 29]];
const OPERATION = [[281600, 352000], [2344, 2930]];
const GRADE_A = 'L155';
const LOCATIONS = /^L1(4[1-9]|5[0-8]|6[0-4])$/;
let cleaningFormat = null;
const CLEANING = () => cleaningFormat || (cleaningFormat = JSON.parse(fs.readFileSync(path.join(__dirname, 'cleaning.json'), 'utf8')));
const rtrimChars = (s, chars) => { let e = s.length; while (e > 0 && chars.indexOf(s[e - 1]) >= 0) e--; return s.slice(0, e); };

class Logbooks {
  // can(name, perm): bool; signs(name): Promise<bool> (has just signed); dept(name): string
  constructor(db, can, signs, dept) { Object.assign(this, { db, can, signs, dept }); }

  async check(coll, old, nw) {
    switch (coll) {
      case 'lbRec': case 'fdFmts': return this.format(old, nw);
      case 'lbBook': return this.book(old, nw);
      case 'fdLogs': return this.log(old, nw);
      case 'lfRecs': return this.lineRecord(old, nw);
      default: return null;
    }
  }

  format(old, nw) {
    if (old === null || [g(old, 'status', ''), g(nw, 'status', '')].indexOf('Draft') >= 0 || !this.changed(FORMAT, old, nw)) return null;
    return text(g(nw, 'id', '')) + ' version ' + text(g(nw, 'ver', '')) + ' is no longer a draft. Its fields, limits and rules are only changed in a new version.';
  }

  // ---- logbooks
  async book(old, nw) {
    const id = text(g(nw, 'id', ''));
    const format = await this.formatOf('lbRec', g(nw, 'rid'), g(nw, 'ver'));
    if (old === null) {
      if (!format || g(format, 'status', '') !== 'Effective' || int(g(nw, 'cap', 0)) !== int(g(format, 'cap', 0))) return id + ' can only be issued on an effective format, with its number of lines.';
      const row = await this.db.find('R~lbBook~' + this.db.encodeId(text(g(nw, 'prev', ''))));
      if (row && !row.deleted) { let st = ''; try { st = g(JSON.parse(row.body), 'status', ''); } catch (e) { st = ''; } if (st !== 'Closed') return text(nw.prev) + ' is not closed, so ' + id + ' cannot replace it.'; }
    } else if (this.changed(BOOK, old, nw)) return 'The format, size, operators and schedule of ' + id + ' cannot be changed after it was issued.';
    else if (g(old, 'status', '') !== 'Active') return this.changed(['status', 'entries', 'miss', 'reviews'], old, nw) ? id + ' is closed. It takes no more entries.' : null;

    const had = this.items(old, 'entries'); const hs = this.items(nw, 'entries');
    if (hs.length < had.length) return 'Lines of ' + id + ' are not removed. Correct a line instead.';
    const corrects = new Map();
    for (let i = had.length; i < hs.length; i++) { const e = hs[i]; if (!empty(g(e, 'corrects'))) corrects.set(int(e.corrects) - 1, i); }
    for (let i = 0; i < hs.length; i++) {
      const e = hs[i]; const was = had[i] === undefined ? null : had[i];
      if (same(e, was)) {
        if (corrects.has(i) && g(e, 'status', '') !== 'Corrected') return 'The corrected line ' + (i + 1) + ' of ' + id + ' is marked as corrected.';
        continue;
      }
      let why = was === null ? await this.line(nw, format, hs, i, corrects) : (!same(this.rest(was), this.rest(e)) ? 'Line ' + (i + 1) + ' of ' + id + ' cannot be changed. Correct it with a new line.' : null);
      if (why === null) why = await this.verified(id, was === null ? { status: 'Entered' } : was, e, i + 1, corrects.has(i));
      if (why) return why;
    }
    return (await this.missed(id, old, nw)) || (await this.reviewed(id, old, nw)) || (g(nw, 'status', '') === 'Closed' ? this.closes(id, nw) : null);
  }

  rest(line) { return diffKey(line, { status: 1, verBy: 1, verSig: 1 }); }

  async line(book, format, lines, i, corrects) {
    const id = text(g(book, 'id', ''));
    const e = lines[i]; const no = i + 1;
    const by = text(g(e, 'by', ''));
    if (g(e, 'no') !== no || g(e, 'id') !== 'E' + no) return 'The next line of ' + id + ' is number ' + no + '.';
    if (!this.operates(book, by)) return (by || 'This person') + ' is not an operator or the custodian of ' + id + '.';
    if (!this.recent(g(e, 'when'))) return 'A line of ' + id + ' is entered on the day of the work.';
    if (await this.newer(book)) return 'The format of ' + id + ' was revised. Close this book and open the new one.';
    const valid = [];
    for (let n = 0; n < i; n++) { const x = lines[n]; if (corrects.has(n) ? corrects.get(n) > i : g(x, 'status', '') !== 'Corrected') valid.push([n, x]); }
    if (!empty(g(e, 'corrects'))) {
      const target = int(e.corrects) - 1;
      const free = corrects.get(target) === i && (valid.some((p) => p[0] === target) || (g(lines[target], 'status', '') === 'Corrected' && target < i && !this.correctedBefore(lines, target, i)));
      if (!free || this.blank(g(e, 'corrReason', ''))) return 'A correction in ' + id + ' needs a line that is not corrected yet, and the reason.';
    } else {
      const why = await this.interlocked(book, format, valid, corrects, e); if (why) return why;
    }
    return this.values(book, format, e);
  }

  correctedBefore(lines, target, i) { return lines.slice(0, i).some((x) => int(g(x, 'corrects', 0)) === target + 1); }

  async interlocked(book, format, valid, corrects, e) {
    const id = text(g(book, 'id', ''));
    if (valid.length >= int(g(book, 'cap', 0))) return id + ' is full. Close it and open a new one.';
    const last = valid.length ? valid[valid.length - 1][1] : null;
    if (g(book, 'type', '') === 'Equipment usage' && g(g(last, 'v'), 'cl', '') === 'No' && g(g(e, 'v'), 'act', '') !== 'Cleaning') return 'The last use of ' + text(g(book, 'area', '')) + ' (line ' + text(g(last, 'no')) + ' of ' + id + ') was not followed by cleaning. Record a Cleaning activity first.';
    const waits = (x) => g(x, 'status', '') === 'Entered';
    for (const lock of values(g(format, 'inter', []))) {
      if (lock === 'prev' && last && waits(last)) return 'Line ' + text(g(last, 'no')) + ' of ' + id + ' must be verified before a new line.';
      if (lock === 'oolv' && valid.some((p) => waits(p[1]) && !empty(g(p[1], 'flags')))) return 'A flagged line of ' + id + ' is waiting for verification. No new line before that.';
      if (lock === 'miss') { const day = this.unexplained(book, valid.map((p) => p[1])); if (day) return 'The scheduled activity of ' + day + ' is missing in ' + id + '. Record the reason first.'; }
    }
    return null;
  }

  async values(book, format, e) {
    const cols = column(this.items(format, 'cols'), null, 'k');
    const rules = this.items(format, 'rules');
    const v = isArr(g(e, 'v')) ? e.v : {};
    const line = 'Line ' + text(g(e, 'no')) + ' of ' + text(g(book, 'id', ''));
    if (count(diffKey(v, cols)) || values(v).some((x) => !isStr(x))) return line + ' has a value that is not in the format of this book.';
    const flags = [];
    for (const [k, c] of entries(cols)) {
      const label = text(g(c, 'label', k));
      const val = g(v, k, '');
      const shows = rules.filter((r) => g(r, 'act', '') === 'show' && g(r, 'tgt') === k);
      if (shows.length && !shows.some((r) => this.hit(r, v, cols))) {
        if (val !== '' && !shows.some((r) => g(v, text(g(r, 'f', '')), '') === '')) return line + ': ' + label + ' does not apply here.';
        if (val === '') continue;
      }
      const type = g(c, 't', '');
      if (type === 'autod') { if (!same(val, g(e, 'when'))) return line + ': ' + label + ' is the day of the entry.'; continue; }
      if (this.blank(val)) {
        if (!empty(g(c, 'req')) || rules.some((r) => g(r, 'act', '') === 'require' && g(r, 'tgt') === k && this.hit(r, v, cols))) return line + ': complete ' + label + '.';
        continue;
      }
      if (type === 'number') {
        if (!NUMBER.test(val)) return line + ': ' + label + ' must be a number.';
        if (this.outside(float(val), c)) flags.push([label + ' ' + val + ' is outside ', false]);
      } else if (type === 'time' && !TIME.test(val)) return line + ': ' + label + ' must be a time such as 14:30.';
      else if ((type === 'sel' && !inList(val, g(c, 'opts', []))) || (type === 'yn' && ['Yes', 'No'].indexOf(val) < 0)) return line + ': ' + val + ' is not one of the values of ' + label + '.';
    }
    for (const r of rules) {
      if (['block', 'flag'].indexOf(g(r, 'act', '')) >= 0 && this.hit(r, v, cols)) {
        const t = text(g(r, 'msg', '')) || this.ruleText(r, cols);
        if (r.act === 'block') return rtrimChars(t, '.') + '.';
        flags.push([t, true]);
      }
    }
    for (const p of await this.rows('otPar')) {
      const col = text(g(p, 'col', ''));
      const m = isStr(g(v, col, '')) ? String(g(v, col, '')).match(/^-?\d+(\.\d+)?/) : null;
      if (!empty(g(p, 'cur')) && g(p, 'src', '') === 'eLogbook' && same(g(p, 'rid'), g(book, 'rid', '')) && (empty(g(p, 'point')) || same(p.point, g(book, 'area'))) && m) {
        const level = this.trend(p.cur, parseFloat(m[0]));
        if (level) flags.push(['Trend limit of ' + text(g(p, 'id', '')) + ' ' + text(g(p, 'name', '')) + ': ', false, ' beyond the ' + level + ' limit']);
      }
    }
    return this.flagged(line, flags, e, 1);
  }

  flagged(line, flags, e, remark) {
    const hs = (isArr(g(e, 'flags')) ? values(e.flags) : []).filter(isStr);
    for (const f of flags) {
      if (!hs.some((x) => (f[1] ? x === f[0] : x.startsWith(f[0]) && x.endsWith(f[2] === undefined ? '' : f[2])))) {
        return line + ': ' + rtrimChars(f[0], ': ') + (f[1] ? '' : (f[2] === undefined ? '' : f[2]) + (f[2] !== undefined ? '' : ' the limit')) + '. The line must be flagged.';
      }
    }
    return flags.length && mbLen(text(g(e, 'remark', '')).trim()) < remark ? line + ' is flagged. Enter a remark that explains it' + (remark > 1 ? ', at least ' + remark + ' characters.' : '.') : null;
  }

  hit(r, v, cols) {
    const f = text(g(r, 'f', ''));
    const val = String(g(v, f, '')).trim();
    if (!has(cols, f) || val === '') return false;
    const w = text(g(r, 'val', ''));
    const op = g(r, 'op', '');
    if (g(cols[f], 't', '') !== 'number') return op === 'is not' ? val !== w : val === w;
    if (!isNumeric(val) || !isNumeric(w)) return false;
    switch (op) {
      case 'is': return float(val) === float(w);
      case 'is not': return float(val) !== float(w);
      case 'is above': return float(val) > float(w);
      default: return float(val) < float(w);
    }
  }

  ruleText(r, cols) {
    const f = text(g(r, 'f', ''));
    return 'When ' + text(g(cols[f], 'label', f)) + ' ' + text(g(r, 'op', '')) + ' ' + text(g(r, 'val', '')) + ', ' + (r.act === 'flag' ? 'flag' : 'stop') + ' the line.';
  }

  outside(n, c) { return (isNumeric(g(c, 'min', '')) && n < float(c.min)) || (isNumeric(g(c, 'max', '')) && n > float(c.max)); }

  trend(limits, n) {
    const beyond = (k) => this.outside(n, { min: g(limits, k + 'Lo', ''), max: g(limits, k + 'Hi', '') });
    return beyond('spec') ? null : (beyond('act') ? 'action' : (beyond('alt') ? 'alert' : null));
  }

  async verified(id, was, e, no, corrected) {
    const by = text(g(e, 'verBy', ''));
    if (by !== text(g(was, 'verBy', '')) || !same(g(e, 'verSig'), g(was, 'verSig'))) {
      if (by === '' || !empty(g(was, 'verBy')) || g(was, 'status', '') !== 'Entered') return 'The verification of line ' + no + ' of ' + id + ' cannot be changed.';
      if (by === g(e, 'by', '')) return 'The person who made line ' + no + ' of ' + id + ' cannot verify it.';
      if (!this.can(by, 'review') || !(await this.signs(by)) || g(g(e, 'verSig'), 'who') !== by) return 'Line ' + no + ' of ' + id + ' is verified by a second person with the Review permission, who signs for it.';
    }
    const state = corrected || g(was, 'status', '') === 'Corrected' ? 'Corrected' : (by === '' ? 'Entered' : 'Verified');
    return g(e, 'status', '') === state ? null : 'Line ' + no + ' of ' + id + ' is marked as ' + state + '.';
  }

  unexplained(book, valid) {
    const sched = g(book, 'sched');
    const freq = g(sched, 'freq', ''); let start = parseDay(g(sched, 'from'));
    if (!freq || !start) return null;
    const over = P.gmYmd(-12 * 3600); const latest = P.gmYmd(14 * 3600);
    const need = Math.max(1, int(g(sched, 'per', 1)));
    const periods = [];
    for (let i = 0; i < 400 && start.ymd <= latest; i++) {
      const end = freq === 'Daily' ? start.addDays(0) : freq === 'Weekly' ? start.addDays(6) : start.addMonths(1).addDays(-1);
      periods.push([start, end]); start = end.addDays(1);
    }
    const days = valid.map((e) => parseDay(g(e, 'when')));
    const explained = column(this.items(book, 'miss'), 'key');
    for (const [from, to] of periods.slice(-31)) {
      if (to.ymd < over && !inList(from.dMY(), explained) && days.filter((d) => d && d.ymd >= from.ymd && d.ymd <= to.ymd).length < need) return from.dMY();
    }
    return null;
  }

  async missed(id, old, nw) {
    const had = this.items(old, 'miss'); const hs = this.items(nw, 'miss');
    if (!same(hs.slice(0, had.length), had)) return 'The reasons for missed activities of ' + id + ' cannot be changed.';
    for (const m of hs.slice(had.length)) {
      if (!this.operates(nw, text(g(m, 'by', ''))) || this.blank(g(m, 'reason', '')) || this.blank(g(m, 'note', ''))) return 'A missed activity of ' + id + ' needs a reason and a note from an operator or the custodian.';
    }
    return null;
  }

  async reviewed(id, old, nw) {
    const had = this.items(old, 'reviews'); const hs = this.items(nw, 'reviews');
    if (!same(hs.slice(0, had.length), had)) return 'The periodic reviews of ' + id + ' cannot be changed.';
    for (const r of hs.slice(had.length)) {
      const by = text(g(r, 'by', ''));
      if (!this.can(by, 'review') || !(await this.signs(by)) || inList(by, g(nw, 'ops', []))) return 'The periodic review of ' + id + ' is signed by a person with the Review permission who is not an operator of the book.';
      if (this.unverified(nw)) return 'All lines of ' + id + ' are verified before the periodic review.';
    }
    return null;
  }

  async closes(id, nw) {
    const by = text(g(nw, 'closedBy', ''));
    const why = g(nw, 'closeReason', '');
    const lines = this.items(nw, 'entries').filter((e) => g(e, 'status', '') !== 'Corrected').length;
    if (!this.can(by, 'approveQa') || !(await this.signs(by))) return id + ' is closed and signed by a QA approver.';
    if (this.unverified(nw)) return 'All lines of ' + id + ' must be verified before it is closed.';
    if (this.blank(why)) return 'Closing ' + id + ' needs a reason.';
    if (why === 'Book full' && lines < int(g(nw, 'cap', 0))) return id + ' still has lines left.';
    if (why === 'Format revised' && !(await this.newer(nw))) return 'The format of ' + id + ' has not been revised.';
    return null;
  }

  unverified(book) { return this.items(book, 'entries').some((e) => g(e, 'status', '') === 'Entered'); }
  operates(book, who) { return who !== '' && this.can(who, 'raise') && (inList(who, g(book, 'ops', [])) || g(book, 'custodian') === who); }
  async newer(book) { return (await this.rows('lbRec')).some((r) => same(g(r, 'id'), g(book, 'rid', '')) && g(r, 'status', '') === 'Effective' && float(r.ver) > float(g(book, 'ver', 0))); }

  // ---- designed logs
  async log(old, nw) {
    const id = text(g(nw, 'id', ''));
    const f = await this.formatOf('fdFmts', g(nw, 'fid'), g(nw, 'ver'));
    if (!f) return 'The format of ' + id + ' does not exist.';
    const fields = (sec) => column(this.items(f, 'fields').filter((x) => g(x, 'sec', '') === sec && g(x, 't', '') !== 'inst'), null, 'k');
    if (old === null) {
      if (g(f, 'status', '') !== 'Effective' || !this.uses(f, text(g(nw, 'by', '')))) return id + ' is issued on an effective format, by its department or by Quality Assurance.';
      const [why, flags] = await this.designed(fields('h'), isArr(g(nw, 'head')) ? nw.head : {});
      if (why || flags.length) return id + ': ' + (why === null ? 'a value in the header must be within its limit.' : why);
    } else if (this.changed(['fid', 'ver', 'by', 'issued', 'head'], old, nw)) return 'The format and the header of ' + id + ' cannot be changed after it was issued.';
    else if (g(old, 'status', '') !== 'Active') return this.changed(['status', 'entries', 'closeWhy'], old, nw) ? id + ' is closed. It takes no more entries.' : null;

    const had = this.items(old, 'entries'); const hs = this.items(nw, 'entries');
    if (hs.length < had.length) return 'Lines of ' + id + ' are not removed.';
    if (hs.length > Math.max(had.length, int(g(f, 'cap', 0)))) return id + ' is full. Close it and issue the next log.';
    for (let i = 0; i < hs.length; i++) {
      const e = hs[i]; const was = had[i] === undefined ? null : had[i];
      if (!same(e, was)) { const why = await this.entry(id, f, fields('c'), was, e, i + 1); if (why) return why; }
    }
    if (g(nw, 'status', '') === 'Closed') {
      const who = column(this.items(nw, 'hist').slice(this.items(old, 'hist').length), 'who');
      let ok = false; for (const w of who) { if (isStr(w) && this.can(w, 'review') && (await this.signs(w))) { ok = true; break; } }
      if (!ok || this.blank(g(nw, 'closeWhy', ''))) return id + ' is closed, with a reason, by a person with the Review permission who signs for it.';
      if (hs.some((e) => empty(g(e, 'rev')) || (g(f, 'sign', '') === 'check' && empty(g(e, 'chk'))))) return 'All lines of ' + id + ' are reviewed before it is closed.';
    }
    return null;
  }

  async entry(id, f, fields, was, e, no) {
    const line = 'Line ' + no + ' of ' + id;
    const by = text(g(e, 'by', ''));
    const corr = this.items(e, 'corr');
    const had = was === null ? [] : this.items(was, 'corr');
    const vals = isArr(g(e, 'vals')) ? e.vals : {};
    if (was === null) {
      if (g(e, 'no') !== no) return 'The next line of ' + id + ' is number ' + no + '.';
      if (!this.uses(f, by) || !(await this.signs(by))) return line + ' is recorded and signed by a person of ' + text(g(f, 'dept', '')) + ' or Quality Assurance.';
      if (g(f, 'status', '') !== 'Effective') return text(g(f, 'id', '')) + ' version ' + text(g(f, 'ver', '')) + ' is no longer effective. Close ' + id + ' and issue a new log.';
      if (!this.recent(g(e, 'when')) || values(fields).some((x) => g(x, 't', '') === 'auto' && !same(g(vals, g(x, 'k')), g(e, 'when')))) return line + ' has the date and time of its signature.';
    } else {
      const kept = { vals: 1, flags: 1, remark: 1, corr: 1, chk: 1, rev: 1 };
      if (!same(diffKey(was, kept), diffKey(e, kept)) || !same(corr.slice(0, had.length), had)) return line + ' cannot be changed. Correct a field of it instead.';
    }
    const added = corr.slice(had.length);
    const before = was === null ? vals : g(was, 'vals', {});
    const changed = union(P.filterKeep(vals, (x, k) => !same(x, g(before, k, ''))), diffKey(before, vals));
    for (const c of added) {
      const who = text(g(c, 'by', ''));
      if (!empty(g(was, 'rev')) || !this.uses(f, who) || !(await this.signs(who)) || mbLen(text(g(c, 'why', '')).trim()) < 10) return line + ' is corrected before its review, with a reason of at least ten characters, and signed.';
    }
    for (const k of keys(changed)) {
      const steps = added.filter((c) => same(g(c, 'label'), g(g(fields, k), 'label', k)));
      const prev = g(before, k, ''); const prevText = empty(prev) ? 'blank' : prev;
      if (!steps.length || g(g(fields, k), 't', 'auto') === 'auto' || !same(g(steps[0], 'old'), prevText) || !same(g(steps[steps.length - 1], 'nv'), g(vals, k, ''))) return line + ': the correction does not say what was recorded before.';
    }
    if (was === null || added.length) {
      let [why, flags] = await this.designed(fields, vals, was === null ? null : changed);
      if (why === null) why = this.flagged(line, flags, e, was === null ? 10 : 1);
      if (why) return why.startsWith(line) ? why : line + ': ' + why;
    } else if (this.changed(['flags', 'remark'], was, e)) return line + ' cannot be changed. Correct a field of it instead.';

    const chk = isArr(g(e, 'chk')) ? e.chk : null;
    const rev = isArr(g(e, 'rev')) ? e.rev : null;
    const checker = text(g(chk, 'by', ''));
    if (!same(chk, g(was, 'chk'))) {
      if (chk === null ? !added.length : (!empty(g(was, 'chk')) && !added.length)) return 'The check of line ' + no + ' of ' + id + ' cannot be changed.';
      if (chk !== null && (checker === by || !this.in(f, checker) || !(await this.signs(checker)) || !['review', 'execute', 'raise'].some((p) => this.can(checker, p)))) return line + ' is checked and signed by a second person of ' + text(g(f, 'dept', '')) + ' or Quality Assurance.';
    } else if (added.length && chk !== null) return line + ' needs a new check after the correction.';
    if (!same(rev, g(was, 'rev'))) {
      const who = text(g(rev, 'by', ''));
      if (!empty(g(was, 'rev')) || ['', by, checker].indexOf(who) >= 0 || !this.can(who, 'review') || !(await this.signs(who))) return line + ' is reviewed and signed by a person with the Review permission who did not record or check it.';
      if (g(f, 'sign', '') === 'check' && !chk) return line + ' is checked before it is reviewed.';
    }
    return null;
  }

  async designed(fields, vals, changed = null) {
    if (count(diffKey(vals, fields)) || values(vals).some((x) => !isStr(x))) return ['it has a value that is not in the format.', []];
    const flags = [];
    for (const [k, f] of entries(fields)) {
      const type = g(f, 't', ''); const label = text(g(f, 'label', k)); const v = g(vals, k, '');
      if (type === 'auto') continue;
      if (type === 'num' && NUMBER.test(v) && this.outside(float(v), f)) flags.push([label + ' ' + v + (empty(g(f, 'unit')) ? '' : ' ' + text(f.unit)) + ' is outside ', false]);
      else if (type === 'yn' && ['Yes', 'No'].indexOf(v) >= 0 && !empty(g(f, 'exp')) && v !== f.exp) flags.push([label + ' answered ' + v + ' (expected ' + text(f.exp) + ')', true]);
      if (changed !== null && !has(changed, k)) continue;
      if (this.blank(v)) { if (!empty(g(f, 'req'))) return ['complete ' + label + '.', []]; continue; }
      let why = null;
      if (type === 'num') why = !NUMBER.test(v) ? label + ' must be a number.' : (isNumeric(g(f, 'dec', '')) && (String(v).split('.')[1] || '').length > int(f.dec) ? label + ' is recorded with at most ' + text(f.dec) + ' decimal places.' : null);
      else if (type === 'date') why = !/^\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}$/.test(v) ? label + ' must be a date such as 05 Mar 2026.' : (parseDay(v).ymd > P.gmYmd(14 * 3600) ? label + ' cannot be a future date.' : null);
      else if (type === 'time') why = TIME.test(v) ? null : label + ' must be a time such as 14:05.';
      else if (type === 'tick') why = v === 'Ticked' ? null : label + ' must be ticked.';
      else if (type === 'text') why = mbLen(v) > 300 ? label + ' is longer than 300 characters.' : null;
      else why = (await this.offered(f, v)) ? null : v + ' is not an active value of ' + label + '.';
      if (why) return [why, []];
    }
    return [null, flags];
  }

  async offered(f, v) {
    const src = text(g(f, 'src', ''));
    const active = async (coll, state) => (await this.rows(coll)).filter((r) => g(r, 'status', '') === state);
    let list = null;
    switch (g(f, 't', '')) {
      case 'dd': list = values(g(f, 'opts', [])); break;
      case 'yn': list = ['Yes', 'No', 'NA']; break;
      case 'mst': { const m = await this.master(src); list = isArr(m) ? column(values(m).filter((x) => !empty(g(x, 'active'))), 'v') : null; break; }
      case 'mdt': list = (await this.rows('mdRecs')).length ? (await active('mdRecs', 'Active')).filter((r) => same(g(r, 'type'), src)).map((r) => text(r.id) + ' ' + text(r.name)) : null; break;
      case 'emp': list = (await this.rows('mdEmp')).length ? column(await active('mdEmp', 'Active'), 'name') : null; break;
      case 'batch': list = column(await active('bpBatch', 'In progress'), 'batchNo'); break;
      default: list = null;
    }
    return list === null || inList(v, list);
  }

  async master(list) {
    const row = await this.db.find('V~msMasters');
    if (!row || row.deleted) return null;
    try { return g(JSON.parse(row.body), list); } catch (e) { return null; }
  }

  in(format, who) { return [g(format, 'dept', ''), 'Quality Assurance'].indexOf(this.dept(who)) >= 0; }
  uses(format, who) { return who !== '' && this.in(format, who) && (this.can(who, 'raise') || this.can(who, 'execute')); }

  // ---- particle monitoring
  async lineRecord(old, nw) {
    if (old && !same(g(old, 'kind'), g(nw, 'kind'))) return text(g(nw, 'id', '')) + ' cannot become another kind of record.';
    switch (g(nw, 'kind', '')) {
      case 'nvpc': return this.particles(old, nw);
      case 'cln': return this.cleaning(old, nw);
      default: return null;
    }
  }

  async particles(old, nw) {
    const id = text(g(nw, 'id', ''));
    const rest = g(nw, 'cond', '') === 'At rest';
    const points = rest ? ['rest'] : ['ini', 'end'];
    const had = isArr(g(old, 'locs')) ? old.locs : {};
    const hs = isArr(g(nw, 'locs')) ? nw.locs : {};
    if (old && (this.changed(['cond', 'bid', 'start'], old, nw) || count(diffKey(had, hs)))) return 'The condition, the batch and the readings of ' + id + ' cannot be taken back.';
    if (old && g(old, 'status', '') !== 'In progress') return this.changed(['locs', 'exc', 'dev', 'end'], old, nw) ? 'The readings of ' + id + ' are closed.' : null;
    const worst = { Within: 0, Alert: 0, Action: 0 };
    let open = 0;
    const records = async (who) => (this.can(who, 'raise') || this.can(who, 'execute')) && (await this.signs(who));
    for (const [code, loc] of entries(hs)) {
      const was = g(had, code);
      const r = isArr(g(loc, 'r')) ? loc.r : {};
      if (!LOCATIONS.test(String(code))) return code + ' is not a monitoring location.';
      if (g(loc, 's', '') === 'N') {
        if (!same(loc, was) && (!empty(g(was, 'r')) || mbLen(text(g(loc, 'why', '')).trim()) < 10 || !(await records(text(g(loc, 'by', '')))))) return code + ' of ' + id + ' has readings already, or needs a reason of at least ten characters why it was not sampled.';
        continue;
      }
      if (count(diffKey(g(was, 'r', {}), r)) || P.diff(keys(r), points).length || (has(r, 'end') && !has(r, 'ini'))) return 'The readings of ' + code + ' in ' + id + ' do not fit the condition, or one is missing.';
      for (const [point, x] of entries(r)) {
        const before = g(g(was, 'r'), point);
        if (!same(x, before)) {
          const small = g(x, 'v05'); const large = g(x, 'v50');
          if (!Number.isInteger(small) || !Number.isInteger(large) || small < 0 || large < 0) return 'Both counts of ' + code + ' in ' + id + ' are whole numbers of particles.';
          const limits = rest || code === GRADE_A ? REST : OPERATION;
          const result = small > limits[0][1] || large > limits[1][1] ? 'Action' : (small > limits[0][0] || large > limits[1][0] ? 'Alert' : 'Within');
          if (g(x, 'e', '') !== result) return code + ' of ' + id + ': ' + small + ' and ' + large + ' particles are ' + (result === 'Within' ? 'within the limits.' : 'above the ' + result.toLowerCase() + ' level.');
          if (!(await records(text(g(x, 'by', ''))))) return 'The reading of ' + code + ' in ' + id + ' is signed by a person with the Raise or Execute permission.';
          const then = this.items(before, 'corr'); const now = this.items(x, 'corr');
          const added = now.slice(then.length);
          if (!same(now.slice(0, then.length), then) || (before && (!added.length || !same(g(added[0], 'was'), text(g(before, 'v05')) + ' / ' + text(g(before, 'v50'))))) || added.some((c) => mbLen(text(g(c, 'why', '')).trim()) < 10)) return 'A correction of ' + code + ' in ' + id + ' keeps the first reading and gives a reason of at least ten characters.';
        }
        const ek = g(x, 'e', 'Within'); worst[ek] = (worst[ek] || 0) + 1;
      }
      open += count(r) < points.length ? 1 : 0;
    }
    if (g(nw, 'status', '') === 'In progress') return null;
    if (open || count(hs) < 23) return 'Every location of ' + id + ' needs its readings, or the reason why it was not sampled, before the data is exported.';
    if (worst.Alert + worst.Action && mbLen(text(g(nw, 'exc', '')).trim()) < 10) return id + ' has readings above the alert level. Write the excursion details, at least ten characters.';
    if (worst.Action && !(await this.rows('dvRecs')).some((d) => same(g(d, 'id'), g(nw, 'dev', '')) && g(d, 'status', '') !== 'Rejected')) return id + ' has readings above the action level. Enter the deviation raised for it.';
    return null;
  }

  // ---- cleaning and sanitization
  async cleaning(old, nw) {
    const id = text(g(nw, 'id', ''));
    const format = CLEANING();
    const had = isArr(g(old, 'bl')) ? old.bl : {};
    const hs = isArr(g(nw, 'bl')) ? nw.bl : {};
    if (old === null) {
      for (const r of await this.rows('lfRecs')) {
        if (g(r, 'kind', '') === 'cln' && same(g(r, 'date'), g(nw, 'date')) && !same(g(r, 'id'), id)) return text(g(r, 'id', '')) + ' is already the cleaning record for ' + text(g(r, 'date', '')) + '.';
      }
      if (!this.recent(g(nw, 'date'))) return id + ' can only be started for today.';
      if (!this.cleans(text(g(nw, 'by', '')))) return id + ' is started by a person with the Raise or Execute permission.';
    } else if (this.changed(['fmt', 'date', 'area', 'by'], old, nw) || count(diffKey(had, hs))) return 'The date, the area and the blocks of ' + id + ' cannot be taken back.';
    let closed = 0;
    const blocks = {};
    format.rooms.forEach((room, ri) => {
      room.blocks.forEach((b, bi) => {
        blocks[ri + '.' + bi] = union(b, { room: room.room, ri });
        closed += this.closed(g(hs, ri + '.' + bi)) ? 1 : 0;
      });
    });
    for (const [key, x] of entries(hs)) {
      if (same(x, g(had, key))) continue;
      if (!has(blocks, key) || !isArr(x)) return id + ' has no block ' + key + '.';
      const why = await this.block(format, blocks, String(key), old, nw, had, hs);
      if (why) return id + ', ' + blocks[key].room + ', ' + blocks[key].title + ': ' + why;
    }
    if (g(nw, 'status', '') === 'Completed' && g(old, 'status', '') !== 'Completed' && closed < count(blocks)) return id + ' is completed when every block is checked or not applicable: ' + closed + ' of ' + count(blocks) + ' are.';
    return null;
  }

  async block(format, blocks, key, old, nw, had, hs) {
    const b = blocks[key];
    const was = g(had, key, {});
    const x = hs[key];
    if (this.closed(was)) return 'this block is already ' + (empty(g(was, 'chk')) ? 'not applicable' : 'checked') + '.';
    const then = this.items(was, 'st'); const now = this.items(x, 'st');
    if (!empty(g(x, 'na'))) {
      if (b.t !== 'eq' || now.length || then.length || !empty(g(x, 'chk'))) return 'only equipment that was not started can be not applicable. Area cleaning is always done.';
      if (mbLen(text(g(g(x, 'na'), 'why', '')).trim()) < 10) return 'give the reason why it is not applicable, at least ten characters.';
      const by = text(g(g(x, 'na'), 'by', ''));
      return this.cleans(by) && (await this.signs(by)) ? null : 'not applicable is signed by a person with the Raise or Execute permission.';
    }
    if (now.length < then.length || now.length > b.stages) return 'this block has ' + b.stages + ' stages, and none is taken back.';
    let ticked = 0;
    for (let i = 0; i < now.length; i++) {
      const s = now[i]; const before = then[i] === undefined ? null : then[i];
      if (same(s, before)) continue;
      const n = g(s, 'n'); const m = g(before, 'n', 0);
      if (!empty(g(before, 'end')) || !Number.isInteger(n) || n < Math.max(1, float(m)) || n > b.items || (before && !same(g(s, 'start'), g(before, 'start')))) return 'a signed stage, a ticked item or a start time cannot be changed.';
      if (!before && !dayEq(parseDay(g(s, 'start')), parseDay(g(nw, 'date')))) return 'entries are made on the day of cleaning.';
      if (i > 0 && (empty(g(now[i - 1], 'end')) || (empty(g(then[i - 1], 'end')) && !this.before(now[i - 1].end, g(s, 'start'))))) return 'finish stage ' + i + ' first.';
      ticked += n - float(m);
      if (!empty(g(s, 'end'))) {
        const by = text(g(s, 'by', ''));
        if (n < b.items) return 'tick every item in order first: ' + n + ' of ' + b.items + ' done.';
        if (!this.cleans(by) || !(await this.signs(by))) return 'the cleaning is signed as done by a person with the Raise or Execute permission.';
      }
    }
    if (ticked) {
      const lines = this.items(nw, 'hist').slice(this.items(old, 'hist').length).filter((h) => this.cleans(text(g(h, 'who', ''))) && dayEq(parseDay(g(h, 'when')), parseDay(g(nw, 'date'))) && text(g(h, 'text', '')).startsWith(b.room + ', ' + b.title + ': ticked '));
      if (!this.recent(g(nw, 'date')) || lines.length < ticked) return 'items are ticked one by one on the day of cleaning, by a person with the Raise or Execute permission.';
    }
    if (then.length) { if (this.changed(['pre', 'dis', 'dlot', 'disWhy'], was, x)) return 'what was entered at the start cannot be changed.'; }
    else if (now.length) { const why = await this.start(format, blocks, key, nw, had, hs); if (why) return why; }
    if (!empty(g(x, 'chk'))) {
      const by = text(g(x.chk, 'by', ''));
      if (!this.done(b, x)) return 'this block is not waiting for a check.';
      if (inList(by, column(now, 'by'))) return by + ' did this cleaning and cannot check it.';
      if (!this.can(by, 'review') || !(await this.signs(by))) return 'the cleaning is checked by a second person with the Review permission, who signs for it.';
    }
    return null;
  }

  async start(format, blocks, key, nw, had, hs) {
    const b = blocks[key]; const x = hs[key];
    const start = g(g(values(g(x, 'st', [])), 0), 'start');
    if (b.confirm !== '' && g(x, 'pre', '') !== 'Yes') return 'confirm first: ' + b.confirm + '.';
    const others = Object.entries(blocks).filter(([k, o]) => o.ri === b.ri && k !== key);
    if (b.t === 'dis') {
      for (const [k, o] of others) {
        const end = g(g(values(g(g(hs, k), 'st', [])), o.stages - 1), 'end');
        if (o.t === 'wfi' && (!this.done(o, g(hs, k)) || (!this.done(o, g(had, k)) && !this.before(end, start)))) return 'clean the area with WFI before the disinfection.';
      }
      const agent = text(g(x, 'dis', ''));
      if (format.disinfectants.indexOf(agent) < 0 || mbLen(text(g(x, 'dlot', '')).trim()) < 3) return 'enter the disinfectant used and the batch number of its solution.';
      const [last, day] = await this.lastDisinfectant(nw, b.ri);
      if (last === agent && mbLen(text(g(x, 'disWhy', '')).trim()) < 10) return agent + ' was used in this room on ' + day + '. Rotate the disinfectant, or give the reason for using it again (at least ten characters).';
    }
    if (b.t === 'fin') {
      const open = others.filter(([k]) => {
        const hk = g(hs, k);
        const mark = !empty(g(hk, 'chk')) ? g(hk, 'chk') : g(hk, 'na');
        return !this.closed(hk) || (!this.closed(g(had, k)) && !this.before(g(mark, 'when'), start));
      });
      if (open.length) return 'finish and check the other cleaning of the room before the SS accessories and floor: ' + open.map(([, o]) => o.title).join('; ') + '.';
    }
    return null;
  }

  async lastDisinfectant(nw, room) {
    const earlier = (await this.rows('lfRecs')).filter((r) => g(r, 'kind', '') === 'cln' && !same(g(r, 'id'), g(nw, 'id')) && !same(g(r, 'date'), g(nw, 'date')));
    const dk = (r) => { const d = parseDay(g(r, 'date')); return d ? d.ymd : ''; };
    earlier.sort((p, q) => (dk(q) < dk(p) ? -1 : dk(q) > dk(p) ? 1 : 0));
    for (const [key, x] of entries(isArr(g(earlier[0], 'bl')) ? earlier[0].bl : {})) {
      if (int(key) === room && !empty(g(x, 'dis'))) return [x.dis, text(g(earlier[0], 'date', ''))];
    }
    return [null, ''];
  }

  closed(block) { return !empty(g(block, 'chk')) || !empty(g(block, 'na')); }
  done(b, block) { const st = this.items(isArr(block) ? block : null, 'st'); return st.length === b.stages && !st.some((s) => empty(g(s, 'end'))); }
  before(first, then) { const a = P.strtotime(text(first)); const b = P.strtotime(text(then)); return a !== false && b !== false && a <= b; }
  cleans(who) { return this.can(who, 'raise') || this.can(who, 'execute'); }

  // ---- helpers
  changed(ks, old, nw) { return ks.some((k) => !same(g(old, k), g(nw, k))); }
  recent(when) { const d = parseDay(when); if (!d) return false; return d.ymd >= P.gmYmd(-60 * 3600) && d.ymd <= P.gmYmd(14 * 3600); }
  async formatOf(coll, id, ver) { for (const r of await this.rows(coll)) if (id !== null && same(g(r, 'id'), id) && same(g(r, 'ver'), ver)) return r; return null; }
  items(record, key) { return isArr(g(record, key)) ? values(record[key]).filter(isArr) : []; }
  async rows(coll) { return (await this.db.saved(coll)).filter(isArr); }
  blank(v) { return text(v).trim() === ''; }
}
module.exports = { Logbooks };
