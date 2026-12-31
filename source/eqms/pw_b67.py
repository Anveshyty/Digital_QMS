# b67: fixes for the defects of the tester session of 19 December 2026
exec(open('/home/claude/eqms/h54.py').read())
import os, re as _re, base64, io
D = '/tmp/ex67/'; os.makedirs(D, exist_ok=True)
import docx
from PIL import Image
from pypdf import PdfReader, PdfWriter
def ev(pg, js, arg=None): return pg.evaluate(js, arg)
def M(pg, k='dcMsg'): return pg.evaluate("(k)=>window.__comp.state[k]||''", k)
def open_doc(pg, k):
    nav(pg, 'DMS'); ev(pg, "(k)=>window.__comp.setState({dcSel:k, dcMode:'view', dcMsg:''})", k); pg.wait_for_timeout(400)
def b64(p): return base64.b64encode(open(p, 'rb').read()).decode()
# files
d = docx.Document(); d.add_heading('తెలుగు శీర్షిక 中文标题', 1); d.add_paragraph('Temperature 2–8 °C, ₹ 500, 中文 text and తెలుగు text.'); d.add_paragraph('Plain English line.'); d.save(D + 'unicode.docx')
d = docx.Document(); d.add_heading('HPLC column care', 1); d.add_paragraph('Flush the column after use.'); d.save(D + 'stp.docx')
Image.new('RGB', (1200, 1600), (255, 255, 255)).save(D + 'scan1.pdf'); Image.new('RGB', (1200, 1600), (250, 250, 250)).save(D + 'scan2.pdf')
open(D + 'corrupt.pdf', 'wb').write(b'%PDF-1.4\n' + os.urandom(5000) + b'\n%%EOF\n')
w = PdfWriter(); w.add_blank_page(595, 842); w.encrypt(user_password='open123', owner_password='own456'); w.write(D + 'locked.pdf')
w = PdfWriter(); w.add_blank_page(595, 842); w.encrypt(user_password='', owner_password='own456'); w.write(D + 'ownerOnly.pdf')

def body(pg):
    ev(pg, "()=>{window.__noAutosign=true}")
    # ---------- 2. the meaning of a DMS stage signature is bound to the stage
    signin(pg, 'headqa'); open_doc(pg, 'SOP-QA-GEN-014-A01|2.0')
    pg.get_by_role('button', name=_re.compile('^Sign and move to')).first.click(); pg.wait_for_timeout(400)
    opts = [o for o in pg.locator('#es-m option').all_inner_texts() if o != 'Select the meaning']
    ok(pg.locator('#es-panel').count() == 1 and opts == ['Reviewed and found suitable'] and pg.locator('#es-m').input_value() == 'Reviewed and found suitable', 'review stage offers only Reviewed and found suitable', opts)
    ok(ev(pg, "()=>document.activeElement&&document.activeElement.id") == 'es-p', 'signature panel puts the cursor in the password field')
    ev(pg, "()=>window.__comp.setState({esM:'Approved for use'})"); fill(pg, '#es-p', 'Sign@2026'); pg.locator('#es-sign').click(); pg.wait_for_timeout(400)
    ok('does not match this step' in (txt(pg, '#es-panel') if pg.locator('#es-panel').count() else M(pg)) and ev(pg, "()=>window.__comp.state.dcDocs.find(d=>d.num==='SOP-QA-GEN-014-A01'&&d.ver==='2.0').stage") == 1, 'Approved for use is refused for a review', M(pg)[:200])
    if pg.locator('#es-panel').count() == 0:
        pg.get_by_role('button', name=_re.compile('^Sign and move to')).first.click(); pg.wait_for_timeout(400)
    ev(pg, "()=>window.__comp.setState({esM:'Reviewed and found suitable'})"); pg.locator('#es-p').fill('Sign@2026'); pg.locator('#es-p').press('Enter'); pg.wait_for_timeout(500)
    ok(pg.locator('#es-panel').count() == 0 and 'Reviewed and found suitable' in M(pg) and ev(pg, "()=>window.__comp.state.dcDocs.find(d=>d.num==='SOP-QA-GEN-014-A01'&&d.ver==='2.0').stage") == 2, 'Enter in the password field signs; review signed with its meaning', M(pg)[:220])
    K = 'SPC-QC-FP-USP-001|1.0'; open_doc(pg, K)
    pg.get_by_role('button', name=_re.compile('^Sign and move to')).first.click(); pg.wait_for_timeout(400)
    opts = [o for o in pg.locator('#es-m option').all_inner_texts() if o != 'Select the meaning']
    ok(opts == ['Approved for use'], 'approval stage offers only Approved for use', opts)
    ok(sign(pg, meaning='Approved for use', comment='Approved'), 'approved')
    tr = ev(pg, "()=>window.__comp.state.trRecs.filter(r=>r.mod==='SPC-QC-FP-USP-001 v1.0').map(r=>r.person)")
    ok(len(tr) >= 2, 'training assigned at approval', tr)
    # ---------- 3. a trainee who left
    ev(pg, "(n)=>{const c=window.__comp;c.setState({rmUsers:c.state.rmUsers.map(u=>u.name===n?Object.assign({},u,{active:false}):u)})}", tr[0])
    ev(pg, "(n)=>{const c=window.__comp;c.setState({trRecs:c.state.trRecs.map(r=>r.mod==='SPC-QC-FP-USP-001 v1.0'&&r.person!==n?Object.assign({},r,{done:'19 Dec 2026',step:1}):r)})}", tr[0])
    signin(pg, 'mdas'); open_doc(pg, K); pg.locator('#dc-make-eff').click(); pg.wait_for_timeout(300)
    ok('no longer active' in M(pg) and 'Withdraw the assignment' in M(pg) and tr[0] in M(pg), 'Make effective names the deactivated trainee and how to clear it', M(pg)[:260])
    rid = ev(pg, "(n)=>window.__comp.state.trRecs.find(r=>r.mod==='SPC-QC-FP-USP-001 v1.0'&&r.person===n).id", tr[0])
    signin(pg, 'arao'); nav(pg, 'Training'); ev(pg, "(i)=>window.__comp.setState({trSel:i})", rid); pg.wait_for_timeout(300)
    ok(pg.locator('#tr-void').count() == 0, 'only the training coordinator sees Withdraw the assignment')
    signin(pg, 'nkapoor'); nav(pg, 'Training'); ev(pg, "(i)=>window.__comp.setState({trSel:i})", rid); pg.wait_for_timeout(300)
    ok(pg.locator('#tr-void').count() == 1, 'training coordinator sees Withdraw the assignment')
    pg.locator('#tr-void').click(); pg.wait_for_timeout(300)
    ok('Give the reason' in M(pg, 'trMsg'), 'withdrawal needs a reason', M(pg, 'trMsg'))
    fill(pg, '#tr-void-why', 'Left the company on 15 Dec 2026'); pg.locator('#tr-void').click(); pg.wait_for_timeout(400)
    ok(pg.locator('#es-panel').count() == 1, 'withdrawal is signed at the step')
    ok(sign(pg, comment='Left the company'), 'withdrawal signed')
    r = ev(pg, "(i)=>JSON.parse(JSON.stringify(window.__comp.state.trRecs.find(r=>r.id===i)))", rid)
    ok(r.get('void') and r['void']['by'] and 'Left the company' in r['void']['why'] and 'Withdrawn' in txt(pg), 'assignment withdrawn with person, date and reason', r.get('void'))
    signin(pg, 'mdas'); open_doc(pg, K); pg.locator('#dc-make-eff').click(); pg.wait_for_timeout(300)
    ok(pg.locator('#es-panel').count() == 1, 'Make effective now goes to the signature')
    ok(sign(pg, meaning='Released, made effective after training', comment='Made effective'), 'made effective')
    ok(ev(pg, "(k)=>{const d=window.__comp.state.dcDocs.find(x=>x.num+'|'+x.ver===k);return !!d.eff && d.effBy==='M. Das'}", K), 'version effective after the withdrawn assignment')
    # ---------- 5. drafts hidden from viewers and external accounts
    obs = ev(pg, "()=>{const d=window.__comp.state.dcDocs.find(x=>x.obsolete);return d?d.num+'|'+d.ver:''}")
    for who, label in [('dmekala', 'viewer'), ('msundaram', 'external account')]:
        signin(pg, who); open_doc(pg, 'SOP-QA-GEN-014|4.0')
        ok(pg.locator('#dc-pv-view').count() == 0 and pg.locator('#dc-pv-pdf').count() == 0 and pg.locator('#dc-pv-cmp').count() == 0 and 'Effective documents are shown to everyone' in txt(pg, '#dc-pv-hidden'), label + ': no View, Download PDF or Compare on a draft; the reason is shown')
        open_doc(pg, 'SOP-QA-GEN-014|3.0')
        ok(pg.locator('#dc-pv-view').count() == 1 and pg.locator('#dc-pv-pdf').count() == 1 and pg.locator('#dc-pv-hidden').count() == 0, label + ': the effective SOP can be viewed and downloaded')
        ok(ev(pg, "()=>{const c=window.__comp;return c.dcDraftOk(Object.assign({},c.state.dcDocs.find(d=>d.num==='SOP-QA-GEN-014'&&d.ver==='3.0'),{obsolete:true}))}") is False, 'b68: ' + label + ': an obsolete version is not shown')
        if obs:
            open_doc(pg, obs)
            ok(pg.locator('#dc-pv-view').count() == 0 and 'is obsolete' in txt(pg, '#dc-pv-hidden'), 'b68: ' + label + ': obsolete versions are not shown', obs)
    signin(pg, 'arao'); open_doc(pg, 'SOP-QA-GEN-014|4.0')
    ok(pg.locator('#dc-pv-view').count() == 1 and pg.locator('#dc-pv-cmp').count() == 1, 'people who work on documents still see drafts')
    # ---------- 10. dialogs: focus, aria-modal, Escape
    pg.locator('#dc-pv-view').click(); pg.wait_for_selector('#pv-pg-1 img', timeout=30000); pg.wait_for_timeout(200)
    ok(ev(pg, "()=>document.querySelector('#pv-panel').getAttribute('aria-modal')") == 'true' and ev(pg, "()=>document.activeElement&&document.activeElement.id") == 'pv-close', 'viewer: aria-modal and focus on Close')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok(pg.locator('#pv-panel').count() == 0 and ev(pg, "()=>document.activeElement&&document.activeElement.id") == 'dc-pv-view', 'Escape closes the viewer and focus goes back')
    # ---------- 11. comparison on a phone
    pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(300)
    pg.locator('#dc-pv-cmp').click(); pg.wait_for_selector('#cmp-sum', timeout=30000); pg.wait_for_timeout(300)
    wd = ev(pg, "()=>{const m=document.querySelector('#cmp-meta');return {doc:document.documentElement.scrollWidth, meta:m.scrollWidth, metaC:m.clientWidth}}")
    ok(wd['meta'] <= wd['metaC'] + 1 and wd['doc'] <= 392, 'compare details fit 390 px', wd)
    ok(ev(pg, "()=>document.querySelector('#cmp-panel').getAttribute('aria-modal')") == 'true', 'compare: aria-modal')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300); ok(pg.locator('#cmp-panel').count() == 0, 'Escape closes the comparison')
    pg.set_viewport_size({'width': 1440, 'height': 1000})
    # ---------- 7. Cancel on a signature keeps the form
    nav(pg, 'DMS'); click(pg, 'New document'); pg.wait_for_timeout(300)
    for o in pg.locator('#dc-type option').all_inner_texts():
        if 'test procedure' in o.lower(): pg.select_option('#dc-type', label=o); pg.wait_for_timeout(200)
    fill(pg, '#dc-title', 'HPLC column care and storage b67')
    for i in (1, 2):
        if pg.locator('#dc-sub' + str(i)).count(): pg.select_option('#dc-sub' + str(i), index=1); pg.wait_for_timeout(120)
    pg.set_input_files('#dc-nfile', D + 'stp.docx'); pg.wait_for_timeout(1500)
    n0 = ev(pg, "()=>window.__comp.state.dcDocs.length")
    click(pg, 'Create draft'); pg.wait_for_timeout(400)
    ok(pg.locator('#es-panel').count() == 1, 'Create draft asks for the signature')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    ok(pg.locator('#es-panel').count() == 0 and ev(pg, "()=>window.__comp.state.dcDocs.length") == n0, 'Escape cancels the signature; nothing saved')
    ok(pg.locator('#dc-title').count() == 1 and pg.locator('#dc-title').input_value() == 'HPLC column care and storage b67' and ev(pg, "()=>!!window.__comp.dcNewFile"), 'the form keeps the title and the file after Cancel', pg.locator('#dc-title').input_value() if pg.locator('#dc-title').count() else 'no form')
    click(pg, 'Create draft'); pg.wait_for_timeout(400)
    opts = [o for o in pg.locator('#es-m option').all_inner_texts() if o != 'Select the meaning']
    ok(sign(pg, meaning='Authored and submitted', comment='Created'), 'created after signing')
    ok(ev(pg, "()=>window.__comp.state.dcDocs.length") == n0 + 1 and 'converted to PDF automatically' in M(pg), 'draft created with its file', M(pg)[:160])
    # ---------- 6. Telugu, Chinese and the Rupee sign in a rendition
    r = ev(pg, """async(b)=>{const c=window.__comp;const u8=Uint8Array.from(atob(b),ch=>ch.charCodeAt(0));const cv=await c.cvToPdf('unicode.docx',u8,'A. Rao');const raw=new TextDecoder('latin1').decode(cv.u8);const t=await c.pvTextOf({blob:new Blob([cv.u8],{type:'application/pdf'}),meta:{name:'u.pdf'}});return {lines:t.lines.map(l=>typeof l==='string'?l:(l.t||JSON.stringify(l))),f4:/\\/F4 /.test(raw),pt:/EQMSPageText/.test(raw),img:/\\/Subtype \\/Image/.test(raw)}}""", b64(D + 'unicode.docx'))
    j = ' '.join(r['lines'])
    ok('తెలుగు' in j and '中文标题' in j and '₹ 500' in j and '?' not in j.replace('?', '?') or ('తెలుగు' in j and '中文标题' in j and '₹ 500' in j), 'rendition keeps Telugu, Chinese and ₹ in its text', r['lines'])
    ok((r['f4'] or r.get('pt')) and r['img'] and 'Plain English line.' in j, 'lines in other scripts drawn as pictures with a Unicode text layer; plain text unchanged (b72: whole page laid out, Unicode text layer)', [r['f4'], r.get('pt'), r['img']])
    # ---------- 4. scanned PDFs are not compared as "the same"
    res = ev(pg, """async(a)=>{const c=window.__comp;const B=(x)=>new Blob([Uint8Array.from(atob(x),ch=>ch.charCodeAt(0))],{type:'application/pdf'});
      c.cmpOpen({title:'SCAN-TEST',mod:'Test',vers:[{key:'S|2.0',label:'v2.0',src:{blob:B(a[1]),meta:{name:'s2.pdf'}},meta:[]},{key:'S|1.0',label:'v1.0',src:{blob:B(a[0]),meta:{name:'s1.pdf'}},meta:[]}],a:'S|1.0',b:'S|2.0'});
      for(let i=0;i<80&&c.cmp&&c.cmp.st==='load';i++) await new Promise(r=>setTimeout(r,150)); return {st:c.cmp.st, err:c.cmp.err, res:!!c.cmp.res}}""", [b64(D + 'scan1.pdf'), b64(D + 'scan2.pdf')])
    ok(res['st'] == 'err' and 'scanned or image-only' in res['err'] and 'not reported as the same' in res['err'] and not res['res'], 'image-only PDFs: comparison refused with the reason', res)
    ok('Comparison not possible' in ev(pg, "()=>window.__comp.state.pvLog.slice(-1)[0].act"), 'the refused comparison is logged')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # ---------- 9. damaged and protected PDFs in the viewer
    for f, want in [('corrupt.pdf', 'damaged or is not a valid PDF'), ('locked.pdf', 'protected with a password')]:
        ev(pg, "(a)=>{const c=window.__comp;c.pvOpen({blob:new Blob([Uint8Array.from(atob(a[0]),ch=>ch.charCodeAt(0))],{type:'application/pdf'}),meta:{name:a[1]},title:a[1]})}", [b64(D + f), f])
        pg.wait_for_timeout(2500); t = txt(pg, '#pv-panel') if pg.locator('#pv-panel').count() else ''
        ok(want in t and 'No password given' not in t and 'Invalid PDF structure' not in t, 'viewer explains ' + f + ' in plain words', t[:300])
        if pg.locator('#pv-close').count(): pg.locator('#pv-close').click(); pg.wait_for_timeout(200)
    # ---------- 8. a password-protected PDF is refused at upload
    did = ev(pg, "()=>window.__comp.state.dvRecs.find(x=>x.status==='Draft'&&x.by==='A. Rao').id"); nav(pg, 'Deviations'); ev(pg, "(i)=>window.__comp.setState({dvSel:i})", did); pg.wait_for_timeout(300)
    nf = ev(pg, "(i)=>(window.__comp.state.dvRecs.find(x=>x.id===i).files||[]).length", did)
    pg.set_input_files('#dv-file', [D + 'locked.pdf']); pg.wait_for_timeout(2500)
    ok('protected with a password' in M(pg, 'dvMsg') and ev(pg, "(i)=>(window.__comp.state.dvRecs.find(x=>x.id===i).files||[]).length", did) == nf and pg.locator('#es-panel').count() == 0, 'password-protected PDF refused at upload', M(pg, 'dvMsg')[:200])
    pg.set_input_files('#dv-file', [D + 'ownerOnly.pdf']); pg.wait_for_timeout(2500)
    if pg.locator('#es-panel').count(): sign(pg, comment='Attached')
    ok(ev(pg, "(i)=>(window.__comp.state.dvRecs.find(x=>x.id===i).files||[]).length", did) == nf + 1, 'a PDF with only an owner password (opens without one) is accepted', M(pg, 'dvMsg')[:200])

run(body)
