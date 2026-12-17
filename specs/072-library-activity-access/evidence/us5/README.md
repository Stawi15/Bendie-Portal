# 072 T023 — Teams (2026-12-17)

`check072_teams.py` (developer approved creating and removing a test team on TEST). Results in `results.json`.

- Org admin: creates "ZZ072 test team", adds a member, removes the member, deletes the team — all work.
- Organisation staff: see the team; no Manage members / Delete buttons; no error.
- Organiser holding only an attendee membership: does not see the team; no error.
- Activity (org admin) records the team changes. No console errors.
- TEST afterwards: 0 teams, 0 team members.
