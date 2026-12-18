"""Renders the 1200x627 link-preview image shown in WhatsApp and email."""
import asyncio, pathlib
from playwright.async_api import async_playwright
root = pathlib.Path(__file__).parent
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        q = await b.new_page(viewport={'width': 1200, 'height': 627}); await q.goto((root / 'dist/index.html').as_uri())
        await q.evaluate("""async()=>{await document.fonts.ready;const c=document.createElement('canvas');c.width=1200;c.height=627;const x=c.getContext('2d');
          holdTheLight.scene(x,1200,627,{t:26.6,day:.5,hy:.5,by:.94,boat:1.75,b:.62,lit:1,calm:0,look:[-.9,-.5],L:()=>.62});
          const g=x.createLinearGradient(0,0,760,0);g.addColorStop(0,'rgba(8,37,45,.82)');g.addColorStop(.7,'rgba(8,37,45,.5)');g.addColorStop(1,'rgba(8,37,45,0)');x.fillStyle=g;x.fillRect(0,0,760,627);
          x.fillStyle='#fff';x.textAlign='left';x.font='400 100px "Dela Gothic One"';x.fillText('Hold',56,160);x.fillText('the light',56,268);
          x.font='600 38px Figtree';x.fillText('45 seconds. Six messages.',60,346);x.fillText('One of them matters.',60,396);
          x.fillStyle='#ffc845';x.beginPath();x.roundRect(56,456,290,92,46);x.fill();x.fillStyle='#08252d';x.font='400 40px "Dela Gothic One"';x.textAlign='center';x.fillText('Cast off',201,517);
          c.style.cssText='position:fixed;inset:0;z-index:9';document.body.append(c)}""")
        await q.screenshot(path=root / 'card.jpg', type='jpeg', quality=86); await b.close()
asyncio.run(main())

import shutil; shutil.copy(root / 'card.jpg', root / 'dist/card.jpg')
shutil.copy(root / 'card.jpg', root / 'docs/card.jpg')
