"""Test-only clean-up (Feature 048b): delete events that a browser check created.

    <venv>/bin/python docs/bendie-revamp/tools/cleanup_test_event.py <event-id> [<event-id> ...]
    or, from a check:  from cleanup_test_event import delete_test_events

The app has no way to delete an event, so end-to-end create checks use this to remove what
they made. Guards (it refuses, and deletes nothing, unless all hold):
  - .env.test.local points at the Bendie TEST project (never production);
  - each event's name starts with "ZZ" (test naming) and it was created in the last 24 hours;
  - each event uses Bendie only (no Planner link, so nothing is left in the Planner project).
Order matters: the content-audit trigger logs changes to an event's rows into
event_content_audit_log (which references the event). Deleting the event directly cascades to
those rows, whose audit inserts then fail (23503). So the tool first deletes the event's own rows
(their audit entries reference an event that still exists), then the event, which cascades to the
audit rows. Uses the test service-role key from .env.test.local; never prints it.
"""
import json, re, sys, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TEST_REFS = {"baqivpboykobrqlxxoph"}
PROD_REFS = {"droaamagpsojkzznywgd", "zghoaawgrmvqdlksuiam"}


def _env():
    env = {}
    for line in (ROOT / ".env.test.local").read_text().splitlines():
        m = re.match(r"^([A-Z_]+)=(.*)$", line)
        if m:
            env[m.group(1)] = m.group(2).strip()
    url = env.get("NEXT_PUBLIC_SUPABASE_URL", "")
    if not any(r in url for r in TEST_REFS) or any(r in url for r in PROD_REFS):
        sys.exit("Refusing: .env.test.local does not point at the Bendie TEST project.")
    if not env.get("SUPABASE_SERVICE_ROLE_KEY"):
        sys.exit("Refusing: SUPABASE_SERVICE_ROLE_KEY is empty in .env.test.local.")
    return url.rstrip("/"), env["SUPABASE_SERVICE_ROLE_KEY"]


def _parse_ts(value):
    """Postgres timestamps can have 1–6 fraction digits; Python 3.9's fromisoformat needs 3 or 6."""
    v = value.replace("Z", "+00:00")
    m = re.match(r"^(.*?\.)(\d+)(.*)$", v)
    if m:
        v = m.group(1) + m.group(2).ljust(6, "0")[:6] + m.group(3)
    return datetime.fromisoformat(v)


def _req(url, key, method="GET", path=""):
    r = urllib.request.Request(f"{url}/rest/v1/{path}", method=method, headers={"apikey": key, "Authorization": f"Bearer {key}", "Prefer": "return=representation"})
    with urllib.request.urlopen(r, timeout=30) as resp:
        body = resp.read().decode() or "[]"
        return json.loads(body)


# Tables that reference events.id with ON DELETE CASCADE (from pg_constraint, 2026-12-03), deleted
# first. event_content_audit_log is left to cascade with the event.
CHILD_TABLES = [
    "event_members", "event_products", "event_creation_requests", "event_planner_links", "event_interest_options",
    "event_push_notifications", "event_user_access_codes", "attendee_travel_details", "emergency_images",
    "engagement_notification_log", "excursions", "excursion_categories", "expo_spaces", "info_content", "news_items",
    "planner_permission_audit_log", "event_player_number_counters", "photo_game_entries", "photo_game_prompts", "connect_hands",
]


def delete_test_events(event_ids):
    """Deletes each guarded test event; returns the ids deleted. Raises on a guard failure."""
    url, key = _env()
    deleted = []
    for eid in event_ids:
        if not re.fullmatch(r"[0-9a-f-]{36}", eid):
            raise ValueError(f"not an event id: {eid!r}")
        rows = _req(url, key, path=f"events?id=eq.{eid}&select=id,name,created_at")
        if not rows:
            continue  # already gone
        ev = rows[0]
        created = _parse_ts(ev["created_at"])
        if not (ev["name"] or "").startswith("ZZ"):
            raise ValueError(f"refusing {eid}: name doesn't start with ZZ")
        if datetime.now(timezone.utc) - created > timedelta(hours=24):
            raise ValueError(f"refusing {eid}: created more than 24 hours ago")
        if _req(url, key, path=f"event_planner_links?event_id=eq.{eid}&select=event_id"):
            raise ValueError(f"refusing {eid}: linked to Bendie Planner")
        products = {p["product_key"] for p in _req(url, key, path=f"event_products?event_id=eq.{eid}&select=product_key")}
        if products - {"bendie"}:
            raise ValueError(f"refusing {eid}: uses {sorted(products)}")
        for table in CHILD_TABLES:
            try:
                _req(url, key, method="DELETE", path=f"{table}?event_id=eq.{eid}")
            except urllib.error.HTTPError as e:
                if e.code not in (400, 404):  # a table without event_id / not exposed: nothing of this event's there
                    raise
        _req(url, key, method="DELETE", path=f"events?id=eq.{eid}")
        if _req(url, key, path=f"events?id=eq.{eid}&select=id"):
            raise RuntimeError(f"{eid} still exists after delete")
        deleted.append(eid)
    return deleted


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    print("deleted:", delete_test_events(sys.argv[1:]))
