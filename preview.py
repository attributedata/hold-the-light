"""Renders the 1200x630 link-preview image shown in WhatsApp and email."""
import asyncio, pathlib
from playwright.async_api import async_playwright
root = pathlib.Path(__file__).parent
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        q = await b.new_page(viewport={'width': 1200, 'height': 630}); await q.goto((root / 'dist/index.html').as_uri())
        await q.evaluate("""async()=>{await document.fonts.ready;const c=document.createElement('canvas');c.width=1200;c.height=630;const x=c.getContext('2d');
          holdTheLight.scene(x,1200,630,{t:2,day:.35,hy:.56,by:.93,boat:1.35,b:0,lit:1,calm:0,look:[0,-1],L:()=>0});
          const g=x.createLinearGradient(0,0,0,330);g.addColorStop(0,'rgba(8,37,45,.6)');g.addColorStop(1,'rgba(8,37,45,0)');x.fillStyle=g;x.fillRect(0,0,1200,330);
          x.fillStyle='#fff';x.textAlign='center';x.font='400 104px "Dela Gothic One"';x.fillText('Hold the light',600,132);
          x.font='600 34px Figtree';x.fillText('A little game from the team at Attribute Data',600,192);
          c.style.cssText='position:fixed;inset:0;z-index:9';document.body.append(c)}""")
        await q.screenshot(path=root / 'docs/preview.jpg', type='jpeg', quality=86); await b.close()
asyncio.run(main())
