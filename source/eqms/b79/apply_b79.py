# b79: native Word editing in DMS (draft documents), document templates (Word layout) and the eBMR / eBPR designer (draft before the AI reads it)
P = '/home/claude/eqms/'
JS = open(P + 'b79/wd.js').read().strip()

def arr_end(m, key):
    i = m.index('"' + key + '":['); d = 0
    for k in range(i + len(key) + 3, len(m)):
        c = m[k]
        if c == '[': d += 1
        elif c == ']':
            if d == 0: return k
            d -= 1
    raise Exception(key)

def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:160])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + JS + "\nfsSig(name, u8) {")
    # signature panel stays above the Word editor
    rep("fx = !!(b.closest && b.closest('#pv-panel'));", "fx = !!(b.closest && b.closest('#pv-panel, #wd-ov'));")
    # Word templates made by eQMS: paragraph properties in schema order (spacing before jc)
    rep("(o.jc ? '<w:jc w:val=\"' + o.jc + '\"/>' : '') + '<w:spacing w:after=\"' + (o.after === undefined ? 80 : o.after) + '\"/></w:pPr>'", "'<w:spacing w:after=\"' + (o.after === undefined ? 80 : o.after) + '\"/>' + (o.jc ? '<w:jc w:val=\"' + o.jc + '\"/>' : '') + '</w:pPr>'")
    # DMS
    rep('<sc-if value="{{bdDcShow}}" hint-placeholder-val="{{false}}">',
        '<sc-if value="{{wdDcShow}}" hint-placeholder-val="{{false}}"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#DEE8F6;border-radius:8px;padding:8px 12px"><button type="button" id="wd-dc-edit" class="btnp" style="height:32px;font-size:12px" onClick="{{wdDcEdit}}">{{wdDcLabel}}</button><div class="muted" style="font-size:12px;flex:1 1 260px">{{wdDcNote}}</div></div></sc-if><sc-if value="{{wdDcHasHist}}" hint-placeholder-val="{{false}}"><div style="font-size:12px;display:flex;flex-direction:column;gap:2px"><div class="lbl">Earlier files of this version</div><sc-for list="{{wdDcHist}}" as="h" hint-placeholder-count="2"><div class="mono" style="font-size:11px">{{h.line}}</div></sc-for></div></sc-if><sc-if value="{{bdDcShow}}" hint-placeholder-val="{{false}}">')
    rep("...this.bdDcVals({ actor: dcActor, can: dcCan, doc: dcSelDoc && dcSelDoc.num ? dcSelDoc : null, rel: dcSelDoc && dcSelDoc.num ? dcReleased(dcSelDoc) : false }),",
        "...this.bdDcVals({ actor: dcActor, can: dcCan, doc: dcSelDoc && dcSelDoc.num ? dcSelDoc : null, rel: dcSelDoc && dcSelDoc.num ? dcReleased(dcSelDoc) : false }),\n...this.wdDcVals({ actor: dcActor, doc: dcSelDoc && dcSelDoc.num ? dcSelDoc : null }),")
    # document templates
    rep('<button type="button" class="btnp" onClick="{{tpDownload}}">Download the Word template</button>',
        '<button type="button" class="btnp" onClick="{{tpDownload}}">Download the Word template</button>', 1)
    rep('<div class="muted" style="font-size:13px">{{tpSelPurpose}}</div>', '<div class="muted" style="font-size:13px">{{tpSelPurpose}}</div><sc-if value="{{wdTpShow}}" hint-placeholder-val="{{false}}"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#DEE8F6;border-radius:8px;padding:8px 12px"><button type="button" id="wd-tp-edit" class="btn" style="height:32px;font-size:12px" onClick="{{wdTpEdit}}">{{wdTpLabel}}</button><div class="muted" style="font-size:12px;flex:1 1 260px">{{wdTpNote}}</div></div></sc-if>')
    rep("out.tpDownload = async () => {", "Object.assign(out, this.wdTpVals({ actor, sel, can }));\nout.tpDownload = async () => {")
    rep("let bytes; try { bytes = this.tpDocx(sel, tName(sel.type)); } catch (er) { block('The Word template could not be made (' + (er && er.message ? er.message : 'error') + ').'); return; }",
        "let bytes; if (sel.word && sel.word.fid) { const wb0 = await this.wdBytes(sel.word); if (wb0.err) { block(wb0.err); return; } bytes = wb0.u8; } else { try { bytes = this.tpDocx(sel, tName(sel.type)); } catch (er) { block('The Word template could not be made (' + (er && er.message ? er.message : 'error') + ').'); return; } }")
    # eBMR / eBPR designer
    rep('<div class="muted" style="font-size:12px">{{bdPicked}}</div>', '<div class="muted" style="font-size:12px">{{bdPicked}}</div><sc-if value="{{wdBdShow}}" hint-placeholder-val="{{false}}"><button type="button" id="wd-bd-edit" class="btn" style="height:30px;font-size:12px;align-self:flex-start" onClick="{{wdBdEdit}}">Edit in Word editor</button></sc-if>')
    rep("o.bdPicked = this.bdFile ?", "Object.assign(o, this.wdBdVals({}));\no.bdPicked = this.bdFile ?")
    # SQL catalogue: file history of a document version, how the file was made, the edited Word layout of a template
    import json
    i = m.index('sbSpec() {\nreturn '); a0 = i + len('sbSpec() {\nreturn '); e0 = m.index(';\n}', a0)
    spec = json.loads(m[a0:e0])
    spec['dcDocs'] += [{"path": ["file", "how"], "name": "file_made_with", "t": "text", "len": 12}, {"path": ["fileHist"], "name": "file_history", "t": "json", "len": 600}]
    spec['tpRecs'] += [{"path": ["word", "name"], "name": "word_file", "t": "text", "len": 80}, {"path": ["word", "hash"], "name": "word_sha256", "t": "text", "len": 64}, {"path": ["word", "by"], "name": "word_edited_by", "t": "text", "len": 40}, {"path": ["word", "when"], "name": "word_edited_at", "t": "text", "len": 20}, {"path": ["wordHist"], "name": "word_history", "t": "json", "len": 400}]
    m = m[:a0] + json.dumps(spec, separators=(',', ':'), ensure_ascii=False) + m[e0:]
    return m

for a, b in [('Main_b78.html', 'Main_b79.html'), ('eQMS_full_b78.html', 'eQMS_full_b79.html')]:
    m = open(P + a).read(); m = patch(m); open(P + b, 'w').write(m); print(b, len(m))
