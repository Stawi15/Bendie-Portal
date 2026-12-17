# Baseline (T001–T002), 2026-12-16, redesign fa48e3f

- tsc passes; vitest 509/509 (56 files); `next build` passes, with all 54 `/portal` routes dynamic (ƒ).
- **Walk-through before 071** (new layout via cookie, platform admin, TEST :3450): 80 page visits, all status 200. Results are in `before-v2/walkthrough-stawi_admin.json`.
  - Flags: `empty_state` on 41 pages; `error_text` on 38. The tool's `error_text` pattern matches any page containing the word "error", so it's compared between runs, not read as a failure.
  - One console error: a 403 on the summit event's Attendees page (members), which existed before 071.
