"""072 browser checks (T010, T013, T015, T021, T023) against :3450 on TEST. Never prints secrets."""
import json, os, re, struct, sys, time, zlib
os.environ["STUDIO_BASE_URL"] = "http://localhost:3450"
sys.path.insert(0, "docs/bendie-revamp/tools")
import walkthrough as w
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
EV = "5e5e0000-0000-4000-8000-0000000000e1"
BASE = w.BASE
env = {}
for line in open(".env.test.local").read().splitlines():
    m = re.match(r"^([A-Z0-9_]+)=(.*)$", line.strip())
    if m: env[m.group(1)] = m.group(2).strip().strip('"').strip("'")

def png(path):
    raw = b"\x00\xff\x80\x00"
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    open(path, "wb").write(data)
    return path

R = {}
def rec(role, k, v): R.setdefault(role, {})[k] = v

def shot(page, role, name): page.screenshot(path=f"{OUT}/{role}_{name}.png")

def nav_checks(page, role):
    page.goto(f"{BASE}/portal"); page.wait_for_load_state("networkidle"); page.wait_for_timeout(2500)
    rec(role, "sidebar_activity", page.locator('nav[aria-label="Organisation"] a', has_text="Activity").count())
    rec(role, "sidebar_library", page.locator('nav[aria-label="Organisation"] a', has_text="Library").count())
    rec(role, "header_bell", page.locator('button[aria-label="Recent activity"]').count())
    page.keyboard.press("Meta+k"); page.wait_for_timeout(800)
    page.keyboard.type("activity"); page.wait_for_timeout(1200)
    opts = page.locator('[role="dialog"][aria-label="Search or jump to"] [role="option"]').all_inner_texts()
    rec(role, "palette_activity_option", sum(1 for o in opts if "Activity" in [l.strip() for l in o.splitlines()]))
    page.keyboard.press("Escape"); page.wait_for_timeout(400)
    page.keyboard.press("Meta+k"); page.wait_for_timeout(800)
    page.keyboard.type("library"); page.wait_for_timeout(1200)
    opts = page.locator('[role="dialog"][aria-label="Search or jump to"] [role="option"]').all_inner_texts()
    rec(role, "palette_library_option", sum(1 for o in opts if "Library" in [l.strip() for l in o.splitlines()]))
    page.keyboard.press("Escape")
    shot(page, role, "home")

def activity_page(page, role, audit_requests):
    audit_requests.clear()
    page.goto(f"{BASE}/portal/activity-log"); page.wait_for_load_state("networkidle"); page.wait_for_timeout(2500)
    body = page.locator("main").inner_text()
    rec(role, "activity_admin_note", "Only organisation admins can see this" in body)
    rec(role, "activity_audit_log_requests", len(audit_requests))
    rec(role, "activity_mentions_zz072", len(re.findall(r"zz072", body)))
    shot(page, role, "activity")
    return body

def library(page, role, upload=None):
    page.goto(f"{BASE}/portal/assets"); page.wait_for_load_state("networkidle"); page.wait_for_timeout(2500)
    body = page.locator("main").inner_text()
    rec(role, "library_stawi_note", "managed by Stawi" in body)
    rec(role, "library_upload_button", page.get_by_role("button", name=re.compile("Upload images")).count())
    rec(role, "library_no_organisation_screen", "No organisation yet" in body)
    rec(role, "library_short_subtitle", "Upload them here" not in body)
    rec(role, "library_access_note", "Only organisation admins and event organisers can use the Library" in body)
    if "Only organisation admins and event organisers" in body: upload = None
    if upload and "No organisation yet" not in body:
        page.locator('input[type="file"][accept="image/*"]').first.set_input_files(upload)
        page.wait_for_timeout(4000)
        page.wait_for_load_state("networkidle")
    names = page.locator("main").inner_text()
    rec(role, "library_zz072_images", len(set(re.findall(r"zz072-[a-z_]+\.png", names))))
    rec(role, "library_delete_buttons", page.get_by_role("button", name=re.compile(r"^Delete")).count())
    shot(page, role, "library")

def picker(page, role, label, open_steps, upload=None):
    try:
        open_steps()
        page.wait_for_timeout(800)
        modal = page.locator("h2", has_text="Select an Asset")
        modal.wait_for(timeout=8000)
        page.wait_for_timeout(2500)
        box = page.locator("div.fixed", has=page.locator("h2", has_text="Select an Asset")).last
        if upload:
            box.locator('input[type="file"]').set_input_files(upload)
            page.wait_for_timeout(4000)
        tiles = box.locator("button[title]")
        n = tiles.count()
        ok = False
        if n:
            tiles.first.click(); page.wait_for_timeout(600)
            ok = page.locator("h2", has_text="Select an Asset").count() == 0
        rec(role, f"picker_{label}", {"images_listed": n, "picked": ok, "uploaded": bool(upload)})
        shot(page, role, f"picker_{label}")
    except Exception as e:
        rec(role, f"picker_{label}", {"error": str(e)[:160]})
        shot(page, role, f"picker_{label}_error")

def ev(page, section):
    page.goto(f"{BASE}/portal/events/{EV}/{section}"); page.wait_for_load_state("networkidle"); page.wait_for_timeout(2500)

def run_pickers(page, role, upload_first):
    def act():
        ev(page, "activities"); page.get_by_role("button", name=re.compile("Add Activity")).first.click(); page.wait_for_timeout(800)
        page.get_by_role("button", name=re.compile("Browse Assets")).first.click()
    picker(page, role, "activities", act, upload=upload_first)
    def exc():
        ev(page, "excursions")
        page.get_by_role("button", name=re.compile("New Category")).first.click(); page.wait_for_timeout(600)
        page.locator('input[placeholder="Restaurants"]').fill("ZZ072 check")
        page.get_by_role("button", name=re.compile("^Add Category")).click(); page.wait_for_timeout(2500)
        page.get_by_text("ZZ072 check").first.click(); page.wait_for_timeout(800)
        page.get_by_role("button", name=re.compile("Add Excursion")).first.click(); page.wait_for_timeout(800)
        page.get_by_role("button", name=re.compile("Browse Assets")).first.click()
    picker(page, role, "excursions", exc)
    # clean up the test category (delete through the app)
    try:
        ev(page, "excursions")
        row = page.locator("div", has=page.get_by_text("ZZ072 check")).filter(has=page.get_by_role("button", name="Delete")).last
        row.get_by_role("button", name="Delete").click(); page.wait_for_timeout(700)
        page.locator("[data-confirm-dialog]").get_by_role("button", name=re.compile("Confirm|Delete")).last.click(); page.wait_for_timeout(2000)
        ev(page, "excursions"); rec(role, "excursion_test_category_removed", page.get_by_text("ZZ072 check").count() == 0)
    except Exception as e:
        rec(role, "excursion_test_category_removed", "error: " + str(e)[:120])
    for label, section, btn in (("expo", "expo", "Add exhibitor or sponsor"), ("news", "news", "Add article"), ("event_photos", "event-photos", "Add photo")):
        def open_(section=section, btn=btn):
            ev(page, section); page.get_by_role("button", name=re.compile(btn)).first.click(); page.wait_for_timeout(1200)
            page.get_by_role("button", name=re.compile("Browse Assets")).first.click()
        picker(page, role, label, open_)
    def appearance():
        ev(page, "hero"); page.get_by_role("button", name=re.compile("Choose")).first.click()
    picker(page, role, "app_appearance", appearance)

with sync_playwright() as p:
    b = p.chromium.launch()
    for role, ek, pk in (("org_admin", "STUDIO_TEST_ORGADMIN_EMAIL", "STUDIO_TEST_ORGADMIN_PASSWORD"),
                         ("org_staff", "STUDIO_TEST_STAFF_EMAIL", "STUDIO_TEST_STAFF_PASSWORD"),
                         ("event_organiser", "STUDIO_TEST_ORGANISER_EMAIL", "STUDIO_TEST_ORGANISER_PASSWORD")):
        if os.environ.get("ONLY_ROLES") and role not in os.environ["ONLY_ROLES"].split(","): continue
        ctx = b.new_context(viewport={"width": 1440, "height": 900})
        page = w.new_page(ctx)
        page.on("dialog", lambda d: d.accept())
        audit = []
        page.on("request", lambda r, audit=audit: audit.append(1) if "organization_audit_log" in r.url else None)
        w.login(page, env[ek], env[pk])
        nav_checks(page, role)
        library(page, role, upload=png(f"{OUT}/zz072-{role}.png"))
        activity_page(page, role, audit)
        if role == "org_admin":
            picker(page, role, "news_pick", lambda: (ev(page, "news"), page.get_by_role("button", name=re.compile("Add article")).first.click(), page.wait_for_timeout(1200), page.get_by_role("button", name=re.compile("Browse Assets")).first.click()))
        if role == "event_organiser" and os.environ.get("ORGANISER_PICKERS"):
            run_pickers(page, role, upload_first=png(f"{OUT}/zz072-event_organiser_picker.png"))
        if role == "org_staff":
            page.goto(f"{BASE}/portal/teams"); page.wait_for_load_state("networkidle"); page.wait_for_timeout(2000)
            rec(role, "teams_page_error", "Couldn" in page.locator("main").inner_text())
            shot(page, role, "teams")
        rec(role, "console_errors", [c for c in w.CONSOLE][:8]); w.CONSOLE.clear()
        ctx.close()
    # T013 + T015: org admin deletes the test images, then checks Activity
    ctx = b.new_context(viewport={"width": 1440, "height": 900}); page = w.new_page(ctx)
    page.on("dialog", lambda d: d.accept())
    w.login(page, env["STUDIO_TEST_ORGADMIN_EMAIL"], env["STUDIO_TEST_ORGADMIN_PASSWORD"])
    page.goto(f"{BASE}/portal/assets"); page.wait_for_load_state("networkidle"); page.wait_for_timeout(2500)
    deleted = 0
    for _ in range(10):
        btn = page.get_by_role("button", name=re.compile(r"^Delete\s+zz072"))
        if btn.count() == 0: break
        btn.first.click(); page.wait_for_timeout(700)
        page.locator("[data-confirm-dialog]").get_by_role("button", name=re.compile("Confirm|Delete")).last.click()
        page.wait_for_timeout(2500); deleted += 1
    page.reload(); page.wait_for_load_state("networkidle"); page.wait_for_timeout(2000)
    rec("cleanup", "deleted_via_app", deleted)
    rec("cleanup", "zz072_left_in_library", len(re.findall(r"zz072", page.locator("main").inner_text())))
    shot(page, "cleanup", "library_after_delete")
    page.goto(f"{BASE}/portal/activity-log"); page.wait_for_load_state("networkidle"); page.wait_for_timeout(2500)
    txt = page.locator("main").inner_text()
    rec("cleanup", "activity_lines_mentioning_zz072", len(re.findall(r"zz072", txt)))
    shot(page, "cleanup", "activity_after")
    ctx.close(); b.close()

json.dump(R, open(f"{OUT}/results.json", "w"), indent=2)
print(json.dumps(R, indent=1))
