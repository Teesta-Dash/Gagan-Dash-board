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

    # 1. period filter
    page.get_by_role("button", name="Sep", exact=True).first.click()
    page.wait_for_timeout(900)
    kpis = page.locator("p.text-\\[22px\\], p.text-\\[25px\\]").all_inner_texts()
    print("SEP KPIs:", " | ".join(kpis))
    page.screenshot(path=f"{out}/10-period-sep.png", full_page=False)

    # 2. reset
    page.get_by_role("button", name="FY to date", exact=True).first.click()
    page.wait_for_timeout(500)

    # 3. chart click -> selects month (click on the chart area of a month)
    svg = page.locator("svg").nth(5)
    box = svg.bounding_box()
    print("chart box:", box)
    page.mouse.click(box["x"] + box["width"] * 0.82, box["y"] + box["height"] * 0.5)
    page.wait_for_timeout(700)
    print("after chart click, showing:", page.locator("text=showing").first.inner_text())

    # 4. ledger search + sort + csv
    page.get_by_role("button", name="Ledger", exact=True).first.click()
    page.wait_for_timeout(900)
    page.get_by_placeholder("Search document, party, tanker, remark…").fill("rossari")
    page.wait_for_timeout(400)
    print("ledger search rows:", page.locator("text=rows").first.inner_text())
    page.get_by_role("button", name="CSV").first.click()
    page.wait_for_timeout(300)
    page.get_by_placeholder("Search document, party, tanker, remark…").fill("")
    page.wait_for_timeout(300)
    page.get_by_text("Qty (MT)").first.click()
    page.wait_for_timeout(300)
    first_qty = page.locator("tbody tr td:nth-child(5)").first.inner_text()
    print("sorted by qty desc, first row qty:", first_qty)

    # 5. mobile
    m = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    m.on("pageerror", lambda e: errors.append("MOBILE PAGEERROR " + str(e)))
    m.goto(base, wait_until="networkidle")
    m.wait_for_selector("h1", timeout=20000)
    m.wait_for_timeout(2000)
    m.screenshot(path=f"{out}/11-mobile-overview.png", full_page=False)
    m.get_by_role("button", name="Stock & tanks", exact=True).first.click()
    m.wait_for_timeout(1500)
    m.screenshot(path=f"{out}/12-mobile-stock.png", full_page=False)
    print("mobile horizontal overflow:", m.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"))

    print("ERRORS:", "\n".join(errors) if errors else "none")
    browser.close()
