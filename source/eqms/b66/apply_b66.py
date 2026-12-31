# b66: AI assistant (agentic) following the four-layer architecture
P = '/home/claude/eqms/'
AG = open(P + 'b66/ag_methods.js').read()
B = 'type="button" class="btn"'
BP = 'type="button" class="btnp"'
VIO = 'style="background:#6D28D9;border-color:#6D28D9"'
IF = lambda v: '<sc-if value="{{' + v + '}}" hint-placeholder-val="{{false}}">'
FOR = lambda l, a, n=2: '<sc-for list="{{' + l + '}}" as="' + a + '" hint-placeholder-count="' + str(n) + '">'
CHIP = lambda st, tx: '<span class="chip" style="{{' + st + '}}">{{' + tx + '}}</span>'
LBL = lambda f, t: '<label for="' + f + '" class="lbl">' + t + '</label>'
COL = 'style="display:flex;flex-direction:column;gap:4px"'


def draft(v):
    return ('<div id="{{' + v + '.id}}" class="ag-draft" style="padding:12px 14px;display:flex;flex-direction:column;gap:8px;border:1px solid #DCD0F5;border-radius:10px;background:#fff">'
            '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><span class="mono muted" style="font-size:12px">{{' + v + '.meta}}</span>' + CHIP(v + '.stStyle', v + '.state') + '</div>'
            '<div style="font-weight:600">{{' + v + '.kind}} · {{' + v + '.title}}</div>'
            '<div style="white-space:pre-wrap;font-size:13px;background:#F7F5FC;padding:8px 10px;border-radius:8px;overflow-wrap:anywhere">{{' + v + '.body}}</div>'
            + IF(v + '.open') + '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end">'
            '<button type="button" class="btnp ag-apply" onClick="{{' + v + '.apply}}">{{' + v + '.applyLabel}}</button>'
            '<div style="flex:1 1 180px;min-width:0;display:flex;flex-direction:column;gap:4px"><label for="{{' + v + '.whyId}}" class="lbl">Reason, if you discard it</label><input id="{{' + v + '.whyId}}" class="inp" value="{{' + v + '.why}}" onChange="{{' + v + '.setWhy}}"></div>'
            '<button type="button" class="btn ag-discard" onClick="{{' + v + '.discard}}">Discard</button></div></sc-if>'
            '<div class="muted" style="font-size:11px">Prepared by the AI assistant. Nothing is saved until you review it; a note added to a record is signed with your electronic signature.</div></div>')


CHAT = (IF('agIsChat') + '<div style="display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start">'
        # left column
        '<div style="flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:16px">'
        '<div class="card" style="padding:12px 16px;display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 class="h2">Conversations</h2><button id="ag-new" ' + B + ' onClick="{{agNew}}">New</button></div>'
        + IF('agNoSess') + '<div class="muted" style="font-size:13px">No conversations yet.</div></sc-if>'
        + FOR('agSess', 'c', 3) + '<button type="button" class="rowbtn ag-sess" style="{{c.style}}" onClick="{{c.go}}"><div style="flex:1 1 100%;min-width:0"><div style="font-weight:500;font-size:13px;overflow-wrap:anywhere">{{c.t}}</div><div class="muted mono" style="font-size:11px">{{c.sub}}</div></div></button></sc-for></div>'
        + IF('agHasRems') + '<div id="ag-rems" class="card" style="padding:12px 16px;display:flex;flex-direction:column;gap:8px;border-left:4px solid #B45309"><h2 class="h2">Reminders for you</h2>'
        + FOR('agRems', 'r') + '<div class="ag-rem" style="display:flex;gap:8px;align-items:flex-start;justify-content:space-between;border-bottom:1px solid #F0F2F1;padding-bottom:6px"><div style="min-width:0"><div style="font-size:13px;font-weight:500">{{r.t}}</div><div class="muted mono" style="font-size:11px">{{r.sub}}</div></div><button ' + B + ' onClick="{{r.done}}">Done</button></div></sc-for></div></sc-if>'
        + IF('agHasDrafts') + '<div id="ag-drafts" class="card" style="padding:12px 16px;display:flex;flex-direction:column;gap:10px"><h2 class="h2">Drafts waiting for your review</h2>' + FOR('agDrafts', 'd', 1) + draft('d') + '</sc-for></div></sc-if>'
        '<div id="ag-mem" class="card" style="padding:12px 16px;display:flex;flex-direction:column;gap:6px"><h2 class="h2">Memory</h2><div class="muted" style="font-size:12px">{{agEpisodic}}</div><div class="lbl">Long-term: facts you asked me to keep</div>'
        + IF('agNoMem') + '<div class="muted" style="font-size:13px">Nothing saved. Say “Remember that …”.</div></sc-if>'
        + FOR('agMem', 'm') + '<div class="ag-memrow" style="display:flex;gap:8px;justify-content:space-between;align-items:flex-start"><div style="min-width:0"><div style="font-size:13px">{{m.t}}</div><div class="muted mono" style="font-size:11px">{{m.sub}}</div></div><button ' + B + ' onClick="{{m.forget}}">Forget</button></div></sc-for></div>'
        '</div>'
        # right column
        '<div style="flex:3 1 520px;min-width:0;display:flex;flex-direction:column;gap:16px">'
        '<div class="card pad" style="display:flex;flex-direction:column;gap:12px;background:#FBFAFE">'
        + IF('agNoTurns') + '<div style="display:flex;flex-direction:column;gap:10px"><div style="font-weight:600">Ask about your quality records</div><div class="muted" style="font-size:13px">The assistant searches and reads the records you may see, counts and follows links, prepares drafts for you to review and sign, and sets reminders. It never approves, signs, releases, closes or deletes anything.</div><div style="display:flex;flex-wrap:wrap;gap:8px">'
        + FOR('agEx', 'e', 4) + '<button id="{{e.id}}" ' + B + ' style="font-size:12px;height:auto;padding:6px 10px;text-align:left" onClick="{{e.go}}">{{e.t}}</button></sc-for></div></div></sc-if>'
        '<div id="ag-thread" style="display:flex;flex-direction:column;gap:10px">' + FOR('agTurns', 'm', 2) + '<div id="{{m.rid}}" class="ag-turn" style="padding:10px 14px;border-radius:12px;{{m.box}}"><div class="ag-text" style="white-space:pre-wrap;font-size:14px;line-height:1.5;overflow-wrap:anywhere">{{m.t}}</div><div style="font-size:11px;opacity:.75;margin-top:4px">{{m.meta}}</div>'
        + IF('m.hasRun') + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center"><button type="button" class="btn ag-why" style="height:26px;font-size:12px" onClick="{{m.show}}">Reasoning and sources</button>'
        + IF('m.noFb') + '<button type="button" class="btn ag-up" style="height:26px;font-size:12px" onClick="{{m.up}}">Helpful</button><button type="button" class="btn ag-down" style="height:26px;font-size:12px" onClick="{{m.down}}">Not helpful</button></sc-if>'
        + IF('m.hasFb') + '<span class="muted" style="font-size:12px">{{m.fb}}</span></sc-if></div></sc-if></div></sc-for></div>'
        + IF('agBusy') + '<div id="ag-live" role="status" style="display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:1px dashed #C4B5FD;border-radius:10px"><div style="font-weight:500;font-size:13px">Working…</div>' + FOR('agLive', 'x', 2) + '<div style="display:flex;gap:8px;font-size:12px"><span class="chip" style="flex:0 0 auto;{{x.st}}">{{x.ph}}</span><span>{{x.t}}</span></div></sc-for></div></sc-if>'
        '<div style="display:flex;flex-direction:column;gap:6px">' + LBL('ag-q', 'Your request') + '<textarea id="ag-q" class="inp" style="min-height:70px;line-height:1.5" placeholder="For example: Which CAPAs are overdue? or Remind R. Iyer to close CAPA-2026-0006 by 2027-01-15" onChange="{{agSetQ}}" onInput="{{agSetQ}}">{{agQVal}}</textarea>'
        '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;justify-content:space-between"><div style="flex:1 1 240px;min-width:0;' + COL[7:-1] + '">' + LBL('ag-brain', 'Brain') + '<select id="ag-brain" class="inp" onChange="{{agSetBrain}}">' + FOR('agBrainOpts', 'o', 4) + '<option value="{{o.value}}" selected="{{o.selected}}">{{o.label}}</option></sc-for></select></div>'
        + IF('agIdle') + '<button id="ag-ask" ' + BP + ' ' + VIO + ' onClick="{{agAskGo}}">Ask</button></sc-if></div></div></div>'
        # reasoning
        + IF('agRunHas') + '<div id="ag-run" class="card pad" style="display:flex;flex-direction:column;gap:12px"><div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center"><div style="min-width:0"><h2 class="h2">Reasoning and actions</h2><div id="ag-run-id" class="muted mono" style="font-size:12px">{{agRunId}}</div></div><div style="display:flex;gap:6px;flex-wrap:wrap"><span class="chip" style="background:#EDE6FB;color:#4C1D95">{{agRunBrain}}</span>' + CHIP('agRunStyle', 'agRunState') + '<span class="chip" style="background:#E7ECEA;color:#4A5754">{{agRunMs}}</span></div></div>'
        + IF('agRunHasPlan') + '<div><div class="lbl">Plan from the task decomposer</div>' + FOR('agRunPlan', 'p', 2) + '<div style="font-size:13px">{{p.t}}</div></sc-for></div></sc-if>'
        '<div id="ag-trace"><div class="lbl">ReAct loop: perceive, think, decide, act, learn</div>' + FOR('agRunTrace', 'x', 4) + '<div class="ag-step" style="display:flex;gap:10px;align-items:flex-start;border-bottom:1px solid #F0F2F1;padding:5px 0"><span class="chip" style="flex:0 0 72px;text-align:center;{{x.st}}">{{x.ph}}</span><span style="font-size:13px;min-width:0;overflow-wrap:anywhere">{{x.t}}</span></div></sc-for></div>'
        + IF('agRunHasCalls') + '<div id="ag-calls"><div class="lbl">Tool calls</div>' + FOR('agRunCalls', 'c', 2) + '<div class="ag-call" style="display:flex;flex-wrap:wrap;gap:4px 10px;border-bottom:1px solid #F0F2F1;padding:6px 0;font-size:12px"><span class="mono">{{c.n}}.</span><span class="mono" style="font-weight:600">{{c.tool}}</span><span class="chip" style="{{c.st}}">{{c.res}}</span><span class="muted">{{c.ms}}</span><div class="mono muted" style="flex:1 1 100%;overflow-wrap:anywhere">in {{c.args}}</div><div class="mono" style="flex:1 1 100%;overflow-wrap:anywhere">out {{c.out}}</div></div></sc-for></div></sc-if>'
        + IF('agRunHasCites') + '<div id="ag-cites"><div class="lbl">Sources used</div><div style="display:flex;flex-wrap:wrap;gap:6px">' + FOR('agRunCites', 'c', 3) + '<span class="chip mono" style="background:#F1F4F3;color:#1F2D2A">{{c.t}}</span></sc-for></div></div></sc-if>'
        + IF('agRunHasProps') + '<div style="display:flex;flex-direction:column;gap:8px"><div class="lbl">Drafts from this request</div>' + FOR('agRunProps', 'd', 1) + draft('d') + '</sc-for></div></sc-if>'
        '</div></sc-if>'
        '</div></div></sc-if>')

KNOW = (IF('agIsKnow') + '<div style="display:flex;flex-direction:column;gap:16px">'
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px">' + FOR('agKTiles', 't', 6) + '<div class="card ag-ktile" style="padding:12px 14px"><div class="lbl">{{t.label}}</div><div style="font-size:24px;font-weight:600">{{t.value}}</div></div></sc-for></div>'
        '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div id="ag-k-meta" class="muted" style="font-size:13px">{{agKMeta}}</div><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><button id="ag-k-rebuild" ' + B + ' onClick="{{agKRebuild}}">Rebuild the index</button><button id="ag-k-files" ' + B + ' onClick="{{agKFiles}}">Add the text of effective documents (PDF)</button>' + IF('agKFileBusy') + '<span class="muted" style="font-size:12px">Working…</span></sc-if></div>'
        + IF('agKHasFileNote') + '<div id="ag-k-filenote" role="status" style="font-size:13px">{{agKFileNote}}</div></sc-if>'
        '<div class="muted" style="font-size:12px">Pipeline: ingestion of every module\'s records and documents → cleaning (secrets and binary fields dropped, personal data redacted) → chunking (900 characters, 150 overlap) → embedding (384-dimension hashed vectors) → enrichment (module, status, department, date) → hybrid index (vectors + BM25 keywords) and knowledge graph. Records you may not see (draft documents for viewers and external accounts, user accounts for non-administrators) are filtered at query time.</div></div>'
        '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><h2 class="h2">Hybrid search</h2><div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end"><div style="flex:2 1 260px;min-width:0;' + COL[7:-1] + '">' + LBL('ag-ks', 'Search for') + '<input id="ag-ks" class="inp" value="{{agKsVal}}" onChange="{{agSetKs}}" onInput="{{agSetKs}}"></div>'
        '<div style="flex:1 1 180px;min-width:0;' + COL[7:-1] + '">' + LBL('ag-ks-mod', 'Module') + '<select id="ag-ks-mod" class="inp" onChange="{{agSetKsMod}}">' + FOR('agKsMods', 'o', 4) + '<option value="{{o.value}}" selected="{{o.selected}}">{{o.label}}</option></sc-for></select></div><button id="ag-ks-go" ' + BP + ' onClick="{{agKsGo}}">Search</button></div>'
        + IF('agKsNone') + '<div class="muted">No record matched.</div></sc-if>'
        + IF('agKsHas') + '<div id="ag-ks-res" style="display:flex;flex-direction:column">' + FOR('agKsRes', 'h', 3) + '<div class="ag-hit" style="border-bottom:1px solid #F0F2F1;padding:8px 0;display:flex;flex-direction:column;gap:2px"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span class="mono" style="font-weight:600">{{h.id}}</span><span class="muted mono" style="font-size:11px">{{h.sc}}</span></div><div style="font-size:13px;font-weight:500">{{h.t}}</div><div class="muted" style="font-size:12px">{{h.sub}}</div><div style="font-size:12px;color:#3E4B47;overflow-wrap:anywhere">{{h.snip}}</div><div><button ' + B + ' style="height:26px;font-size:12px" onClick="{{h.links}}">Show links</button></div></div></sc-for></div></sc-if></div>'
        '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><h2 class="h2">Knowledge graph</h2><div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end"><div style="flex:2 1 260px;min-width:0;' + COL[7:-1] + '">' + LBL('ag-kg', 'Record ID') + '<input id="ag-kg" class="inp mono" value="{{agKgVal}}" placeholder="DEV-2026-0102" onChange="{{agSetKg}}" onInput="{{agSetKg}}"></div><button id="ag-kg-go" ' + BP + ' onClick="{{agKgGo}}">Show links</button></div>'
        + IF('agKgHas') + '<div id="ag-kg-head" style="font-weight:500">{{agKgHead}}</div>' + FOR('agKgRows', 'r', 3) + '<div class="ag-kgrow" style="display:flex;gap:10px;align-items:center;border-bottom:1px solid #F0F2F1;padding:5px 0;font-size:13px"><span class="chip" style="flex:0 0 auto;background:#E0F2FE;color:#075985">{{r.how}}</span><span class="mono" style="flex:0 0 auto">{{r.id}}</span><span class="muted" style="min-width:0">{{r.t}}</span></div></sc-for></sc-if></div>'
        '<div class="card" style="padding:12px 20px"><h2 class="h2" style="padding:6px 0">Ingested sources</h2>' + FOR('agKSrc', 'x', 4) + '<div class="ag-src" style="display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid #F0F2F1;padding:5px 0;font-size:13px"><span>{{x.mod}} <span class="muted mono" style="font-size:11px">{{x.table}}</span></span><span class="mono">{{x.n}}</span></div></sc-for></div>'
        '</div></sc-if>')

TOOLS = (IF('agIsTools') + '<div style="display:flex;flex-direction:column;gap:16px">'
         '<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><h2 class="h2">Tool registry</h2><div class="muted" style="font-size:13px">Every tool the assistant can use, with its category, risk, the permission the signed-in person needs and its version. Read tools only read. Prepare tools make drafts that a person reviews and signs. Act tools take low-risk actions that change no GMP record. Enabling or disabling a tool is signed and written to the audit trail.</div>'
         + IF('agNoCfg') + '<div class="muted" style="font-size:12px">Only an administrator with the Configure permission changes the registry.</div></sc-if>'
         + IF('agCanCfg') + '<div style="' + COL[7:-1] + ';max-width:560px">' + LBL('ag-tool-why', 'Reason for a change (at least ten characters)') + '<input id="ag-tool-why" class="inp" value="{{agToolWhy}}" onChange="{{agSetToolWhy}}"></div></sc-if></div>'
         '<div class="card" style="padding:4px 20px">' + FOR('agToolRows', 't', 4) + '<div id="{{t.id}}" class="ag-tool" style="display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;border-bottom:1px solid #F0F2F1;padding:10px 0"><div style="flex:2 1 300px;min-width:0"><div><span class="mono" style="font-weight:600">{{t.name}}</span> · {{t.title}}</div><div class="muted" style="font-size:12px">{{t.desc}}</div></div>'
         '<div style="flex:1 1 220px;display:flex;flex-wrap:wrap;gap:6px;align-items:center">' + CHIP('t.catSt', 't.cat') + '<span class="chip" style="background:#F1F4F3;color:#3E4B47">{{t.risk}}</span><span class="chip mono" style="background:#F1F4F3;color:#3E4B47">needs {{t.perm}}</span><span class="chip mono" style="background:#F1F4F3;color:#3E4B47">{{t.ver}}</span>' + CHIP('t.stSt', 't.state')
         + IF('t.canEdit') + '<button type="button" class="btn ag-tool-btn" style="height:28px;font-size:12px" onClick="{{t.toggle}}">{{t.label}}</button></sc-if></div></div></sc-for></div>'
         '<div class="card pad" style="border-left:4px solid #B91C1C"><h2 class="h2">Never done by the assistant</h2><div class="muted" style="font-size:13px;margin-bottom:6px">There is no tool for these, and the guardrails refuse requests for them. A person does them at the step with an electronic signature.</div>' + FOR('agNever', 'n', 3) + '<div style="font-size:13px">• {{n.t}}</div></sc-for></div>'
         '</div></sc-if>')

GOV = (IF('agIsGov') + '<div style="display:flex;flex-direction:column;gap:16px">'
       '<div class="card pad" style="display:flex;flex-direction:column;gap:12px"><h2 class="h2">Limits and brain</h2>'
       + IF('agNoCfg') + '<div class="muted" style="font-size:12px">Only an administrator with the Configure permission changes these settings. Changes are signed.</div></sc-if>'
       '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">'
       '<div ' + COL + '>' + LBL('ag-cfg-rate', 'Requests per person per hour') + '<input id="ag-cfg-rate" type="number" class="inp" value="{{agCfgRate}}" onChange="{{agSetCfgRate}}"></div>'
       '<div ' + COL + '>' + LBL('ag-cfg-calls', 'Tool calls per request') + '<input id="ag-cfg-calls" type="number" class="inp" value="{{agCfgCalls}}" onChange="{{agSetCfgCalls}}"></div>'
       '<div ' + COL + '>' + LBL('ag-cfg-len', 'Longest request (characters)') + '<input id="ag-cfg-len" type="number" class="inp" value="{{agCfgLen}}" onChange="{{agSetCfgLen}}"></div>'
       '<div ' + COL + '>' + LBL('ag-cfg-brain', 'Default brain') + '<select id="ag-cfg-brain" class="inp" onChange="{{agSetCfgBrain}}">' + FOR('agCfgBrainOpts', 'o', 4) + '<option value="{{o.value}}" selected="{{o.selected}}">{{o.label}}</option></sc-for></select></div>'
       '<div ' + COL + '>' + LBL('ag-cfg-vs', 'Vector store') + '<select id="ag-cfg-vs" class="inp" onChange="{{agSetCfgVs}}">' + FOR('agCfgVsOpts', 'o', 6) + '<option value="{{o.value}}" selected="{{o.selected}}">{{o.label}}</option></sc-for></select></div>'
       '<div ' + COL + '>' + LBL('ag-cfg-url', 'Vector store address (HTTPS)') + '<input id="ag-cfg-url" class="inp mono" value="{{agCfgUrl}}" placeholder="https://" onChange="{{agSetCfgUrl}}"></div>'
       '<div ' + COL + '>' + LBL('ag-cfg-idx', 'Index or collection name') + '<input id="ag-cfg-idx" class="inp mono" value="{{agCfgIdx}}" onChange="{{agSetCfgIdx}}"></div></div>'
       + IF('agCanCfg') + '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end"><div style="flex:2 1 300px;min-width:0;' + COL[7:-1] + '">' + LBL('ag-cfg-why', 'Reason for the change (at least ten characters)') + '<input id="ag-cfg-why" class="inp" value="{{agToolWhy}}" onChange="{{agSetToolWhy}}"></div><button id="ag-cfg-save" ' + BP + ' onClick="{{agCfgSave}}">Save and sign</button></div></sc-if>'
       '<div class="muted" style="font-size:12px">The vector store keys are kept on the eQMS server, never in this page. The local index is used until the server adapter answers.</div></div>'
       '<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">'
       '<div class="card pad" style="flex:1 1 300px;min-width:0"><h2 class="h2">Guardrails on the request</h2><div class="lbl" style="margin-top:6px">Prompt injection, refused</div>' + FOR('agGuardInj', 'g', 3) + '<div style="font-size:13px">• {{g.t}}</div></sc-for>'
       '<div class="lbl" style="margin-top:8px">GMP decisions, refused</div>' + FOR('agGuardGmp', 'g', 3) + '<div style="font-size:13px">• {{g.t}}</div></sc-for>'
       '<div class="lbl" style="margin-top:8px">Redacted before use and in the log</div><div style="font-size:13px">• Passwords and PINs written in a request · email addresses · phone numbers · Aadhaar, PAN and card-like numbers · password hashes and binary fields are never indexed</div>'
       '<div class="lbl" style="margin-top:8px">Checked on the answer</div><div style="font-size:13px">• A claim that a GMP action was done is removed · the answer is shown as text, never as markup · sources are the records the tools returned</div></div>'
       '<div class="card pad" style="flex:1 1 300px;min-width:0;display:flex;flex-direction:column;gap:8px"><h2 class="h2">Identity provider</h2><div id="ag-idp" style="font-size:13px">{{agIdp}}</div>'
       '<h2 class="h2" style="margin-top:8px">Audit trail of the assistant</h2>' + IF('agGovNoLog') + '<div class="muted" style="font-size:13px">No entries yet.</div></sc-if>' + FOR('agGovLog', 'l', 3) + '<div class="ag-aud" style="border-bottom:1px solid #F0F2F1;padding:4px 0"><div style="font-size:12px;overflow-wrap:anywhere">{{l.t}}</div><div class="muted mono" style="font-size:11px">{{l.sub}}</div></div></sc-for>'
       '<div><button ' + B + ' onClick="{{goAudit}}">Open the audit trail</button></div></div></div>'
       '</div></sc-if>')

RUNS = (IF('agIsRuns') + '<div style="display:flex;flex-direction:column;gap:16px">'
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px">' + FOR('agRTiles', 't', 6) + '<div class="card ag-rtile" style="padding:12px 14px"><div class="lbl">{{t.label}}</div><div style="font-size:24px;font-weight:600">{{t.value}}</div></div></sc-for></div>'
        '<div class="card" style="padding:12px 20px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0 8px"><h2 class="h2">AI assistant runs</h2><button id="ag-csv" ' + B + ' onClick="{{agCsv}}">Export CSV</button></div>'
        + IF('agRNone') + '<div class="muted">No requests yet.</div></sc-if>'
        + FOR('agRRows', 'r', 3) + '<button type="button" class="rowbtn ag-rrow" onClick="{{r.go}}"><div style="flex:1 1 100%;min-width:0;display:flex;flex-direction:column;gap:2px"><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:space-between;align-items:center"><span class="mono" style="font-size:12px">{{r.id}} · {{r.when}} · {{r.by}}</span><span style="display:flex;gap:6px"><span class="chip" style="background:#EDE6FB;color:#4C1D95">{{r.brain}}</span>' + CHIP('r.stSt', 'r.st') + '</span></div><div style="font-size:13px;overflow-wrap:anywhere">{{r.q}}</div><div class="muted" style="font-size:12px">{{r.calls}} tool calls · {{r.ms}} {{r.fb}}</div></div></button></sc-for></div>'
        '</div></sc-if>')

ARCH = (IF('agIsArch') + '<div style="display:flex;flex-direction:column;gap:16px"><div class="muted" style="font-size:13px">How the AI assistant is built inside eQMS, layer by layer, and where each part runs.</div>'
        + FOR('agArch', 'L', 5) + '<div class="card pad ag-layer" style="{{L.bar}};display:flex;flex-direction:column;gap:10px"><h2 class="h2">{{L.t}}</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">'
        + FOR('L.items', 'x', 4) + '<div style="border:1px solid #E3E8E6;border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between;gap:6px;align-items:flex-start"><span style="font-weight:600;font-size:13px">{{x.t}}</span>' + CHIP('x.stSt', 'x.st') + '</div><div class="muted" style="font-size:12px">{{x.d}}</div></div></sc-for></div></div></sc-for>'
        '</div></sc-if>')

PAGE = ('<sc-if value="{{isAgt}}" hint-placeholder-val="{{false}}">\n'
        '<div id="ag-page" style="display:flex;flex-direction:column;gap:18px"><div style="display:flex;flex-direction:column;gap:6px"><h1 class="h1">AI assistant</h1>'
        '<div class="muted">An agent that reads the quality records you may see, plans the steps, uses governed tools and explains what it did. It prepares drafts for you to review and sign and sets reminders; GMP decisions stay with people (21 CFR Part 11, EU GMP Annex 11, Annex 22 draft, GAMP 5 second edition).</div></div>'
        '<div class="card pad" style="display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between"><div style="flex:1 1 260px;min-width:0"><div class="lbl">Acting as</div><div style="font-weight:500">{{agWho}}</div></div><div style="flex:2 1 320px;min-width:0;display:flex;gap:8px;align-items:center"><span id="ag-brain-chip" class="chip" style="flex:0 0 auto;{{agBrainStyle}}">{{agBrainShort}}</span><span id="ag-brain-txt" class="muted" style="font-size:12px">{{agBrain}}</span></div></div>'
        '<div role="tablist" style="display:flex;flex-wrap:wrap;gap:6px">' + FOR('agTabs', 't', 6) + '<button id="{{t.id}}" role="tab" ' + B + ' aria-pressed="{{t.pressed}}" style="{{t.style}}" onClick="{{t.go}}">{{t.label}}</button></sc-for></div>'
        + IF('agHasNote') + '<div id="ag-note" role="status" style="padding:10px 14px;border-radius:8px;font-size:13px;{{agNoteStyle}}">{{agNote}}</div></sc-if>'
        + CHAT + KNOW + TOOLS + GOV + RUNS + ARCH +
        '</div>\n</sc-if>\n')

ICON = 'M12 3a4 4 0 0 1 4 4v1h1a3 3 0 0 1 0 6h-1v1a4 4 0 0 1-8 0v-1H7a3 3 0 0 1 0-6h1V7a4 4 0 0 1 4-4zM10 10h.01M14 10h.01M10 14h4'


def patch(m, full):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:100])
        m = m.replace(a, b)
    rep("\nfsSig(name, u8) {", "\n" + AG + "\nfsSig(name, u8) {")
    rep('<sc-if value="{{isEpr}}" hint-placeholder-val="{{false}}">', PAGE + '<sc-if value="{{isEpr}}" hint-placeholder-val="{{false}}">')
    rep("navItem('AI agents', 'ai')] },", "navItem('AI agents', 'ai'), navItem('AI assistant', 'agt')] },")
    rep('const NAVIC = {', 'const NAVIC = {"agt": "' + ICON + '",')
    rep('const NAVCOL = {', 'const NAVCOL = {"agt": "#6D28D9", ')
    rep("...this.pvVals(), ...this.cmpVals(), ...this.pcVals(),", "...this.pvVals(), ...this.cmpVals(), ...this.pcVals(), ...this.agVals(),")
    rep("return { pvMsg: ['Document viewer', 'pvOk'],", "return { agMsg: ['AI assistant', 'agOk'], pvMsg: ['Document viewer', 'pvOk'],")
    # the assistant's own working data is not a GMP record: logged in the audit trail, not signed
    rep("const IGN = ['pvLog', 'vlRecent', 'vlFav', 'uiPref', 'uaLog', 'alSigLog', 'alFail', 'alLock', 'uaFail', 'uaLock', 'vlFavs'];",
        "const IGN = ['pvLog', 'vlRecent', 'vlFav', 'uiPref', 'uaLog', 'alSigLog', 'alFail', 'alLock', 'uaFail', 'uaLock', 'vlFavs', 'agRuns', 'agSess', 'agMem', 'agRem', 'agProp', 'agRunNext', 'agSessNext', 'agMemNext', 'agRemNext', 'agPropNext'];")
    rep("'jdAssign', 'uiPref', 'vlFav', 'vlRecent'].indexOf(k) >= 0; }", "'jdAssign', 'uiPref', 'vlFav', 'vlRecent', 'agTools', 'agCfg'].indexOf(k) >= 0; }")
    return m


if __name__ == '__main__':
    for src, dst, full in [(P + 'Main_b65.html', P + 'Main_b66.html', False), (P + 'eQMS_full_b65.html', P + 'eQMS_full_b66.html', True)]:
        m = open(src).read(); m = patch(m, full); open(dst, 'w').write(m); print('patched', dst, len(m))
