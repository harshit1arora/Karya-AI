"""Run against a local Next server with Python Playwright. No account is created."""
import os
from playwright.sync_api import sync_playwright, expect

roles = ["Doctor", "Plumber", "Electrician", "Maintenance technician",
         "Site inspector", "Field operator", "Other field work"]
url = "http://127.0.0.1:" + os.environ.get("LANDING_PORT", "3000") + "/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    for width, height in [(1366, 850), (390, 844), (320, 740)]:
        mobile = width < 761
        page = browser.new_page(viewport=dict(width=width,height=height),
                                has_touch=mobile, is_mobile=mobile, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url, timeout=120000)
        page.wait_for_function("document.documentElement.dataset.largeText !== undefined")
        page.route("**/api/account", lambda route: route.fulfill(status=204))
        canvas = page.locator(".studio-bust canvas")
        def interact(button):
            button.tap() if mobile else button.click()
        questions = set()
        tasks = set()
        for i, role in enumerate(roles):
            if mobile:
                page.locator(".profession-picker select").select_option(role)
            else:
                interact(page.locator(".profession-bar button").nth(i))
            for name in ["Arin","Mira"]:
                interact(page.locator(".model-choices").get_by_role("button",name=name))
                expect(page.locator(".sample-caption strong")).to_contain_text(role)
                expect(page.locator(".try-actions button")).to_have_text("Try "+name)
                assert canvas.get_attribute("aria-label").startswith(name+" · "+role)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (width,role)
                assert canvas.evaluate("c=>c.getContext('2d').getImageData(200,200,1,1).data[3] > 0")
            questions.add(page.locator(".sample-caption p").inner_text())
            tasks.add(page.locator(".sample-record h3").inner_text())
        assert len(questions)==len(tasks)==7
        interact(page.locator('[aria-label="Next profession"]'))
        expect(page.locator(".sample-caption strong")).to_contain_text("Doctor")
        interact(page.locator('[aria-label="Previous profession"]'))
        expect(page.locator(".sample-caption strong")).to_contain_text("Other field work")
        canvas.focus()
        before = canvas.evaluate("c=>c.toDataURL()")
        canvas.press("ArrowRight")
        page.wait_for_timeout(250)
        assert before != canvas.evaluate("c=>c.toDataURL()")
        canvas.press("Home")
        box = canvas.bounding_box()
        x,y = box["x"]+box["width"]/2,box["y"]+box["height"]/2
        if mobile:
            session=page.context.new_cdp_session(page)
            for action,points in [("touchStart",[dict(x=x,y=y)]),("touchMove",[dict(x=x+58,y=y)]),("touchEnd",[])]:
                session.send("Input.dispatchTouchEvent",dict(type=action,touchPoints=points))
        else:
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x+58,y,steps=4)
            page.mouse.up()
        page.wait_for_timeout(250)
        assert before != canvas.evaluate("c=>c.toDataURL()")
        interact(page.locator(".mode-toggle"))
        interact(page.locator(".try-actions a"))
        for i,label in enumerate(["Spoken observation","Photo quality check","Unresolved question"]):
            interact(page.locator(".preview-controls button").nth(i))
            expect(page.locator(".sample-note small")).to_have_text(label)
        interact(page.locator(".float-brand"))
        interact(page.locator(".try-actions button"))
        assert page.evaluate("JSON.parse(sessionStorage.getItem('kaarya:guest-preview')).profession") == roles[-1]
        assert not errors, errors
        print("PASS",width, "14 avatars, 7 examples, rotation, guest preferences",flush=True)
        page.close()
    browser.close()
