# b70: trend and comparison reports (PDF with charts, Excel with native charts) for change control and the quality modules
import re
P = '/home/claude/eqms/'
TQ = open(P + 'b70/tq_methods.js').read().strip() + '\n' + open(P + 'b70/tq_docs.js').read().strip() + '\n' + open(P + 'b70/tq_vals.js').read().strip()
TH = open(P + 'b70/tq_markup.html').read().strip()
def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:120])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + TQ + "\nfsSig(name, u8) {")
    # shared PDF packer (objects and encryption) out of rptPdf
    i = m.find('rptPdf(meta, cols, rows) {'); a = m.find('// objects and encryption (standard security handler', i); e = m.find('return cat(...parts);\n}', a)
    assert i > 0 and a > i and e > a
    tail = m[a:e + len('return cat(...parts);\n}')]
    m = m[:a] + 'return this.rptPdfPack(meta, pages);\n}\nrptPdfPack(meta, pages) {\nconst enc = new TextEncoder(); const N = pages.length; const PW = 842; const PH = 595;\n' + tail + m[e + len('return cat(...parts);\n}'):]
    # shared Excel styles
    i = m.find('rptXlsx(meta, cols, rows) {'); a = m.find("const styles = '", i); e = m.find("';\n", a)
    lit = m[a + len("const styles = "):e + 1]
    m = m[:a] + 'const styles = this.rptXlsStyles();' + m[e + 2:]
    rep("\nrptMd5(bytes) {", "\nrptXlsStyles() { return " + lit + "; }\nrptMd5(bytes) {")
    rep("...this.rptVals({ actor: dcActor, can: dcCan, ok, warn, info, grey }),", "...this.rptVals({ actor: dcActor, can: dcCan, ok, warn, info, grey }),\n...this.tzVals({ actor: dcActor, can: dcCan }),")
    rep('<div class="card pad" style="display:flex;flex-direction:column;gap:12px"><h2 class="h2">Select the report</h2>', TH + '\n<div class="card pad" style="display:flex;flex-direction:column;gap:12px"><h2 class="h2">Select the report</h2>')
    rep("Registers and printouts from every module. Select the module and the report from the dropdowns,", "Registers and printouts from every module, and trend and comparison reports for management review. Select the module and the report from the dropdowns,")
    return m
for s, d in [('Main_b69.html', 'Main_b70.html'), ('eQMS_full_b69.html', 'eQMS_full_b70.html')]:
    m = patch(open(P + s).read()); open(P + d, 'w').write(m); print(d, len(m))
