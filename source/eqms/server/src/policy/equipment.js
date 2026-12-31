'use strict';
// Which equipment may be used, and how the equipment register may change (port of server/equipment.php, b80).
const P = require('./php');
const { g, has, text, isArr, count, same, loose, inList, values, parseDay, int, float, empty, mbLen, column, diffKey, union, slice } = P;

const LOGGED_USE = ['Production (batch)', 'Line clearance', 'Cleaning', 'Qualification'];
const REGISTER = ['eqList', 'eqStd', 'bpEqSt'];
const REGISTRAR = ['master', 'superadmin'];

class Equipment {
  // can(name, perm): bool; signed(name): Promise<bool>; signs(name): Promise<bool> (has just signed); user: who is signed in
  constructor(db, can, signed, signs, user) { Object.assign(this, { db, can, signed, signs, user }); this.before = {}; }

  async begin(docs) {
    const ks = new Set(docs.map((d) => d.k));
    for (const coll of REGISTER) if (ks.has(coll)) this.before[coll] = await this.rows(coll);
  }

  async check(coll, old, nw) {
    switch (coll) {
      case 'eqList': return this.register(old, nw);
      case 'eqStd': return this.standard(old, nw);
      case 'bpEqSt': return this.cleaning(old, nw);
      case 'bpBatch': return this.batch(old, nw);
      case 'lbBook': return this.logbook(old, nw);
      case 'lfRecs': return this.form(old, nw);
      case 'fdLogs': return this.designedLog(old, nw);
      case 'epRecs': return old === null ? this.registered(text(g(nw, 'eq', ''))) : null;
      case 'ooRec': return old === null ? this.instrument(text(g(nw, 'instr', '')), 'A result from it cannot be reported as an OOS. Report a laboratory investigation instead.') : null;
      case 'liRec': return !empty(g(old, 'hold')) && !same(g(nw, 'hold', ''), old.hold) ? this.release(old, nw) : null;
      case 'icReqs': return old === null && g(nw, 'kind', '') === 'Logbook' ? this.issue(text(g(nw, 'eq', ''))) : null;
      default: return null;
    }
  }

  state(e) {
    const id = text(g(e, 'id', '')) + ' ' + text(g(e, 'name', ''));
    if (g(e, 'status', '') === 'Out of service') return id + ' is out of service. Its use is blocked until QA approves the return to service.';
    const today = P.gmYmd(-12 * 3600);
    for (const [key, work] of [['cal', 'calibration'], ['pm', 'preventive maintenance']]) {
      const last = parseDay(g(e, key + 'Last')); const months = int(g(e, key + 'Freq', 0));
      if (last && months) { const due = last.addMonths(months); if (due.ymd < today) return id + ': ' + work + ' was due on ' + due.dMY() + '. Its use is blocked until that is done.'; }
    }
    return null;
  }

  async use(id) {
    const [now, before] = await this.versions('eqList', id);
    return !now || (before && !this.state(before)) ? null : this.state(now);
  }

  async registered(id) {
    return this.find(await this.rows('eqList'), 'id', id) ? this.use(id) : (id || 'The equipment') + ' is not in the equipment register.';
  }

  async instrument(book, so, onHold = false) {
    const b = this.find(await this.rows('lbBook'), 'id', book);
    const why = b ? await this.book(b, onHold) : null;
    return why === null ? null : why + ' ' + so;
  }

  async book(b, onHold) {
    const id = text(g(b, 'id', ''));
    const e = this.find(await this.rows('eqList'), 'lb', id);
    if (e) { const why = await this.use(text(g(e, 'id', ''))); if (why) return why; }
    if (!onHold && !empty(g(b, 'labHold'))) return id + ' is out of use under ' + text(b.labHold) + ' (Laboratory investigations).';
    const projects = (await this.rows('vpProj')).filter((p) => same(g(p, 'lb'), id));
    if (!projects.length) return null;
    for (const p of projects) {
      if (empty(g(p, 'retired'))) {
        const done = (x) => g(x, 'status', '') === 'Approved';
        const docs = g(p, 'docs');
        const ready = done(g(docs, 'urs')) && done(g(docs, 'ra')) && done(g(docs, 'rpt')) && !values(g(p, 'prots', [])).some((x) => !done(g(x, 'post')));
        return ready ? null : 'The equipment of ' + id + ' is not qualified: ' + text(g(p, 'id', '')) + ' is not released. Its use is blocked until the summary report is approved.';
      }
    }
    return 'The equipment of ' + id + ' was retired under ' + text(g(projects[0], 'id', '')) + '. It cannot be used.';
  }

  async ready(id, batch) {
    const w = await this.use(id); if (w) return w;
    let why = null;
    for (const st of (await this.versions('bpEqSt', id)).filter(Boolean)) {
      const last = float(g(st, 'last', 0));
      const used = values(g(st, 'used', []));
      const others = used.filter((x) => !same(x, batch));
      if (!last) why = id + ' has no cleaning record. Record the cleaning first.';
      else if (Date.now() - last > (float(st.hold) + 0.25) * 3600000) why = 'The clean hold time of ' + id + ', ' + text(st.hold) + ' hours, is over. Clean it again before use.';
      else if (others.length >= int(st.camp) && !inList(batch, used)) why = id + ' has reached its campaign limit of ' + text(st.camp) + ' batches. Do a full cleaning first.';
      else why = null;
      if (why === null) return null;
    }
    return why;
  }

  async batch(old, nw) {
    const had = column(g(old, 'steps', []), null, 'no');
    for (const step of values(g(nw, 'steps', []))) {
      const no = g(step, 'no');
      const was = P.isScalar(no) ? g(g(had, text(no)), 'done') : null;
      const done = g(step, 'done');
      if (!isArr(done) || !empty(g(done, 'na'))) continue;
      if (g(step, 't', '') === 'equip' && !same(g(done, 'v', ''), g(was, 'v'))) {
        const id = text(g(done, 'v', ''));
        let why = await this.ready(id, text(g(nw, 'id', '')));
        const st = this.find(await this.rows('bpEqSt'), 'id', id);
        if (!why && st && !inList(g(nw, 'id', ''), g(st, 'used', [])) && has(st, 'last') && loose(st, this.find(this.before.bpEqSt || [st], 'id', id))) why = 'The use of ' + id + ' for this batch was not counted. Record the step again.';
        if (why) return why;
      }
      if (!empty(g(done, 'bal')) && !same(done.bal, g(was, 'bal'))) { const why = await this.use(text(done.bal)); if (why) return why; }
    }
    return null;
  }

  async logbook(old, nw) {
    const hold = text(g(old, 'labHold', ''));
    if (hold !== '' && !same(hold, g(nw, 'labHold', ''))) {
      const li = this.find(await this.rows('liRec'), 'id', hold);
      if (li && g(li, 'status', '') !== 'Closed') return text(g(nw, 'id', '')) + ' is out of use until QA closes ' + hold + ' (Laboratory investigations).';
    }
    const had = column(g(old, 'entries', []), null, 'id');
    const corrected = [];
    for (const e of values(g(nw, 'entries', []))) {
      if (g(e, 'status', '') === 'Corrected' && g(g(had, text(g(e, 'id', ''))), 'status', '') !== 'Corrected') corrected.push(g(e, 'no'));
    }
    let uses = 0;
    for (const e of values(g(nw, 'entries', []))) {
      if (!has(had, text(g(e, 'id', '')))) {
        // array_search($e['corrects'], $corrected): loose comparison
        const i = empty(g(e, 'corrects')) ? -1 : corrected.findIndex((x) => x !== undefined && loose(x, e.corrects));
        if (i < 0) uses++; else corrected[i] = undefined;
      }
    }
    return uses ? this.book(old || nw, !same(hold, g(nw, 'labHold', ''))) : null;
  }

  async form(old, nw) {
    const eq = text(g(nw, 'eq', ''));
    if (g(nw, 'kind', '') === 'nvpc') return old === null || !same(eq, g(old, 'eq')) ? this.registered(eq) : null;
    if (g(nw, 'kind', '') === 'use') {
      if (old && !same(eq, g(old, 'eq'))) return 'The equipment of a usage log cannot be changed.';
      const had = column(g(old, 'rows', []), 'act', 'n');
      for (const row of values(g(nw, 'rows', []))) {
        if (LOGGED_USE.indexOf(g(row, 'act', '')) >= 0 && !same(g(had, text(g(row, 'n', ''))), row.act)) { const why = await this.use(eq); if (why) return why; }
      }
    }
    return null;
  }

  async designedLog(old, nw) {
    const entries = (log) => { const out = { head: g(log, 'head', []) }; values(g(log, 'entries', [])).forEach((e) => { const k = 'e' + text(g(e, 'no', '')); if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = g(e, 'vals', []); else out[k] = g(e, 'vals', []); }); return out; };
    const had = entries(old);
    let fields = null;
    for (const [no, vals] of Object.entries(entries(nw))) {
      if (same(vals, had[no] === undefined ? null : had[no])) continue;
      if (fields === null) {
        fields = [];
        for (const f of await this.rows('fdFmts')) {
          if (same(g(f, 'id'), g(nw, 'fid', '')) && same(g(f, 'ver'), g(nw, 'ver', ''))) fields = column(values(g(f, 'fields', [])).filter((x) => g(x, 't', '') === 'eq'), 'k');
        }
      }
      for (const k of fields) {
        const v = text(g(vals, k, ''));
        if (v !== '' && !same(v, g(had[no], k))) { const why = await this.registered(v); if (why) return why; }
      }
    }
    return null;
  }

  async release(old, nw) {
    return g(nw, 'status', '') !== 'Closed' ? text(old.hold) + ' stays out of use until the investigation is closed.'
      : this.instrument(text(old.hold), 'The investigation cannot return it to service yet.', true);
  }

  async issue(id) {
    const e = this.find(await this.rows('eqList'), 'id', id);
    return e && g(e, 'status', '') === 'Out of service' ? id + ' is out of service. A logbook is not issued for it until QA returns it to service.' : null;
  }

  // ---- the register itself
  async register(old, nw) {
    const id = text(g(nw, 'id', ''));
    const list = (r, k) => (isArr(g(r, k)) ? values(r[k]) : []);
    if (old === null) {
      return !this.may(REGISTRAR) ? 'Your role cannot add equipment to the register.'
        : (g(nw, 'status', '') !== 'In use' || !empty(g(nw, 'oos')) || list(nw, 'cals').length || list(nw, 'pms').length ? id + ' is new. It starts in use, without calibration or maintenance records.' : null);
    }
    for (const k of ['calFreq', 'pmFreq', 'lb']) if (!same(g(nw, k), g(old, k))) return 'The calibration and maintenance plan of ' + id + ' cannot be edited here.';
    const out = g(nw, 'status', '') === 'Out of service';
    const wasOut = g(old, 'status', '') === 'Out of service';
    const watched = ['status', 'oos', 'cals', 'pms', 'calLast', 'pmLast'];
    if (!watched.some((k) => !loose(g(nw, k), g(old, k)))) return null;
    if (!out && g(nw, 'status', '') !== 'In use') return id + ' is either in use or out of service.';

    let had = list(old, 'cals'); let hs = list(nw, 'cals');
    let calLast = g(old, 'calLast');
    let failed = null;
    for (let i = 0; i < hs.length; i++) {
      const c = hs[i]; const was = had[i] === undefined ? null : had[i];
      if (same(c, was)) continue;
      const by = text(g(c, 'by', ''));
      const ver = isArr(g(c, 'ver')) ? c.ver : null;
      if (was !== null && (!empty(g(was, 'ver')) || ver === null || !loose(union({ ver: null }, c), union({ ver: null }, was)))) return 'The calibration records of ' + id + ' cannot be changed.';
      if (was === null) {
        if (hs.slice(0, i).some((x) => empty(g(x, 'ver')))) return 'An earlier calibration of ' + id + ' is still waiting for verification.';
        if (!(await this.signed(by)) || !this.can(by, 'execute')) return 'A calibration of ' + id + ' is recorded by the person who did it, with the Execute permission.';
        const std = this.find(await this.rows('eqStd'), 'id', text(g(c, 'std', '')));
        const valid = parseDay(g(std, 'valid'));
        if (!this.recent(g(c, 'when'))) return 'A calibration of ' + id + ' is recorded on the day it is done.';
        const whenDay = parseDay(c.when);
        if (!valid || (whenDay && valid.ymd < whenDay.ymd)) return (std ? 'Reference standard ' + text(std.id) + ' has expired' : 'The reference standard is not in the register') + '. A calibration needs a standard within its validity.';
        if (['Pass', 'Out of tolerance'].indexOf(g(c, 'res', '')) < 0 || text(g(c, 'cert', '')).trim().length < 4) return 'A calibration of ' + id + ' needs a result and a report number.';
        failed = c.res === 'Pass' ? failed : c;
      }
      if (ver !== null) {
        const who = text(g(ver, 'by', ''));
        if (who === by || !(await this.signed(who)) || !this.can(who, 'review')) return 'A calibration of ' + id + ' is verified by a second person with the Review permission.';
        calLast = c.res === 'Pass' ? c.when : calLast;
      }
    }
    if (hs.length < had.length || !same(g(nw, 'calLast'), calLast)) return 'The calibration date of ' + id + ' only moves when a second person verifies a calibration that passed.';

    had = list(old, 'pms'); hs = list(nw, 'pms');
    let pmLast = g(old, 'pmLast');
    let broken = null;
    for (const p of hs.slice(had.length)) {
      const by = text(g(p, 'by', ''));
      if (!(await this.signed(by)) || !this.can(by, 'execute')) return 'Maintenance of ' + id + ' is recorded by the person who did it, with the Execute permission.';
      if (!this.recent(g(p, 'when')) || ['Preventive maintenance', 'Breakdown repair'].indexOf(g(p, 'kind', '')) < 0 || mbLen(text(g(p, 'note', '')).trim()) < 10) return 'Maintenance of ' + id + ' needs the kind of work and a description, on the day it is done.';
      if (p.kind === 'Preventive maintenance') pmLast = p.when; else broken = p;
    }
    if (!same(hs.slice(0, had.length), had) || !same(g(nw, 'pmLast'), pmLast)) return 'The maintenance date of ' + id + ' only moves with a record of preventive maintenance.';

    const oos = isArr(g(nw, 'oos')) ? nw.oos : {};
    const wasE = isArr(g(old, 'oos')) ? old.oos : {};
    const kind = g(oos, 'kind', '');
    if (failed && (!out || kind !== 'cal')) return 'Calibration ' + text(g(failed, 'id')) + ' is out of tolerance, so ' + id + ' is out of service.';
    if (broken && (!out || (!wasOut && !failed && kind !== 'repair'))) return id + ' is out of service after a breakdown repair, until it is calibrated and QA approves the return to service.';
    if (out) {
      const event = (x) => diffKey(x, { dev: 1, impact: 1 });
      if (!wasOut || failed) {
        const who = text(g(oos, 'by', ''));
        if (['cal', 'repair', 'manual'].indexOf(kind) < 0 || (!failed && !broken && kind !== 'manual') || !parseDay(g(oos, 'when')) || mbLen(text(g(oos, 'why', '')).trim()) < 10) return 'Give the reason why ' + id + ' is out of service.';
        if (!(await this.signed(who)) || !this.may(['execute', 'review'], who)) return id + ' is taken out of service by a person with the Execute or the Review permission.';
      } else if (!loose(event(oos), event(wasE))) return 'The reason why ' + id + ' is out of service cannot be changed.';
      const link = [g(oos, 'dev', ''), g(oos, 'impact', '')];
      const wasLink = [g(wasE, 'dev', ''), g(wasE, 'impact', '')];
      if (!same(link, ['', '']) && !same(link, wasLink)) return (await this.linked(oos)) ? null : 'Link a deviation that exists, and an impact assessment of at least twenty characters, to the out of service event of ' + id + '.';
      return !failed && !same(link, wasLink) ? 'The deviation of ' + id + ' cannot be taken away.' : null;
    }
    if (count(oos)) return id + ' is in use, so it has no open out of service event.';
    return wasOut ? this.returns(old, nw, wasE) : null;
  }

  async returns(old, nw, event) {
    const id = text(g(nw, 'id', ''));
    let who = '';
    for (const line of values(g(nw, 'hist', [])).slice(count(g(old, 'hist', [])))) { const name = text(g(line, 'who', '')); who = this.can(name, 'approveQa') ? name : who; }
    if (who === '' || !(await this.signs(who))) return id + ' returns to service only when a QA approver signs for it.';
    const kind = g(event, 'kind', '');
    const last = isArr(g(nw, 'lastOos')) ? nw.lastOos : {};
    if (kind === 'cal' && !(await this.linked(event)) && !(same(g(last, 'when', ''), g(event, 'when', '')) && (await this.linked(last)))) return 'Link the deviation and the impact assessment of ' + id + ' first.';
    if (kind !== 'manual') {
      const since = parseDay(g(event, 'when'));
      const good = values(g(nw, 'cals', [])).filter((c) => { const w = parseDay(g(c, 'when')); return g(c, 'res', '') === 'Pass' && !empty(g(c, 'ver')) && since && w && w.ymd >= since.ymd; });
      if (!good.length) return id + ' needs a calibration after the event, passed and verified by a second person, before it returns to service.';
    }
    return this.state(union({ status: 'In use' }, nw));
  }

  async linked(oos) { return mbLen(text(g(oos, 'impact', '')).trim()) >= 20 && this.find(await this.rows('dvRecs'), 'id', text(g(oos, 'dev', ''))) !== null; }

  async standard(old, nw) {
    if (old === null) return this.may(REGISTRAR) ? null : 'Your role cannot add a reference standard.';
    return loose(old, nw) ? null : 'A reference standard cannot be edited. Add the new certificate as a new standard.';
  }

  async cleaning(old, nw) {
    const id = text(g(nw, 'id', ''));
    const rule = (r) => [float(g(r, 'hold', 0)), int(g(r, 'camp', 0))];
    const a = rule(nw); const b = rule(old || { hold: 72, camp: 3 });
    if (a[0] !== b[0] || a[1] !== b[1]) {
      let who = '';
      for (const line of values(g(nw, 'hist', [])).slice(count(g(old, 'hist', [])))) { const name = text(g(line, 'who', '')); who = this.can(name, 'approveQa') ? name : who; }
      if (who === '' || !(await this.signs(who))) return 'The cleaning rule of ' + id + ' is set and signed by a QA approver.';
    }
    const last = float(g(nw, 'last', 0)); const was = float(g(old, 'last', 0));
    if (last < was || last > Date.now() + 900000 || (last > was && !(await this.signed(text(g(nw, 'by', '')))))) return 'The cleaning time of ' + id + ' is not possible, or does not say who cleaned it.';
    if (P.diff(g(old, 'used', []), g(nw, 'used', [])).length && (last <= was || g(nw, 'type', '') !== 'Full cleaning')) return 'The batches made on ' + id + ' are only cleared by a full cleaning.';
    return null;
  }

  may(perms, who = null) { return perms.some((p) => this.can(who === null ? this.user : who, p)); }
  recent(when) { const d = parseDay(when); if (!d) return false; return d.ymd >= P.gmYmd(-60 * 3600) && d.ymd <= P.gmYmd(14 * 3600); }
  async versions(coll, id) { return [this.find(await this.rows(coll), 'id', id), this.find(this.before[coll] || [], 'id', id)]; }
  async rows(coll) { return (await this.db.saved(coll)).filter(isArr); }
  find(rows, key, value) { for (const r of rows) if (value !== '' && same(g(r, key), value)) return r; return null; }
}
module.exports = { Equipment };
