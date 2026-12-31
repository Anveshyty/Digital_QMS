import re,base64,gzip,sys
P='/home/claude/eqms/'
body=open(sys.argv[1]).read(); out=sys.argv[2]
s=open(P+'eQMS_packed.html').read()
m=re.search(r'(<script id="eqz"[^>]*>)([^<]*)(</script>)',s)
b64=base64.b64encode(gzip.compress(body.encode(),9,mtime=0)).decode()
open(out,'w').write(s[:m.start(2)]+'\n'+b64+'\n'+s[m.end(2):])
print('body',len(body),'packed',len(open(out).read()))
