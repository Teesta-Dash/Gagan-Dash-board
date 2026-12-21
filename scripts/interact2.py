import os
from playwright.sync_api import sync_playwright

base = os.environ.get("BASE", "http://127.0.0.1:4173")
out = "scripts/out"
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    page.goto(base, wait_until="networkidle")
    page.wait_for_selector("h1", timeout=20000)
    page.wait_for_timeout(1800)

    # chart hit-rect click -> selects month
    rects = page.locator('rect[fill="transparent"]')
    print("hit rects:", rects.count())
    rects.nth(6).click()
    page.wait_for_timeout(800)
    print("after chart click:", page.locator("text=showing").first.inner_text())
    kpis = page.locator("p.text-\\[22px\\], p.text-\\[25px\\]").all_inner_texts()
    print("KPIs:", " | ".join(kpis))
    # click again to reset
    rects.nth(6).click()
    page.wait_for_timeout(600)
    print("after second click:", page.locator("text=showing").first.inner_text())

    # ledger search count
    page.get_by_role("button", name="Ledger", exact=True).first.click()
    page.wait_for_timeout(800)
    page.get_by_placeholder("Search document, party, tanker, remark…").fill("rossari")
    page.wait_for_timeout(500)
    print("search rows label:", page.locator("span.font-mono.text-\\[11px\\].text-fog-500").first.inner_text())
    page.get_by_placeholder("Search document, party, tanker, remark…").fill("")
    page.wait_for_timeout(300)
    # switch register tabs
    page.get_by_role("button", name="Acid 98% movements").first.click()
    page.wait_for_timeout(600)
    print("acid rows:", page.locator("span.font-mono.text-\\[11px\\].text-fog-500").first.inner_text())
    page.screenshot(path=f"{out}/13-ledger-acid.png", full_page=False)

    # upload the same workbook through the file input
    inputs = page.locator('input[type="file"]')
    print("file inputs:", inputs.count())
    inputs.first.set_input_files("1797572732619_pwymrxap5.xls")
    page.wait_for_timeout(2500)
    print("after upload h1:", page.locator("h1").first.inner_text())
    print("uploaded badge:", page.locator("text=uploaded").count())
    kpis = page.locator("p.text-\\[22px\\], p.text-\\[25px\\]").all_inner_texts()
    print("KPIs after upload:", " | ".join(kpis))
    print("ERRORS:", "\n".join(errors) if errors else "none")
    browser.close()
