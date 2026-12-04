"""Before/after measurements for the Studio 2.0 pilot (Feature 049b; doc 38 "How baselines will be measured").

    <venv>/bin/python docs/bendie-revamp/tools/baseline.py --base http://localhost:3450 --out DIR [--runs 5]

Run against a PRODUCTION build (`next build` + `next start`) pointed at the TEST project. Both
layouts (current = v1, Studio 2.0 = v2), as the org admin of Studio Test Org (the Summit's creator;
the organisation must be in the Studio 2.0 pilot). Writes DIR/baseline.json and DIR/baseline.md.

Measures:
  * J1 create an event: seconds from "New event" to landing in the new event, plus clicks / typed
    fields / choices, from the script itself. Each run creates a real Bendie-only "ZZ049b" event,
    removed afterwards by cleanup_test_event.py (test project only).
  * J8 readiness review: seconds from opening the event's Overview to its readiness being shown.
  * Page speed on 8 pages: load (navigation to network idle), LCP and CLS (PerformanceObserver).
  * Accessibility: axe-core serious + critical violations per page (one run; it's deterministic).
Medians over --runs. Times on one laptop are for comparing the two layouts, not absolute targets.
"""
import argparse, json, re, statistics, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import walkthrough as w
from cleanup_test_event import delete_test_events
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
AXE = ROOT / "node_modules/axe-core/axe.min.js"
SUM = w.EVENTS["summit"]
TESTER = "a8f27084-53ad-4779-9379-72d5e820664c"
ORG = "5e5e0000-0000-4000-8000-000000000001"
ORGADMIN_ID = "c4a67051-d469-4997-bd13-ecae40f04b71"
PAGES = {
    "Home": "/portal",
    "Events": "/portal/events",
    "Event overview": f"/portal/events/{SUM}/dashboard",
    "Event details": f"/portal/events/{SUM}/basics",
    "Speakers": f"/portal/events/{SUM}/facilitators",
    "Agenda": f"/portal/events/{SUM}/agenda",
    "Attendees": f"/portal/events/{SUM}/members",
    "Participants (Planner)": f"/portal/events/{TESTER}/planner-people",
}
VITALS = """
window.__lcp = 0; window.__cls = 0;
try {
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = Math.max(window.__lcp, e.startTime); }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
} catch (e) {}
"""
# The current layout's one-time Studio 2.0 invitation would add noise to every v1 page: dismissed.
NO_INVITE = f"try {{ localStorage.setItem('bendie.studio2.invite.dismissed.{ORGADMIN_ID}.{ORG}', '1') }} catch (e) {{}}"


def context(b, shell):
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, timezone_id="Africa/Nairobi")
    ctx.add_cookies([{"name": "studio_shell", "value": shell, "domain": "localhost", "path": "/portal"}])
    ctx.add_init_script(VITALS)
    ctx.add_init_script(NO_INVITE)
    pg = ctx.new_page(); pg.on("request", w._guard)
    w.login(pg, w.env["STUDIO_TEST_ORGADMIN_EMAIL"], w.env["STUDIO_TEST_ORGADMIN_PASSWORD"])
    return ctx, pg


def j1(pg, shell, run):
    """Create an event; returns (seconds, counts, event id)."""
    name = f"ZZ049b J1 {shell} {run}"
    clicks = fields = choices = 0
    pg.goto(w.BASE + "/portal/events"); pg.wait_for_load_state("networkidle")
    t0 = time.perf_counter()
    pg.get_by_role("button", name=re.compile("^\\s*(add\\s*)?New Event$", re.I)).first.click(); clicks += 1
    if shell == "v2":
        sheet = pg.get_by_role("dialog", name="New event"); sheet.wait_for()
        if sheet.get_by_role("button", name="Discard draft").count(): sheet.get_by_role("button", name="Discard draft").click()
        sheet.get_by_label("Event name").fill(name); fields += 1
        sheet.get_by_label("Starts").fill("2027-06-01"); fields += 1
        sheet.get_by_label("Ends").fill("2027-06-02"); fields += 1
        bendie = sheet.get_by_role("radio", name="Bendie", exact=True)
        if bendie.count() and bendie.get_attribute("aria-checked") != "true": bendie.click(); clicks += 1; choices += 1
        sheet.get_by_role("button", name="Create event").click(); clicks += 1
    else:
        if pg.get_by_role("button", name="Discard draft").count(): pg.get_by_role("button", name="Discard draft").click()
        pg.locator("#ce-name").fill(name); fields += 1
        pg.locator("#ce-start").fill("2027-06-01"); fields += 1
        pg.locator("#ce-end").fill("2027-06-02"); fields += 1
        while True:
            if pg.get_by_role("radiogroup", name="Products").count():
                opt = pg.get_by_role("radio", name=re.compile("^Bendie\\b"))
                if opt.first.get_attribute("aria-checked") != "true": opt.first.click(); clicks += 1
                choices += 1
            if pg.get_by_role("button", name="Skip for now").count():
                pg.get_by_role("button", name="Skip for now").click(); clicks += 1; choices += 1
            elif pg.get_by_role("button", name="Create event").count():
                pg.get_by_role("button", name="Create event").click(); clicks += 1; break
            else:
                pg.get_by_role("button", name="Continue", exact=True).click(); clicks += 1
            pg.wait_for_timeout(150)
    pg.wait_for_url(re.compile(r".*/portal/events/[0-9a-f-]{36}/.*"), timeout=60000)
    eid = re.search(r"/portal/events/([0-9a-f-]{36})/", pg.url).group(1)
    pg.wait_for_load_state("networkidle")
    return time.perf_counter() - t0, {"clicks": clicks, "fields": fields, "choices": choices}, eid


def j8(pg, shell):
    t0 = time.perf_counter()
    pg.goto(w.BASE + f"/portal/events/{SUM}/dashboard")
    if shell == "v2":
        pg.get_by_role("button", name="Check again").wait_for(timeout=60000)
    else:
        pg.get_by_text(re.compile(r"Required\s*·\s*\d+ of \d+ done")).wait_for(timeout=60000)
    return time.perf_counter() - t0


def page_speed(pg, path):
    t0 = time.perf_counter()
    pg.goto(w.BASE + path, wait_until="networkidle", timeout=60000)
    load = time.perf_counter() - t0
    pg.wait_for_timeout(1000)
    lcp, cls = pg.evaluate("[window.__lcp || 0, window.__cls || 0]")
    return {"load_s": round(load, 2), "lcp_ms": round(lcp), "cls": round(cls, 3)}


def axe(pg, path):
    pg.goto(w.BASE + path, wait_until="networkidle", timeout=60000); pg.wait_for_timeout(1500)
    pg.add_script_tag(path=str(AXE))
    res = pg.evaluate("async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }))")
    bad = [v for v in res if v["impact"] in ("serious", "critical")]
    return {"serious_critical": sum(v["nodes"] for v in bad), "rules": sorted({v["id"] for v in bad})}


def med(xs):
    xs = [x for x in xs if x is not None]
    return round(statistics.median(xs), 2) if xs else None


def main():
    a = argparse.ArgumentParser(); a.add_argument("--base", required=True); a.add_argument("--out", required=True); a.add_argument("--runs", type=int, default=5)
    args = a.parse_args(); w.BASE = args.base; out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    result = {"generated": time.strftime("%Y-%m-%d %H:%M"), "base": args.base, "runs": args.runs, "environment": "TEST (synthetic data), production build", "layouts": {}}
    created = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        try:
            for shell in ("v1", "v2"):
                r = {"J1": [], "J1_counts": None, "J8": [], "pages": {k: [] for k in PAGES}, "axe": {}}
                ctx, pg = context(b, shell)
                for i in range(args.runs):
                    secs, counts, eid = j1(pg, shell, i + 1); created.append(eid)
                    r["J1"].append(round(secs, 2)); r["J1_counts"] = counts
                    delete_test_events([eid]); created.remove(eid)
                    r["J8"].append(round(j8(pg, shell), 2))
                    print(f"{shell} run {i + 1}: J1 {secs:.1f}s, J8 {r['J8'][-1]}s", flush=True)
                for name, path in PAGES.items():
                    for i in range(args.runs):
                        r["pages"][name].append(page_speed(pg, path))
                    r["axe"][name] = axe(pg, path)
                    print(f"{shell} {name}: {r['pages'][name][-1]} axe {r['axe'][name]['serious_critical']}", flush=True)
                ctx.close()
                result["layouts"][shell] = r
        finally:
            if created:
                delete_test_events(created)
            b.close()
    (out / "baseline.json").write_text(json.dumps(result, indent=2))
    # Report
    L = result["layouts"]
    lines = [f"# Studio 2.0 pilot: before/after ({result['generated']})", "", f"{result['environment']}. Median of {args.runs} runs, org admin, 1440×900. Current layout = v1, Studio 2.0 = v2.", "",
             "## Journeys", "", "| Journey | Current layout | Studio 2.0 | Change |", "|---|---|---|---|"]
    def row(label, v1, v2, unit="s"):
        ch = f"{(v2 - v1) / v1 * 100:+.0f}%" if v1 and v2 is not None else "—"
        lines.append(f"| {label} | {v1}{unit} | {v2}{unit} | {ch} |")
    row("J1 Create an event (to landing in it)", med(L["v1"]["J1"]), med(L["v2"]["J1"]))
    c1, c2 = L["v1"]["J1_counts"], L["v2"]["J1_counts"]
    lines.append(f"| J1 clicks / typed fields / choices | {c1['clicks']} / {c1['fields']} / {c1['choices']} | {c2['clicks']} / {c2['fields']} / {c2['choices']} | — |")
    row("J8 Readiness shown (from opening the Overview)", med(L["v1"]["J8"]), med(L["v2"]["J8"]))
    lines += ["", "## Pages", "", "| Page | Load v1 → v2 (s) | LCP v1 → v2 (ms) | CLS v1 → v2 | axe serious+critical v1 → v2 |", "|---|---|---|---|---|"]
    for name in PAGES:
        g = lambda s, k: med([x[k] for x in L[s]["pages"][name]])
        lines.append(f"| {name} | {g('v1','load_s')} → {g('v2','load_s')} | {g('v1','lcp_ms')} → {g('v2','lcp_ms')} | {g('v1','cls')} → {g('v2','cls')} | {L['v1']['axe'][name]['serious_critical']} → {L['v2']['axe'][name]['serious_critical']} |")
    lines += ["", "axe rules found (serious/critical):", ""]
    for s in ("v1", "v2"):
        rules = sorted({r for n in PAGES for r in L[s]["axe"][n]["rules"]})
        lines.append(f"- {'Current layout' if s == 'v1' else 'Studio 2.0'}: {', '.join(rules) if rules else 'none'}")
    (out / "baseline.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
