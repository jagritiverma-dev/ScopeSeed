from pathlib import Path
from playwright.sync_api import sync_playwright
import json
out=Path('docs/branded-assets').resolve()
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,channel='msedge')
 ctx=browser.new_context(viewport={'width':1360,'height':960},reduced_motion='reduce',color_scheme='dark')
 ctx.add_init_script("sessionStorage.setItem('briefready-appearance','dark');sessionStorage.setItem('scopeseed-workspace-mode',JSON.stringify({kind:'preview',role:'freelancer'}));")
 page=ctx.new_page();page.set_default_timeout(10000)
 for name,path in [('examples-dark','/examples'),('requirements-dark','/workspace/requirements'),('brief-dark','/workspace/brief'),('questions-dark','/workspace/questions'),('settings-dark','/workspace/settings')]:
  page.goto('http://127.0.0.1:5173'+path,wait_until='domcontentloaded',timeout=20000)
  page.locator('h1').first.wait_for(state='visible',timeout=15000)
  page.wait_for_timeout(500)
  page.screenshot(path=str(out/f'{name}.png'),animations='disabled',timeout=12000)
  print(json.dumps({'image':name,'heading':page.locator('h1').all_text_contents()}),flush=True)
 browser.close()
