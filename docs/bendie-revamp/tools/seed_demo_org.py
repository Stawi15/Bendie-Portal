"""Feature 065: create "Bendie Demo Org" with sample events on the TEST environment, for testers.

    <venv>/bin/python docs/bendie-revamp/tools/seed_demo_org.py [--base http://localhost:3450]

Everything goes through the app's own routes (organisation and event creation, as the test
platform admin) and the database's access rules (speakers, sessions and FAQs, with that admin's
own sign-in). No service-role key is used. Safe to re-run: the organisation and each event are reused if they exist, and an event that already has speakers is left alone.

Guards: .env.test.local must point at the Bendie TEST project, and the running app must too
(walkthrough._guard aborts on any request to a production project).
"""
import argparse, json, sys, urllib.error, urllib.request, uuid
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import walkthrough as w  # noqa: E402  (reads .env.test.local, has the production guard)
from playwright.sync_api import sync_playwright  # noqa: E402

TEST_REFS = {"baqivpboykobrqlxxoph"}
ORG_NAME = "Bendie Demo Org"
TZ = "Africa/Nairobi"

EVENTS = [
    {
        "name": "Nairobi Tech Summit 2027", "location": "KICC, Nairobi", "start": "2027-03-16", "days": 2, "products": ["bendie", "planner"],
        "description": "Two days of talks and workshops on technology in East Africa, for founders, engineers and investors.",
        "speakers": [
            ("Amina Otieno", "Chief Technology Officer", "Savanna Pay", "Amina leads engineering at Savanna Pay, a payments company serving 2 million merchants."),
            ("David Kariuki", "Founder", "Shamba Data", "David founded Shamba Data, which gives farmers weather and price forecasts by SMS."),
            ("Grace Wanjiru", "Partner", "Rift Ventures", "Grace invests in early-stage technology companies across East Africa."),
            ("Peter Mwangi", "Head of Cloud", "Lakeside Systems", "Peter runs cloud infrastructure for banks and insurers in the region."),
        ],
        "sessions": [
            (0, "08:00", "09:00", "Registration and breakfast", "Foyer", "meal", None),
            (0, "09:00", "09:45", "Opening keynote: building for the next billion", "Main hall", "session", 0),
            (0, "10:00", "11:00", "Panel: funding in 2027", "Main hall", "session", 2),
            (0, "11:00", "11:30", "Coffee break", "Foyer", "break", None),
            (0, "11:30", "12:30", "Workshop: payments that work offline", "Room 2", "session", 0),
            (1, "09:00", "10:00", "Data for farmers: what we learned", "Main hall", "session", 1),
            (1, "10:15", "11:15", "Running cloud for regulated industries", "Room 2", "session", 3),
            (1, "16:00", "17:00", "Closing and networking", "Gardens", "ceremony", None),
        ],
        "faqs": [
            ("General", "Where do I collect my badge?", "At the registration desk in the KICC foyer, from 08:00 on both days."),
            ("General", "Is there Wi-Fi?", "Yes. The network name and password are on the back of your badge."),
            ("Travel", "Is parking available?", "Yes, in the KICC car park. Show your badge at the gate."),
            ("Food", "Are meals included?", "Breakfast, lunch and coffee breaks are included on both days."),
        ],
    },
    {
        "name": "Mombasa Leadership Retreat 2027", "location": "Diani Beach, Mombasa", "start": "2027-05-04", "days": 3, "products": ["bendie", "planner"],
        "description": "A three-day retreat for the leadership team: strategy sessions, team activities and time to recharge by the ocean.",
        "speakers": [
            ("Fatuma Hassan", "Chief Executive Officer", "Coastline Group", "Fatuma has led Coastline Group for eight years."),
            ("James Ochieng", "Leadership Coach", "Bridge Coaching", "James coaches executive teams on decision-making and trust."),
            ("Lucy Njeri", "Head of People", "Coastline Group", "Lucy leads hiring, development and culture."),
        ],
        "sessions": [
            (0, "14:00", "15:00", "Arrival and check-in", "Hotel lobby", "transfer", None),
            (0, "18:30", "20:30", "Welcome dinner", "Beach terrace", "meal", None),
            (1, "09:00", "10:30", "Where we are: the year in review", "Baobab room", "session", 0),
            (1, "11:00", "12:30", "Workshop: decisions under pressure", "Baobab room", "session", 1),
            (1, "15:00", "17:30", "Dhow sailing", "Diani beach", "activity", None),
            (2, "09:00", "10:30", "Growing our people", "Baobab room", "session", 2),
            (2, "11:00", "12:00", "Commitments and close", "Baobab room", "ceremony", 0),
        ],
        "faqs": [
            ("Travel", "How do I get to the hotel?", "A shuttle leaves Moi International Airport at 12:00 and 13:30 on the first day."),
            ("General", "What should I pack?", "Light clothes, swimwear and comfortable shoes for the activities."),
            ("General", "Can I bring a partner?", "This retreat is for team members only."),
        ],
    },
    {
        "name": "Kigali Partner Forum 2027", "location": "Kigali Convention Centre", "start": "2027-07-08", "days": 1, "products": ["bendie"],
        "description": "A one-day forum with our partners across the region: results, plans for next year and networking.",
        "speakers": [
            ("Eric Habimana", "Regional Director", "Bendie Demo Org", "Eric leads partnerships across Rwanda, Uganda and Burundi."),
            ("Claire Uwase", "Partner Manager", "Bendie Demo Org", "Claire looks after our partners in Kigali."),
        ],
        "sessions": [
            (0, "09:00", "09:30", "Welcome", "Auditorium", "session", 0),
            (0, "09:30", "10:30", "Results and plans", "Auditorium", "session", 0),
            (0, "10:30", "11:00", "Coffee", "Foyer", "break", None),
            (0, "11:00", "12:30", "Partner showcase", "Auditorium", "session", 1),
            (0, "12:30", "14:00", "Lunch and networking", "Terrace", "meal", None),
        ],
        "faqs": [
            ("General", "What time does the forum start?", "Doors open at 08:30; the welcome starts at 09:00."),
            ("General", "Is there a dress code?", "Business casual."),
        ],
    },
]


def rest(env, token, method, path, body=None, upsert=False):
    req = urllib.request.Request(
        f"{env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')}/rest/v1/{path}",
        data=json.dumps(body).encode() if body is not None else None,
        method=method,
        headers={"apikey": env["NEXT_PUBLIC_SUPABASE_ANON_KEY"], "Authorization": f"Bearer {token}",
                 "Content-Type": "application/json", "User-Agent": "bendie-seed/1.0",
                 "Prefer": "return=representation" + (",resolution=merge-duplicates" if upsert else "")},
    )
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        sys.exit(f"{method} {path.split('?')[0]} failed: {e.code} {e.read().decode()[:300]}")


def sign_in(env):
    req = urllib.request.Request(
        f"{env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')}/auth/v1/token?grant_type=password",
        data=json.dumps({"email": env["STUDIO_TEST_STAWI_EMAIL"], "password": env["STUDIO_TEST_STAWI_PASSWORD"]}).encode(),
        method="POST", headers={"apikey": env["NEXT_PUBLIC_SUPABASE_ANON_KEY"], "Content-Type": "application/json", "User-Agent": "bendie-seed/1.0"},
    )
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())["access_token"]


def iso(day: str, hhmm: str) -> str:
    return f"{day}T{hhmm}:00+03:00"  # Nairobi and Kigali-adjacent venues; East Africa Time


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:3450")
    args = ap.parse_args()
    env = w.env
    if not any(r in env.get("NEXT_PUBLIC_SUPABASE_URL", "") for r in TEST_REFS):
        sys.exit("Refusing: .env.test.local does not point at the Bendie TEST project.")
    token = sign_in(env)
    existing = rest(env, token, "GET", f"organizations?select=id&name=eq.{urllib.request.quote(ORG_NAME)}")
    org_id = existing[0]["id"] if existing else None

    w.BASE = args.base
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_context().new_page()
        pg.on("request", w._guard)
        w.login(pg, env["STUDIO_TEST_STAWI_EMAIL"], env["STUDIO_TEST_STAWI_PASSWORD"])
        call = lambda url, body: pg.evaluate(
            "async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json().catch(() => ({})) }; }",
            [url, body])
        if not org_id:
            r = call("/api/admin/organizations", {"name": ORG_NAME, "slug": "bendie-demo-org", "products": ["bendie", "planner"], "planner": {"mode": "new"}})
            if r["status"] != 201:
                sys.exit(f"Organisation not created: {r}")
            org_id = r["body"]["organization"]["id"]
        print("organisation", org_id)
        # Feature 071: no Studio 2.0 switch any more (one layout); only the Copilot is turned on.
        rest(env, token, "POST", "organization_ai?on_conflict=organization_id", {"organization_id": org_id, "enabled": True}, upsert=True)
        print("Copilot on")

        for i, ev in enumerate(EVENTS):
            end = (date.fromisoformat(ev["start"]) + timedelta(days=ev["days"] - 1)).isoformat()
            found = rest(env, token, "GET", f"events?select=id&organization_id=eq.{org_id}&name=eq.{urllib.request.quote(ev['name'])}")
            if found:
                eid, status = found[0]["id"], "existing"
            else:
                r = call("/api/events/create", {"idempotencyKey": str(uuid.uuid5(uuid.NAMESPACE_URL, f"bendie-demo-org/{org_id}/{i}")), "organizationId": org_id, "name": ev["name"],
                                                "location": ev["location"], "timeZone": TZ, "startsAt": ev["start"], "endsAt": end, "products": ev["products"]})
                if r["status"] != 200 or not r["body"].get("ok"):
                    sys.exit(f"Event not created: {ev['name']}: {r}")
                eid, status = r["body"]["eventId"], r["body"].get("plannerProvisioningStatus")
            if rest(env, token, "GET", f"facilitators?select=id&event_id=eq.{eid}&limit=1"):
                print("event", ev["name"], eid, "already filled")
                continue
            rest(env, token, "PATCH", f"events?id=eq.{eid}&select=id", {"description": ev["description"]})
            spk = rest(env, token, "POST", "facilitators?select=id,display_order", [
                {"event_id": eid, "full_name": n, "job_title": t, "organization": o, "bio": bio, "role_type": "speaker", "display_order": k}
                for k, (n, t, o, bio) in enumerate(ev["speakers"])])
            ids = [s["id"] for s in sorted(spk, key=lambda s: s["display_order"])]
            d0 = date.fromisoformat(ev["start"])
            for k, (day, a, z, title, loc, kind, who) in enumerate(ev["sessions"]):
                d = (d0 + timedelta(days=day)).isoformat()
                row = rest(env, token, "POST", "agenda_sessions?select=id", {"event_id": eid, "title": title, "starts_at": iso(d, a), "ends_at": iso(d, z),
                                                                   "location": loc, "audience": "everyone", "block_type": kind, "display_order": k,
                                                                   "facilitator_id": ids[who] if who is not None else None})[0]
                if who is not None:
                    rest(env, token, "POST", "agenda_session_speakers?select=id", {"session_id": row["id"], "facilitator_id": ids[who], "speaker_type": "speaker", "display_order": 0})
            rest(env, token, "POST", "faqs?select=id", [{"event_id": eid, "section": s, "question": q, "answer": a, "display_order": k} for k, (s, q, a) in enumerate(ev["faqs"])])
            print("event", ev["name"], eid, "planner:", status)
        b.close()


if __name__ == "__main__":
    main()
