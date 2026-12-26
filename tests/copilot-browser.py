"""Guest Copilot regression. Only use a loopback dev server with KAARYA_LOCAL_DATA."""
import os
from playwright.sync_api import sync_playwright,expect

url="http://localhost:"+os.environ.get("LANDING_PORT","3186")
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for width in [390,320,1366]:
        page=browser.new_page(viewport={"width":width,"height":640 if width==320 else 850}, is_mobile=width<700, has_touch=width<700,reduced_motion="reduce")
        page.set_default_timeout(150000)
        expect.set_options(timeout=60000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def press(label):
            page.get_by_role("button",name=label,exact=True).click()
        page.route("**/local-speech",lambda r:r.fulfill(status=503))
        response=page.request.post(url+"/api/account",headers={"Origin":url},form={"mode":"guest"},max_redirects=0,timeout=150000)
        assert response.status==303,response.status
        page.goto(url+"/app/copilot")
        print(page.url,flush=True)
        room=page.locator(".voice-room")
        room.locator("canvas").first.wait_for()
        expect(room.get_by_role("button",name="Arin",exact=True)).to_be_enabled()
        def layout():
            assert room.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            rect=room.locator(".room-composer").bounding_box()
            assert rect["x"]>=0 and rect["x"]+rect["width"]<=width
            assert rect["y"]+rect["height"]<=page.viewport_size["height"]
        layout()
        if os.getenv("ROOM_SHOTS"):
            page.screenshot(path=f"../room{width}.png")
        press("Mute voice")
        if page.locator("html.dark").count()==0:press("Use dark mode")
        expect(room.get_by_role("button",name="Use light mode")).to_be_visible()
        press("Arin")
        expect(room.get_by_role("button",name="Arin",exact=True)).to_have_attribute("aria-pressed","true")
        if os.getenv("ROOM_SHOTS"):
            page.wait_for_timeout(500)
            page.screenshot(path=f"../roomdark{width}.png")
        press("Copilot settings")
        press("Close settings")
        for tool in ["Chat","Evidence","Report"]:
            press(tool)
            press("Close panel")
        page.get_by_label("Task message").fill("B12")
        press("Send")
        expect(page.get_by_label("Attach evidence")).to_be_attached()
        layout()
        press("Mira")
        press("Chat")
        expect(room.locator(".room-log")).to_contain_text("B12")
        press("Close panel")
        press("Report")
        expect(room.locator(".room-sheet")).to_contain_text("B12")
        expect(room.locator(".rb-warning")).to_contain_text("Still needed")
        room.locator(".rb-links button").first.click()
        expect(page.get_by_role("dialog")).to_contain_text("B12")
        page.keyboard.press("Escape")
        expect(room.locator(".room-sheet")).to_be_visible()
        assert room.locator(".room-sheet").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        if os.getenv("ROOM_SHOTS"):
            page.screenshot(path=f"../roomreport{width}.png")
        press("Close panel")
        page.get_by_role("button",name="Evidence 1").click()
        room.locator(".rb-source").click()
        expect(page.get_by_role("dialog")).to_contain_text("B12")
        press("Close source")
        press("Close panel")
        press("Use light mode")
        assert not errors,errors
        print("PASS",width,flush=True)
        page.close()
    browser.close()
