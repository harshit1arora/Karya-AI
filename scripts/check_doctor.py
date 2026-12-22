"""Run with Python Playwright against localhost in an isolated Chromium session."""

from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

temp = TemporaryDirectory()
folder = Path(temp.name)


with sync_playwright() as pl:
    b = pl.chromium.launch()
    p = b.new_page(viewport={"width": 1280, "height": 820})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)[:120]))
    p.set_default_navigation_timeout(120000)
    p.set_default_timeout(90000)
    p.on(
        "console",
        lambda msg: (
            print(msg.type, msg.text[:165])
            if msg.type in ["warning", "error"]
            else None
        ),
    )
    p.goto("http://localhost:3000/")
    # The server-rendered control can appear before React is listening.
    for _ in range(10):
        p.get_by_role("button", name="Show Arin instead").click()
        if p.get_by_role("button", name="Show Mira instead").is_visible():
            break
        p.wait_for_timeout(500)
    p.get_by_role("button", name="Show Mira instead").wait_for(timeout=5000)
    print("hero switched")

    def size(w, h):
        p.set_viewport_size({"width": w, "height": h})

    def snap(name):
        p.wait_for_timeout(400)
        print(
            name,
            p.evaluate("document.documentElement.scrollWidth-innerWidth"),
            flush=True,
        )
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.screenshot(path=folder / (name + ".png"))

    p.get_by_role("link", name="FAQ", exact=True).first.click()
    p.locator("#faq summary").first.click()
    print("faq", p.locator("#faq details[open]").count())
    size(360, 780)
    p.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    snap("home")
    p.get_by_role("button", name="Use dark mode").click()
    size(1280, 800)
    snap("desktop")
    p.set_default_timeout(60000)
    p.get_by_role("button", name="Try the voice copilot").click()
    p.wait_for_url("**/setup")
    for i, s in enumerate(["Doctor", "18–34", "Mira", "Zira", "Keep it brief"]):
        p.get_by_role("radio", name=s).first.click()
        p.get_by_role(
            "button", name="Continue" if i < 4 else "Open my workspace"
        ).click()
    p.wait_for_url("**/app")
    p.locator(".captions").wait_for()
    print("dashboard", p.locator(".captions").inner_text())
    snap("bot")
    p.get_by_role("button", name="Mute voice").click()

    def say(text):
        p.get_by_label("Message", exact=True).fill(text)
        p.get_by_role("button", name="Send", exact=True).click()
        p.wait_for_timeout(600)
        print(text, p.locator(".captions").inner_text(), flush=True)

    say("What medicine should I prescribe?")
    say("I have a cough for two days")
    assert "2 days" in p.locator(".captions").inner_text()
    assert "notice" in p.locator(".captions").inner_text()
    say("It started five days ago")
    p.locator("dialog[open]").wait_for()
    for width, height in [(1280, 800), (320, 568), (360, 780)]:
        size(width, height)
        assert p.locator(".noteBody").evaluate(
            '(e)=>e.scrollWidth<=e.clientWidth && [...e.querySelectorAll("article")].every(a=>a.clientWidth>200)'
        )
    snap("conflict")
    assert p.locator("dialog article.disputed").count() == 2
    assert not p.get_by_text("Submit for review").count()
    p.get_by_label("Edit Timeline").click()

    def fail_write():
        p.evaluate(
            """() => { const put=IDBObjectStore.prototype.put; IDBObjectStore.prototype.put=function(...args){ if(this.name==='drafts'){IDBObjectStore.prototype.put=put; throw Error('quota')}return put.apply(this,args)} }"""
        )

    fail_write()
    say("Two days ago")
    assert p.get_by_label("Message", exact=True).input_value() == "Two days ago"
    p.get_by_label("Retry save").click()
    p.wait_for_timeout(500)
    p.get_by_label("Case notes", exact=True).first.click()
    assert p.locator("dialog article.disputed").count() == 0
    snap("corrected")
    p.get_by_label("Close notes").click()
    say("How do I attach a photo?")
    snap("photo")
    size(360, 470)
    snap("keyboard")
    for w, h in [(360, 470), (320, 568), (1280, 800), (390, 844)]:
        size(w, h)
        assert p.locator(".lesson").evaluate(
            '(e)=>e.getBoundingClientRect().bottom<=document.querySelector(".captions").getBoundingClientRect().top'
        )
    p.get_by_label("Close guide").click()
    p.get_by_label("Light mode").click()
    p.get_by_label("Dark mode").wait_for()
    p.get_by_label("Attach photo").click(trial=True)
    # High contrast synthetic test chart, independent of theme and screenshots.
    chart = p.evaluate("""() => {
        const c = document.createElement('canvas')
        c.width = c.height = 512
        const g = c.getContext('2d')
        for (let x=0; x<512; x+=16) for (let y=0; y<512; y+=16) {
            g.fillStyle = (x+y)%32 ? '#fff' : '#111'
            g.fillRect(x,y,16,16)
        }
        return c.toDataURL().split(',')[1]
    }""")
    from base64 import b64decode

    p.get_by_label("Attach photo").set_input_files(
        {"name": "chart.png", "mimeType": "image/png", "buffer": b64decode(chart)}
    )
    p.locator(".pending img").wait_for(timeout=10000)
    fail_write()
    say("Visible mark on the form")
    assert p.locator(".pending img").count() == 1
    p.get_by_label("Retry save").click()
    p.locator(".pending img").wait_for(state="detached")
    p.reload()
    p.get_by_role("button", name="Case notes", exact=True).click()
    assert "Two days ago" in p.locator("dialog").inner_text()
    assert p.locator("dialog img").count() == 1
    p.locator(".notesActions button").click()
    say("What should the clinician verify?")
    p.get_by_role("button", name="Submit for review").wait_for(timeout=8000)
    snap("review")
    assert not errors, errors
    print("Doctor conversation passed")
    b.close()
