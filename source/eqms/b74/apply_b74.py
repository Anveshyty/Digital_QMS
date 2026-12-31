# b74: database side of the b73 fixes (visibility in SQL and on the server, comment placement, rendition details)
P = '/home/claude/eqms/'
NEW = open(P + 'b74/b74.js').read().strip()
def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:160])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + NEW + "\nfsSig(name, u8) {")
    # rendition details kept with the rendition parts
    rep("return { u8: out, pages: cap.length, how:", "return { dpi: Math.round(sc * 96), fit: ext === 'docx' ? (this.hfFitN || 0) : 0, ms: Date.now() - t0, u8: out, pages: cap.length, how:")
    rep("return { u8: out, pages: r.pages || 0, how: 'Converted on the eQMS server with '", "return { dpi: 0, fit: 0, ms: r.ms || 0, u8: out, pages: r.pages || 0, how: 'Converted on the eQMS server with '")
    rep("if (cv && cv.u8) tk.pdf = { u8: cv.u8, pages: cv.pages, how: cv.how, hash: await this.pvHash(cv.u8) };",
        "if (cv && cv.u8) tk.pdf = { u8: cv.u8, pages: cv.pages, how: cv.how, hash: await this.pvHash(cv.u8), eng: cv.engine || 'simplified', dpi: cv.dpi || 0, fit: cv.fit || 0, ms: cv.ms || 0, by: (this.uaCur() || {}).name || '', at: this.alStamp ? this.alStamp() : '' };")
    rep("src: fid, cv: tk.pdf.how, pg: tk.pdf.pages });", "src: fid, cv: tk.pdf.how, pg: tk.pdf.pages, eng: tk.pdf.eng, dpi: tk.pdf.dpi, fit: tk.pdf.fit, ms: tk.pdf.ms, by: tk.pdf.by, at: tk.pdf.at });")
    rep('{"path":["h"],"name":"sha256","t":"text","len":64}],"bpLots"',
        '{"path":["h"],"name":"sha256","t":"text","len":64},{"path":["src"],"name":"source_file_id","t":"text","len":24},{"path":["pg"],"name":"rendition_pages","t":"int","len":4},{"path":["eng"],"name":"rendition_engine","t":"text","len":10},{"path":["dpi"],"name":"rendition_dpi","t":"int","len":3},{"path":["fit"],"name":"tables_fitted","t":"int","len":3},{"path":["ms"],"name":"convert_ms","t":"int","len":6},{"path":["by"],"name":"rendition_by","t":"text","len":40},{"path":["at"],"name":"rendition_at","t":"text","len":20},{"path":["cv"],"name":"rendition_note","t":"text","len":400}],"bpLots"')
    # how each comment was placed
    rep(", quote: String(dr.quote || '').slice(0, 200), rep: [] };", ", quote: String(dr.quote || '').slice(0, 200), via: dr.page ? (dr.via === 'keyboard' ? 'keyboard' : 'pointer') : 'general', rep: [] };")
    rep("P.cmDraft = { page: n, x, y, quote: '' }; P.cmEsc = 0; tick();", "P.cmDraft = { page: n, x, y, quote: '', via: 'keyboard' }; P.cmEsc = 0; tick();")
    rep("const id = this.cmAdd(o, { page: d0.page, x: d0.x, y: d0.y, quote: d0.quote,", "const id = this.cmAdd(o, { page: d0.page, x: d0.x, y: d0.y, quote: d0.quote, via: d0.via,")
    # SQL page: three tables beside the module tables
    rep("T('role_permissions', 'Users and roles', [['role_id', 'text', 100], ['permission', 'text', 100]], [].concat(...roles.map((r) => Object.keys(r.perms || {}).filter((p) => r.perms[p]).map((p) => [r.id, p]))), null)\n];",
        "T('role_permissions', 'Users and roles', [['role_id', 'text', 100], ['permission', 'text', 100]], [].concat(...roles.map((r) => Object.keys(r.perms || {}).filter((p) => r.perms[p]).map((p) => [r.id, p]))), null)\n].concat(this.sbStd74(s));")
    # SQL Server export: auditors read effective documents only
    rep("'DENY INSERT, UPDATE, DELETE ON SCHEMA::[eqms] TO [eqms_auditor];', 'GO');",
        "'DENY INSERT, UPDATE, DELETE ON SCHEMA::[eqms] TO [eqms_auditor];', 'GO');\nif (['documents', 'document_visibility', 'document_comments'].every((n) => M.tables.some((t) => t.table === n))) {\nL.push('-- Auditor accounts (eqms_auditor) read effective document versions only, as in the app (document visibility rule, b74)');\nL.push('CREATE VIEW [eqms].[documents_effective] AS SELECT d.* FROM [eqms].[documents] AS d JOIN [eqms].[document_visibility] AS v ON v.[document_number] = d.[num] AND v.[version] = d.[ver] WHERE v.[is_effective] = 1;', 'GO');\nL.push('CREATE VIEW [eqms].[document_comments_effective] AS SELECT c.* FROM [eqms].[document_comments] AS c JOIN [eqms].[document_visibility] AS v ON v.[record_id] = c.[record_id] WHERE v.[is_effective] = 1;', 'GO');\nL.push(...['documents', 'document_comments', 'record_history', 'users', 'password_reset_requests', 'sql_query_log', 'database_exports'].filter((n) => M.tables.some((t) => t.table === n)).map((n) => 'DENY SELECT ON [eqms].[' + n + '] TO [eqms_auditor];'), 'GRANT SELECT ON [eqms].[documents_effective] TO [eqms_auditor];', 'GRANT SELECT ON [eqms].[document_comments_effective] TO [eqms_auditor];', 'GO');\n}")
    return m
for src, dst in [('Main_b73.html', 'Main_b74.html'), ('eQMS_full_b73.html', 'eQMS_full_b74.html')]:
    m = patch(open(P + src).read()); open(P + dst, 'w').write(m); print(dst, len(m))
