# 066 Delete events and organisations (30-day bin)

Developer request 2026-12-09: nobody can delete an event or organisation in the app (only in the database). Decisions (2026-12-09): a bin with 30 days to restore; organisation admins delete their own organisation's events, platform admins any event and organisations (only once an organisation has no events left); events that use Bendie Planner keep their Planner side (left in Bendie Planner, unlinked when the Bendie event is deleted for good). Context: Bendie is closed; clients are organisation admins added by Stawi.

## Requirements
- **FR-001** "Delete this event" at the end of Event details (both layouts), for platform admins and the organisation's admins only; confirmation by typing the event's name; says what happens (bin, 30 days, attendees lose access; the Planner note when it uses Planner). Toast with Undo.
- **FR-002** A binned event or organisation disappears everywhere (lists, pages, attendee app, switcher) for everyone, and can't be edited.
- **FR-003** Bin page: deleted items the person may see (organisation admins: their organisations' events; platform admins: everything incl. organisations), when and by whom, and the date it's deleted for good; Restore; platform admins also Delete now (typed confirmation).
- **FR-004** Platform admins: "Delete this organisation" on its page, off with the reason while it has events outside the bin.
- **FR-005** Deleted for good after 30 days (cleared when the bin opens; no scheduler) or by Delete now: every row of the event is removed (incl. sessions, speakers, FAQs, posts, chats, photos records), people's accounts and Copilot usage records kept; the Planner event untouched.
- **FR-006** Ways in: Platform › Bin and ⌘K (platform admins), Settings › Bin (organisation admins), the link in the delete section.
- **FR-007** The database enforces all of it (migration `event_org_bin.sql`); the app only shows what the person may do.

Out of scope: deleting the Planner side; removing uploaded files from storage; a scheduled purge (possible later with pg_cron).
