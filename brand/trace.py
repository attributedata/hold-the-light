"""Vector version of the 295x63 website logo, so it stays sharp on phones."""
import numpy as np, potrace, pathlib
from PIL import Image
d=pathlib.Path(__file__).parent; a=Image.open(d/'logo.png').convert('RGBA').getchannel('A'); S=10
b=np.array(a.resize((a.width*S,a.height*S),Image.LANCZOS))<=127
p=potrace.Bitmap(b).trace(turdsize=20,alphamax=1.1,opttolerance=.4)
f=lambda q:f'{q.x/S:.2f} {q.y/S:.2f}'
out=''
for c in p:
    out+='M'+f(c.start_point)
    for s in c.segments: out+=('L'+f(s.c)+'L'+f(s.end_point)) if s.is_corner else ('C'+f(s.c1)+' '+f(s.c2)+' '+f(s.end_point))
    out+='Z'
(d/'logo-path.txt').write_text(out)
(d/'logo.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 295 63" fill="#242056" fill-rule="evenodd"><path d="{out}"/></svg>')
print(len(out))
