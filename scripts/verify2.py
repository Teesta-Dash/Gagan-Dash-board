from playwright.sync_api import sync_playwright
base="http://127.0.0.1:4173"; errors=[]
with sync_playwright() as p:
    b=p.chromium.launch(); page=b.new_page(viewport={"width":1440,"height":1000})
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR "+str(e)))
    page.goto(base, wait_until="domcontentloaded"); page.wait_for_selector("h1", timeout=30000); page.wait_for_timeout(2500)
    print("HEADER:", page.locator("header p").first.inner_text())
    kpis=page.locator("p.text-\\[22px\\], p.text-\\[25px\\]").all_inner_texts()
    print("KPIs:", " | ".join(kpis))
    print("period chips:", page.locator("button.rounded-full").all_inner_texts())
    page.screenshot(path="scripts/out/30-overview.png", full_page=True)
    for t,name in [("Sales","31-sales"),("Purchases","32-purchases"),("Production","33-production"),("Stock & tanks","34-stock"),("Orders","35-orders"),("Data source","36-source")]:
        page.get_by_role("button", name=t, exact=True).first.click(); page.wait_for_timeout(1600)
        k=page.locator("p.text-\\[22px\\], p.text-\\[25px\\]").all_inner_texts()
        print(t, "KPIs:", " | ".join(k))
        page.screenshot(path=f"scripts/out/{name}.png", full_page=True)
    print("ERRORS:", "\n".join(errors) if errors else "none")
    b.close()
