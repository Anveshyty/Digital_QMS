# b72 part 2: comments in the viewer and on the DMS card; signature panel above the viewer; interlocks
m = m_in
def rep(a, b, cnt=1):
    global m
    assert m.count(a) == cnt, (m.count(a), a[:160])
    m = m.replace(a, b)
# DMS source for the viewer carries the version key
rep("const base = { title: d.num + ' v' + d.ver + ' · ' + d.title, sub: (d.file ? d.file.name + ' · ' : '') + st + ' · ' + (d.dept || '') + ' · author ' + (d.author || ''), status: st, wm, mod: 'Documents' };",
    "const base = { title: d.num + ' v' + d.ver + ' · ' + d.title, sub: (d.file ? d.file.name + ' · ' : '') + st + ' · ' + (d.dept || '') + ' · author ' + (d.author || ''), status: st, wm, mod: 'Documents', cmDoc: d.num + '|' + d.ver };")
# signature panel: fixed and above the viewer when the button is inside it
rep("const w = 440; const left = r ? Math.max(sx + 16, Math.min(r.left + sx, sx + vw - w - 24)) : sx + 300; const top = r ? r.bottom + sy + 8 : sy + 160;",
    "const w = 440; let fx = false; try { fx = !!(b.closest && b.closest('#pv-panel')); } catch (er) { fx = false; } let vh = 900; try { vh = window.innerHeight || 900; } catch (er) { }\nconst left = fx ? (r ? Math.max(16, Math.min(r.left, vw - w - 24)) : 300) : (r ? Math.max(sx + 16, Math.min(r.left + sx, sx + vw - w - 24)) : sx + 300); const top = fx ? (r ? Math.max(8, Math.min(r.bottom + 8, vh - 490)) : 120) : (r ? r.bottom + sy + 8 : sy + 160);")
rep("es: { need: needs, comReq: !!comReq, label, top: Math.round(top), left: Math.round(left), view: this.state.view, all: !!all }",
    "es: { need: needs, comReq: !!comReq, label, top: Math.round(top), left: Math.round(left), view: this.state.view, all: !!all, fx }")
rep("esTop: es ? es.top : 0, esLeft: es ? es.left : 0,", "esTop: es ? es.top : 0, esLeft: es ? es.left : 0, esPos: es && es.fx ? 'fixed' : 'absolute', esZ: es && es.fx ? 80 : 50,")
rep('role="dialog" aria-label="Electronic signature" style="position:absolute;top:{{esTop}}px;left:{{esLeft}}px;width:440px;max-width:calc(100vw - 32px);box-sizing:border-box;z-index:50;',
    'role="dialog" aria-label="Electronic signature" style="position:{{esPos}};top:{{esTop}}px;left:{{esLeft}}px;width:440px;max-width:calc(100vw - 32px);box-sizing:border-box;z-index:{{esZ}};')
# viewer: state, values, pins, page click
rep("const id = Date.now(); this.esFocus('pv-close'); this.pv = { o, id, st: 'load', imgs: [], n: 0, zoom: 100, err: '', how: '', kind: '', verified: '', shown: 0,",
    "const id = Date.now(); this.esFocus('pv-close'); this.pvCmTxt = ''; this.pvCmIn = ''; this.pv = { o, id, st: 'load', imgs: [], n: 0, zoom: 100, err: '', how: '', kind: '', verified: '', shown: 0, cmOn: !!o.cmDoc || !!o.cmFocus, cmSel: o.cmFocus || null, cmFocusPage: o.cmFocusPage || 0, cmS: [], cmFilt: o.cmFocus ? 'All' : 'Open',")
rep("P.imgs.push({ n: i, src: cv.toDataURL('image/jpeg', 0.9), w: vp.width, h: vp.height }); P.shown = i; P.st = 'ok'; tick();",
    "P.imgs.push({ n: i, src: cv.toDataURL('image/jpeg', 0.9), w: vp.width, h: vp.height }); P.shown = i; P.st = 'ok'; tick();\nif (P.cmFocusPage === i) { P.cmFocusPage = 0; setTimeout(() => { try { const el = document.getElementById('pv-pg-' + i); if (el) el.scrollIntoView({ block: 'center' }); } catch (e) { } }, 120); }")
rep("const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 });\nreturn {\npvShow: true,", "const tick = () => this.setState({ pvTick: (this.state.pvTick || 0) + 1 });\nconst cmV = this.pvCmVals(P, o);\nreturn {\n...cmV,\npvShow: true,")
rep("hasWm: !!o.wm, wm: o.wm || '' })),", "hasWm: !!o.wm, wm: o.wm || '', click: cmV.pvPageClick(im.n), pins: cmV.pvPins(im.n), cur: P.cmPlace ? 'crosshair' : 'default' })),")
rep('<div id="{{p.id}}" class="pv-page"><div style="{{p.wrap}}"><img src="{{p.src}}" alt="{{p.alt}}" style="width:100%;display:block;background:#FFFFFF;box-shadow:0 2px 10px rgba(16,48,43,0.18)">',
    '<div id="{{p.id}}" class="pv-page"><div style="{{p.wrap}};cursor:{{p.cur}}" onClick="{{p.click}}"><img src="{{p.src}}" alt="{{p.alt}}" style="width:100%;display:block;background:#FFFFFF;box-shadow:0 2px 10px rgba(16,48,43,0.18)"><sc-for list="{{p.pins}}" as="q" hint-placeholder-count="0"><button type="button" class="pv-pin" aria-label="{{q.label}}" title="{{q.label}}" style="{{q.style}}" onClick="{{q.go}}">{{q.n}}</button></sc-for>')
rep('<button id="pv-close" type="button" class="btnp" style="height:34px" onClick="{{pvClose}}">Close</button>',
    '<button id="pv-cm-tog" type="button" class="btn" style="height:34px" onClick="{{pvCmTog}}">{{pvCmTogText}}</button><button id="pv-close" type="button" class="btnp" style="height:34px" onClick="{{pvClose}}">Close</button>')
rep('<div id="pv-body" style="flex:1 1 auto;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:18px">',
    '<div id="pv-main" style="flex:1 1 auto;display:flex;min-height:0;overflow:hidden"><div id="pv-body" style="flex:1 1 auto;min-width:0;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:18px">')
ASIDE = open('/home/claude/eqms/b72/cm_markup.html').read().strip()
rep('<div id="pv-stamp" class="muted"', ASIDE + '</div><div id="pv-stamp" class="muted"')
# DMS: comments stay with the version
rep("held: true, comments: [], log:", "held: true, log:")
rep("stage: ap, apv, held: false, comments: [], log: d.log.concat(alog)", "stage: ap, apv, held: false, log: d.log.concat(alog)")
rep("with: dcKey(dcSelDoc) }, comments: [], log:", "with: dcKey(dcSelDoc) }, log:")
rep("comments: dcRevDone ? [] : (d.comments || [])", "comments: d.comments || []")
rep("apv: null, effBy: dcActor.name, comments: [], log:", "apv: null, effBy: dcActor.name, log:", 2)
rep("review comment' + (dcGone === 1 ? '' : 's') + ' cleared.'", "review comment' + (dcGone === 1 ? '' : 's') + ', kept with the version.'", 2)
rep("' Review completed, ' + dcGone + ' comment' + (dcGone === 1 ? '' : 's') + ' cleared.'", "' Review completed with ' + dcGone + ' comment' + (dcGone === 1 ? '' : 's') + ', kept with the version.'")
m = m.replace("const dcRevDone = dcCur.sign === 'Reviewed'; const dcGone = (dcSelDoc.comments || []).length;", "const dcRevDone = dcCur.sign === 'Reviewed'; const dcGone = (dcSelDoc.comments || []).length;")
# interlocks: approval and Make effective with open must-fix comments
rep("let dcGrp = null; let dcHold = false; const dcNeedM =", "if (dcCur.sign === 'Approved' && this.cmOpenMust(dcSelDoc).length) { const om = this.cmOpenMust(dcSelDoc); dcSay('Blocked. ' + om.length + ' must-fix comment' + (om.length === 1 ? ' is' : 's are') + ' still open on ' + dcSelDoc.num + ' v' + dcSelDoc.ver + ' (' + om.map((c) => c.id).join(', ') + '). Resolve or withdraw ' + (om.length === 1 ? 'it' : 'them') + ' before approval, or return the document to the author.', false); return; }\nlet dcGrp = null; let dcHold = false; const dcNeedM =")
rep("if (dcActor.name === d0.author) { dcSay('Blocked. ' + dcActor.name + ' wrote this version and cannot make it effective. Another Document controller must do it.', false); return; }",
    "if (dcActor.name === d0.author) { dcSay('Blocked. ' + dcActor.name + ' wrote this version and cannot make it effective. Another Document controller must do it.', false); return; }\nif (this.cmOpenMust(d0).length) { const om = this.cmOpenMust(d0); dcSay('Blocked. ' + om.length + ' must-fix comment' + (om.length === 1 ? ' is' : 's are') + ' still open on ' + d0.num + ' v' + d0.ver + ' (' + om.map((c) => c.id).join(', ') + '). They must be resolved or withdrawn before the version is made effective.', false); return; }")
# DMS card: help, list and add use the same comment rules as the viewer
rep("dcCmHelp: dcInReview ? 'Reviewers add comments while the version is in review. When the review is signed, all comments are cleared. The history keeps only the count.' : (dcSelDoc.stage === 0 && !dcSelDoc.obsolete ? (dcCmList.length ? 'The reviewer returned this draft. Fix each point and mark it resolved before it goes back to review.' : 'Comments open when the draft goes to review.') : 'No review in progress. Comments from the earlier review were cleared.'),",
    "dcCmHelp: (this.cmPhase(dcSelDoc) === 'review' ? 'Reviewers and approvers add comments while the version is in review or approval: here as general comments, or in the document viewer on the page where they belong. ' : (this.cmPhase(dcSelDoc) === 'draft' ? (dcCmList.length ? 'The reviewer returned this draft. Answer each comment and resolve it before it goes back to review. ' : 'Comments open when the draft goes to review. ') : 'Comments are closed for this version and stay with it. ')) + 'Comments are kept with the version and every change is signed. Open must-fix comments block the review, the approval and Make effective.',")
rep("dcCmOpen: dcInReview,", "dcCmOpen: this.cmRules({ cmDoc: dcKey(dcSelDoc) }, dcActor).canAdd,")
i = m.index("dcCmAdd: () => {"); j = m.index("dcLog: dcSelDoc.log.slice().reverse(),", i)
m = m[:i] + "dcCmAdd: () => { const t = (this.dcCmText || '').trim(); const kind = dcKinds[this.state.dcCmKind || 0]; const id = this.cmAdd({ cmDoc: dcKey(dcSelDoc) }, { page: 0, kind, text: t }, (x) => dcSay(x, false)); if (id) { this.dcCmText = ''; try { const el = document.getElementById('dc-cm'); if (el) el.value = ''; } catch (e) { } } },\n" + m[j:]
i = m.index("dcComments: dcCmList.map((c, i) => ({"); j = m.index("\n", i)
m = m[:i] + open('/home/claude/eqms/b72/cm_card.js').read().strip() + m[j:]
i = m.index('<sc-for list="{{dcComments}}" as="c" hint-placeholder-count="3">'); j = m.index('</sc-for>', i) + len('</sc-for>')
m = m[:i] + open('/home/claude/eqms/b72/cm_card.html').read().strip() + m[j:]
out['m_out'] = m
