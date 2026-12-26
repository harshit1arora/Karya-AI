"""Run from the project root with Python Playwright, Chromium, and npm dependencies.
The connected page uses fictional API replies. No credentials or external requests.
"""
from pathlib import Path
import os
import subprocess
import tempfile

from playwright.sync_api import sync_playwright, expect


def workspace(browser, bundle, width, height):
    page = browser.new_page(viewport={"width": width, "height": height})
    expect.set_options(timeout=15000)
    page.set_default_timeout(18000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    role = "reviewer"
    proof = dict(id="photo", type="photo", label="Meter", stepId="read", status="ready", quality="good")
    pack = dict(id="p", version="1", title="Readings",
                steps=[dict(id="read", order=1, mandatory=True, title="Read meter")],
                fields=[dict(id="present", label="Seal present", stepId="read", type="boolean")])
    tasks = [dict(id=name, code="Task "+name, title="Inspection "+name, packId="p", packVersion="1",
                  currentStepId="read", version=2, state="Expert Review", stepStatus={"read":"completed"},
                  fields={}, evidence=[proof], conflicts=[], escalations=[], messages=[], reviewer={},
                  validation=[], readyForReview=False) for name in ("A", "B")]
    writes = []
    cycle = False
    candidates = []

    def respond(route):
        url = route.request.url.split("4186")[-1]
        if url == "/":
            return route.fulfill(content_type="text/html", body='<meta charset="utf-8"><link rel="stylesheet" href="/live.css"><div id="root"></div><script src="/live.js"></script>')
        if url == "/live.js":
            return route.fulfill(path=bundle, content_type="application/javascript")
        if url == "/live.css":
            return route.fulfill(path=bundle.with_suffix(".css"), content_type="text/css")
        if url == "/assignment.css":
            return route.fulfill(path="public/assignment.css", content_type="text/css")
        if url == "/daisyui.css":
            return route.fulfill(path="public/daisyui.css", content_type="text/css")
        if url == "/api/backend-token":
            return route.fulfill(json={"token":"fixture"})
        if cycle:
            task = tasks[0]
            if url.endswith("/candidates"):
                return route.fulfill(json=candidates)
            if url.endswith("/validation"):
                return route.fulfill(json=dict(taskVersion=task["version"],readyForReview=task["stepStatus"]["read"]=="completed"))
            if route.request.method=="POST":
                assert int(route.request.headers["if-match"]) == task["version"]
                task["version"] += 1
                if url.endswith("/evidence"):
                    assert b"meter.png" in route.request.post_data_buffer
                    task["evidence"]=[proof]
                elif url.endswith("/fields"):
                    row=route.request.post_data_json
                    assert row["evidenceId"]=="photo"
                    candidates[:]=[dict(row,id="candidate",status="proposed")]
                elif url.endswith("/confirm"):
                    candidates[0]["status"]="confirmed"
                    task["fields"]["present"]=dict(candidates[0],state="confirmed")
                    task["validation"]=[]
                elif url.endswith("/complete"):
                    assert not task["validation"]
                    task["stepStatus"]["read"]="completed"
                elif url.endswith("/submit"):
                    assert role=="worker"
                    task["state"]="Expert Review"
                elif url.endswith("/review"):
                    assert role=="reviewer"
                    decision=route.request.post_data_json
                    task["reviewer"]=decision
                    if decision["decision"]=="return":
                        task.update(state="In Progress",stepStatus={"read":"in-progress"})
                    else:
                        task.update(state="Reviewed")
                else:
                    raise AssertionError(url)
                return route.fulfill(json=task)
        if route.request.method == "POST":
            writes.append((url, route.request.post_data_json))
            return route.fulfill(status=409, json={"detail":"Changed on another device"})
        data = {"/api/v1/me":dict(id=role, name="Fixture", role=role, qualification="qualified"),
                "/api/v1/packs":[pack], "/api/v1/packs/p/1":pack, "/api/v1/tasks":tasks,
                "/api/v1/tasks/A":tasks[0], "/api/v1/tasks/B":tasks[-1]}
        return route.fulfill(json=data.get(url, []))

    page.route("**/*", respond)
    page.goto("http://127.0.0.1:4186/")

    def button(label):
        return page.get_by_role("button", name=label, exact=True)

    def switch(name):
        page.get_by_role("button",name="Task "+name).click()
        page.get_by_text("Inspection "+name).wait_for()

    conclusion = page.get_by_placeholder("Professional conclusion")
    conclusion.fill("Conclusion A")
    feedback = page.get_by_placeholder("Remarks or reason for return")
    feedback.fill("Retake A")
    expect(button("Return")).to_be_disabled()
    page.get_by_label("Step to correct").select_option("read")
    expect(button("Return")).to_be_enabled()
    switch("B")
    expect(conclusion).to_have_value("")
    expect(feedback).to_have_value("")
    expect(button("Sign off")).to_be_disabled()
    switch("A")
    expect(conclusion).to_have_value("Conclusion A")
    prompts = []
    def dismiss(dialog):
        prompts.append(dialog.message)
        dialog.dismiss()
    page.on("dialog", dismiss)
    button("Sign off").click()
    assert "Task A" in prompts[0] and not writes
    button("Return").click()
    page.get_by_text("Changed on another device").wait_for()
    assert writes[-1][1]["stepId"] == "read"
    expect(feedback).to_have_value("Retake A")
    role = "worker"
    tasks[0].update(state="In Progress", reviewer={"remarks":"Retake the meter photo"},
                    correction={"stepId":"read","changed":False,"resolved":False})
    tasks[1].update(state="Reviewed",reviewer={"name":"Reviewer","conclusion":"Checked"})
    page.reload()
    page.get_by_text("Retake the meter photo").wait_for()
    expect(button("Resubmit for review")).to_have_count(0)
    button("Fix observation").click()
    button("Arin").click()
    expect(button("Arin")).to_have_attribute("aria-pressed","true")
    canvas=page.locator(".room-face canvas").bounding_box()
    composer=page.locator(".room-composer").bounding_box()
    assert canvas["width"]>100 and canvas["y"]+canvas["height"]<=composer["y"]
    assert composer["y"]+composer["height"]<=height and composer["x"]>=0
    button("Task details").click()
    expect(button("Switch to Mira")).to_be_visible()
    note = page.get_by_placeholder("Speak or type an observation")
    note.fill("Note A")
    button("Record note").click()
    page.get_by_text("Changed on another device").wait_for()
    expect(note).to_have_value("Note A")
    value = page.get_by_label("Seal present", exact=True)
    expect(button("Add from proof")).to_be_disabled()
    page.get_by_label("Proof for Seal present").select_option("photo")
    for answer in ("true","false"):
        value.select_option(answer)
        button("Add from proof").click()
        expect(button("Add from proof")).to_be_enabled()
        assert writes[-1][1]["value"] is (answer=="true")
        expect(value).to_have_value(answer)
    switch("B")
    expect(button("Record note")).to_have_count(0)
    expect(button("Complete step")).to_have_count(0)
    expect(button("Add from proof")).to_have_count(0)
    expect(button("Submit for review")).to_have_count(0)
    page.get_by_text("Checked").wait_for()
    tasks[1].update(state="In Progress", readyForReview=True)
    switch("A")
    expect(note).to_have_value("Note A")
    switch("B")
    expect(page.get_by_text("Report preview", exact=True)).to_be_visible()
    expect(page.locator(".rb-banner")).to_contain_text("Report preview")
    assert page.locator(".rb-book").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    expect(button("Submit for review")).to_be_enabled()
    button("Edit observations").click()
    expect(note).to_have_value("")
    button("Review report").click()
    expect(button("Submit for review")).to_be_enabled()
    tasks[1].update(state="Expert Review", readyForReview=False)
    switch("B")
    expect(button("Record note")).to_have_count(0)
    expect(button("Submit for review")).to_have_count(0)
    # Exercise the original API contract with separate validation responses.
    cycle=True
    tasks.pop()
    task=tasks[0]
    task.pop("readyForReview")
    task.pop("correction")
    task.update(state="Assigned", reviewer={}, evidence=[], stepStatus={"read":"not-started"},
                validation=[dict(ruleId="required",stepId="read",result="fail",reason="Check the missing seal observation")])
    page.reload()
    page.locator(".role-intro .space-action").click()
    button("Task details").click()
    expect(button("Complete step")).to_be_disabled()
    page.get_by_text("Check the missing seal observation").first.wait_for()
    page.get_by_label("Photo or document").set_input_files(dict(name="meter.png",mimeType="image/png",buffer=b"fixture"))
    for answer in ["false","true"]:
        page.get_by_label("Proof for Seal present").select_option("photo")
        value.select_option(answer)
        button("Add from proof").click()
        button("Confirm").click()
        button("Complete step").click()
        expect(page.get_by_role("link",name="Meter · photo")).to_be_visible()
        button("Submit for review" if answer=="false" else "Resubmit for review").click()
        page.get_by_text("Submitted report",exact=True).wait_for()
        role="reviewer"
        page.reload()
        if answer=="false":
            page.get_by_label("Step to correct").select_option("read")
            feedback.fill("Recheck the seal")
            button("Return").click()
            expect(button("Return")).to_have_count(0)
        else:
            page.remove_listener("dialog",dismiss)
            page.on("dialog",lambda d:d.accept())
            conclusion.fill("Checked against the photo")
            button("Sign off").click()
            page.get_by_text("Reviewed report",exact=True).wait_for()
        role="worker"
        page.reload()
        page.locator(".role-intro .space-action").click()
        if answer=="false":
            button("Task details").click()
            page.get_by_text("Recheck the seal",exact=False).first.wait_for()
    page.get_by_text("Checked against the photo").wait_for()
    expect(button("Submit for review")).to_have_count(0)
    assert not errors, errors
    print("PASS workspace",width,height,flush=True)
    page.close()


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as playwright:
    bundle = Path(tmp) / "live.js"
    subprocess.run(["node","-e", """
const esbuild=require("esbuild");
esbuild.buildSync({stdin:{contents:"import Live from './app/app/live/page';import {createRoot} from 'react-dom/client';createRoot(document.getElementById('root')).render(<Live/>);",
resolveDir:process.cwd(),loader:"tsx"}, jsx:"automatic",bundle:true,outfile:process.argv[1],
define:{"process.env.NEXT_PUBLIC_BACKEND_URL":JSON.stringify("http://127.0.0.1:4186"),"process.env.NODE_ENV":JSON.stringify("production")}});
""",str(bundle)],check=True)
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    for size in [(1366,768),(390,844),(320,640)]:
        workspace(browser,bundle,*size)
    browser.close()
