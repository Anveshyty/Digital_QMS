# b57: bug fixes. File contents kept (file store), upload checks, year in record numbers, eBMR checker lock, PDF characters, time window, labels, units
import sys, re, json
P = '/home/claude/eqms/'
FS = open(P + 'b57/fs_methods.js').read()

AT_EXT = r"/\.(pdf|docx?|xlsx?|csv|txt|png|jpe?g|gif|bmp|tiff?|zip|msg|eml)$/i"
AT_TXT = 'Use PDF, Word, Excel, CSV, text, image, e-mail or ZIP files.'

def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        n = m.count(a)
        if (cnt is None and n < 1) or (cnt is not None and n != cnt): print('COUNT', n, 'expected', cnt, 'for:', a[:160]); sys.exit(1)
        m = m.replace(a, b)
    # ---------- file store methods, before atAdd
    rep("async atAdd(o) {", FS + "async atAdd(o) {")
    rep("atFiles: [], mdEmp:", "atFiles: [], fsBin: [], mdEmp:")
    # ---------- shared attachments
    rep("const bad = l.find((f) => !this.atAllowed(f.name)); if (bad) return fail(bad.name + ' is not an allowed file type. Use PDF, Word, Excel, CSV, text, image, e-mail or ZIP files.');\nconst empty = l.find((f) => !f.size); if (empty) return fail(empty.name + ' is empty.');\nconst read = []; for (const f of l) { read.push(Object.assign({ f }, await this.atRead(f))); }",
        "const read = []; for (const f of l) { const tk = await this.fsTake(f, { exts: " + AT_EXT + ", extTxt: '" + AT_TXT + "' }); if (tk.err) return fail(tk.err); tk.f = f; read.push(tk); }\nif (read.some((x, i) => x.hash && read.findIndex((y) => y.hash === x.hash) !== i)) return fail('The same file was chosen twice.');")
    rep("name: x.f.name, size: x.f.size, type: x.f.type || '', hash: x.hash, blob: x.blob, desc,", "name: x.f.name, size: x.f.size, type: x.f.type || '', hash: x.hash, fid: '', desc,")
    rep("const q = { atFiles: cur.concat(add) };\nq[o.msgKey] = add.map(",
        "const fq = this.fsStore(read); add.forEach((x, i) => { x.fid = read[i].fid; });\nconst q = Object.assign(fq, { atFiles: cur.concat(add) });\nq[o.msgKey] = add.map(")
    rep("async atSave(f) {\nif (!f.blob) return 'failed';\nlet d = null; try { if (typeof claude !== 'undefined' && claude.use) d = await claude.use('downloads'); } catch (e) { d = null; }\nif (d) { try { const u = new Uint8Array(await f.blob.arrayBuffer()); await d.save({ filename: f.name, data: u }); return 'saved'; } catch (e) { return e && e.code === 'declined' ? 'cancelled' : 'failed'; } }\ntry { const b = f.blob instanceof Blob ? f.blob : new Blob([f.blob], { type: f.type || 'application/octet-stream' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); return 'saved'; } catch (e) { return 'failed'; }\n}",
        "async atSave(f) {\nif (f.fid) { const r = await this.fsSave(f, f.name); return r === 'saved' || r === 'cancelled' || r === 'failed' ? r : 'failed: ' + r; }\nif (typeof Blob !== 'undefined' && f.blob instanceof Blob) return this.fsDl(f.blob, f.name);\nreturn 'failed: no file content is kept for ' + f.id + '. It is an example record, or the file was added before the correction of 12 Dec 2026; add it again';\n}")
    rep("Upload files (PDF, Word, Excel, image, any size)", "Upload files (PDF, Word, Excel, image; up to 20 MB each)", None)
    # ---------- DMS documents
    rep("const dcBadFile = (f) => { if (!/\\.(pdf|docx?|xlsx?)$/i.test(f.name)) return f.name + ' is not allowed. Use a PDF, Word or Excel file.'; if (f.size === 0) return f.name + ' is empty.'; return ''; };",
        "const dcBadFile = (f) => { if (!/\\.(pdf|docx?|xlsx?)$/i.test(f.name)) return f.name + ' is not allowed. Use a PDF, Word or Excel file.'; if (f.size === 0) return f.name + ' is empty.'; return ''; };\nconst dcTake = (f) => this.fsTake(f, { exts: /\\.(pdf|docx?|xlsx?)$/i, extTxt: 'Use a PDF, Word or Excel file.' });")
    rep("dcPickNew: (e) => { const f = e.target.files && e.target.files[0]; if (!f) { this.dcNewFile = null; return; } const bad = dcBadFile(f); if (bad) { this.dcNewFile = null; dcSay(bad, false); return; } this.dcNewFile = f; this.setState({ dcTick: this.state.dcTick + 1 }); },",
        "dcPickNew: async (e) => { const inp = e.target; const f = inp.files && inp.files[0]; if (!f) { this.dcNewFile = null; return; } const bad = dcBadFile(f); if (bad) { this.dcNewFile = null; try { inp.value = ''; } catch (er) { } dcSay(bad, false); return; } const tk = await dcTake(f); if (tk.err) { this.dcNewFile = null; try { inp.value = ''; } catch (er) { } dcSay('Blocked. ' + tk.err, false); return; } this.dcNewFile = tk; this.setState({ dcTick: this.state.dcTick + 1 }); },")
    rep("'PDF, Word or Excel, any size. No file chosen.'", "'PDF, Word or Excel, up to 20 MB. No file chosen.'")
    rep("PDF, Word or Excel, any size. Only the author", "PDF, Word or Excel, up to 20 MB. Only the author")
    rep("const nf = this.dcNewFile; if (nf) { doc.file = { name: nf.name, size: nf.size, by: dcActor.name, when: dcToday() }; doc.log.push({ when: dcToday(), who: dcActor.name, text: 'File attached: ' + nf.name + '.' }); this.dcBlobs[num + '|1.0'] = nf; this.dcNewFile = null; }",
        "const nf = this.dcNewFile; let nfFp = {}; if (nf) { nfFp = this.fsStore([nf]); doc.file = { name: nf.name, size: nf.size, by: dcActor.name, when: dcToday(), type: nf.type, hash: nf.hash, fid: nf.fid }; doc.log.push({ when: dcToday(), who: dcActor.name, text: 'File attached: ' + nf.name + ' (SHA-256 ' + (nf.hash || '').slice(0, 16) + ').' }); this.dcNewFile = null; try { const el = document.getElementById('dc-nfile'); if (el) el.value = ''; } catch (er) { } }")
    rep("this.setState({ dcSub: ['', '', '', ''], dcDocs: dcDocs.concat([doc]), dcSel: num + '|1.0',", "this.setState({ ...nfFp, dcSub: ['', '', '', ''], dcDocs: dcDocs.concat([doc]), dcSel: num + '|1.0',")
    rep("dcPickFile: (e) => {\nconst f = e.target.files && e.target.files[0]; if (!f) return;",
        "dcPickFile: async (e) => {\nconst inp = e.target; const f = inp.files && inp.files[0]; try { inp.value = ''; } catch (er) { } if (!f) return;")
    rep("const bad = dcBadFile(f); if (bad) { dcSay(bad, false); return; }\nconst had = !!dcSelDoc.file; this.dcBlobs[dcKey(dcSelDoc)] = f;\nthis.setState({ dcDocs: dcDocs.map((d) => (dcKey(d) === dcKey(dcSelDoc) ? Object.assign({}, d, { file: { name: f.name, size: f.size, by: dcActor.name, when: dcToday() }, log: d.log.concat([{ when: dcToday(), who: dcActor.name, text: (had ? 'File replaced: ' : 'File attached: ') + f.name + '.' }]) }) : d)),",
        "const bad = dcBadFile(f); if (bad) { dcSay(bad, false); return; }\nconst tk = await dcTake(f); if (tk.err) { dcSay('Blocked. ' + tk.err, false); return; }\nconst had = !!dcSelDoc.file; const fp = this.fsStore([tk]);\nthis.setState({ ...fp, dcDocs: (this.state.dcDocs || dcDocs).map((d) => (dcKey(d) === dcKey(dcSelDoc) ? Object.assign({}, d, { file: { name: f.name, size: f.size, by: dcActor.name, when: dcToday(), type: tk.type, hash: tk.hash, fid: tk.fid }, log: d.log.concat([{ when: dcToday(), who: dcActor.name, text: (had ? 'File replaced: ' : 'File attached: ') + f.name + ' (SHA-256 ' + (tk.hash || '').slice(0, 16) + ').' }]) }) : d)),")
    rep("(this.dcBlobs[dcKey(dcSelDoc)] ? '' : ' · example record, no file stored here')", "(dcSelDoc.file.fid ? this.fsRef(dcSelDoc.file) : (this.dcBlobs[dcKey(dcSelDoc)] ? '' : ' · example record, no file stored here'))")
    rep("dcFileOpenable: !!this.dcBlobs[dcKey(dcSelDoc)],", "dcFileOpenable: !!((dcSelDoc.file && dcSelDoc.file.fid) || this.dcBlobs[dcKey(dcSelDoc)]),")
    rep("dcOpenFile: () => { const b = this.dcBlobs[dcKey(dcSelDoc)]; if (!b) return;", "dcOpenFile: () => { if (dcSelDoc.file && dcSelDoc.file.fid) { this.fsOpen(dcSelDoc.file, (t, k) => dcSay(k === false ? 'Blocked. ' + t : t, k)); return; } const b = this.dcBlobs[dcKey(dcSelDoc)]; if (!b) return;")
    # ---------- vendor documents and the vendor portal
    rep("svUpload: () => {\nif (!canRaise && !canRev) { block(actor.name + ' cannot upload. It needs the Raise or Review permission.'); return; }",
        "svUpload: async () => {\nif (!canRaise && !canRev) { block(actor.name + ' cannot upload. It needs the Raise or Review permission.'); return; }")
    rep("const id = 'VDOC-' + ('000' + s.supNextD).slice(-4);\nconst ver = sel.docs.filter((d) => d.type === sd.type).length + 1;\nconst nd = { id, type: sd.type, name: f.name, size: f.size, valid: sd.valid, by: actor.name, when: today, status: 'Uploaded', rej: '', revBy: '', revWhen: '', ver };\nthis.supBlobs[id] = f; this.supFile = null;",
        "const tk = await this.fsTake(f, { exts: /\\.(pdf|docx?|xlsx?|jpe?g|png)$/i, extTxt: 'Use PDF, Word, Excel, JPG or PNG.', max: 10 * 1048576 }); if (tk.err) { block(tk.err); return; }\nconst svFp = this.fsStore([tk]);\nconst id = 'VDOC-' + ('000' + s.supNextD).slice(-4);\nconst ver = sel.docs.filter((d) => d.type === sd.type).length + 1;\nconst nd = { id, type: sd.type, name: f.name, size: f.size, valid: sd.valid, by: actor.name, when: today, status: 'Uploaded', rej: '', revBy: '', revWhen: '', ver, type2: tk.type, hash: tk.hash, fid: tk.fid };\nthis.supFile = null;")
    rep("this.setState({ supDoc: { type: '', valid: '' }, supNextD: s.supNextD + 1 });\n},", "this.setState({ ...svFp, supDoc: { type: '', valid: '' }, supNextD: s.supNextD + 1 });\n},")
    rep("dl: () => { const f = this.supBlobs[d.id]; if (!f) { block('This is an example file with no content to download.'); return; }",
        "dl: () => { if (d.fid) { this.fsSave({ name: d.name, type: d.type2, hash: d.hash, fid: d.fid }, d.name).then((r) => { if (r !== 'saved' && r !== 'cancelled') block(r === 'failed' ? 'The download of ' + d.name + ' failed.' : r); }); return; } const f = this.supBlobs[d.id]; if (!f) { block('This is an example file with no content to download.'); return; }")
    rep("sqPFileSet: (e) => { this.sqFile = (e.target.files && e.target.files[0]) || null; },\nsqPSubmit: () => {",
        "sqPFileSet: (e) => { this.sqFile = (e.target.files && e.target.files[0]) || null; },\nsqPSubmit: async () => {")
    rep("const ext = (f.name.split('.').pop() || '').toLowerCase(); if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png'].indexOf(ext) < 0) { block('This file type is not allowed. Use PDF, Word, Excel, JPG or PNG.'); return; }\nif (f.size > 10 * 1048576) { block('The file is larger than 10 MB.'); return; }",
        "const tkq = await this.fsTake(f, { exts: /\\.(pdf|docx?|xlsx?|jpe?g|png)$/i, extTxt: 'Use PDF, Word, Excel, JPG or PNG.', max: 10 * 1048576 }); if (tkq.err) { block(tkq.err); return; } this.sqTk = tkq;")
    rep("this.supBlobs[did] = f;\n}", "doc.type2 = this.sqTk.type; doc.hash = this.sqTk.hash;\n}")
    rep("const patch = { sqTasks: tasks.map((x) => (x.id === pt.id ?", "const sqFp = doc ? this.fsStore([this.sqTk]) : {}; if (doc) doc.fid = this.sqTk.fid; const patch = { ...sqFp, sqTasks: tasks.map((x) => (x.id === pt.id ?")
    # ---------- deviations and investigations: same checks, contents kept, download
    for mod, sel_edit, msgk, okk, recs, blockmsg, filesKey in [
        ('dv', 'editFiles', 'dvMsg', 'dvOk', 'dvRecs', "Attachments can be added by the initiator on a draft, or by QA at QA review.", 'dvFiles'),
        ('iv', 'editA', 'invMsg', 'invOk', 'invRecs', "Files can be added by the compiler on a draft.", 'ivFiles')]:
        if mod == 'dv':
            old = "dvAttach: (e) => { const l = e.target.files ? Array.prototype.slice.call(e.target.files) : []; if (!l.length) return; if (!editFiles) { block('Attachments can be added by the initiator on a draft, or by QA at QA review.'); return; } const f = flushF(); this.setState({ dvRecs: setRec(sel.id, { f, files: (sel.files || []).concat(l.map((x) => ({ name: x.name, by: actor.name, on: todayIso }))), hist: addH('Attached ' + l.map((x) => x.name).join(', ') + '.') }), dvMsg: l.length + ' file added to ' + sel.id + '.', dvOk: true }); },"
            new = "dvAttach: async (e) => { const inp = e.target; const l = inp.files ? Array.prototype.slice.call(inp.files) : []; try { inp.value = ''; } catch (er) { } if (!l.length) return; if (!editFiles) { block('Attachments can be added by the initiator on a draft, or by QA at QA review.'); return; } const tks = []; for (const x of l) { const tk = await this.fsTake(x, { exts: " + AT_EXT + ", extTxt: '" + AT_TXT + "' }); if (tk.err) { block(tk.err); return; } if ((sel.files || []).some((g) => g.hash && g.hash === tk.hash) || tks.some((g) => g.hash === tk.hash)) { block(x.name + ' is already attached to ' + sel.id + ' (same SHA-256 checksum).'); return; } tks.push(tk); } const fp = this.fsStore(tks); const f = flushF(); this.setState(Object.assign(fp, { dvRecs: setRec(sel.id, { f, files: (sel.files || []).concat(tks.map((x) => ({ name: x.name, by: actor.name, on: todayIso, size: x.size, type: x.type, hash: x.hash, fid: x.fid }))), hist: addH('Attached ' + tks.map((x) => x.name + ' (SHA-256 ' + x.hash.slice(0, 16) + ')').join(', ') + '.') }), dvMsg: tks.length + ' file' + (tks.length === 1 ? '' : 's') + ' added to ' + sel.id + ': ' + tks.map((x) => x.name + ' (' + this.atSize(x.size) + ')').join(', ') + '. The content is kept with its SHA-256 checksum.', dvOk: true })); },"
            rep(old, new)
            rep("dvFiles: (sel.files || []).map((f) => ({ name: f.name, meta: f.by + ' · ' + fmt(f.on) })),",
                "dvFiles: (sel.files || []).map((f) => ({ name: f.name, meta: f.by + ' · ' + fmt(f.on) + (f.size ? ' · ' + this.atSize(f.size) : '') + this.fsRef(f) + (f.fid ? '' : ' · no content kept (added before 12 Dec 2026)'), canOpen: !!f.fid, open: () => { this.fsSave(f, f.name).then((r) => { if (r !== 'saved' && r !== 'cancelled') block(r === 'failed' ? 'The download of ' + f.name + ' failed.' : r); }); } })),")
        else:
            old = "ivAttach: (e) => { const l = e.target.files ? Array.prototype.slice.call(e.target.files) : []; if (!l.length) return; if (!editA) { block('Files can be added by the compiler on a draft.'); return; } this.setState({ invRecs: setRec(sel.id, { f: flushF(), files: (sel.files || []).concat(l.map((x) => ({ name: x.name, by: actor.name, on: todayIso }))), hist: addH('Attached ' + l.map((x) => x.name).join(', ') + '.') }), invMsg: l.length + ' file added to ' + sel.id + '.', invOk: true }); },"
            new = "ivAttach: async (e) => { const inp = e.target; const l = inp.files ? Array.prototype.slice.call(inp.files) : []; try { inp.value = ''; } catch (er) { } if (!l.length) return; if (!editA) { block('Files can be added by the compiler on a draft.'); return; } const tks = []; for (const x of l) { const tk = await this.fsTake(x, { exts: " + AT_EXT + ", extTxt: '" + AT_TXT + "' }); if (tk.err) { block(tk.err); return; } if ((sel.files || []).some((g) => g.hash && g.hash === tk.hash) || tks.some((g) => g.hash === tk.hash)) { block(x.name + ' is already attached to ' + sel.id + ' (same SHA-256 checksum).'); return; } tks.push(tk); } const fp = this.fsStore(tks); this.setState(Object.assign(fp, { invRecs: setRec(sel.id, { f: flushF(), files: (sel.files || []).concat(tks.map((x) => ({ name: x.name, by: actor.name, on: todayIso, size: x.size, type: x.type, hash: x.hash, fid: x.fid }))), hist: addH('Attached ' + tks.map((x) => x.name + ' (SHA-256 ' + x.hash.slice(0, 16) + ')').join(', ') + '.') }), invMsg: tks.length + ' file' + (tks.length === 1 ? '' : 's') + ' added to ' + sel.id + ': ' + tks.map((x) => x.name + ' (' + this.atSize(x.size) + ')').join(', ') + '. The content is kept with its SHA-256 checksum.', invOk: true })); },"
            rep(old, new)
            rep("ivFiles: (sel.files || []).map((x) => ({ name: x.name, meta: x.by + ' · ' + fmt(x.on) })),",
                "ivFiles: (sel.files || []).map((x) => ({ name: x.name, meta: x.by + ' · ' + fmt(x.on) + (x.size ? ' · ' + this.atSize(x.size) : '') + this.fsRef(x) + (x.fid ? '' : ' · no content kept (added before 12 Dec 2026)'), canOpen: !!x.fid, open: () => { this.fsSave(x, x.name).then((r) => { if (r !== 'saved' && r !== 'cancelled') block(r === 'failed' ? 'The download of ' + x.name + ' failed.' : r); }); } })),")
    DLBTN = '<sc-if value="{{a.canOpen}}" hint-placeholder-val="{{false}}"><button type="button" class="btn" style="height:28px;font-size:12px" onClick="{{a.open}}">Download</button></sc-if>'
    rep('dvFiles}}" as="a" hint-placeholder-count="2"><div style="display:flex;flex-wrap:wrap;gap:8px 16px"><div style="font-weight:500">{{a.name}}</div><div class="muted" style="font-size:12px">{{a.meta}}</div></div></sc-for>',
        'dvFiles}}" as="a" hint-placeholder-count="2"><div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center"><div style="font-weight:500">{{a.name}}</div><div class="muted" style="font-size:12px">{{a.meta}}</div>' + DLBTN + '</div></sc-for>')
    rep('ivFiles}}" as="a" hint-placeholder-count="1"><div style="display:flex;flex-wrap:wrap;gap:8px 16px"><div style="font-weight:500">{{a.name}}</div><div class="muted" style="font-size:12px">{{a.meta}}</div></div></sc-for>',
        'ivFiles}}" as="a" hint-placeholder-count="1"><div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center"><div style="font-weight:500">{{a.name}}</div><div class="muted" style="font-size:12px">{{a.meta}}</div>' + DLBTN + '</div></sc-for>')
    # ---------- equipment printouts: keep the scan, download it
    rep("const pick = async (e, key) => {\nconst f = e.target && e.target.files ? e.target.files[0] : null; if (!f) return;\nif (!/\\.(pdf|png|jpe?g|tiff?)$/i.test(f.name)) { this.setState({ epMsg: 'Blocked. ' + f.name + ' is not a scan or an electronic report. Use PDF, PNG, JPEG or TIFF.', epOk: false }); return; }\nif (!f.size) { this.setState({ epMsg: 'Blocked. ' + f.name + ' is empty.', epOk: false }); return; }\nconst r = await this.atRead(f); this.setState({ [key]: { name: f.name, size: f.size, hash: r.hash || '' } });\n};",
        "const pick = async (e, key) => {\nconst inp = e.target; const f = inp && inp.files ? inp.files[0] : null; try { inp.value = ''; } catch (er) { } if (!f) return;\nconst tk = await this.fsTake(f, { exts: /\\.(pdf|png|jpe?g|tiff?)$/i, extTxt: 'It is not a scan or an electronic report. Use PDF, PNG, JPEG or TIFF.' }); if (tk.err) { this.setState({ epMsg: 'Blocked. ' + tk.err, epOk: false }); return; }\nconst fp = this.fsStore([tk]); this.setState(Object.assign(fp, { [key]: { name: f.name, size: f.size, hash: tk.hash || '', type: tk.type, fid: tk.fid }, epMsg: f.name + ' read and kept, SHA-256 ' + (tk.hash || '').slice(0, 16) + '…', epOk: true }));\n};")
    rep("epHasSel: !!R, epSelId", "epFileRows: R ? [R.file].concat((R.oldFiles || []).slice().reverse()).filter((x) => x).map((x, i) => ({ name: (i === 0 ? 'Current: ' : 'Earlier: ') + x.name, meta: this.atSize(x.size) + this.fsRef(x) + (x.fid ? '' : ' · no content kept (example record, or added before 12 Dec 2026)'), canOpen: !!x.fid, open: () => { this.fsSave(x, x.name).then((r) => { if (r !== 'saved' && r !== 'cancelled') this.setState({ epMsg: 'Blocked. ' + (r === 'failed' ? 'The download of ' + x.name + ' failed.' : r), epOk: false }); }); } })) : [],\nepHasSel: !!R, epSelId")
    rep('<h3 style="font-size:14px;font-weight:600;margin:4px 0 0">System checks</h3><sc-for list="{{epSys}}"',
        '<h3 style="font-size:14px;font-weight:600;margin:4px 0 0">Printout file</h3><sc-for list="{{epFileRows}}" as="a" hint-placeholder-count="1"><div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center"><div style="font-weight:500">{{a.name}}</div><div class="muted" style="font-size:12px;overflow-wrap:anywhere">{{a.meta}}</div>' + DLBTN + '</div></sc-for><h3 style="font-size:14px;font-weight:600;margin:4px 0 0">System checks</h3><sc-for list="{{epSys}}"')
    # ---------- choosing the same file again after an error works
    rep("const upload = async (e) => {\nconst inp = e.target; const f = inp.files && inp.files[0]; if (!f) return;", "const upload = async (e) => {\nconst inp = e.target; const f = inp.files && inp.files[0]; try { inp.value = ''; } catch (er) { } if (!f) return;")
    rep("out.sbPickFile = (e) => {\nconst f = e.target.files && e.target.files[0]; if (!f) return;", "out.sbPickFile = (e) => {\nconst f = e.target.files && e.target.files[0]; try { e.target.value = ''; } catch (er) { } if (!f) return;")
    # ---------- record store: file parts are written once; the API sends large saves in batches
    rep("docs[id] = { id, k, t: 'R', r: key, j: JSON.stringify(r) }; });", "docs[id] = { id, k, t: 'R', r: key, j: k === 'fsBin' ? this.rsJ(r) : JSON.stringify(r) }; });")
    rep("rsHash(s) {", "rsJ(r) { const m = this.rsJC || (this.rsJC = new WeakMap()); let j = m.get(r); if (j === undefined) { j = JSON.stringify(r); m.set(r, j); } return j; }\nrsHash(s) {")
    rep("put: async (docs) => { const j = await call('PUT', '/docs', { docs: docs.map((d) => ({ id: d.id, k: d.k, t: d.t, r: d.r, j: d.j, n: d.n || 0, del: !!d.del, base: d.v || 0 })) }); seq = Math.max(seq, j.seq || 0); return { docs: j.docs || [], conflicts: j.conflicts || [] }; }",
        "put: async (docs) => { const groups = []; let g = []; let sz = 0; docs.forEach((d) => { const l = (d.j || '').length + 200; if (g.length && sz + l > 6000000) { groups.push(g); g = []; sz = 0; } g.push(d); sz += l; }); if (g.length) groups.push(g); const out = { docs: [], conflicts: [] }; for (const gr of groups) { const j = await call('PUT', '/docs', { docs: gr.map((d) => ({ id: d.id, k: d.k, t: d.t, r: d.r, j: d.j, n: d.n || 0, del: !!d.del, base: d.v || 0 })) }); seq = Math.max(seq, j.seq || 0); out.docs = out.docs.concat(j.docs || []); out.conflicts = out.conflicts.concat(j.conflicts || []); } return out; }")
    rep("dvRecs: ['deviations', 'Deviations'],", "dvRecs: ['deviations', 'Deviations'], fsBin: ['file_store', 'Files'],")
    C = lambda p, n, t, l: {"path": p, "name": n, "t": t, "len": l}
    fss = [C(["id"], "part_id", "text", 30), C(["f"], "file_id", "text", 24), C(["i"], "part_no", "int", 4), C(["n"], "parts", "int", 4), C(["z"], "file_size", "num", 12), C(["h"], "sha256", "text", 64)]
    rep('"bpLots":[', '"fsBin":[' + ','.join(json.dumps(x, separators=(',', ':')) for x in fss) + '],"bpLots":[')
    # ---------- record numbers with the current year
    cnt = [0]
    def yr(mm):
        s = mm.string; i = mm.end()
        if s[i] == '(':
            d = 0; j = i
            while True:
                if s[j] == '(': d += 1
                elif s[j] == ')':
                    d -= 1
                    if d == 0: break
                j += 1
            j += 1
            sl = re.match(r"\.slice\(-\d+\)", s[j:])
            if not sl: raise Exception('no slice at ' + s[i:i + 80])
            j += sl.end()
        elif s.startswith('this.b6Pad(', i):
            d = 0; j = i + len('this.b6Pad')
            while True:
                if s[j] == '(': d += 1
                elif s[j] == ')':
                    d -= 1
                    if d == 0: break
                j += 1
            j += 1
        else: raise Exception('form ' + s[i:i + 60])
        cnt[0] += 1
        return (mm.start(), j, "this.yrId('" + mm.group(1) + "', " + s[i:j] + ")")
    edits = [yr(x) for x in re.finditer(r"'([A-Z]{2,6})-2026-' \+ ", m)]
    for a, b, new in reversed(edits): m = m[:a] + new + m[b:]
    print('year ids', cnt[0])
    # ---------- eBMR: checker lock and failed passwords count against the checker
    rep("if (!u) { block('Enter the login ID of the person who checks the step.'); return; }",
        "if (!u) { block('Enter the login ID of the person who checks the step.'); return; }\nif ((s.uaLock || {})[u.name] || (s.alLock || {})[u.name]) { block('The account ' + u.login + ' is locked after failed password attempts and cannot sign. Another person checks the step, or the administrator unlocks the account.'); return; }\nif ((this.uaStarts && this.uaStarts(u)) || (this.uaTmpOver && this.uaTmpOver(u)) || u.mustChange || (this.uaExpired && this.uaExpired(u))) { block(u.login + ' cannot sign now: the account has not started, or its password must be changed at the sign-in page first.'); return; }")
    rep("if (!this.uaPwOk(u.name, pw)) { this.bpTxt.vfp = ''; try { const el = document.getElementById('bp-vfp'); if (el) el.value = ''; } catch (er) { } this.setState({ bpMsg: 'Blocked. Signature failed for ' + u.name + '. The password is not correct.', bpOk: false }); return; }",
        "if (!this.uaPwOk(u.name, pw)) { this.bpTxt.vfp = ''; try { const el = document.getElementById('bp-vfp'); if (el) el.value = ''; } catch (er) { } const wN = this.alStamp(); const nF = ((s.alFail || {})[u.name] || 0) + 1; const fl = Object.assign({}, s.alFail || {}, { [u.name]: nF }); const lk = Object.assign({}, s.alLock || {}); let lg = (s.alSigLog || []).concat([{ when: wN, who: u.name, mod: 'eBMR and eBPR', kind: 'Failed password', text: 'As the checker of ' + b.id + ' step ' + y.no + ' in the session of ' + actor.name + '. Attempt ' + nF + ' of 3' }]); if (nF >= 3) { lk[u.name] = { when: wN, mod: 'eBMR and eBPR' }; lg = lg.concat([{ when: wN, who: u.name, mod: 'eBMR and eBPR', kind: 'Account locked', text: 'Locked after three failed passwords in a row' }]); } this.setState({ alFail: fl, alLock: lk, alSigLog: lg, bpMsg: 'Blocked. The password of the checker ' + u.login + ' is not correct. Attempt ' + nF + ' of 3.' + (nF >= 3 ? ' ' + u.name + ' is now locked and cannot sign until the IT administrator unlocks the account (21 CFR 11.300).' : ''), bpOk: false }); return; }")
    rep("this.setState({ bpBatch: setB(b.id, { steps: b.steps.map((z) => (z.no === y.no ? Object.assign({}, z, { done: Object.assign({}, z.done, { ver: { by: u.name, when, comment: cm, session: actor.name } }) }) : z)) },",
        "const flOk = Object.assign({}, s.alFail || {}); delete flOk[u.name];\nthis.setState({ alFail: flOk, alSigLog: (s.alSigLog || []).concat([{ when, who: u.name, mod: 'eBMR and eBPR', kind: 'Signed', text: 'Checked, data is accurate and complete: ' + b.id + ' step ' + y.no + ', in the session of ' + actor.name }]), bpBatch: setB(b.id, { steps: b.steps.map((z) => (z.no === y.no ? Object.assign({}, z, { done: Object.assign({}, z.done, { ver: { by: u.name, when, comment: cm, session: actor.name } }) }) : z)) },")
    # ---------- eBMR: PDF characters
    rep("const esc = (t) => String(t).replace(/[‘’]/g, \"'\").replace(/[“”]/g, '\"').replace(/[–—]/g, '-').replace(/°/g, ' deg ').replace(/µ/g, 'u').replace(/[^\\x20-\\x7E]/g, '?').replace(/\\\\/g, '\\\\\\\\').replace(/\\(/g, '\\\\(').replace(/\\)/g, '\\\\)');",
        "const esc = (t) => this.bpPdfEsc(t);")
    rep("bpPdf(lines, title, foot) {", """bpPdfEsc(t) {
const W = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, '‰': 137, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153 };
const G = { 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'Δ': 'Delta', 'ε': 'epsilon', 'κ': 'kappa', 'λ': 'lambda', 'π': 'pi', 'σ': 'sigma', 'Σ': 'Sigma', 'τ': 'tau', 'ω': 'omega', 'Ω': 'Ohm', '≤': '<=', '≥': '>=', '≠': '!=', '≈': '~', '→': '->', '←': '<-', '↑': 'up', '↓': 'down', '✓': 'Yes', '✔': 'Yes', '✗': 'No', '✘': 'No', '\\u00a0': ' ', '\\u2009': ' ', '\\u202f': ' ' };
let o = '';
for (const ch of String(t == null ? '' : t)) { const c = ch.codePointAt(0);
if (G[ch] !== undefined) o += G[ch];
else if (c === 92) o += '\\\\\\\\'; else if (c === 40) o += '\\\\('; else if (c === 41) o += '\\\\)';
else if (c >= 32 && c < 127) o += ch;
else if (W[ch]) o += '\\\\' + W[ch].toString(8);
else if (c >= 160 && c <= 255) o += '\\\\' + c.toString(8);
else if (c === 9 || c === 10 || c === 13) o += ' ';
else o += '?'; }
return o;
}
bpPdf(lines, title, foot) {""")
    # ---------- eBMR: time window when the reference step was skipped or not applicable
    rep("if (!ref || !ref.done || ref.done.na) return { wait: true, txt: 'The time window starts when step ' + (ref ? ref.no : x.tw.ref) + ' is recorded.' };",
        "if (ref && ref.done && ref.done.na) return { na: true, txt: 'The time window does not apply: step ' + ref.no + ', where it starts, was ' + (ref.done.auto ? 'skipped by its condition' : 'marked not applicable') + '.' };\nif (!ref || !ref.done) return { wait: true, txt: 'The time window starts when step ' + (ref ? ref.no : x.tw.ref) + ' is recorded.' };")
    rep("if (twFlag) flag = flag ? flag + '; ' + twFlag : twFlag;", "if (twFlag) flag = flag ? flag + '; ' + twFlag : twFlag;\nif (tw && tw.na) extra.twNa = tw.txt;")
    # ---------- eBMR: labels escaped; units converted only within mass or volume
    rep("bpPrintLabels: () => { try { const w = window.open('', '_blank'); if (!w) { block('The label window was blocked by the browser.'); return; } w.document.write('<html><head><title>Dispensing labels ' + b.id + '</title></head><body style=\"font-family:monospace\">' + lastMat.map((y) => '<div style=\"border:1px solid #000;padding:8px;margin:8px;display:inline-block\"><b>' + b.product + '</b><br>Batch ' + b.batchNo + ' · ' + b.id + '<br>' + y.title + '<br>Lot ' + y.done.lot + ' · net ' + y.done.v + ' ' + y.unit + '<br>Dispensed ' + y.done.when + ' by ' + y.done.by + '<br>' + this.bpC128(y.done.code) + '<br><span style=\"font-size:11px\">' + y.done.code + '</span></div>').join('') + '</body></html>');",
        "bpPrintLabels: () => { try { const w = window.open('', '_blank'); if (!w) { block('The label window was blocked by the browser.'); return; } const h = (x) => String(x == null ? '' : x).replace(/[&<>\"']/g, (c0) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' })[c0]); w.document.write('<html><head><title>Dispensing labels ' + h(b.id) + '</title></head><body style=\"font-family:monospace\">' + lastMat.map((y) => '<div style=\"border:1px solid #000;padding:8px;margin:8px;display:inline-block\"><b>' + h(b.product) + '</b><br>Batch ' + h(b.batchNo) + ' · ' + h(b.id) + '<br>' + h(y.title) + '<br>Lot ' + h(y.done.lot) + ' · net ' + h(y.done.v) + ' ' + h(y.unit) + '<br>Dispensed ' + h(y.done.when) + ' by ' + h(y.done.by) + '<br>' + this.bpC128(y.done.code) + '<br><span style=\"font-size:11px\">' + h(y.done.code) + '</span></div>').join('') + '</body></html>');")
    rep("bpConv(v, from, to) { const g = { mg: 0.001, g: 1, kg: 1000 }; if (from === to || !g[from] || !g[to]) return v; return Math.round(v * g[from] / g[to] * 100000) / 100000; }",
        "bpConv(v, from, to) { const U = { ug: ['m', 0.000001], 'µg': ['m', 0.000001], mg: ['m', 0.001], g: ['m', 1], kg: ['m', 1000], ul: ['v', 0.001], 'µl': ['v', 0.001], ml: ['v', 1], l: ['v', 1000] }; const f = String(from || '').trim().toLowerCase(); const t = String(to || '').trim().toLowerCase(); if (f === t) return v; const a = U[f]; const z = U[t]; if (!a || !z || a[0] !== z[0]) return NaN; return Math.round(v * a[1] / z[1] * 100000) / 100000; }")
    rep("if (lot0) { if (this.bpConv(n, cur.unit, lot0.uom) > lot0.left + 1e-9)",
        "if (lot0) { if (isNaN(this.bpConv(n, cur.unit, lot0.uom))) { block('The unit of step ' + cur.no + ' (' + cur.unit + ') cannot be converted to the unit of lot ' + lot0.id + ' (' + lot0.uom + '). Correct the master record.'); return; } if (this.bpConv(n, cur.unit, lot0.uom) > lot0.left + 1e-9)")
    rep("if (SF.t === 'material') { x.adj = !!SF.adj; x.bal = !!SF.bal; }",
        "if (SF.t === 'material') { x.adj = !!SF.adj; x.bal = !!SF.bal; const m0 = (this.state.supMat || []).find((z) => z.id === SF.mat); if (m0 && m0.uom && String(tx.sunit || '').trim() && isNaN(this.bpConv(1, tx.sunit, m0.uom))) { block('The unit ' + String(tx.sunit).trim() + ' cannot be converted to ' + m0.uom + ', the unit of ' + m0.name + '. Use a unit of the same kind (mass or volume).'); return; } }")
    return m

if __name__ == '__main__':
    for src, dst in [(P + 'Main_b56.html', P + 'Main_b57.html'), (P + 'eQMS_full_b56.html', P + 'eQMS_full_b57.html')]:
        m = open(src).read(); m = patch(m); open(dst, 'w').write(m); print('patched', dst, len(m))
