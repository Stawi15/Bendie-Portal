"""072 T023: Teams read for staff only; org admin changes still work. Creates and removes 'ZZ072 test team'."""
import json, os, re, sys
os.environ["STUDIO_BASE_URL"] = "http://localhost:3450"
sys.path.insert(0, "docs/bendie-revamp/tools")
import walkthrough as w
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
BASE = w.BASE; T = "ZZ072 test team"; R = {}
env = {}
for line in open(".env.test.local").read().splitlines():
    m = re.match(r"^([A-Z0-9_]+)=(.*)$", line.strip())
    if m: env[m.group(1)] = m.group(2).strip().strip('"').strip("'")
def login(b, k):
    ctx = b.new_context(viewport={"width": 1440, "height": 900}); p = w.new_page(ctx)
    p.on("dialog", lambda d: d.accept())
    w.login(p, env[f"STUDIO_TEST_{k}_EMAIL"], env[f"STUDIO_TEST_{k}_PASSWORD"]); return ctx, p
def teams(p):
    p.goto(f"{BASE}/portal/teams"); p.wait_for_load_state("networkidle"); p.wait_for_timeout(2500)
    return p.locator("main").inner_text()
def row_btn(p, name):
    return p.get_by_role("button", name=re.compile(name + r".*" + T))
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx, p = login(b, "ORGADMIN")
    teams(p)
    p.get_by_role("button", name="Create team").first.click(); p.wait_for_timeout(600)
    p.locator('input[placeholder="Logistics Crew"]').fill(T)
    p.locator("div.fixed").get_by_role("button", name=re.compile("^Create")).last.click(); p.wait_for_timeout(2500)
    R["admin_created_team_listed"] = T in teams(p)
    row_btn(p, "Manage members").click(); p.wait_for_timeout(1500)
    p.locator('input[placeholder="Search organisation members..."]').fill("Staff"); p.wait_for_timeout(1500)
    p.get_by_role("button", name=re.compile(r"^Add$")).first.click(); p.wait_for_timeout(2000)
    R["admin_added_member"] = p.get_by_role("button", name=re.compile("Remove")).count() >= 1
    p.screenshot(path=f"{OUT}/org_admin_manage_members.png")
    p.get_by_role("button", name="Done").click(); p.wait_for_timeout(800)
    ctx.close()
    for role, k in (("org_staff", "STAFF"), ("event_organiser_attendee", "ORGANISER")):
        c2, p2 = login(b, k); body = teams(p2)
        R[f"{role}_sees_team"] = T in body
        R[f"{role}_manage_buttons"] = row_btn(p2, "Manage members").count() + row_btn(p2, "Delete").count()
        R[f"{role}_error"] = "Couldn" in body
        p2.screenshot(path=f"{OUT}/{role}_teams.png"); c2.close()
    ctx, p = login(b, "ORGADMIN"); teams(p)
    row_btn(p, "Manage members").click(); p.wait_for_timeout(1500)
    p.get_by_role("button", name=re.compile("Remove")).first.click(); p.wait_for_timeout(800)
    cd = p.locator("[data-confirm-dialog]")
    if cd.count(): cd.get_by_role("button").last.click(); p.wait_for_timeout(1500)
    p.get_by_role("button", name="Done").click(); p.wait_for_timeout(800)
    row_btn(p, "Delete").click(); p.wait_for_timeout(800)
    cd = p.locator("[data-confirm-dialog]")
    if cd.count(): cd.get_by_role("button").last.click()
    p.wait_for_timeout(2500)
    R["admin_deleted_team"] = T not in teams(p)
    p.goto(f"{BASE}/portal/activity-log"); p.wait_for_load_state("networkidle"); p.wait_for_timeout(2500)
    R["activity_mentions_test_team"] = len(re.findall(T, p.locator("main").inner_text()))
    p.screenshot(path=f"{OUT}/org_admin_activity.png")
    R["console_errors"] = list(w.CONSOLE)[:8]
    ctx.close(); b.close()
json.dump(R, open(f"{OUT}/results.json", "w"), indent=2); print(json.dumps(R, indent=1))
