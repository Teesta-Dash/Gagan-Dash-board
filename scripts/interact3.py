import os
from playwright.sync_api import sync_playwright
base = "http://127.0.0.1:4173"
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(viewport={"width":1440,"height":1000})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base, wait_until="networkidle"); page.wait_for_selector("h1"); page.wait_for_timeout(1500)
    for m in ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov"]:
        page.get_by_role("button", name=m, exact=True).first.click()
        page.wait_for_timeout(1600)
        k = page.locator("p.text-\\[22px\\], p.text-\\[25px\\]").all_inner_texts()
        print(m, " | ".join(k[:5]))
    page.get_by_role("button", name="FY to date", exact=True).first.click(); page.wait_for_timeout(1500)
    page.get_by_role("button", name="Ledger", exact=True).first.click(); page.wait_for_timeout(800)
    page.get_by_placeholder("Search document, party, tanker, remark…").fill("rossari")
    page.wait_for_timeout(600)
    print("search rows:", page.locator("tbody tr").count())
    page.get_by_placeholder("Search document, party, tanker, remark…").fill("")
    page.wait_for_timeout(300)
    print("all rows on page:", page.locator("tbody tr").count())
    print("ERRORS:", errors or "none")
    b.close()
