# b65: only a Document controller of Quality Assurance can make a version effective
P = '/home/claude/eqms/'
def patch(m):
    def rep(a, b, cnt=1):
        nonlocal m
        assert m.count(a) == cnt, (m.count(a), a[:100])
        m = m.replace(a, b)
    rep("if (!dcCan(dcActor, 'docControl')) { dcSay('Blocked. Only the Document controller makes a version effective. ' + dcActor.name + ' does not have the Document controller role.', false); return; }",
        "if (!dcCan(dcActor, 'docControl')) { dcSay('Blocked. Only a Document controller of Quality Assurance makes a version effective. ' + dcActor.name + ' does not have the Document controller role.', false); return; }\n"
        "if (dcActor.dept !== 'Quality Assurance') { dcSay('Blocked. Only QA makes a version effective: the Document controller must belong to Quality Assurance. ' + dcActor.name + ' is in ' + (dcActor.dept || 'no department') + '.', false); return; }")
    rep("const canDc = dcCan(dcActor, 'docControl');", "const canDc = dcCan(dcActor, 'docControl') && dcActor.dept === 'Quality Assurance';")
    rep("dcEffWho: canDc ? 'You are a Document controller.' : 'Only a Document controller can make it effective.'", "dcEffWho: canDc ? 'You are a Document controller of Quality Assurance.' : 'Only a Document controller of Quality Assurance (QA) can make it effective.'")
    rep("'The Document controller makes it effective with an electronic signature.'", "'The QA Document controller makes it effective with an electronic signature.'")
    rep("return { name: sg.name, sub: i === dcRel(dcT) && sg.name === 'Effective' ? 'Document controller, after training'", "return { name: sg.name, sub: i === dcRel(dcT) && sg.name === 'Effective' ? 'QA Document controller, after training'")
    rep("' The Document controller makes it effective ' + (trAdd.length ?", "' The QA Document controller makes it effective ' + (trAdd.length ?")
    rep("const m = d0.num + ' v' + d0.ver + ' is now effective, made effective by ' + dcActor.name + ' (Document controller).'", "const m = d0.num + ' v' + d0.ver + ' is now effective, made effective by ' + dcActor.name + ' (Document controller, Quality Assurance).'")
    return m
for src, dst in [(P + 'Main_b64.html', P + 'Main_b65.html'), (P + 'eQMS_full_b64.html', P + 'eQMS_full_b65.html')]:
    m = open(src).read(); m = patch(m); open(dst, 'w').write(m); print('patched', dst, len(m))
