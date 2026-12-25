"""Plays the game in a real browser and checks scoring, flow and layout."""
import asyncio, json, pathlib, re, sys
from playwright.async_api import async_playwright
root = pathlib.Path(__file__).parent
URL = (root / 'index.html').as_uri()
src_ = (root / 'src/index.html').read_text()
API = re.search(r"board:'([^']+)'", src_)[1] + '/rest/v1/rpc/'; KEY = re.search(r"key:'([^']+)'", src_)[1]
SHOT = root / 'shots'; SHOT.mkdir(exist_ok=True)

LOGIC = """
const mk=(f)=>{const a=[];for(let t=0;t<46;t+=.05)a.push({t,e:f(t)});return a};
const ev=(o={})=>SLOTS.map((t,i)=>({t,home:i===3,opened:!!o[i]}));
const ok=(n,c)=>{if(!c)throw Error('FAILED '+n);R.push(n)};
const R=[];let r;
r=analyse(mk(()=>0),ev({3:1}));ok('perfect run',r.held===100&&r.home&&r.opened===0);
r=analyse(mk(()=>2),ev());ok('never in light is 0%',r.held===0&&!r.home);
const er=f=>Array.from({length:TICKS},(_,i)=>Math.round(100*f(SCORE_FROM+i*.25)));
let l=losses(er(()=>0),ev(),0);ok('clean run loses nothing, home gains 48',l.total===0&&l.gain===48);
l=losses(er(t=>t>=23&&t<31?2:0),ev(),null);ok('quiet loss',l.quiet===176&&l.msg===0&&l.total===176&&l.gain===0);
l=losses(er(t=>SLOTS.some((s,i)=>i!==3&&t>=s+1&&t<s+3)?-2:0),ev(),null);ok('message loss',l.msg===220&&l.quiet===0);
const e2=er(t=>t%5<2?3:.5);l=losses(e2,ev(),null);ok('losses square with the distance',metres(e2,null)+l.total<=1290&&l.msg+l.quiet<=l.total);
ok('best distance is the stated maximum',metres(Array(172).fill(0),0)+OTTERS+HOME_BONUS===BEST);
ok('worst distance',metres(Array(172).fill(500),null)===344);
ok('edge of light',metres(Array(172).fill(-100),null)===946);
return R;
"""

async def play(page, skill, opens, label, touch=False, count_right=True):
    """skill: 0..1 how closely to follow the light. opens: function name of which messages to open."""
    await page.click('#start')
    box = await page.locator('#stage').bounding_box()
    U = min(box['width'] * .5, box['height'] * .42); shots = {9, 27, 34}
    while True:
        s = await page.evaluate('(()=>{const g=holdTheLight.get();return{mode:g.mode,t:g.t,L:g.L,msg:g.msg&&{home:!!g.msg.home,t:g.msg.t}}})()')
        if s['mode'] != 'play': break
        for k in list(shots):
            if s['t'] > k and label:
                shots.discard(k); await page.screenshot(path=SHOT / f'{label}-{k}.png')
        if s['msg'] and s['t'] > s['msg']['t'] + .6 and opens(s['msg']['home']):
            await page.dispatch_event('#msg', 'pointerdown')
        x = box['x'] + box['width'] / 2 + U * s['L'] * skill
        await page.mouse.move(x, box['y'] + box['height'] * .8)
        await asyncio.sleep(.03)
    n = await page.evaluate('holdTheLight.get().swims.length') + (0 if count_right else 1)
    await page.click(f'#quiz button >> nth={min(n,5)}'); await asyncio.sleep(.3)
    return await page.evaluate('(()=>{return holdTheLight.get().res})()')

async def until(q, ok, old=None):
    for _ in range(80):
        await asyncio.sleep(.15); m = await q.inner_text('#bmsg')
        if ok(m): return
    raise TimeoutError(m)

async def board(q, names):
    """Logs a crossing on the real board, checks the server agrees with the page, then removes it."""
    out = []
    for n in names:
        await q.fill('#who', n); await q.click('#log1')
        await until(q, lambda m: m not in ('Logging…', ''), old if out else None); await asyncio.sleep(.2); old = await q.inner_text('#bmsg')
        out.append((n, await q.inner_text('#bmsg')))
        if await q.evaluate("document.getElementById('entry').hidden"): break
    mine = await q.evaluate("(()=>{const m=document.querySelector('#rows .me');return m&&[m.innerText.replace(/\\n/g,' | '),holdTheLight.get().res.metres]})()")
    return out, mine

async def unlog(q):
    await q.click('#off'); await until(q, lambda m: m == 'Removed.')
    return await q.inner_text('#bmsg'), await q.evaluate("document.querySelectorAll('#rows .me').length")

async def music(b):
    """Starts with the tap, follows the light, can be switched off and stays off."""
    q = await (await b.new_context(viewport={'width': 390, 'height': 760})).new_page(); E = []; q.on('pageerror', lambda e: E.append(str(e)))
    await q.goto(URL); g = "(()=>{const m=holdTheLight.music;return{on:m.on,ctx:m.A&&m.A.state,i:m.i,vol:m.b&&+m.b.master.gain.value.toFixed(2),cut:m.b&&Math.round(m.b.water.frequency.value)}})()"
    assert (await q.evaluate(g))['ctx'] is None, 'no sound before the tap'
    sc = await q.evaluate("(()=>{const s=holdTheLight.score();return[s.length,s.every(n=>n.t>=0&&n.t<46),s.filter(n=>n.k==='kick'&&n.t>=23&&n.t<31.6).length]})()"); assert sc[1] and sc[2] == 0
    box = await q.locator('#stage').bounding_box(); U = min(box['width'] * .5, box['height'] * .42); await q.click('#start'); seen = {}
    for k in range(260):
        s = await q.evaluate("(()=>{const g=holdTheLight.get();return[g.t,g.L]})()"); off = 4.5 < s[0] < 6.5
        await q.mouse.move(box['x'] + box['width'] / 2 + U * (s[1] + (.75 if s[1] < 0 else -.75) * off), box['y'] + box['height'] * .8)
        if 4 < s[0] < 4.4: seen['in light'] = await q.evaluate(g)
        if 6 < s[0] < 6.4: seen['outside'] = await q.evaluate(g)
        if s[0] > 7.5: break
        await asyncio.sleep(.03)
    await q.keyboard.press('m'); await asyncio.sleep(.7); seen['off'] = await q.evaluate(g)
    await q.click('#snd'); await asyncio.sleep(.5); seen['on again'] = await q.evaluate(g)
    await q.screenshot(path=SHOT / 'music-play.png'); await q.click('#snd'); await q.reload(); seen['after reload'] = await q.evaluate(g)
    print('music', sc, json.dumps(seen)); assert not E, E
    assert seen['in light']['cut'] > 5000 > 2000 > seen['outside']['cut'] and seen['off']['vol'] < .05 < .8 < seen['on again']['vol'] and not seen['after reload']['on']
    for w in (320, 360, 390, 844):
        await q.set_viewport_size({'width': w, 'height': 390 if w == 844 else 640}); await asyncio.sleep(.2)
        print(w, 'music button clear', await q.evaluate("(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),a=r('#snd0');return['#start','#skip','#intro p'].every(x=>{const b=r(x);return a.left>=b.right||a.right<=b.left||a.top>=b.bottom||a.bottom<=b.top})})()"))
        if w in (320, 844): await q.screenshot(path=SHOT / f'music-{w}.png')

async def main():
    src = (root / 'src/index.html').read_text()
    logic = re.search(r'/\*LOGIC-START\*/(.*?)/\*LOGIC-END\*/', src, re.S)[1]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], proxy={'server': __import__('os').environ['HTTPS_PROXY']} if __import__('os').environ.get('HTTPS_PROXY') else None)
        pg = await b.new_page(); print(await pg.evaluate('()=>{' + logic + LOGIC + '}'))
        errs, reqs = [], []
        boats = []
        async def newpage(w, h, frag='', **kw):
            c = await b.new_context(viewport={'width': w, 'height': h}, **kw); q = await c.new_page()
            boat = str(__import__('uuid').uuid4()); boats.append(boat)
            await q.add_init_script(f"try{{localStorage.setItem('htl-boat','{boat}');localStorage.setItem('htl-done','1')}}catch{{}}")
            q.on('pageerror', lambda e: errs.append(str(e))); q.on('console', lambda m: m.type == 'error' and errs.append(m.text))
            q.on('request', lambda r: r.url.startswith('http') and 'supabase.co/rest/v1/rpc/' not in r.url and reqs.append(r.url))
            await q.goto(URL + frag); await asyncio.sleep(1); return q
        async def phone():
            q = await newpage(375, 740, '#to=Mei+Ling%3Cb%3E', device_scale_factor=2)
            await q.screenshot(path=SHOT / 'phone-intro.png')
            print('greeting', await q.inner_text('#intro p'))
            print('follows well', await play(q, 1, lambda home: home, 'phone'))
            print('phone board', await board(q, ['http://x.sg', 'call 91234567', 'Kopi Express']))
            await q.fill('#oneIn', 'Reading with my kids before bed'); await q.screenshot(path=SHOT / 'phone-end.png', full_page=True)
            [print(i, __import__('urllib.parse').parse.unquote(await q.get_attribute('#' + i, 'href'))) for i in ()]
            for i in ('wa', 'tg', 'li', 'bizWa', 'bizMail'): print(i, repr(__import__('urllib.parse').parse.unquote(await q.get_attribute('#' + i, 'href'))))
            await q.locator('#card').screenshot(path=SHOT / 'card.png')
            print('removed', await unlog(q)); await q.click('#again'); print('replay mode', await q.evaluate('holdTheLight.get().mode'))
        async def desk():
            q = await newpage(1280, 800, permissions=['clipboard-read', 'clipboard-write']); await q.screenshot(path=SHOT / 'desk-intro.png')
            print('follows badly, opens all, miscounts', await play(q, .45, lambda home: True, 'desk', count_right=False))
            print('desk board', await board(q, ['<b>Teh</b> Tarik']))
            await q.screenshot(path=SHOT / 'desk-end.png', full_page=True)
            async with q.expect_download() as d: await q.click('#share')
            await asyncio.sleep(.2); print('save', (await d.value).suggested_filename, '|', await q.inner_text('#status'))
            await q.click('#send'); print('desktop share menu open', await q.is_visible('#li'), await q.is_visible('#tg'))
            await q.evaluate("for(const i of['wa','tg'])document.getElementById(i).addEventListener('click',e=>e.preventDefault())"); await q.click('#wa'); await asyncio.sleep(.8)
            print('whatsapp on a computer:', await q.inner_text('#status'), '| clipboard', await q.evaluate("navigator.clipboard.read().then(a=>a[0].getType('image/png')).then(b=>createImageBitmap(b)).then(b=>[b.width,b.height])"))
            print('linkedin link', await q.get_attribute('#li', 'href'))
            await q.evaluate("document.getElementById('li').addEventListener('click',e=>e.preventDefault())"); await q.click('#li'); await asyncio.sleep(.2)
            print('linkedin caption:', repr(await q.evaluate('navigator.clipboard.readText()')), '|', await q.inner_text('#status'))
            print('removed', await unlog(q)); print('footer links', await q.evaluate("[...document.querySelectorAll('#brand a')].map(a=>a.href)"))
        async def offline():
            q = await newpage(390, 760); await q.route('**/rest/v1/**', lambda r: r.abort()); await q.click('#skip'); await asyncio.sleep(.5)
            print('board offline:', await q.inner_text('#rows')); errs.clear()
        async def small():
            for w, h in [(320, 568), (360, 640), (700, 800), (844, 390)]:
                q = await newpage(w, h); await q.screenshot(path=SHOT / f'intro-{w}.png')
                over = await q.evaluate("(()=>{const a=document.querySelector('.top').getBoundingClientRect(),b=document.querySelector('.go').getBoundingClientRect();return{overlap:a.bottom>b.top,cut:b.bottom>document.getElementById('stage').clientHeight}})()")
                await q.click('#skip'); await asyncio.sleep(.3)
                print(w, over, 'sideways scroll', await q.evaluate('document.documentElement.scrollWidth>innerWidth'))
            q = await newpage(390, 760, has_touch=True, is_mobile=True); cdp = await q.context.new_cdp_session(q)
            await q.tap('#start'); await asyncio.sleep(2.2)
            async def T(kind, pts): await cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for x, y, i in pts]})
            b0 = await q.evaluate('holdTheLight.get().b'); await T('touchStart', [(195, 690, 1)])
            for x in range(195, 300, 15): await T('touchMove', [(x, 690, 1)]); await asyncio.sleep(.03)
            await asyncio.sleep(.5); b1 = await q.evaluate('holdTheLight.get().b')
            await asyncio.sleep(4.2); await T('touchStart', [(285, 690, 1), (195, 45, 2)]); await asyncio.sleep(.1)
            print('touch steers', round(b1 - b0, 2), 'second finger opens', await q.evaluate('holdTheLight.get().plan[0].opened'), 'page stayed put', await q.evaluate('scrollY') == 0)
            q = await newpage(390, 760, has_touch=True, is_mobile=True)
            await q.evaluate("window.S=[];navigator.canShare=()=>true;navigator.share=async d=>{S.push([d.files[0].name,d.files[0].size>20000,navigator.userActivation.isActive,d.text||''])};0")
            await q.tap('#skip'); await asyncio.sleep(.6)
            for id in ('#send',): await q.tap(id); await asyncio.sleep(.4); print('phone share', id, await q.evaluate('S.at(-1)'), '|', await q.inner_text('#status'))
            print('stayed on page', await q.evaluate("location.protocol")); await q.screenshot(path=SHOT / 'skip-end.png', full_page=True)
            q = await newpage(390, 760, has_touch=True, is_mobile=True, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')
            await q.evaluate("window.S=[];navigator.canShare=()=>true;navigator.share=async d=>{S.push([Object.keys(d),d.files.length])};0")
            await q.tap('#skip'); await asyncio.sleep(.6); await q.tap('#send'); await asyncio.sleep(.4); print('iphone share', await q.evaluate('S.at(-1)'), '|', await q.inner_text('#status'))
            q = await newpage(844, 390); await q.click('#start'); await asyncio.sleep(3)
            print('landscape stage fits', await q.evaluate("document.getElementById('stage').clientHeight") == 390); await q.screenshot(path=SHOT / 'land.png')
            q = await newpage(800, 700); await q.focus('#start'); await q.keyboard.press('Enter')
            await q.keyboard.down('ArrowRight'); await asyncio.sleep(.6); await q.keyboard.up('ArrowRight')
            x = await q.evaluate('holdTheLight.get().b'); await asyncio.sleep(7.2); await q.keyboard.press('Enter')
            print('keyboard steers', x > .3, 'and opens', await q.evaluate('holdTheLight.get().plan[0].opened'))
        async def slow_read():
            q = await newpage(390, 760); n = 0
            async def lag(route):
                nonlocal n; n += 1
                if n == 1: await asyncio.sleep(3)
                await route.continue_()
            await q.route('**/rpc/board', lag); await play(q, .9, lambda home: False, '')
            print('slow first read', await board(q, ['Slow Boat'])); await asyncio.sleep(3.2)
            print('otters:', await q.inner_text('#verdict'), '| quiz hidden', await q.evaluate("document.getElementById('quiz').hidden"))
            for tel, mail in (('', ''), ('123', ''), ('', 'x@y')):
                await q.fill('#cName', 'Test'); await q.fill('#cTel', tel); await q.evaluate("document.getElementById('cMail').type='text'"); await q.fill('#cMail', mail); await q.check('#cOk'); await q.click('#cGo'); await asyncio.sleep(1.2)
                print('contact', repr(tel), repr(mail), '->', await q.inner_text('#cMsg'))
            await q.route('**/rpc/get_in_touch', lambda r: sent.append(r.request.post_data) or r.fulfill(status=200, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}, content_type='application/json', body='true'))
            sent = []; await q.click('#topics label:nth-child(2)'); await q.fill('#cNote', 'Call after 5 Jan'); await q.fill('#cTel', '+65 8123 4567'); await q.fill('#cMail', ''); await q.click('#cGo'); await asyncio.sleep(.5); print('contact ok ->', await q.inner_text('#cMsg'), '| cleared', await q.input_value('#cTel') == '', sent)
            await q.locator('#biz').screenshot(path=SHOT / 'biz.png'); await q.locator('#one').screenshot(path=SHOT / 'one.png')
            await q.locator('#after2').screenshot(path=SHOT / 'otters.png')
            print('still on the board', await q.evaluate("document.querySelectorAll('#rows .me').length") == 1)
        try:
            await asyncio.gather(phone(), desk(), slow_read()); await small(); await offline()
        finally:
            for x in boats: await pg.request.post(API + 'remove_crossing', data={'p_token': x}, headers={'apikey': KEY})
            print('board after cleanup', await (await pg.request.post(API + 'board', data={}, headers={'apikey': KEY})).json())
        await music(b)
        print('errors', errs, 'outside requests', reqs); await b.close()
if __name__ == '__main__': asyncio.run(main())
