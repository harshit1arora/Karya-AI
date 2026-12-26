"""Guest onboarding regression. Only use a loopback dev server with KAARYA_LOCAL_DATA."""
import os
from playwright.sync_api import sync_playwright,expect

url="http://localhost:"+os.environ.get("LANDING_PORT","3186")
roles=["Doctor","Plumber","Electrician","Maintenance technician","Site inspector","Field operator","Other field work"]
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for width in [1366,390,320]:
        page=browser.new_page(viewport={"width":width,"height":850}, is_mobile=width<700, has_touch=width<700,reduced_motion="reduce")
        page.set_default_timeout(120000)
        expect.set_options(timeout=60000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def capture(stage):
            page.wait_for_function("document.documentElement.dataset.largeText !== undefined")
            page.wait_for_function("document.querySelector('.space-bust canvas')?.getContext('2d').getImageData(200,200,1,1).data[3] > 0")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),stage
            if os.getenv("SETUP_SHOTS"):
                page.screenshot(path=f'../setup-{stage}{width}.png',full_page=True)
        def press(label):
            page.get_by_role("button",name=label,exact=True).click()
        page.goto(url)
        page.wait_for_function("document.documentElement.dataset.largeText !== undefined")
        press("Arin")
        press("Next profession")
        press("Try Arin")
        page.wait_for_url(url+"/setup")
        expect(page.locator(".profession button[aria-pressed=true]")).to_have_text("Plumber")
        capture("role")
        for role in roles:
            press(role)
            assert role in page.locator(".space-bust canvas").get_attribute("aria-label")
        press("Electrician")
        press("Continue")
        expect(page.get_by_role("button",name="Continue")).to_be_disabled()
        press("Prefer not to say")
        press("Continue")
        expect(page.locator(".character button[aria-pressed=true]")).to_contain_text("Arin")
        capture("character")
        press("Continue")
        page.locator(".voice button").first.click()
        press("Continue")
        page.locator(".guidance button").last.click()
        press("Open my workspace")
        page.wait_for_url(url+"/app")
        expect(page.locator(".role-intro h2")).to_have_text("Switch delivery check")
        page.wait_for_timeout(650)
        capture("home")
        press("Mira")
        expect(page.locator(".role-intro a")).to_have_text("Start with Mira")
        page.locator(".space-header .theme-switch").click()
        page.wait_for_function("document.documentElement.classList.contains('dark')")
        capture("dark")
        page.locator(".space-header .space-link").click()
        page.locator(".profileRow").first.wait_for()
        capture("profile")
        assert page.evaluate("document.documentElement.classList.contains('dark')")
        page.locator(".profileRow").first.click()
        page.locator(".profession").wait_for()
        press("Plumber")
        press("Done")
        press("Save changes")
        expect(page.locator(".role-intro h2")).to_have_text("Leaking fixture record")
        assert not errors, errors
        print("PASS setup, dashboard and profile",width,flush=True)
        page.close()
    browser.close()
