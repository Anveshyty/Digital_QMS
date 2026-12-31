sbStd75(s) {
const T = (table, mod, cols, rows, pk) => ({ key: '', table, mod, cols: cols.map((c) => ({ path: [c[0]], name: c[0], t: c[1], len: c[2] || 0 })), pk: pk || [], surrogate: !pk || !pk.length, rows, std: true });
let fl = []; try { fl = this.awFind(this.sbAudAll || this.auditLive || []); } catch (er) { fl = []; }
const D = {}; (s.awFlg || []).forEach((d) => { D[d.key] = d; });
const fr = fl.map((f) => { const d = D[f.key]; return [f.key, f.rule, f.name, f.sev, this.sbIso(f.when) || null, f.who, f.level || null, f.mod, f.record || null, f.action, f.why, f.n || 1, d ? d.disp : 'Open', d ? d.id : null, d ? (d.dev || null) : null, d ? d.by : null, d ? d.at : null, d ? d.note : null]; });
const secs = []; (s.tpRecs || []).forEach((t) => (t.sections || []).forEach((x, i) => { secs.push([t.id + '|' + t.ver + '|' + (i + 1), t.id, t.ver, t.type, i + 1, x.no || String(i + 1), x.head || '', x.guide || '', x.req ? 1 : 0]); }));
const lay = []; (s.tpRecs || []).forEach((t) => ['hdr', 'ftr', 'sig'].forEach((k) => ((t.layout || {})[k] || []).forEach((v, i) => { lay.push([t.id + '|' + t.ver + '|' + k + '|' + (i + 1), t.id, t.ver, ({ hdr: 'Header', ftr: 'Footer', sig: 'Signature block' })[k], i + 1, v, (this.tpNeed()[k] || []).indexOf(v) >= 0 ? 1 : 0]); })));
return [
T('audit_trail_flags', 'Audit trail', [['flag_key', 'text', 600], ['rule_id', 'text', 10], ['rule_name', 'text', 120], ['severity', 'text', 10], ['entry_at', 'datetime'], ['user_name', 'text', 200], ['role_level', 'text', 400], ['module', 'text', 200], ['record_ref', 'text', 200], ['action', 'text', 50], ['why_flagged', 'text', 1000], ['entries_in_group', 'int'], ['disposition', 'text', 40], ['disposition_id', 'text', 20], ['deviation_id', 'text', 20], ['dispositioned_by', 'text', 200], ['dispositioned_at', 'text', 40], ['justification', 'text', 4001]], fr, ['flag_key']),
T('document_template_sections', 'Document templates', [['section_key', 'text', 80], ['template_id', 'text', 30], ['version', 'text', 10], ['type_id', 'text', 20], ['seq', 'int'], ['section_no', 'text', 10], ['heading', 'text', 200], ['guidance', 'text', 2000], ['is_required', 'bool']], secs, ['section_key']),
T('document_template_layout', 'Document templates', [['layout_key', 'text', 120], ['template_id', 'text', 30], ['version', 'text', 10], ['part', 'text', 20], ['seq', 'int'], ['field', 'text', 100], ['is_required', 'bool']], lay, ['layout_key'])
];
}
