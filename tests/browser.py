"""Integration test in a disposable Chrome for Testing profile."""
from pathlib import Path
import os, tempfile, json, subprocess
from playwright.sync_api import sync_playwright,expect

root = Path(__file__).resolve().parents[1]
ext = root/'extension'
data = json.loads(subprocess.check_output(['node','--input-type=module','-e',
    "import {examples} from './demo.mjs';console.log(JSON.stringify(examples))"],cwd=root))

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    browser = p.chromium.launch_persistent_context(tmp,headless=True,channel='chromium',
        executable_path=os.getenv('TEST_CHROME') or None,viewport={'width':1280,'height':800},
        args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
    worker = (browser.service_workers or [browser.wait_for_event('serviceworker')])[0]
    page = browser.new_page()
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('console',lambda msg:print(msg.text) if msg.type=='error' else None)
    page.goto(worker.url.rsplit('/',1)[0]+'/index.html')
    expect(page.locator('#headline')).to_have_text('No extra bookmarks',timeout=4500)
    page.evaluate("""async data=>{
      const api=chrome.bookmarks
      const root=(await api.getTree())[0].children[0]
      const folders = new Map()
      for(const [title,name,url,n] of data){
        if(!folders.has(title)) folders.set(title,await api.create({parentId:root.id,title}))
        for(let i=0;i<n;i++) await api.create({parentId:folders.get(title).id,title:name,url})
      }
    }""",data)
    def bookmark_ids():
        return page.evaluate("""async ()=>{
          const result=[]
          function visit(node){
            if(node.url) result.push([node.id,node.parentId,node.index])
            else node.children.forEach(visit)
          }
          visit((await chrome.bookmarks.getTree())[0])
          return result
        }""")
    before = bookmark_ids()
    page.click('#refresh')
    page.mouse.move(0,0)
    expect(page.locator('#headline')).to_have_text('14 extra bookmarks')
    page.screenshot(path=root/'assets/review.png')
    page.click('#all')
    expect(page.locator('#headline')).to_have_text('15 extra bookmarks')
    page.locator('.toggle').first.click()
    page.locator('input[type=radio]').nth(1).check()
    page.screenshot(path=root/'assets/choose.png')
    page.click('#same')
    page.fill('#search','Figma')
    expect(page.locator('#count')).to_have_text('4 extra bookmarks selected')
    page.click('#review')
    page.click('#cancel')
    assert before == bookmark_ids()
    page.click('#review')
    page.click('#confirm')
    expect(page.locator('#headline')).to_have_text('10 extra bookmarks')
    page.reload()
    page.click('#undo')
    page.click('#confirm')
    expect(page.locator('#headline')).to_have_text('14 extra bookmarks')
    assert before == bookmark_ids()
    page.click('#review')
    page.click('#confirm')
    expect(page.locator('#headline')).to_have_text('No extra bookmarks')
    assert len(before)==len(bookmark_ids())
    page.screenshot(path=root/'assets/restore.png')
    page.click('#undo')
    page.click('#confirm')
    expect(page.locator('#headline')).to_have_text('14 extra bookmarks')
    assert before == bookmark_ids()
    page.set_viewport_size({'width':360,'height':740})
    assert page.evaluate('document.body.scrollWidth<=innerWidth')
    assert not errors,errors
    print('Browser checks passed. All 22 IDs, parent folders and indices restored.')
    browser.close()
