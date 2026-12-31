tzVals2(c, T, out) {
const s = this.state; const { actor, can } = c; const C = Object.assign(this.tzChartDef(), s.tzC || {});
const setC = (p) => this.setState({ tzC: Object.assign(this.tzChartDef(), this.state.tzC || {}, p), tzChMsg: '' });
const sp = this.tzSpec(T, C); const list = s.tzCh || [];
let head; let rows;
if (sp.slices) { head = [sp.catName || 'Category', sp.valName || 'Value', sp.type === 'pareto' ? 'Cumulative %' : 'Share (%)']; rows = sp.slices.map((x) => [x.label, x.v, sp.type === 'pareto' ? x.cum : (sp.total ? Math.round(x.v * 1000 / sp.total) / 10 : 0)]); }
else { head = [sp.catName || T.unit].concat(sp.series.map((x) => x.name)); rows = sp.cats.map((cat, i) => [cat].concat(sp.series.map((x) => this.tzFmtN(x.vals[i])))); }
const al = (i) => (i ? 'text-align:right' : '');
Object.assign(out, {
tzCTypeOpts: this.b6Opts(this.tzChartTypes(), sp.type, 'Chart type'), tzSetCType: (e) => setC({ type: e.target.value || 'combo' }),
tzCDataOpts: this.b6Opts(this.tzChartData(T), sp.data, 'Data shown'), tzSetCData: (e) => setC({ data: e.target.value || 'flow' }),
tzCLblOpts: this.b6Opts([{ v: 'yes', l: 'Show the values' }, { v: 'no', l: 'Hide the values' }], C.lbl === false ? 'no' : 'yes', 'Values'), tzSetCLbl: (e) => setC({ lbl: e.target.value !== 'no' }),
tzChartOk: !sp.err, tzChartErr: !!sp.err, tzChartErrText: sp.err, tzChartUrl: sp.err ? '' : this.tzSvgUrl(sp, 860, sp.slices && sp.type !== 'pareto' ? 300 : 340), tzChartAlt: this.tzSpecAlt(sp),
tzChartNote: !!sp.note && !sp.err, tzChartNoteText: sp.note,
tzCtGrid: 'grid-template-columns:minmax(150px,2fr) repeat(' + (head.length - 1) + ',minmax(80px,1fr));min-width:' + (150 + 90 * (head.length - 1)) + 'px',
tzCtHead: head.map((v, i) => ({ v, al: al(i) })), tzCtCells: [].concat(...rows.map((r) => r.map((v, i) => ({ v: v === null || v === undefined ? '' : String(v), al: al(i) })))),
tzChCount: 'Charts in the report (' + list.length + ' of 8)', tzChNone: !list.length,
tzChList: list.map((ch, i) => { const p = this.tzSpec(T, ch); return { n: i + 1, label: p.typeL + ': ' + p.dataL + (ch.lbl === false ? ', values hidden' : '') + (p.err ? ' (cannot be drawn for this module and is left out)' : ''), show: () => setC(ch),
up: () => { const l = (this.state.tzCh || []).slice(); if (i > 0) { const t = l[i - 1]; l[i - 1] = l[i]; l[i] = t; } this.setState({ tzCh: l, tzChMsg: '' }); },
rm: () => { this.setState({ tzCh: (this.state.tzCh || []).filter((x, j) => j !== i), tzChMsg: 'Chart ' + (i + 1) + ' removed from the report.' }); } }; }),
tzChAdd: () => { const cc = Object.assign(this.tzChartDef(), this.state.tzC || {}); const l = this.state.tzCh || []; const p = this.tzSpec(T, cc);
if (p.err) { this.setState({ tzChMsg: 'This chart cannot be added: ' + p.err }); return; }
if (l.length >= 8) { this.setState({ tzChMsg: 'At most 8 charts can be added to one report. Remove one first.' }); return; }
if (l.some((x) => x.type === cc.type && x.data === cc.data && (x.lbl !== false) === (cc.lbl !== false))) { this.setState({ tzChMsg: 'This chart is already in the report.' }); return; }
this.setState({ tzCh: l.concat([{ type: cc.type, data: cc.data, lbl: cc.lbl !== false }]), tzChMsg: 'Added: ' + p.typeL + ', ' + p.dataL.charAt(0).toLowerCase() + p.dataL.slice(1) + '.' }); },
tzChMsgShow: !!s.tzChMsg, tzChMsg: s.tzChMsg || ''
});
// AI layer
const A = s.tzAi; const sig = this.tzSig(T); const cur = !!A && A.sig === sig; const brain = this.agBrainOf();
const sevSt = { High: 'background:#F8E1DC;color:#A3361F', Medium: 'background:#FBEBD3;color:#7A3A06', Low: 'background:#E6EEF8;color:#1F64B0', Info: 'background:#EEF3F1;color:#5B6965' };
const setA = (p) => this.setState({ tzAi: Object.assign({}, this.state.tzAi, p, { acc: null }) });
Object.assign(out, {
tzAiBrainText: 'Brain: ' + this.tzBrainL(brain) + (brain === 'offline' ? '. Claude is used in the hosted page or through the eQMS server when it is available.' : '. Only the figures of the report are sent, without record titles; owner names are replaced by placeholders.') + ' Every figure in the analysis is checked against the report; a finding with a figure that cannot be found is left out until you include it. The analysis is decision support: nothing is changed, and it goes into the report only after you accept it.',
tzAiRunBtn: () => { this.tzAiRun(); }, tzAiRunLabel: cur ? 'Analyse again' : 'Analyse the trend with AI',
tzAiMsgShow: !!s.tzAiMsg, tzAiMsgText: s.tzAiMsg || '', tzAiOld: !!A && !cur, tzAiOldText: A ? 'The last analysis (' + A.id + ') was made for ' + A.name + ', ' + A.period + '. Analyse the report shown now.' : '',
tzAiHas: cur
});
if (cur) {
const sc = this.tzSpec(T, A.chart || this.tzChartDef());
Object.assign(out, {
tzAiHead: A.id + ' · ' + A.brainL + (A.status !== 'Answered' ? ' (' + A.status.toLowerCase() + ')' : '') + ' · ' + A.when + ' · requested by ' + A.by,
tzAiSummary: A.summary, tzAiFindCount: A.findings.filter((f) => f.inc).length + ' of ' + A.findings.length + ' included',
tzAiFind: A.findings.map((f, i) => ({ sev: f.sev, sevStyle: sevSt[f.sev] || sevSt.Info, title: f.title, evidence: f.evidence, meta: (f.guide ? f.guide + ' · ' : '') + 'source: ' + f.src + (f.chartL ? ' · chart: ' + f.chartL : ''), hasChk: !!f.chk, chk: f.chk || '', incL: f.inc ? 'Included' : 'Left out', incStyle: f.inc ? 'background:#DCEEEA;color:#0E6B5B' : 'color:#5B6965', hasChart: !!f.chart, show: () => setC(f.chart), tog: () => setA({ findings: this.state.tzAi.findings.map((x, j) => (j === i ? Object.assign({}, x, { inc: !x.inc }) : x)) }) })),
tzAiActs: A.actions.map((a, i) => ({ t: a.t, incL: a.inc ? 'Included' : 'Left out', incStyle: a.inc ? 'background:#DCEEEA;color:#0E6B5B' : 'color:#5B6965', tog: () => setA({ actions: this.state.tzAi.actions.map((x, j) => (j === i ? Object.assign({}, x, { inc: !x.inc }) : x)) }) })),
tzAiHasNotes: !!(A.notes || []).length, tzAiNotes: (A.notes || []).map((t) => ({ t })),
tzAiChartL: 'Suggested chart: ' + sc.typeL + ', ' + sc.dataL.charAt(0).toLowerCase() + sc.dataL.slice(1) + '.', tzAiUseChart: () => setC(A.chart || this.tzChartDef()),
tzAiAccepted: !!A.acc, tzAiAccText: A.acc ? 'Accepted for the report by ' + A.acc.by + ' on ' + A.acc.on + '. The PDF and the Excel workbook carry it as decision support, with the reviewer named.' : '',
tzAiPending: !A.acc, tzAiPendText: 'Not in the report until it is accepted. Review the findings and suggestions, leave out what does not apply, then accept.' + (can(actor, 'export') ? '' : ' Only a person who may download the report can accept it.'),
tzAiCanAcc: !A.acc && !!actor && can(actor, 'export'), tzAiAcceptBtn: () => { this.tzAiAccept(actor, can); }
});
}
Object.assign(out, {
tzAqSet: (e) => { this.tzAq = e.target.value; }, tzAqGo: () => { this.tzAiAsk(); },
tzQaRows: (s.tzQa || []).filter((x) => x.sig === sig).slice(-5).reverse().map((x) => ({ q: x.q, a: x.a, note: x.note || '', hasNote: !!x.note, meta: x.id + ' · ' + x.brainL + ' · ' + x.when + ' · ' + x.by }))
});
return out;
}
