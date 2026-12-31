# packs b80 and writes the demo file: example data, demo accounts on the sign-in page
import re, subprocess
P = '/home/claude/eqms/'
subprocess.run(['python3', P + 'b73/pack73.py', P + 'eQMS_full_b80.html', P + 'o80/eQMS.html'], check=True, capture_output=True)
m = open(P + 'o80/eQMS.html').read(); i = m.find('<head>'); assert i >= 0
d = m[:i + 6] + '<script>window.EQMS_FIXTURE=true;window.EQMS_DEMO=true;</script>' + m[i + 6:]
d = re.sub(r'<title>[^<]*</title>', '<title>eQMS demo</title>', d, count=1)
open(P + 'o80/eQMS_demo.html', 'w').write(d); print('demo', len(d))
