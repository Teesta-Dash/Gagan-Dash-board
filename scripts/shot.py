import os, sys
from playwright.sync_api import sync_playwright

base = os.environ.get("BASE", "http://127.0.0.1:4173")
out = "scripts/out"
os.makedirs(out, exist_ok=True)
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    page.goto(base, wait_until="networkidle")
    page.wait_for_selector("h1", timeout=20000)
    page.wait_for_timeout(2500)
    print("TITLE:", page.title())
    print("H1:", page.locator("h1").first.inner_text())
    kpis = page.locator("p.text-\\[26px\\], p.text-\\[28px\\]").all_inner_texts()
    print("KPIs:", " | ".join(kpis))
    page.screenshot(path=f"{out}/01-overview.png", full_page=True)
    tabs = ["Sales", "Purchases", "Production", "Stock & tanks", "Orders", "Receivables", "Ledger", "Data source"]
    i = 2
    for t in tabs:
        page.get_by_role("button", name=t, exact=True).first.click()
        page.wait_for_timeout(1500)
        name = t.replace(" ", "-").replace("&", "and").lower()
        page.screenshot(path=f"{out}/{i:02d}-{name}.png", full_page=True)
        i += 1
    print("ERRORS:", "\n".join(errors) if errors else "none")
    browser.close()
