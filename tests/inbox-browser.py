"""Render the real inbox with local fictional reports and intercepted decisions."""
from pathlib import Path
import os, tempfile, subprocess
from playwright.sync_api import sync_playwright, expect

entry = """
import {createRoot} from 'react-dom/client'
import {ReviewInbox} from './components/ReviewInbox'
import {organizerPacks,newAssignment,advance,recordField,slots} from './lib/organizer'
import './app/brand.css'
const p=organizerPacks[0]
function fixture(worker,id){
 let task=newAssignment(p)
 for(const step of p.config.steps){
   for(const field of step.fields){
     task=recordField(task,field,step.id,({reference:"Shipment 12",listed:"12",counted:"10",condition:"Intact",note:"Second count requested"})[field.id])
     for(const slot of slots(field))task.evidence.push({...slot,stepId:step.id,quality:"good",service:"worker-entry",capturedAt:"now",version:1,
       qualityMetrics:{luminance:123,sharpness:68,contrast:55,verdict:"good",reason:"fixture"},
       dataUrl:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="})
   }
   task=advance(p,task)
 }
 return {worker,owner:id,version:"one",task:{...task,state:"Expert Review"}}
}
let rows=[fixture("Asha","a"),fixture("Ravi","b")]
window.fetch=async (path,opts)=>{
 if(opts.method==="POST"){
   const body=JSON.parse(opts.body)
   if(body.version!=="one"||body.action==="return"&&(!body.note||!body.stepId))throw Error("Missing data")
   rows=rows.filter(r=>r.owner!==body.owner)
   return Response.json({})
 }
 const index=Number(new URL(path,"http://localhost").searchParams.get("cursor"))
 return Response.json({record:rows[index],next:index+1<rows.length?String(index+1):""})
}
createRoot(document.querySelector("main")).render(<ReviewInbox/>)
"""
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    bundle=Path(tmp)/"review.js"
    subprocess.run(["node","-e","""require("esbuild").buildSync({stdin:{contents:process.argv[1],resolveDir:process.cwd(),loader:"tsx"},jsx:"automatic",bundle:true,external:["/*.webp","/*.woff2"],outfile:process.argv[2],define:{"process.env.NODE_ENV":JSON.stringify("production")}})""",entry,str(bundle)],check=True)
    browser=pw.chromium.launch()
    for width in [1366,390,320]:
        page=browser.new_page(viewport={"width":width,"height":820 if width!=320 else 640},is_mobile=width<700,has_touch=width<700)
        errors=[]
        page.on("pageerror",lambda e:(print(str(e),flush=True),errors.append(str(e))))
        page.set_default_timeout(30000)
        page.route("**/*",lambda r:r.fulfill(path="app/icon.svg") if r.request.url.endswith("icon.svg") and Path("app/icon.svg").is_file() else r.abort())
        page.route("http://localhost:4187/",lambda r:r.fulfill(content_type="text/html",body='<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style><main></main>'))
        page.goto('http://localhost:4187/')
        page.add_style_tag(path=bundle.with_suffix(".css"))
        page.add_script_tag(path=bundle)
        def press(text):
            page.get_by_role("button",name=text,exact=True).click()
        page.locator(".rb-decision").wait_for()
        if os.getenv("ROOM_SHOTS"):
            page.screenshot(path=f"../inbox{width}.png")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        page.locator(".rb-grid nav button").last.click()
        expect(page.locator(".rb-book")).to_contain_text("Ravi")
        page.locator(".rb-source").first.click()
        expect(page.get_by_role("dialog")).to_contain_text("Shipment 12")
        press("Close source")
        press("Request changes")
        expect(page.locator(".rb-decision")).to_contain_text("Describe the change")
        page.get_by_label("Reviewer note").fill("Recheck the receipt")
        # Dismissing the discard prompt must keep the draft and selection.
        page.once("dialog",lambda d:d.dismiss())
        page.locator(".rb-grid nav button").first.click()
        expect(page.get_by_label("Reviewer note")).to_have_value("Recheck the receipt")
        page.get_by_label("Step to correct").select_option(index=1)
        press("Request changes")
        expect(page.locator(".rb-book")).to_contain_text("Asha")
        page.on("dialog",lambda d:d.accept())
        press("Approve report")
        expect(page.locator(".rb-empty")).to_be_visible()
        assert not errors,errors
        print("PASS reviewer",width,flush=True)
        page.close()
    browser.close()
