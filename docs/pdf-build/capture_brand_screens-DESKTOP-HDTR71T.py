from pathlib import Path
from playwright.sync_api import sync_playwright
import json
out=Path('docs/branded-assets').resolve()
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,channel='msedge')
 ctx=browser.new_context(viewport={'width':1360,'height':960},device_scale_factor=1,color_scheme='light',reduced_motion='reduce')
 ctx.add_init_script("sessionStorage.setItem('briefready-appearance','light');")
 page=ctx.new_page()
 results=[]
 for name,path in [('home-light','/'),('examples','/examples'),('login','/login')]:
  page.goto('http://127.0.0.1:5173'+path,wait_until='networkidle')
  page.screenshot(path=str(out/f'{name}.png'),animations='disabled')
  results.append({'name':name,'url':page.url,'heading':page.locator('h1').all_text_contents()})
 dark=browser.new_context(viewport={'width':1360,'height':960},device_scale_factor=1,color_scheme='dark',reduced_motion='reduce')
 dark.add_init_script("sessionStorage.setItem('briefready-appearance','dark');")
 dp=dark.new_page();dp.goto('http://127.0.0.1:5173',wait_until='networkidle');dp.screenshot(path=str(out/'home-dark.png'),animations='disabled')
 sample=browser.new_context(viewport={'width':1360,'height':960},device_scale_factor=1,color_scheme='light',reduced_motion='reduce')
 sample.add_init_script("sessionStorage.setItem('briefready-appearance','light');sessionStorage.setItem('scopeseed-workspace-mode',JSON.stringify({kind:'preview',role:'freelancer'}));")
 sp=sample.new_page()
 for name,path in [('workspace','/workspace'),('requirements','/workspace/requirements'),('brief','/workspace/brief'),('questions','/workspace/questions'),('settings','/workspace/settings')]:
  sp.goto('http://127.0.0.1:5173'+path,wait_until='networkidle');sp.screenshot(path=str(out/f'{name}.png'),animations='disabled')
  results.append({'name':name,'url':sp.url,'heading':sp.locator('h1').all_text_contents()})
 browser.close()
print(json.dumps(results,indent=2))
