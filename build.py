"""Build the game: inlines fonts, music, logo and the counting code.

python3 build.py                      -> index.html and docs/index.html (identical, so either GitHub Pages folder works) and dist/ (preview copy)
python3 build.py https://your.address -> same, for a different address
Fonts (both OFL-1.1): cd fonts && npm i --ignore-scripts
"""
import base64, sys, pathlib
root = pathlib.Path(__file__).parent
nm = root / 'fonts/node_modules'
GA = 'G-T92ZBPL6FQ'  # Google Analytics measurement ID (G-...). Public by design. Leave empty and nothing is counted.
site = (sys.argv[1] if len(sys.argv) > 1 else 'https://attributedata.github.io/hold-the-light').rstrip('/')

def face(path, family, weight):
    b = base64.b64encode((nm / path).read_bytes()).decode()
    return (f'@font-face{{font-family:"{family}";font-weight:{weight};font-display:swap;'
            f'src:url(data:font/woff2;base64,{b}) format("woff2")}}')

css = face('@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff2', 'Dela Gothic One', '400') + \
      face('@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2', 'Figtree', '300 900')
html = (root / 'src/index.html').read_text()
og = '\n'.join([
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Attribute Data">',
    '<meta property="og:title" content="Hold the light: a 45-second game about attention">',
    '<meta property="og:description" content="Six messages, one that matters, and something in the water. Season’s greetings from the team at Attribute Data.">',
    f'<meta property="og:url" content="{site}/">',
    f'<meta property="og:image" content="{site}/card.jpg">',
    '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="627">',
    '<meta property="og:image:alt" content="A red river boat with painted eyes at sunrise, and the words Hold the light">',
    '<meta name="twitter:card" content="summary_large_image">'])
csp = ('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; '
       'style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src https://qjfxvgbdyhhyfgcblmfe.supabase.co; ' + ('frame-src \'self\'; ' if GA else '') + 'base-uri \'none\'; form-action \'none\'">')
assert html.count("url:''") == 1
html = (html.replace('/*FONTS*/', css)
        .replace('<!--LOGO-->', (root / 'brand/logo-path.txt').read_text())
        .replace('<!--TEAM-->', base64.b64encode((root / 'brand/team.webp').read_bytes()).decode())
        .replace('/*<!--TRACK-->*/', (root / 'src/track.js').read_text())
        .replace('/*<!--MUSIC-->*/', (root / 'src/music.js').read_text()))
COUNTED = ('We use Google Analytics to count visits, which parts of the page people read and for how long, and the main actions, such as finishing, sharing or following, with a cookie that lasts 60 days. '
           'Google never gets a boat’s name, contact details or anything typed here. When a boat joins the board, its visits carry a code, and we can match that code to the boat’s name. We may publish the overall numbers, never anything about one person. ')
def counting(page, ga):
    note = COUNTED + '<button id="noCount">Turn this off for me</button>' if ga else COUNTED
    return page.replace('<!--COUNTNOTE-->', note.strip()).replace("const GA='';", f"const GA='{ga}';")
PREVIEW = 'https://claude.ai/artifact/EacUeoXg3LxsJ4frnKVwB6'
for folder, head, url in (('dist', '<link rel="artifact-thumbnail" href="card.jpg">', PREVIEW), ('.', csp + '\n' + og, site + '/'), ('docs', csp + '\n' + og, site + '/')):
    (root / folder).mkdir(exist_ok=True)
    (root / folder / 'index.html').write_text(counting(html, GA if folder != 'dist' else '').replace('<!--OG-->', head).replace("url:''", f"url:'{url}'"))
for folder in ('.', 'docs'):
    c = root / folder / 'count.html'
    c.write_text((root / 'src/count.html').read_text().replace('<!--GA-->', GA)) if GA else c.unlink(missing_ok=True)
(root / '.nojekyll').touch(); (root / 'docs/.nojekyll').touch()
print('built for', site, len(html) // 1024, 'KB')
