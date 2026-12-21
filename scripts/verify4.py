from playwright.sync_api import sync_playwright
base="http://127.0.0.1:4173"
with sync_playwright() as p:
    b=p.chromium.launch(); page=b.new_page(viewport={"width":1440,"height":1000})
    page.goto(base, wait_until="domcontentloaded"); page.wait_for_selector("h1"); page.wait_for_timeout(2000)
    page.get_by_role("button", name="Sales", exact=True).first.click(); page.wait_for_timeout(1500)
    print("sales panels:", page.locator("h3").all_inner_texts())
    page.screenshot(path="scripts/out/42-sales.png", full_page=True)
    page.get_by_role("button", name="Ledger", exact=True).first.click(); page.wait_for_timeout(1200)
    print("ledger tabs:", page.locator("div.no-scrollbar button").all_inner_texts())
    page.screenshot(path="scripts/out/43-ledger.png", full_page=False)
    page.get_by_role("button", name="Receivables", exact=True).first.click(); page.wait_for_timeout(1200)
    print("receivables KPI:", page.locator("p.text-\\[22px\\], p.text-\\[25px\\]").all_inner_texts()[:2])
    b.close()
