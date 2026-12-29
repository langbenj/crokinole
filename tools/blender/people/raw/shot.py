"""shot.py out.jpg WxH cols query -- js1 -- js2 ...   each js runs, then one frame is drawn and captured."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))+'/..'); from who import D as _D, SRC, TEX, MODELS, FILE
import sys, asyncio, base64, io, glob
from playwright.sync_api import sync_playwright
from PIL import Image
out, wh, cols, query = sys.argv[1:5]; js = [x.strip() for x in ' '.join(sys.argv[5:]).split('--') if x.strip()]
exe = [p for p in glob.glob('/opt/pw-browsers/chromium-*/chrome-linux64/chrome')][0]
n=[0]
def log(t):
    n[0]+=1
    if n[0]<4: print('[c]',t[:900])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=exe, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']); w, h = map(int, wh.split('x'))
    pg = b.new_page(viewport=dict(width=w, height=h)); pg.set_default_timeout(280000)
    pg.on('console', lambda m: log(m.text) if m.type in ('error', 'warning') and 'GPU stall' not in m.text and 'GL Driver' not in m.text else None); pg.on('pageerror', lambda e: print('[e]', str(e)[:900]))
    pg.goto(f'http://localhost:5204/dev/people.html?still&size={wh}&{query}'); pg.wait_for_function("document.title==='ready'", timeout=280000)
    ims = []
    for s in js:
        r = pg.evaluate("(s)=>{const d=window.dev,man=d.man,hand=d.hand,THREE=d.THREE;const r=(new Function('dev','man','hand','THREE',s))(d,man,hand,THREE);d.frame();return [d.renderer.domElement.toDataURL('image/jpeg',.93),r===undefined?null:JSON.stringify(r)]}", s)
        if r[1]: print(r[1][:1500]); open(_D+'ret.json','w').write(r[1])
        ims.append(Image.open(io.BytesIO(base64.b64decode(r[0].split(',')[1]))).convert('RGB'))
    b.close()
c = min(int(cols), len(ims)); S = Image.new('RGB', (w * c, h * ((len(ims) + c - 1) // c)))
for i, m in enumerate(ims): S.paste(m, (i % c * w, i // c * h))
S.save(out, quality=90)
