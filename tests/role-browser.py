"""Exercise the real role dashboard with a local mocked report API."""
from pathlib import Path
import os
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as playwright:
    bundle = Path(tmp) / "roles.js"
    subprocess.run(["node","-e", """
const esbuild=require("esbuild");
esbuild.build({stdin:{contents:`import {RoleHome} from './components/RoleHome';
import {professions} from './lib/professions';
import {createRoot} from 'react-dom/client';
import {useState} from 'react';
function Sample(){
 const [name,set]=useState("Mira");
 const role=professions[Number(location.search.slice(1))];
 return <RoleHome profile={{profession:role}} companion={name} change={set} name="Sample Worker"/>;
}
createRoot(document.getElementById("root")).render(<Sample/>);`,
resolveDir:process.cwd(),loader:"tsx"}, jsx:"automatic",bundle:true,outfile:process.argv[1],
plugins:[{name:"link",setup(b){
 b.onResolve({filter:/^next[/]link$/},()=>({path:"link",namespace:"test"}));
 b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:'export default "a"'}));
}}],define:{"process.env.NODE_ENV":JSON.stringify("production")}});
""",str(bundle)],check=True)
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    for width in [1366,390,320]:
        page = browser.new_page(viewport={"width":width,"height":800}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.fulfill(json={"rows":[]}) if "/api/" in r.request.url else
                   r.fulfill(content_type="text/html",body='<style>*{box-sizing:border-box;margin:0;padding:0}</style><div id="root"></div>'))
        for i,role in enumerate(["Doctor","Plumber","Electrician","Maintenance technician","Site inspector","Field operator","Other field work"]):
            page.goto("http://localhost:4186/?"+str(i))
            page.add_style_tag(path=bundle.with_suffix(".css"))
            page.add_script_tag(path=bundle)
            expect(page.locator("header strong")).to_have_text(role)
            expect(page.locator("li")).to_have_count(3)
            for name in ["Mira","Arin"]:
                page.get_by_role("button",name=name,exact=True).click()
                expect(page.locator(".role-intro a")).to_have_text("Start with "+name)
                assert role in page.locator("canvas").get_attribute("aria-label")
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        page.close()
        print("PASS dashboards",width,flush=True)
    browser.close()
