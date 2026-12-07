import sys, re, json, time
sys.path.insert(0, "/Users/edwin/Documents/Bendie-Portal/docs/bendie-revamp/tools")
import walkthrough as w
from playwright.sync_api import sync_playwright
w.BASE = "http://localhost:3450"; EV = "5e5e0000-0000-4000-8000-0000000000e1"
OUT = "/Users/edwin/Documents/Bendie-Portal/specs/061-organiser-content-rights/evidence"
res = []
def check(cid, ok, note=""): res.append({"id": cid, "ok": bool(ok), "note": note}); print("PASS" if ok else "FAIL", cid, note, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={"width": 1440, "height": 900})
    c.add_cookies([{"name": "studio_shell", "value": "v2", "domain": "localhost", "path": "/portal"}])
    pg = c.new_page(); pg.on("request", w._guard)
    w.login(pg, w.env["STUDIO_TEST_ORGADMIN_EMAIL"], w.env["STUDIO_TEST_ORGADMIN_PASSWORD"])
    pg.goto(w.BASE + f"/portal/events/{EV}/basics", wait_until="networkidle"); pg.wait_for_timeout(1500)
    pg.locator("#copilot-launcher").click(); pg.fill("#copilot-drawer textarea", "Change the event description to: ZZ061 organiser description. A two-day summit for event professionals in Nairobi.")
    t = time.time(); pg.locator("#copilot-drawer button[type=submit]").click()
    card = pg.locator("#copilot-drawer section[aria-label^='Proposal:']")
    for _ in range(150):
        pg.wait_for_timeout(500)
        if card.count() or pg.locator("#copilot-drawer [role=alert]").count(): break
    txt = card.first.inner_text() if card.count() else ""
    print("DRAWER:", re.sub(r"\s+", " ", pg.locator("#copilot-drawer").inner_text())[-400:])
    check("P6", "Update the event details" in txt and "ZZ061 organiser description" in txt, f"org admin: event description proposed in {time.time()-t:.1f}s")
    if card.count():
        card.first.get_by_role("button", name=re.compile("^Approve")).click()
        for _ in range(20):
            pg.wait_for_timeout(500)
            if "ZZ061" in (pg.locator("#ed-description").input_value() if pg.locator("#ed-description").count() else ""): break
        check("P6b", "Saved" in card.first.inner_text() and "ZZ061" in pg.locator("#ed-description").input_value(), "approved: Event details shows it")
        card.first.get_by_role("button", name=re.compile("^Undo")).click()
        for _ in range(20):
            pg.wait_for_timeout(500)
            if "ZZ061" not in pg.locator("#ed-description").input_value(): break
        check("P6c", "Undone" in card.first.inner_text() and "ZZ061" not in pg.locator("#ed-description").input_value(), "undo restored it")
        pg.screenshot(path=f"{OUT}/org-admin-event-details-undone.png")
    b.close()
r = json.load(open(f"{OUT}/checks-061.json")); r += res; json.dump(r, open(f"{OUT}/checks-061.json", "w"), indent=1)
