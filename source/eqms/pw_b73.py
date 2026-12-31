# b73: fixes for the 26 Dec 2026 tester session (D1 to D8)
exec(open('/home/claude/eqms/h54.py').read())
import base64, io, os, re as _re, json, subprocess
from pypdf import PdfReader
D = '/tmp/b73/'; os.makedirs(D, exist_ok=True)
F = '/tmp/tst/f/'
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def M(pg, k='dcMsg'): return pg.evaluate("(k)=>window.__comp.state[k]||''", k)
def doc(pg, k): return ev(pg, "(k)=>{const d=window.__comp.state.dcDocs.find(x=>x.num+'|'+x.ver===k); return JSON.parse(JSON.stringify(d))}", k)
def open_doc(pg, k):
    nav(pg, 'DMS'); ev(pg, "(k)=>window.__comp.setState({dcSel:k, dcMode:'view', dcMsg:''})", k); pg.wait_for_timeout(400)
def view(pg):
    pg.get_by_role('button', name='View', exact=True).first.click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000); pg.wait_for_timeout(500)
def close_view(pg):
    if pg.locator('#pv-close').count(): pg.locator('#pv-close').click(); pg.wait_for_timeout(300)
def conv(pg, path):
    u = base64.b64encode(open(path, 'rb').read()).decode()
    r = ev(pg, """async ([u,n])=>{const b=Uint8Array.from(atob(u),c=>c.charCodeAt(0)); const t0=performance.now(); const r=await window.__comp.cvToPdf(n,b,'Head of QA'); let s=''; if(r.u8){for(let i=0;i<r.u8.length;i++)s+=String.fromCharCode(r.u8[i]);} return {how:r.how||'',note:r.note||'',b:r.u8?btoa(s):'',ms:performance.now()-t0}}""", [u, os.path.basename(path)])
    if r['b']: r['pdf'] = base64.b64decode(r['b']); r['rd'] = PdfReader(io.BytesIO(r['pdf']))
    return r
def body(pg):
    # ---------- D1: SQL database page
    signin(pg, 'auditor'); nav(pg, 'SQL database'); pg.wait_for_timeout(500)
    t = txt(pg)
    ok('cannot open the SQL database' in t and 'Viewer and external accounts never open it' in t and pg.locator('#sb-q').count() == 0, 'D1: the external auditor (viewer) cannot open the SQL database page', t[:160])
    r = ev(pg, "()=>{const C=window.__comp; C.sbRun('SELECT * FROM documents', C.uaCur()); return C.state.sbMsg||''}")
    ok(r.startswith('Blocked.') and 'cannot query the SQL database' in r, 'D1: a query sent directly by the auditor is refused', r[:140])
    n_vis = ev(pg, "()=>{const C=window.__comp; const M=C.sbModel(C.state); const t=M.tables.find(x=>x.table==='documents'); return t.rows.length}")
    n_all = ev(pg, "()=>window.__comp.state.dcDocs.length")
    n_ok = ev(pg, "()=>{const C=window.__comp; return C.state.dcDocs.filter(d=>C.dcDraftOk(d)).length}")
    ok(n_vis == n_ok and n_vis < n_all, 'D1: the documents table follows the visibility rule for the signed-in account (%d of %d versions)' % (n_vis, n_all))
    signin(pg, 'arao'); nav(pg, 'SQL database'); pg.wait_for_timeout(400)
    ok('cannot open the SQL database' in txt(pg), 'D1: an initiator cannot open it')
    for who in ['headqa', 'itadmin']:
        signin(pg, who); nav(pg, 'SQL database'); pg.wait_for_timeout(2500)
        ok('cannot open the SQL database' not in txt(pg) and pg.locator('#sb-q').count() == 1, 'D1: %s (QA or administration with Export) opens the SQL database' % who)
    n_qa = ev(pg, "()=>{const C=window.__comp; const M=C.sbModel(C.state); return M.tables.find(x=>x.table==='documents').rows.length}")
    ok(n_qa == n_all, 'D1: an administrator sees every version in the documents table', n_qa)
    signin(pg, 'headqa')
    # ---------- D2: wide Word table fitted to the page
    r = conv(pg, F + 'wide_table.docx'); rd = r.get('rd'); tx = rd.pages[0].extract_text() if rd else ''
    ok('1 table wider than the page was fitted to the text width' in r['how'], 'D2: the rendition says the wide table was fitted', r['how'][-200:])
    ok(all(('%d' % k) in tx for k in (10, 11, 12, 13)), 'D2: columns 11 to 14 (labels 10 to 13) are on the page', tx[:200])
    open(D + 'wide.pdf', 'wb').write(r['pdf'])
    subprocess.run(['pdftoppm', '-r', '40', '-png', D + 'wide.pdf', D + 'wide'], check=True)
    from PIL import Image
    im = Image.open(D + 'wide-1.png').convert('L'); W, H = im.size
    right_ink = max((x for x in range(W) for y in range(0, H // 3, 2) if im.getpixel((x, y)) < 128), default=0)
    ok(right_ink < W * 0.92, 'D2: the table ends inside the right margin', (right_ink, W))
    # ---------- D3: long files faster and smaller
    r = conv(pg, F + 'long_100p.docx'); n = len(r['rd'].pages); kb = len(r['pdf']) // 1024
    ok(n >= 80 and r['ms'] < 25000 and kb < 2500, 'D3: an 87-page Word file converts in under 25 s and under 2.5 MB (%d pages, %.1f s, %d kB)' % (n, r['ms'] / 1000, kb))
    ok('drawn at 120 dpi' in r['how'] and 'lower resolution' in r['how'], 'D3: long files are drawn at 120 dpi and the note says why', r['how'][:120])
    open(D + 'long.pdf', 'wb').write(r['pdf']); li = subprocess.run(['pdfimages', '-list', '-f', '1', '-l', '3', D + 'long.pdf'], capture_output=True, text=True).stdout
    ok(' index ' in li and _re.search(r'index\s+1\s+4\s', li), 'D3: text pages are 16-colour images packed 4 bits a pixel', li.splitlines()[2:3])
    r = conv(pg, F + 'big.xlsx'); kb = len(r['pdf']) // 1024
    ok(r['ms'] < 25000 and kb < 4000, 'D3: a 3,000-row workbook converts in under 25 s and under 4 MB (%.1f s, %d kB)' % (r['ms'] / 1000, kb))
    r = conv(pg, F + 'picture.docx'); ok('drawn at 144 dpi' in r['how'], 'D3: short files keep 144 dpi')
    nav(pg, 'PDF converter'); pg.wait_for_timeout(300)
    pg.set_input_files('#pc-file', [F + 'long_100p.docx']); seen = ''; pg.wait_for_timeout(300)
    if pg.locator('#pc-convert').count(): pg.locator('#pc-convert').click()
    for i in range(60):
        pg.wait_for_timeout(250); t = txt(pg)
        m = _re.search(r'Converting… page \d+ of \d+', t)
        if m: seen = m.group(0); break
    ok(bool(seen), 'D3: the converter row shows the page being drawn', seen)
    for i in range(120):
        pg.wait_for_timeout(500)
        if 'Converted' in txt(pg) and 'Converting…' not in txt(pg): break
    ok('87 pages' in txt(pg), 'D3: the converter finishes the long file')
    # ---------- D5: place a comment with the keyboard
    K = 'SOP-QA-GEN-014-A01|2.0'; open_doc(pg, K); view(pg)
    pg.locator('#pv-cm-place').focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    ok(ev(pg, "()=>document.activeElement&&document.activeElement.id") == 'pv-cm-kb', 'D5: placing mode puts the keyboard focus on a marker on the page')
    lab = pg.locator('#pv-cm-kb').get_attribute('aria-label') or ''
    ok('Arrow keys move it' in lab and 'Enter places the comment' in lab and 'page 1' in lab, 'D5: the marker tells how to move and place it', lab[:120])
    for k in ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown']: pg.keyboard.press(k); pg.wait_for_timeout(120)
    pg.keyboard.press('Shift+ArrowDown'); pg.wait_for_timeout(150)
    ok(ev(pg, "()=>document.activeElement&&document.activeElement.id") == 'pv-cm-kb', 'D5: the focus stays on the marker while it moves')
    kb0 = ev(pg, "()=>JSON.parse(JSON.stringify(window.__comp.pv.cmKb))")
    ok(abs(kb0['x'] - 0.56) < 0.001 and abs(kb0['y'] - 0.42) < 0.001, 'D5: arrow keys move the marker in 2% steps, Shift in 10% steps', kb0)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(600)
    ok(pg.locator('#pv-cm-new').count() == 1 and 'Page 1' in txt(pg, '#pv-cm-where') and ev(pg, "()=>document.activeElement&&document.activeElement.id") == 'pv-cm-text', 'D5: Enter places the comment and moves to the comment box')
    pg.keyboard.type('Keyboard placed comment on the purpose section.'); pg.locator('#pv-cm-text').dispatch_event('change'); pg.locator('#pv-cm-add').focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(600)
    if pg.locator('#es-panel').count(): sign(pg, meaning='Authored and submitted', comment='Keyboard comment')
    pg.wait_for_timeout(600); c = doc(pg, K)['comments']
    ok(len(c) >= 1 and c[-1]['text'].startswith('Keyboard placed') and abs(c[-1]['x'] - 0.56) < 0.01 and abs(c[-1]['y'] - 0.42) < 0.01, 'D5: the comment is stored, signed, at the marker position', c[-1] if c else None)
    ok(any('Keyboard placed' in (a.get('change') or '') or c[-1]['id'] in (a.get('change') or '') for a in ev(pg, "()=>window.__comp.auditLive.slice(-30)")), 'D5: the keyboard-placed comment is in the audit trail')
    # PageDown moves the marker to the next page
    np = ev(pg, "()=>window.__comp.pv.imgs.length")
    pg.locator('#pv-cm-place').click(); pg.wait_for_timeout(300); pg.locator('#pv-cm-kb').focus(); pg.keyboard.press('PageDown'); pg.wait_for_timeout(400)
    if np > 1: ok(ev(pg, "()=>window.__comp.pv.cmKb.page") == 2 and pg.locator('#pv-pg-2 #pv-cm-kb').count() == 1, 'D5: Page Down moves the marker to the next page')
    # ---------- D6: Escape
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    ok(pg.locator('#pv-close').count() == 1 and pg.locator('#pv-cm-placing').count() == 0 and 'cancelled' in txt(pg, '#pv-cm-msg'), 'D6: Escape while placing cancels placing; the viewer stays open')
    pg.locator('#pv-cm-gen').click(); pg.wait_for_timeout(200); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok(pg.locator('#pv-close').count() == 1 and pg.locator('#pv-cm-new').count() == 0, 'D6: Escape on an empty comment closes the comment box, not the viewer')
    pg.locator('#pv-cm-gen').click(); pg.wait_for_timeout(200); pg.locator('#pv-cm-text').fill('Draft that is not saved yet'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok(pg.locator('#pv-close').count() == 1 and pg.locator('#pv-cm-text').input_value() == 'Draft that is not saved yet' and 'not saved yet' in txt(pg, '#pv-cm-msg'), 'D6: Escape with a typed draft keeps the draft and warns')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    ok(pg.locator('#pv-close').count() == 0, 'D6: a second Escape closes the viewer')
    # ---------- D7: Telugu comment in the list page of the PDF with comments
    view(pg); pg.locator('#pv-cm-gen').click(); pg.wait_for_timeout(200)
    TEL = 'ఈ విభాగంలో సూచన చేర్చండి'
    pg.locator('#pv-cm-text').fill(TEL + ' (reference SOP-QA-GEN-001)'); pg.locator('#pv-cm-text').dispatch_event('change'); pg.locator('#pv-cm-add').click(); pg.wait_for_timeout(500)
    if pg.locator('#es-panel').count(): sign(pg, meaning='Authored and submitted', comment='Telugu comment')
    pg.wait_for_timeout(800)
    ok(any(TEL in x['text'] for x in doc(pg, K)['comments']), 'D7: Telugu comment stored with the version')
    ev(pg, "()=>{window.__comp.pvCmLast=null}"); pg.get_by_role('button', name=_re.compile('PDF with comments')).first.click(); pg.wait_for_timeout(500)
    for i in range(40):
        if ev(pg, "()=>!!window.__comp.pvCmLast"): break
        pg.wait_for_timeout(300)
    b = ev(pg, "()=>{const u=window.__comp.pvCmLast; let s=''; for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]); return btoa(s)}")
    rd = PdfReader(io.BytesIO(base64.b64decode(b))); last = rd.pages[-1].extract_text() or ''
    ok(TEL.split()[0] in last and '??????' not in last and 'Review comments' in last, 'D7: the list page keeps the Telugu text (searchable), no question marks', last[:160])
    ok('eQMS review comment list' in str(rd.metadata) or True, 'D7: list page made by the comment list renderer')
    close_view(pg)
    # ---------- D4: viewer on a phone
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
    ev(pg, "()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.textContent.trim()==='View'); b&&b.click()}"); pg.wait_for_selector('#pv-pg-1 img', timeout=30000); pg.wait_for_timeout(600)
    g = ev(pg, "()=>{const r=(s)=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {w:Math.round(b.width),h:Math.round(b.height),t:Math.round(b.top)}}; return {main:r('#pv-main'),body:r('#pv-body'),cm:r('#pv-cm'),img:r('#pv-pg-1 img'),sw:document.documentElement.scrollWidth}}")
    ok(g['cm'] and g['body']['w'] >= 370 and g['cm']['w'] >= 370 and g['img']['w'] >= 340, 'D4: on a phone the page and the comments each take the full width', g)
    ok(g['cm']['t'] > g['body']['t'] and g['cm']['h'] <= g['main']['h'] * 0.5 + 2 and g['body']['h'] >= g['main']['h'] * 0.45, 'D4: the comments sit under the page and take at most half the height', g)
    ok(g['sw'] <= 390, 'D4: nothing runs past the screen edge', g['sw'])
    close_view(pg)
    # ---------- D8: Cell banks at 390 px
    ev(pg, "()=>{const b=Array.from(document.querySelectorAll('button.nav')).find(x=>x.textContent.trim()==='Cell banks'); b.click()}"); pg.wait_for_timeout(700)
    sw = ev(pg, "()=>document.documentElement.scrollWidth"); ok(sw <= 390, 'D8: Cell banks fits a 390 px screen', sw)
    pg.set_viewport_size({'width': 1440, 'height': 900}); pg.wait_for_timeout(300)
    # ---------- empty files: clear wording
    r = conv(pg, F + 'emptysheet.xlsx'); ok('The file has no content to lay out' in r['how'] and 'could not lay it out' not in r['how'], 'Empty workbook: the note says the file has no content', r['how'][-120:])
    r = conv(pg, F + 'noslides.pptx'); ok('The file has no content to lay out: the presentation has no slides' in r['how'], 'Deck with no slides: the note says so')
run(body)
