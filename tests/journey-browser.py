"""Run against the disposable loopback fixture only. Two independent browser sessions."""
import base64
import secrets
from playwright.sync_api import sync_playwright, expect

url = "http://localhost:3191"
expect.set_options(timeout=30000)


def press(page, name):
    page.get_by_role("button", name=name, exact=True).click()


def check(page, stage):
    print(width, stage, page.url.split("?")[0])
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), stage


def setup(page):
    page.wait_for_url(url+"/setup")
    page.wait_for_function("document.documentElement.dataset.largeText !== undefined")
    press(page, "Plumber")
    press(page, "Continue")
    press(page, "Prefer not to say")
    press(page, "Continue")
    page.locator(".character button").nth(int(width < 700)).click()
    press(page, "Continue")
    page.locator(".voice button").first.click()
    press(page, "Continue")
    page.locator(".guidance button").last.click()
    press(page, "Open my workspace")
    expect(page.locator(".role-intro h2")).to_have_text("Leaking fixture record")
    check(page, "onboarded")


def journey(worker, reviewer):
    email = secrets.token_hex(8)+"@example.invalid"
    password = secrets.token_urlsafe(18)
    worker.goto(url+"/login?mode=signup")
    worker.locator("[name=name]").fill("Test worker "+str(width))
    worker.locator("[name=email]").fill(email)
    worker.locator("#account-password").fill(password)
    check(worker, "signup")
    press(worker, "Create account")
    setup(worker)
    worker.goto(url+"/app/profile")
    press(worker, "Log out")
    worker.wait_for_url(url+"/login")
    worker.locator("[name=email]").fill(email)
    worker.locator("#account-password").fill(password)
    check(worker, "login")
    press(worker, "Log in")
    worker.locator(".role-intro").wait_for()
    worker.goto(url+"/app/review")
    worker.wait_for_url(url+"/app")
    check(worker, "worker excluded from reviewer route")
    worker.locator(".role-intro .space-action").click()
    worker.locator(".voice-room canvas").first.wait_for()
    press(worker, "Mute voice")
    if width < 700 and not worker.locator("html.dark").count():
        press(worker, "Use dark mode")
    def tell(value):
        worker.get_by_label("Task message").fill(value)
        press(worker, "Send")
    tell("B12")
    press(worker, "Next")
    tell("Water at the handle")
    upload = worker.get_by_label("Attach evidence")
    expect(upload).to_be_attached()
    expect(worker.get_by_role("button", name="Next", exact=True)).to_have_count(0)
    press(worker, "Report")
    expect(worker.locator(".room-sheet")).to_contain_text("Still needed")
    check(worker, "missing photo flagged")
    press(worker,"Close panel")
    png = worker.evaluate("""() => {
      const c=document.createElement("canvas"); c.width=800;c.height=600;
      const ctx=c.getContext("2d"); ctx.fillStyle="#eee";ctx.fillRect(0,0,800,600);
      ctx.fillStyle="#333";ctx.font="bold 56px sans-serif";
      for(let y=72;y<600;y+=92) ctx.fillText("Test B12 • wet handle",48,y);
      return c.toDataURL().split(",")[1]
    }""")
    upload.set_input_files({"name":"sample.png","mimeType":"image/png","buffer":base64.b64decode(png)})
    press(worker,"Next")
    press(worker,"Drip")
    press(worker,"Next")
    sheet=worker.locator(".room-sheet")
    expect(sheet).to_contain_text("Water at the handle")
    check(worker,"prepared")
    press(worker,"Submit for review")
    press(worker,"Cancel")
    press(worker,"Submit for review")
    # A failed submission should be visible in the open report with retry available.
    def fail_once(route):
        if route.request.method == "POST":
            route.fulfill(status=503,json={"error":"Test service unavailable"})
        else:
            route.continue_()
    worker.route("**/api/reports", fail_once)
    press(worker,"Confirm submission")
    expect(sheet).to_contain_text("Test service unavailable")
    worker.unroute("**/api/reports", fail_once)
    press(worker,"Submit for review")
    press(worker,"Confirm submission")
    expect(sheet).to_contain_text("Report submitted")
    check(worker,"submitted")
    worker.get_by_text("Back to dashboard").click()
    expect(worker.locator(".space-status")).to_have_text("Submitted")
    reviewer.context.add_cookies([dict(name="g_csrf_token",value="fixture",url=url)])
    response=reviewer.request.post(url+"/api/google",headers={"Origin":url},
        form={"credential":"fixture-reviewer","g_csrf_token":"fixture"},max_redirects=0)
    assert response.status==303 and response.headers["location"].endswith("/app")
    reviewer.goto(url+"/app")
    reviewer.wait_for_url(lambda u: u.endswith("/setup") or u.endswith("/app"))
    reviewer.locator(".profession, .role-intro").first.wait_for()
    if reviewer.url.endswith("/setup"):
        setup(reviewer)
    reviewer.goto(url+"/app/review")
    expect(reviewer.locator(".rb-book")).to_contain_text("Water at the handle")
    expect(reviewer.locator(".rb-book")).to_contain_text("Test worker "+str(width))
    photo = reviewer.locator(".rb-source img").first
    expect(photo).to_be_visible()
    assert photo.evaluate("img => img.naturalWidth > 0")
    photo.click()
    expect(reviewer.get_by_role("dialog")).to_be_visible()
    press(reviewer,"Close source")
    check(reviewer,"review inbox and photo")
    press(reviewer,"Request changes")
    expect(reviewer.get_by_role("status").first).to_contain_text("Describe the change")
    reviewer.get_by_label("Reviewer note").fill("Evidence reviewed for B12")
    reviewer.on("dialog",lambda d:d.accept())
    press(reviewer,"Approve report")
    expect(reviewer.get_by_text("Report approved.",exact=True)).to_be_visible()
    expect(worker.locator(".space-status")).to_have_text("Approved",timeout=40000)
    worker.reload()
    expect(worker.locator(".space-status")).to_have_text("Approved")
    expect(worker.locator(".role-intro")).to_contain_text("Evidence reviewed for B12")
    check(worker,"approval persisted")
    worker.screenshot(path=f"../phase21{width}.png")
    worker.locator(".role-intro .space-action").click()
    expect(sheet).to_contain_text("Report approved")


with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for width in [1366,390]:
        errors=[]
        pages=[]
        for i in range(2):
            page=browser.new_page(viewport={"width":width,"height":844},is_mobile=width<700,
                                  has_touch=width<700,reduced_motion="reduce")
            page.set_default_timeout(30000)
            page.set_default_navigation_timeout(120000)
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.route("https://**",lambda r:r.abort())
            page.route("**/local-speech",lambda r:r.fulfill(status=503))
            pages.append(page)
        try:
            journey(*pages)
            assert not errors, errors
            print("PASS",width)
        except Exception:
            for page in pages:
                print(page.url.split("?")[0],page.locator("body").inner_text()[-480:])
            raise
        finally:
            for page in pages:
                page.context.close()
    browser.close()
