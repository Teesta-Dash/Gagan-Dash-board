from playwright.sync_api import sync_playwright
base = "http://127.0.0.1:4173"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page(viewport={"width": 1440, "height": 1000})
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    page.goto(base, wait_until="domcontentloaded"); page.wait_for_selector("h1"); page.wait_for_timeout(1800)
    print("html class before:", page.evaluate("document.documentElement.className"))
    page.get_by_role("button", name="Switch to light theme").first.click()
    page.wait_for_timeout(900)
    print("html class after:", page.evaluate("document.documentElement.className"))
    print("stored:", page.evaluate("localStorage.getItem('gc-theme')"))
    print("body bg:", page.evaluate("getComputedStyle(document.body).backgroundColor"))
    print("panel bg:", page.evaluate("getComputedStyle(document.querySelector('.panel')).backgroundImage"))
    page.screenshot(path="scripts/out/20-light-overview.png", full_page=True)
    page.get_by_role("button", name="Stock & tanks", exact=True).first.click(); page.wait_for_timeout(1400)
    page.screenshot(path="scripts/out/21-light-stock.png", full_page=True)
    page.get_by_role("button", name="Sales", exact=True).first.click(); page.wait_for_timeout(1400)
    page.screenshot(path="scripts/out/22-light-sales.png", full_page=True)
    # reload keeps the choice
    page.reload(wait_until="domcontentloaded"); page.wait_for_selector("h1"); page.wait_for_timeout(1500)
    print("after reload:", page.evaluate("document.documentElement.className"), page.evaluate("localStorage.getItem('gc-theme')"))
    page.get_by_role("button", name="Switch to dark theme").first.click(); page.wait_for_timeout(900)
    print("back to dark:", page.evaluate("document.documentElement.className"))
    print("ERRORS:", "\n".join(errors) if errors else "none")
    b.close()
