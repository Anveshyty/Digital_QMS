# b68: effective documents are visible to everyone; drafts, versions in approval or training, and obsolete versions only to the people who work on documents
P = '/home/claude/eqms/'
def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:100])
        m = m.replace(a, b)
    rep("""const a = this.uaCur(); if (!a || !d) return false; const H = this.dmsH();
if (d.obsolete || (H.released && H.released(d))) return true;""", """const a = this.uaCur(); if (!a || !d) return false; const H = this.dmsH();
if (!d.obsolete && H.released && H.released(d)) return true;""")
    rep("""dcPvHiddenText: sel.num + ' v' + sel.ver + ' is not effective. Its content is shown only to the people who work on it (authors, reviewers, approvers and Document controllers) and, once approved, to the people assigned its read and understood training.'""",
        """dcPvHiddenText: sel.num + ' v' + sel.ver + ' is ' + (sel.obsolete ? 'obsolete' : 'not effective') + '. Effective documents are shown to everyone; other versions only to the people who work on documents (authors, reviewers, approvers and Document controllers)' + (sel.obsolete ? '.' : ' and, once approved, to the people assigned its read and understood training.')""")
    rep("""(okSel ? ' has no file to show.' : ' is not effective; its content is shown only to the people who work on it.')""",
        """(okSel ? ' has no file to show.' : ' is not effective. Only effective documents are shown to everyone.')""")
    # AI assistant: the same rule
    rep("""if (r.k !== 'dcDocs' || r.released) return true;
const H = this.dmsH(); return H.can(actor, 'raise') && !/external/i.test(actor.kind || '');""",
        """if (r.k !== 'dcDocs') return true;
const d = (this.state.dcDocs || []).find((x) => x.num + ' v' + x.ver === r.rid); return d ? this.dcDraftOk(d) : !!r.released;""")
    rep("""const vs = (s.dcDocs || []).filter((d) => d.num === num).filter((d) => this.agVisible(actor, { k: 'dcDocs', released: H.released(d) }));""",
        """const vs = (s.dcDocs || []).filter((d) => d.num === num).filter((d) => this.dcDraftOk(d));""")
    rep("""let arr = (s[M.k] || []).filter((x) => key !== 'documents' || this.agVisible(actor, { k: 'dcDocs', released: H.released(x) }));""",
        """let arr = (s[M.k] || []).filter((x) => key !== 'documents' || this.dcDraftOk(x));""")
    return m
for s, d in [('Main_b67.html', 'Main_b68.html'), ('eQMS_full_b67.html', 'eQMS_full_b68.html')]:
    m = patch(open(P + s).read()); open(P + d, 'w').write(m); print(d, len(m))
