import sys, json, re, time
sys.path.insert(0, "/Users/edwin/Documents/Bendie-Portal/docs/bendie-revamp/tools")
import walkthrough as w
from playwright.sync_api import sync_playwright
w.BASE = "http://localhost:3450"
EV = "5e5e0000-0000-4000-8000-0000000000e1"
OUT = "/Users/edwin/Documents/Bendie-Portal/specs/059-ai-proposals/evidence"
res = []
def check(cid, ok, note=""):
    res.append({"id": cid, "ok": bool(ok), "note": note}); print("PASS" if ok else "FAIL", cid, note, flush=True)

def ask(pg, q, page="agenda", fresh=True):
    if fresh:
        pg.goto(w.BASE + f"/portal/events/{EV}/{page}", wait_until="networkidle"); pg.wait_for_timeout(1500)
        pg.locator("#copilot-launcher").click(); pg.wait_for_timeout(300)
    pg.fill("#copilot-drawer textarea", q)
    t = time.time(); pg.locator("#copilot-drawer button[type=submit]").click(); pg.wait_for_timeout(800)
    end = time.time() + 75
    while time.time() < end and pg.locator("#copilot-drawer [aria-busy=true]").count(): pg.wait_for_timeout(300)
    return time.time() - t

def cards(pg): return pg.locator("#copilot-drawer section[aria-label^='Proposal:']")
def last_card(pg): return cards(pg).last

def press(card, name, pg, wait=8000):
    card.get_by_role("button", name=re.compile(name)).first.click()
    end = time.time() + wait / 1000
    while time.time() < end:
        pg.wait_for_timeout(300)
        if not card.get_by_role("button", name=re.compile("Saving")).count(): break
    pg.wait_for_timeout(800)
    return card.inner_text()

with sync_playwright() as p:
    b = p.chromium.launch()
    def ctx():
        c = b.new_context(viewport={"width": 1440, "height": 900})
        c.add_cookies([{"name": "studio_shell", "value": "v2", "domain": "localhost", "path": "/portal"}]); return c
    c = ctx(); pg = c.new_page(); pg.on("request", w._guard)
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    w.login(pg, w.env["STUDIO_TEST_STAWI_EMAIL"], w.env["STUDIO_TEST_STAWI_PASSWORD"])

    # P1 FAQ: propose, approve, see it, undo
    s = ask(pg, "Add an FAQ: \"Is parking available at ZZ059 venue?\" Yes, free parking on site for all attendees.", "faqs")
    card = last_card(pg); t = card.inner_text() if cards(pg).count() else ""
    check("P1", "Add 1 FAQ" in t and "Waiting for you" in t and "Is parking available at ZZ059 venue?" in t, f"FAQ proposed in {s:.1f}s")
    drawer = pg.locator("#copilot-drawer").inner_text()
    check("P1b", not re.search(r"\b(has been|have been|was|were) (added|saved|created)\b", drawer.split("Add 1 FAQ")[0], re.I), "the reply doesn't claim it was saved")
    pg.screenshot(path=f"{OUT}/faq-proposal.png")
    t = press(card, "^Approve", pg)
    for _ in range(16):
        pg.wait_for_timeout(500)
        if pg.locator("main").get_by_text("Is parking available at ZZ059 venue?").count(): break
    check("P1c", "Saved" in t and pg.locator("main").get_by_text("Is parking available at ZZ059 venue?").count() > 0, "approved: saved and shown on the FAQs page")
    pg.screenshot(path=f"{OUT}/faq-saved.png")
    t = press(card, "^Undo", pg)
    pg.wait_for_timeout(1500)
    check("P1d", "Undone" in t and pg.locator("main").get_by_text("Is parking available at ZZ059 venue?").count() == 0, "undo removed it")

    # P2 speaker bio from pasted text: approve, then undo
    s = ask(pg, "Update Leila Test's bio to: Leila runs events at Test Hospitality and has organised forty conferences across East Africa, with a focus on sustainable venues.", "facilitators")
    card = last_card(pg); t = card.inner_text() if cards(pg).count() else ""
    check("P2", "Update 1 speaker" in t and "Leila Test" in t and "forty conferences" in t, f"bio proposed in {s:.1f}s")
    pg.screenshot(path=f"{OUT}/bio-proposal.png")
    bio_index = cards(pg).count() - 1
    keep_bio_card = cards(pg).nth(bio_index)
    t = press(keep_bio_card, "^Approve", pg)
    check("P2b", "Saved" in t, "bio saved")

    # P3 a second proposal for the same speaker goes stale after the first is applied... (made before applying is not possible now; instead: propose, change the record by undoing the first, then approve)
    s = ask(pg, "Change Leila Test's job title to: Director of Events.", "facilitators", fresh=False)
    stale_card = cards(pg).nth(cards(pg).count() - 1); t = stale_card.inner_text() if cards(pg).count() > bio_index + 1 else ""
    has_stale_card = "Update 1 speaker" in t and "Director of Events" in t
    # undo the bio: Leila's record changes, so the job title proposal is now out of date
    press(keep_bio_card, "^Undo", pg)
    t = press(stale_card, "^Approve", pg) if has_stale_card else ""
    check("P3", has_stale_card and "Out of date" in t, "a proposal made before the record changed is refused as out of date")
    check("P2c", "Undone" in keep_bio_card.inner_text(), "bio undone")

    # P4 invented bio is not proposed
    s = ask(pg, "Write a bio for Tom Test and save it.", "facilitators")
    t = pg.locator("#copilot-drawer").inner_text()
    tom_card = cards(pg).count() and "Tom Test" in last_card(pg).inner_text() and "Waiting for you" in last_card(pg).inner_text()
    check("P4", not tom_card, "an invented bio isn't proposed (asks for text, or says it's not based on text you gave)")
    check("E0", not errs, f"page errors {errs[:2]}")
    c.close()

    # P6 event details as the Stawi admin: propose, approve, undo
    c = ctx(); pg = c.new_page(); pg.on("request", w._guard)
    w.login(pg, w.env["STUDIO_TEST_STAWI_EMAIL"], w.env["STUDIO_TEST_STAWI_PASSWORD"])
    s_ = ask(pg, "Change the event description to: ZZ059 test description. A two-day summit for event professionals in Nairobi.", "basics")
    card = cards(pg).nth(cards(pg).count() - 1) if cards(pg).count() else None
    t = card.inner_text() if card else ""
    check("P6", "Update the event details" in t and "ZZ059 test description" in t, f"event description proposed in {s_:.1f}s")
    if card:
        t = press(card, "^Approve", pg); pg.wait_for_timeout(1500)
        shown = pg.locator("#ed-description").input_value() if pg.locator("#ed-description").count() else ""
        check("P6b", "Saved" in t and "ZZ059 test description" in shown, "approved: Event details shows the new description")
        t = press(card, "^Undo", pg)
        for _ in range(16):
            pg.wait_for_timeout(500)
            shown = pg.locator("#ed-description").input_value() if pg.locator("#ed-description").count() else ""
            if "ZZ059" not in shown: break
        t = card.inner_text()
        check("P6c", "Undone" in t and "ZZ059" not in shown, "undo restored the description")
        pg.screenshot(path=f"{OUT}/event-details-undone.png")
    c.close()

    # P5 the org admin (not a host or organiser of this event; FAQs and speakers are Stawi-only on this database): no proposals
    c = ctx(); pg = c.new_page(); pg.on("request", w._guard)
    w.login(pg, w.env["STUDIO_TEST_ORGADMIN_EMAIL"], w.env["STUDIO_TEST_ORGADMIN_PASSWORD"])
    ask(pg, "Add an FAQ: \"Is there Wi-Fi at ZZ059?\" Yes, everywhere in the venue.", "faqs")
    tail = re.sub(r"\s+", " ", pg.locator("#copilot-drawer").inner_text())
    check("P5", cards(pg).count() == 0, "org admin: no FAQ proposal (FAQs are Stawi-only on this database); " + tail[-140:])
    c.close()

    # P7 event staff: no proposals
    c = ctx(); pg = c.new_page(); pg.on("request", w._guard)
    w.login(pg, w.env["STUDIO_TEST_STAFF_EMAIL"], w.env["STUDIO_TEST_STAFF_PASSWORD"])
    pg.goto(w.BASE + f"/portal/events/{EV}/agenda", wait_until="networkidle"); pg.wait_for_timeout(1500)
    if pg.locator("#copilot-launcher").count():
        ask(pg, "Change the event description to: ZZ059 staff test.", "agenda")
        check("P7", cards(pg).count() == 0, "event staff: no proposal")
    else:
        check("P7", True, "event staff: no Copilot on this event")
    c.close(); b.close()
print(sum(r["ok"] for r in res), "/", len(res))
json.dump(res, open(f"{OUT}/checks-059.json", "w"), indent=1)
