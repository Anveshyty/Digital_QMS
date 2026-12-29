# builds the new OOS page template from the current one
import re,sys
old=open('/home/claude/eqms/oos_tpl.html').read()
def sel(i,l,opts,st,flex='1 1 220px'):
    return f'<div style="flex:{flex};min-width:0;display:flex;flex-direction:column;gap:4px"><label for="{i}" class="lbl">{l}</label><select id="{i}" class="inp" onChange="{{{{{st}}}}}"><sc-for list="{{{{{opts}}}}}" as="o" hint-placeholder-count="4"><option value="{{{{o.value}}}}" selected="{{{{o.selected}}}}">{{{{o.label}}}}</option></sc-for></select></div>'
def inp(i,l,val,st,ph='',flex='1 1 160px'):
    return f'<div style="flex:{flex};min-width:0;display:flex;flex-direction:column;gap:4px"><label for="{i}" class="lbl">{l}</label><input id="{i}" type="text" class="inp" placeholder="{ph}" value="{{{{{val}}}}}" onChange="{{{{{st}}}}}"></div>'
def items(lst,noteLbl='Note (needed for a finding)'):
    return (f'<sc-for list="{{{{{lst}}}}}" as="x" hint-placeholder-count="5"><div style="border-top:1px solid #EAEFEC;padding-top:8px;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:flex-end">'
            '<div style="flex:3 1 320px;min-width:0;font-size:14px"><span class="mono" style="font-size:12px">{{x.n}}</span> {{x.q}}</div>'
            '<div style="flex:1 1 200px;min-width:0;display:flex;flex-direction:column;gap:4px"><label for="{{x.aid}}" class="lbl">Answer</label><select id="{{x.aid}}" class="inp" onChange="{{x.setA}}"><sc-for list="{{x.opts}}" as="o" hint-placeholder-count="3"><option value="{{o.value}}" selected="{{o.selected}}">{{o.label}}</option></sc-for></select></div>'
            f'<div style="flex:2 1 260px;min-width:0;display:flex;flex-direction:column;gap:4px"><label for="{{{{x.nid}}}}" class="lbl">{noteLbl}</label><input id="{{{{x.nid}}}}" type="text" class="inp" value="{{{{x.note}}}}" onChange="{{{{x.setN}}}}"></div></div></sc-for>')
def card(show,title,note,body,btns,extra=''):
    return (f'<sc-if value="{{{{{show}}}}}" hint-placeholder-val="{{{{false}}}}"><div class="card pad" style="display:flex;flex-direction:column;gap:12px;border-left:4px solid #0E6B5B"><h2 class="h2">{title}</h2><div class="muted" style="font-size:13px">{note}</div>{body}'
            f'<div style="display:flex;flex-wrap:wrap;gap:12px">{btns}</div>{extra}</div></sc-if>')
def btn(lbl,h,p=True): return f'<button type="button" class="{"btnp" if p else "btn"}" onClick="{{{{{h}}}}}">{lbl}</button>'
def wait(show,line): return f'<sc-if value="{{{{{show}}}}}" hint-placeholder-val="{{{{false}}}}"><div style="padding:10px 14px;border-radius:8px;background:#DCE8F8;color:#17407A">{{{{{line}}}}}</div></sc-if>'
row=lambda *x: '<div style="display:flex;flex-wrap:wrap;gap:12px">'+''.join(x)+'</div>'

PATH=('<div class="card pad" style="display:flex;flex-direction:column;gap:4px"><h2 class="h2">Investigation pathway</h2><div class="muted" style="font-size:13px">{{ooPathNote}}</div>'
      '<sc-for list="{{ooPath}}" as="p" hint-placeholder-count="10"><div class="row" style="{{p.box}}"><div class="lbl" style="flex:0 0 96px">{{p.phase}}</div><div style="flex:1 1 260px;min-width:0"><div style="font-weight:500">{{p.title}}</div><div class="muted" style="font-size:12px">{{p.line}}</div></div><span class="chip" style="{{p.style}}">{{p.state}}</span></div></sc-for></div>')

F=[]
F.append(card('ooS1Show','Phase 1. Step 1: analyst raw data review','By the analyst who reported the result, {{ooS1Who}}. Review the chromatograms, calculations, sequence and records. Do not repeat any test yet. Yes means no problem was found; No is a finding and needs a note.',items('ooS1Items'),btn('Sign the raw data review','ooSaveS1')))
F.append(card('ooS2Show','Phase 1. Step 2: supervisor review (technical and procedural)','By the laboratory supervisor, not the analyst. Yes means no problem was found; No is a finding and needs a note.',items('ooS2Items'),btn('Sign the supervisor review (comment needed)','ooSaveS2')))
F.append(card('ooS3PlanShow','Phase 1. Step 3: supervised re-analysis','The supervisor fixes what is repeated, why and how many times before anything is repeated. The analyst repeats the analysis under supervision. The original result is never replaced or averaged.',
  row(sel('oo-s3-t','What is repeated','ooS3TypeOpts','ooSetS3Type','2 1 280px'),inp('oo-s3-n','Number of repeats (1 to 3)','ooS3NVal','ooSetS3N','1'),inp('oo-s3-r','Hypothesis being tested, or why it is not possible','ooS3RVal','ooSetS3R','Re-inject the same solution to check the injection','3 1 100%')),
  btn('Sign the re-analysis plan (comment needed)','ooS3Plan')))
F.append(card('ooS3ResShow','Record the supervised re-analysis result','{{ooS3ResLine}}',row(inp('oo-s3-v','Result','ooS3VVal','ooSetS3V'),inp('oo-s3-vn','Note','ooS3VnVal','ooSetS3Vn','','3 1 300px')),btn('Sign and record the re-analysis result','ooS3Res')))
F.append(wait('ooS3Wait','ooS3WaitLine'))
F.append(card('ooD1Show','Phase 1 decision: assignable laboratory error?','By the supervisor. Yes needs a finding in step 1 or 2, the type of error, the evidence, and re-analysis results within specification; QA then closes the OOS as invalidated with a CAPA. No moves the OOS to Phase 2.',
  row(sel('oo-d1','Assignable laboratory error?','ooD1Opts','ooSetD1','1 1 220px'),sel('oo-er','Type of laboratory error (Yes only)','ooErrOpts','ooSetErr','1 1 240px'),inp('oo-ds','Evidence and reasoning','ooDescVal','ooSetDesc','','3 1 100%')),
  btn('Sign the decision (comment needed)','ooDecide1')))
F.append(card('ooS4PlanShow','Phase 2. Step 4: second analyst review or confirmatory analysis','No assignable laboratory error was found. A second analyst reviews the original data, or repeats the test with an independent preparation. The number of tests is fixed before testing and the original analyst cannot do it.',
  row(sel('oo-s4-t','Review or confirmatory analysis','ooS4TypeOpts','ooSetS4Type','2 1 300px'),sel('oo-pa','Second analyst','ooPlanAnOpts','ooSetPlanAn','1 1 200px'),inp('oo-pn','Number of tests (1 to 3, analysis only)','ooPlanNVal','ooSetPlanN','2'),inp('oo-pre','Reason and scope','ooPlanReasonVal','ooSetPlanReason','','3 1 100%')),
  btn('Sign the plan (comment needed)','ooS4Plan')))
F.append(card('ooS4ConfShow','Record the confirmatory analysis result','{{ooS4Line}}',row(inp('oo-rv','Result','ooRValVal','ooSetRVal'),inp('oo-rn','Note','ooRNoteVal','ooSetRNote','','3 1 300px')),btn('Sign and record the result','ooSaveRes')))
F.append(card('ooS4RevShow','Record the second analyst review','{{ooS4Line}}',row(inp('oo-s4-rv','Findings of the review of the original data','ooS4RvVal','ooSetS4Rv','','3 1 100%')),btn('Sign the second analyst review','ooS4Review')))
F.append(wait('ooS4Wait','ooS4WaitLine'))
F.append(card('ooS5Show','Phase 2. Step 5: scientific evaluation','By a reviewer who did not test. Evaluate the analytical performance, system suitability, method, sample and overall data integrity. Passing results alone never replace the original result: Yes needs a proven cause.',
  items('ooS5Items','Note (needed for a concern)')+row(sel('oo-s5-c','Result complies with specification?','ooS5COpts','ooSetS5C','1 1 240px'),sel('oo-s5-e','Type of error (Yes only)','ooS5EOpts','ooSetS5E','1 1 240px'),inp('oo-s5-d','Evaluation and reasoning','ooS5DVal','ooSetS5D','','3 1 100%')),
  btn('Sign the evaluation (comment needed)','ooSaveS5')))
F.append(card('ooS6Show','Phase 3. Step 6: full-scale investigation and potential batch impact','Complete review of the laboratory, method, materials, OOS history and the manufacturing and batch records. Raise the investigation in Investigations first.',
  items('ooS6Items','Finding or what was reviewed')+row(sel('oo-rc','Root cause category','ooRcOpts','ooSetRc','1 1 260px'),sel('oo-mk','Market impact','ooMktOpts','ooSetMkt','1 1 240px'),inp('oo-rt','Root cause or why it could not be assigned','ooRcTextVal','ooSetRcText','','3 1 100%'),inp('oo-ob','Other batches assessed','ooBatchesVal','ooSetBatches','Batches 26B112, 26B113 and 26B115 reviewed','3 1 100%')),
  btn('Sign the investigation (comment needed)','ooSaveP2')))
F.append(card('ooRsShow','Phase 3 decision: resampling required?','Resampling is done only with a justified approval by QA and then the Quality Head. Without resampling, the investigation and batch impact assessment are completed on the data on record.',
  row(sel('oo-rs','Resampling required?','ooRsOpts','ooSetRs','1 1 220px'),sel('oo-rs-a','Analyst for the resample (resampling only)','ooRsAOpts','ooSetRsA','1 1 220px'),inp('oo-rs-n','Number of resample tests (1 to 3)','ooRsNVal','ooSetRsN','1'),inp('oo-rs-w','Justification','ooRsWVal','ooSetRsW','','3 1 100%')),
  btn('Sign the decision (comment needed)','ooRsDecide')))
F.append(card('ooRsHeadShow','Quality Head approval of the resampling','{{ooRsHeadLine}}','',btn('Approve the resampling (Quality Head, comment needed)','ooRsHead')))
F.append(card('ooRsResShow','Record the resample result','{{ooRsResLine}}',row(inp('oo-rs-v','Result','ooRsVVal','ooSetRsV'),inp('oo-rs-vn','Note','ooRsVnVal','ooSetRsVn','','3 1 300px')),btn('Sign and record the resample result','ooRsRes')))
F.append(wait('ooRsWait','ooRsWaitLine'))
NEWFORMS=''.join(F)

# pieces from the old template that stay: links, raise, submit, history; decision rewritten
a=old.index('<sc-if value="{{ooHasP1}}"'); b=old.index('<sc-if value="{{ooRaiseShow}}"')
c=old.index('<sc-if value="{{ooP2Show}}"'); d=old.index('<sc-if value="{{ooSubmitShow}}"'); e=old.index('<sc-if value="{{ooDecShow}}"'); f=old.index('<div class="card pad"><h2 class="h2" style="margin-bottom:4px">History</h2>')
raise_links=old[b:c]
submit=old[d:e].replace('Submit for the QA decision','Submit for the final decision')
DEC=card('ooDecShow','Final decision','{{ooDecLine}} Anyone who tested, reviewed or investigated cannot decide.',
  row(sel('oo-fo','Final decision','ooOutOpts','ooSetOut','1 1 260px'),sel('oo-dp','Disposition','ooDispOpts','ooSetDisp','2 1 320px'),inp('oo-far','Field alert reference (confirmed stability OOS)','ooFarVal','ooSetFar','FAR-2026-004','1 1 220px'),inp('oo-risk','QA risk assessment (inconclusive only)','ooRiskVal','ooSetRisk','','3 1 100%')),
  btn('Sign the final decision (comment needed)','ooDecide')+btn('Return to the investigation','ooReturn',False))
new=old[:a]+NEWFORMS+raise_links+submit+DEC+old[f:]
# phase chips + pathway after the header card facts
new=new.replace('<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><h2 class="h2">Linked records</h2>',PATH+'<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><h2 class="h2">Linked records</h2>',1)
new=new.replace('OOS results and the laboratory investigation, following the usual OOS guidance. Phase I checks the laboratory, QA agrees the conclusion, and only an approved plan allows a retest or a resample. A confirmed OOS goes to Phase II with a full investigation, linked deviation, CAPA, change control and vendor. Every result stays on record. The batch record is held while the OOS is open.',
 'OOS results and their investigation in three phases. Phase 1, laboratory investigation: analyst raw data review, supervisor review and supervised re-analysis, then the decision on an assignable laboratory error. Phase 2: second analyst review or confirmatory analysis and a scientific evaluation. Phase 3: full-scale investigation and batch impact, with resampling only on a justified approval. QA gives the final decision: invalidated, inconclusive or confirmed OOS. Every result stays on record and the batch record is held while the OOS is open.')
new=new.replace('No result is deleted or hidden. An invalidated result stays visible.','No result is deleted, replaced or averaged. An invalidated result stays visible.')
a=new.index('<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><h2 class="h2">Linked records</h2>'); b=new.index('<sc-if value="{{ooS1Show}}"')
mid=new[a:b]; new=new[:a]+new[b:]
h=new.index('<div class="card pad"><h2 class="h2" style="margin-bottom:4px">History</h2>'); new=new[:h]+mid+new[h:]
assert '{{ooSaveS1}}' in new and '{{ooDecide}}' in new and 'History' in new and '{{atShow}}' in new
open('/home/claude/eqms/b54/oos_tpl_new.html','w').write(new); print(len(old),len(new))
