from playwright.sync_api import sync_playwright
base="http://127.0.0.1:4173"; errors=[]
with sync_playwright() as p:
    b=p.chromium.launch(); page=b.new_page(viewport={"width":1440,"height":1000})
    page.on("pageerror", lambda e: errors.append("PAGEERROR "+str(e)))
    page.goto(base, wait_until="domcontentloaded"); page.wait_for_selector("h1"); page.wait_for_timeout(2200)
    page.get_by_role("button", name="Data source", exact=True).first.click(); page.wait_for_timeout(1500)
    tiles = page.locator("div.rounded-xl.border p.tabular").all_inner_texts()
    print("tiles:", tiles)
    rows = page.locator("tbody tr").all_inner_texts()
    diffs = [r for r in rows if "match" not in r]
    print("rows on page:", len(rows), "non-matching:", len(diffs))
    for r in diffs[:8]: print("   ", " | ".join(r.split("\t")))
    page.screenshot(path="scripts/out/40-source-checks.png", full_page=False)
    # orders table columns
    page.get_by_role("button", name="Orders", exact=True).first.click(); page.wait_for_timeout(1400)
    print("order table headers:", page.locator("thead th").all_inner_texts())
    # stock panel
    page.get_by_role("button", name="Stock & tanks", exact=True).first.click(); page.wait_for_timeout(1500)
    print("stock conversion text:", page.locator("text=Conversion (LABSA ÷ LAB)").count())
    page.screenshot(path="scripts/out/41-stock.png", full_page=True)
    # theme persistence
    page.get_by_role("button", name="Switch to light theme").first.click(); page.wait_for_timeout(600)
    print("class after toggle:", page.evaluate("document.documentElement.className"))
    page.reload(wait_until="domcontentloaded"); page.wait_for_selector("h1"); page.wait_for_timeout(1800)
    print("class after reload:", page.evaluate("document.documentElement.className"))
    print("button label now:", page.get_by_role("button", name="Switch to dark theme").count())
    page.get_by_role("button", name="Switch to dark theme").first.click(); page.wait_for_timeout(500)
    print("class after toggling back:", page.evaluate("document.documentElement.className"))
    print("ERRORS:", errors or "none")
    b.close()
