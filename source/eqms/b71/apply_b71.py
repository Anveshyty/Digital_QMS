# b71: chart types and data selection in the trend report (preview, PDF, Excel) and an AI layer (analysis, questions, assistant tool)
P = '/home/claude/eqms/'
rd = lambda f: open(P + f).read().strip()
OLD_DOCS = rd('b70/tq_docs.js'); NEW_DOCS = rd('b71/tq_docs.js')
NEW = rd('b71/tc_chart.js') + '\n' + rd('b71/tz_ai.js') + '\n' + rd('b71/tz_vals2.js')
MC = rd('b71/tz_markup_chart.html'); MA = rd('b71/tz_markup_ai.html')
def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:140])
        m = m.replace(a, b)
    rep(OLD_DOCS, NEW_DOCS)
    rep("\nfsSig(name, u8) {", "\n" + NEW + "\nfsSig(name, u8) {")
    rep("tzGo: () => { this.tzGo(actor, can); }\n});\nreturn out;\n}", "tzGo: () => { this.tzGo(actor, can); }\n});\nreturn this.tzVals2(c, T, out);\n}")
    rep("let bytes; let ext; let mime;\ntry { if (G.fmt === 'pdf') { bytes = this.tzPdfDoc(", "T.charts = ((s.tzCh && s.tzCh.length) ? s.tzCh : [Object.assign(this.tzChartDef(), s.tzC || {})]).map((c) => this.tzSpec(T, c)).filter((sp) => !sp.err); T.ai = this.tzAiFor(T);\nlet bytes; let ext; let mime;\ntry { if (G.fmt === 'pdf') { bytes = this.tzPdfDoc(")
    rep("const filt = 'Period ' + T.period + '; previous ' + T.prevText + '; last year ' + T.lyText + '; by ' + T.unit.toLowerCase();", "const filt = 'Period ' + T.period + '; previous ' + T.prevText + '; last year ' + T.lyText + '; by ' + T.unit.toLowerCase() + '; ' + T.charts.length + ' chart' + (T.charts.length === 1 ? '' : 's') + ': ' + T.charts.map((sp) => sp.typeL.split(' (')[0].toLowerCase()).join(', ') + (T.ai ? '; AI analysis ' + T.ai.id + ' accepted by ' + T.ai.accBy : '');")
    rep("filters: filt, purpose: G.purpose, hash, size: bytes.length };", "filters: filt, purpose: G.purpose, hash, size: bytes.length, charts: T.charts.length, ai: T.ai ? T.ai.id : '' };")
    # markup: chart card in place of the simple bars, AI card before the download fields
    i = m.find('<div class="lbl" style="margin-top:4px">Trend: raised (blue)'); e = m.find('</sc-for></div>\n', i)
    assert i > 0 and e > i
    m = m[:i] + MC + '\n' + m[e + len('</sc-for></div>\n'):]
    rep('<sc-if value="{{tzNoDl}}" hint-placeholder-val="{{false}}">', MA + '\n<sc-if value="{{tzNoDl}}" hint-placeholder-val="{{false}}">')
    rep("Download it as a PDF with charts or an Excel workbook with built-in charts.</div>", "Choose the chart type and the data each chart shows, and let the AI analysis point out the signals in the figures. Download it as a PDF with charts or an Excel workbook with built-in charts.</div>")
    # AI assistant: trend_summary tool
    rep("{ name: 'record_links', cat: 'read',", "{ name: 'trend_summary', cat: 'read', title: 'Trend and comparison', perm: 'view', ver: '1.0', desc: 'Figures of the trend report for one quality module (change control, deviations, CAPA, investigations, OOS, OOT, laboratory investigations, complaints, recalls, or all modules) and a period (This month, Last month, This quarter, Last quarter, This year, Last year, Last 12 months): raised, closed, cancelled, open, overdue and quality impacting, with the previous period and the same period last year, and the statistical signals.', schema: S({ module: str('Module, e.g. change control, deviations, all modules'), period: str('This month, Last month, This quarter, Last quarter, This year, Last year or Last 12 months') }, ['module']) },\n{ name: 'record_links', cat: 'read',")
    rep("else if (name === 'list_open_items' || name === 'count_records') {", "else if (name === 'trend_summary') { try { res = this.tzTool(a); } catch (er) { fail(er.message); } }\nelse if (name === 'list_open_items' || name === 'count_records') {")
    rep("if (/\\b(overdue|late|past due|due|pending|open|outstanding|backlog)\\b/i.test(t) && mod) {", "const tzk = this.tzToolMod(low); const tzp = this.tzToolPer(low);\nif (tzk && (tzp || /\\b(compar\\w*|versus|vs|previous period|last year|trend report|quality impacting|cancell?ed|management review)\\b/i.test(t))) { for (let i = steps.length - 1; i >= 0; i--) if (steps[i].tool === 'recall_memory' && !/\\b(what did i|do you remember|my (saved|notes)|last time)\\b/i.test(t)) steps.splice(i, 1); add('trend_summary', { module: tzk, period: tzp || 'This year' }, 'Compare the period with the previous period and the same period last year (trend report).'); return steps; }\nif (/\\b(overdue|late|past due|due|pending|open|outstanding|backlog)\\b/i.test(t) && mod) {")
    rep("if (o.tool === 'record_links') parts.push(", "if (o.tool === 'trend_summary') parts.push(r.module + ', ' + r.period + ' (previous period ' + r.previous_period + '; same period last year ' + r.same_period_last_year + '):\\n' + this.agFmtList(r.measures.slice(0, 11), (x) => x.measure + ': ' + this.tzFmtV(x.this_period) + ' (previous ' + this.tzFmtV(x.previous_period) + ', last year ' + this.tzFmtV(x.same_period_last_year) + ')') + (r.signals.length ? '\\nSignals:\\n' + this.agFmtList(r.signals, (x) => x) : '') + '\\nCharts, the AI analysis and the PDF or Excel report are in ' + r.report + '.');\nif (o.tool === 'record_links') parts.push(")
    return m
for s, d in [('Main_b70.html', 'Main_b71.html'), ('eQMS_full_b70.html', 'eQMS_full_b71.html')]:
    m = patch(open(P + s).read()); open(P + d, 'w').write(m); print(d, len(m))
