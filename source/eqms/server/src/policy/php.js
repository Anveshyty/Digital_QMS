'use strict';
// Small helpers that give JavaScript the meaning of the PHP constructs used by the record store rules (b80).
// The rules were first written in PHP (the website's record store); these keep the port line by line comparable.
// A "PHP array" here is a JS array (a list) or a plain object (a map). JSON {} and [] are the same empty array, as in PHP.

const isArr = (v) => v !== null && typeof v === 'object';
const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isInt = (v) => typeof v === 'number' && Number.isInteger(v);
const isScalar = (v) => isStr(v) || isNum(v) || typeof v === 'boolean';
// [key, value] pairs, keys as strings
const entries = (v) => (Array.isArray(v) ? v.map((x, i) => [String(i), x]) : isArr(v) ? Object.entries(v) : []);
const keys = (v) => entries(v).map((e) => e[0]);
const values = (v) => (Array.isArray(v) ? v.slice() : isArr(v) ? Object.values(v) : []);
const count = (v) => (Array.isArray(v) ? v.length : isArr(v) ? Object.keys(v).length : 0);
const isList = (v) => Array.isArray(v) || (isArr(v) && Object.keys(v).every((k, i) => k === String(i)));
// $v[$k] ?? $d
const g = (v, k, d = null) => { if (!isArr(v)) return d; const x = v[k]; return x === undefined || x === null ? d : x; };
const has = (v, k) => isArr(v) && v[k] !== undefined && v[k] !== null;
const hasKey = (v, k) => isArr(v) && Object.prototype.hasOwnProperty.call(v, k);
function fmtFloat(n) { if (Number.isInteger(n)) return String(n); const s = String(n); return s; }
const text = (v) => (isStr(v) ? v : isNum(v) ? fmtFloat(v) : v === true ? '1' : v === false ? '' : '');
const empty = (v) => v === null || v === undefined || v === false || v === 0 || v === '' || v === '0' || (isArr(v) && count(v) === 0) || (typeof v === 'number' && Number.isNaN(v));
const NUMRE = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/;
const float = (v) => { if (v === null || v === undefined || v === false) return 0; if (v === true) return 1; if (isNum(v)) return v; if (isArr(v)) return count(v) ? 1 : 0; const m = String(v).match(NUMRE); return m ? parseFloat(m[0]) : 0; };
const int = (v) => { const f = float(v); return Number.isFinite(f) ? Math.trunc(f) : 0; };
const isNumeric = (v) => isNum(v) || (isStr(v) && /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(v));

// PHP === : arrays with the same pairs in the same order and identical values
function same(a, b) {
  if (isArr(a) || isArr(b)) {
    if (!isArr(a) || !isArr(b)) return false;
    const ea = entries(a); const eb = entries(b);
    if (ea.length !== eb.length) return false;
    for (let i = 0; i < ea.length; i++) { if (ea[i][0] !== eb[i][0] || !same(ea[i][1], eb[i][1])) return false; }
    return true;
  }
  if (a === undefined) a = null; if (b === undefined) b = null;
  return a === b;
}
// PHP 8 == for the values found in records
function loose(a, b) {
  if (a === undefined) a = null; if (b === undefined) b = null;
  if (isArr(a) || isArr(b)) {
    if (!isArr(a) || !isArr(b)) { const o = isArr(a) ? b : a; const arr = isArr(a) ? a : b; if (o === null || typeof o === 'boolean') return (count(arr) > 0) === !!o; return false; }
    if (count(a) !== count(b)) return false;
    for (const [k, v] of entries(a)) { if (!hasKey(b, Array.isArray(b) ? Number(k) : k)) return false; if (!loose(v, Array.isArray(b) ? b[Number(k)] : b[k])) return false; }
    return true;
  }
  if (a === null && b === null) return true;
  if (typeof a === 'boolean' || typeof b === 'boolean' || a === null || b === null) {
    if (a === null && isStr(b)) return b === '';
    if (b === null && isStr(a)) return a === '';
    const ba = a === null ? false : typeof a === 'boolean' ? a : !empty(a); const bb = b === null ? false : typeof b === 'boolean' ? b : !empty(b);
    return ba === bb;
  }
  if (isNum(a) && isNum(b)) return a === b;
  if (isNumeric(a) && isNumeric(b)) return float(a) === float(b);
  return text(a) === text(b);
}
// in_array($x, $list, true)
const inList = (x, list) => values(list).some((y) => same(x, y));
// array_search($x, $list, true) on a list: index or false
const search = (x, list) => { const e = entries(list); for (const [k, v] of e) if (same(x, v)) return k; return false; };
// array_column($rows, $col, $idx)
function column(rows, col, idx) {
  if (idx === undefined || idx === null) {
    const out = [];
    values(rows).forEach((r) => { if (!isArr(r)) return; if (col === null) out.push(r); else if (hasKey(r, col)) out.push(r[col]); });
    return out;
  }
  const out = {}; let next = 0;
  values(rows).forEach((r) => {
    if (!isArr(r)) return;
    let v; if (col === null) v = r; else if (hasKey(r, col)) v = r[col]; else return;
    const kv = hasKey(r, idx) ? r[idx] : undefined;
    let k; if (kv !== undefined && kv !== null && (isStr(kv) || isNum(kv))) k = isNum(kv) ? String(Math.trunc(kv)) : kv; else k = String(next);
    out[k] = v; if (/^\d+$/.test(k)) next = Math.max(next, Number(k) + 1);
  });
  return out;
}
// array_diff_key($a, $b): the pairs of $a whose key is not in $b, in order
function diffKey(a, b) { const kb = new Set(keys(b)); const out = {}; entries(a).forEach(([k, v]) => { if (!kb.has(k)) out[k] = v; }); return out; }
// $a + $b
function union(a, b) { const out = {}; entries(a).forEach(([k, v]) => { out[k] = v; }); entries(b).forEach(([k, v]) => { if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = v; }); return out; }
// array_diff($a, $b) on lists of scalars (compared as strings), keeping the values that are not in $b
function diff(a, b) { const sb = new Set(values(b).map(text)); return values(a).filter((x) => !sb.has(text(x))); }
// array_slice on a list: a new list
const slice = (v, from, len) => { const l = values(v); return len === undefined || len === null ? l.slice(from) : l.slice(from, from + len); };
// array_filter preserving keys: an object keyed as before; keys of a list stay its positions
function filterKeep(v, fn) { const out = {}; entries(v).forEach(([k, x]) => { if (fn(x, k)) out[k] = x; }); return out; }
const lastKey = (v) => { const k = keys(v); return k.length ? k[k.length - 1] : null; };
const mbLen = (s) => Array.from(String(s)).length;

// ---- days: what parseDay() gives in PHP, a date without a time
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => ('0' + n).slice(-2);
class Day {
  constructor(y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); this.y = t.getUTCFullYear(); this.m = t.getUTCMonth() + 1; this.d = t.getUTCDate(); }
  get ymd() { return this.y + '-' + pad(this.m) + '-' + pad(this.d); }
  addMonths(n) { return new Day(this.y, this.m + n, this.d); }
  addDays(n) { return new Day(this.y, this.m, this.d + n); }
  dMY() { return pad(this.d) + ' ' + MON[this.m - 1] + ' ' + this.y; }
  cmp(o) { return this.ymd < o.ymd ? -1 : this.ymd > o.ymd ? 1 : 0; }
}
function parseDay(v) {
  if (!isStr(v)) return null;
  let m = v.match(/^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})/);
  if (m) { const i = MON.indexOf(m[2]); return i < 0 ? null : new Day(+m[3], i + 1, +m[1]); }
  m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Day(+m[1], +m[2], +m[3]) : null;
}
const dayEq = (a, b) => (a === null || b === null ? a === b : a.ymd === b.ymd);
// gmdate('Y-m-d', time() + s)
const gmYmd = (offsetSeconds = 0) => new Date(Date.now() + offsetSeconds * 1000).toISOString().slice(0, 10);
const TZ = () => process.env.EQMS_TZ || 'Asia/Kolkata';
function tzParts(t) { const f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); const o = {}; f.formatToParts(t).forEach((p) => { o[p.type] = p.value; }); return o; }
// new DateTimeImmutable('today') in the time zone of the site
const today = () => { const p = tzParts(new Date()); return new Day(+p.year, +p.month, +p.day); };
// date('d M Y') and date('d M Y H:i') in the time zone of the site
const dateDMY = () => today().dMY();
const dateDMYHM = () => { const p = tzParts(new Date()); return p.day + ' ' + MON[+p.month - 1] + ' ' + p.year + ' ' + p.hour + ':' + p.minute; };
// strtotime() for the times the app writes (ISO, or 05 Mar 2026 14:30)
function strtotime(s) { if (!isStr(s) || !s.trim()) return false; const t = Date.parse(s); return Number.isNaN(t) ? false : t; }

module.exports = { isArr, isStr, isNum, isInt, isScalar, entries, keys, values, count, isList, g, has, hasKey, text, empty, float, int, isNumeric, same, loose, inList, search, column, diffKey, union, diff, slice, filterKeep, lastKey, mbLen, Day, parseDay, dayEq, gmYmd, today, dateDMY, dateDMYHM, strtotime, MON };
