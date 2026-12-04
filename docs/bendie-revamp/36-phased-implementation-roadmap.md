# 36 — Phased Implementation Roadmap

**Status:** PROPOSAL. Each phase becomes **its own Spec Kit feature**. Numbers are assigned sequentially by Spec Kit; the constitution amendment needed no spec, so the tokens feature became **029**. The numbers below are indicative, and the actual `specs/NNN-…` number is whatever Spec Kit assigns., going through `/architect` → `/speckit.specify` → `clarify` → `plan` → `tasks` → `analyze` → `implement` → `/imprint` → `/review` → `/speckit.converge` (AGENTS.md). Nothing is built without that.

Complexity: S = days, M = 1–2 weeks, L = 3–5 weeks (one developer + Claude). These are estimates, not commitments.

## Phase 0: Discovery and stabilisation ✅ done

Docs 00–41, the test environment, the browser walk-through, and bugs B1–B5 fixed on `main` (`992e198`).

## Phase 1: Governance and foundations (030, 031)

| | |
|---|---|
| **030 Constitution v2.0.0** | Run `/speckit.constitution` to amend Principle II (allow domain modules in `src/lib/<domain>.ts`; allow the new event navigation), Principle V (inspector/sheet patterns; headless primitives Radix + TanStack + cmdk allowed; "no second **visual** design system" kept) and the stack (Next 15 / React 19). MAJOR bump; Sync Impact Report updates `code-standards.md`, `ui-rules.md`, `architecture.md`. |
| **031 → actual `specs/029-design-tokens-foundation`: Design tokens + focus + reduced motion** | Radius, elevation, status, product, density and motion tokens; `focus-ring`; `prefers-reduced-motion`. **No visual redesign yet.** |
| Dependencies | Approved decisions (docs 20, 21) |
| Risks | Token changes ripple visually → only add tokens; migrate usages page by page later |
| Complexity | S + S |
| Acceptance | Constitution v2.0.0 ratified; `tsc`/lint/build pass; no page looks different except focus rings |
| Rollback | Revert commits; tokens are additive |

## Phase 2: App shell (032)

| | |
|---|---|
| Objectives | New org and event shell: sidebar (6 areas, ≤2 levels), context strip (org, event, products, visibility, role), toolbar slot, one right panel slot, breadcrumbs. **Wraps existing pages without rewriting them.** |
| Scope | `src/components/shell/*`, the two layouts; routes unchanged (URLs stay `/portal/events/[id]/<section>`) |
| Flag | `studio_v2_shell` per user (cookie or profile setting) so both shells run side by side |
| Risks | `[eventId]/layout.tsx` is 1,098 lines of availability and capability logic → move it into a hook unchanged (`useEventSections`), and test against the walk-through |
| Complexity | L |
| Acceptance | Walk-through (doc 15) passes for all 3 roles with **identical access results**; parity rows for navigation filled in doc 16; axe has no new violations |
| Rollback | Turn the flag off |

## Phase 3: Data table + inspector pilot (033 Speakers, 034 Agenda)

| | |
|---|---|
| Objectives | Compound `DataTable` + `Inspector` + `DirtyGuard`; first domain modules (`speakers.ts`, `agenda.ts`); Agenda Timeline view + deterministic conflict checks (doc 30 validator) |
| Dependencies | Phases 1–2 |
| Risks | Agenda is 1,267 lines with breakouts → keep `save_breakout_rooms` / `choose_breakout_room` and the breakout modals as they are; migrate the list and editor only |
| Complexity | M + L |
| Acceptance | Every agenda/speaker capability in the parity matrix still works (CSV/XLSX import, breakouts, Planner push); `/imprint` records Table/Inspector |
| Rollback | Per-page flag falls back to the old page component |

## Phase 4: Readiness engine (035)

Server-side `evaluateReadiness` + rules (doc 23); Overview and org lists switch to it; the 8-check % retires. **M.** Acceptance: same or better results than today on the test copy; seeded issues (missing bio, overlap) detected.

## Phase 5: Module migration (036–041, one feature per area)

036 Setup (Event details + App appearance + Wording + Modules page + Visibility control) · 037 Content (News, FAQs, Info, Expo, Media, Engagement, Safety) · 038 People ("Everyone" read view + inspector tabs; Team & access page) · 039 Logistics (Travel per person, Ground transport board, Tasks/Vendors/Checklist tables) · 040 Run of show (Planner agenda + Production timeline) · 041 Org workspace (Home, Events, People+Teams, Library, Activity). **M each.** Same acceptance and rollback pattern as Phase 3.

## Phase 6: Guided build, create sheet, export, palette (042–044)

Guided-build rail (doc 19), 3-field create sheet with Retry for stale provisioning, CSV/XLSX export, ⌘K palette (deterministic). **M.**

## Phase 7: Copilot foundation (045). **Built as a working prototype first; legal gate only before real data.**

Developer direction (2026-11-20): the concept must be approved as a **working solution** before the data-protection questions are raised. So Phase 7 runs in two steps:
1. **Prototype:** built and demonstrated on the **test environment with synthetic data only**. It uses a developer-owned Model Studio key; Singapore's free quota is enough. No real organisation has AI enabled. The design already validates every model output, so the lack of strict JSON Schema in Singapore doesn't matter here.
2. **Production enablement:** only after concept approval **and** the doc 32 decisions (region, DPA, transfer review). Then AI is switched on per organisation.

Provider adapter (`@ai-sdk/alibaba`), orchestrator, context engine, **read and draft tools only**, drawer UI, `ai_*` tables with RLS, per-organisation entitlement (off by default), kill switch, eval harness. **L.** Acceptance: doc 24 pass bars on synthetic data; adversarial suite 0% injection-following; Studio fully usable with AI off.

## Phase 8: Smart ingestion and generation (046, 047)

AI-assisted import as an opt-in path beside the unchanged local import (doc 28); event builder (doc 29); agenda and run-of-show drafts (doc 30). **L.**

## Phase 9: Controlled AI writes (048)

Proposal store, diff and approval UI, write and high-impact tools (doc 27), Undo, audit. **M.** Acceptance: stale-proposal, permission-revocation and typed-confirmation tests pass.

## Phase 10: Rollout (049)

Pilot organisation (Studio Test Org, then one friendly client), flags on per organisation; measure doc 38 metrics; retire old shell and pages once parity is signed off. **M.**

## Developer considerations (2026-12-02)

**One journey from start to finish.** While simplifying the UI, the whole Studio experience should feel like one guided journey: create the event, set it up, build the programme, add people and content, get it ready, then run it. Not a set of separate tools. It doesn't change the plan; it guides each feature:
- every page answers "where am I, and what's next?" (readiness What's next, Previous/Next, next-step links after saving or on empty lists);
- Phase 6's guided-build rail is the main piece.

**Modules are unclear in the current app**, found by reading the code:
1. **Two switches that look alike.** "Manage modules" (a button at the top of the event; the sidebar footer in v2) only changes what the *team* sees in the Portal. "Attendee app menu — hide items" (Event Setup › Basics) changes what *attendees* see. Organisers expect one to do the other, and each page has to explain that it isn't the other.
2. **Effects are invisible.** Adding a module just makes a nav item appear somewhere, with no "added FAQs under Content". Removing one hides the nav item, and the reassurance that data is kept only appears in the dialog.
3. **Hidden consequences.** Since 034, modules decide what readiness counts as recommended or optional, but the module dialog doesn't say so.
4. **Easy to skip and forget.** Module choice happens once, in the create dialog (it can be skipped, and then everything shows), then lives behind a small button.

**Recommendation:** fold this into 036 Setup ("Modules page + Visibility control"). One page, one row per module, with three things side by side:
- *In Studio*: the team works on it;
- *In the attendee app*: attendees see it;
- its readiness.

Each change previews its effect, for example "adds FAQs under Content; counts towards readiness". The page is also a step in the guided-build journey. Small wording fixes in the current app are possible meanwhile, if wanted.

**Polish and brand (developer, 2026-12-02), to fold in as we build:**
- **Event details:** Networking mode, Interests enabled and In-house event are unclear as bare controls. Use the "Who's coming?" audience presets from `context/updatedmobilefeatures.md` §1f (External conference, Internal, Teambuilding in-house, Teambuilding outbound, Custom), with one sentence on each field's effect in the app (§1e). → 038 ✅ (2026-12-02: Event details v2 with presets; Modules & visibility page; v2 sidebar links to it). 039 ✅ App appearance (Hero + Theme, live preview) and Wording; Setup reads Event details → App appearance → Wording in Studio 2.0. 040 ✅ brand polish: 2026 mark (tab icon, v2 header), shared sign-in look, product chip and bar in the v2 header. 041 ✅ People: Everyone (read-only, across app and Planner). 042 ✅ Team & access page (one-request Planner access list) + Planner access on Everyone. People area done. 043 ✅ Planner editors open in the Studio 2.0 side panel (FormModal panel mode). 044 ✅ Logistics tables (Participants with travel per person, Tasks, Vendors, Checklist, Flights, Hotels; record in the address). 045 ✅ Ground transport board (drag with Move… as the keyboard way). Logistics done. 046 ✅ Run of show: one timeline per day (Planner agenda + Production; no guessed nesting, parallel tracks nested; developer decision 2026-12-03). 047a ✅ one organisation Home in Studio 2.0 (Needs attention from readiness, Coming up, product filter; no per-product redirect). 047b ✅ People and Teams as tabs (Teams table; one People item in the sidebar). 047c ✅ Library (media grid) and Activity (filters, details, error states). Org workspace done. Phase 6 → 048: 048a ✅ Guided build in the event sidebar (developer decision 2026-12-03; steps from readiness). 048b ✅ create sheet (name, dates + time zone, products; lands with Guided build on). 048c ✅ export (Excel/CSV: speakers, agenda, attendees, travel; formula-safe; contacts only where allowed). 048d ✅ ⌘K command palette (Recent, Go to, Actions, Events, Records, shortcuts; unavailable pages explained). **Phase 6 done.** Phase 10 → 049 (developer decisions 2026-12-04: per-organisation switch; test first, then one client; Sentry). 049a ✅ per-organisation Studio 2.0 switch (Studio Test Org on in test). 049b ✅ before/after measurements (tool + first results, docs/bendie-revamp/baselines/2026-12-04). 049c ✅ Sentry errors and page speed (project bendie-studio; nothing personal; layout/org/page tags). 049d ✅ organiser session guide, results sheet and stage 2 (client) checklist (specs/049-pilot/session-guide.md). Pilot stage 1 ready to run on the test environment. 050 ✅ pilot decisions (vehicle message, honest Library/Activity notes, test fixtures kept). 051 ✅ one product switch in the Studio 2.0 top bar (page's product on event pages, phones, explains when an event doesn't have the product).
- **Switching between Bendie and Bendie Planner:** (051 ✅ one switch in the top bar, page-aware, explains missing products) make the change of product feel distinct, perhaps using each product's colours (as the old app did) or a combined look. → design work in the shell or org workspace (041), with a doc 20 token update.
- **Login page:** polish it and use the new logo mark (`public/brand/bendie-mark-2026.png`, navy and orange "b"). → a small shell or brand feature; the favicon and the Studio 2.0 header use it too.

## Sequence

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %b
  section Foundations
  030 Constitution + 031 Tokens   :p1, 2026-11-23, 10d
  032 App shell                   :p2, after p1, 25d
  section Core UX
  033-034 Table/Inspector, Agenda :p3, after p2, 30d
  035 Readiness                   :p4, after p2, 10d
  036-041 Modules                 :p5, after p3, 60d
  042-044 Guided, export, palette :p6, after p5, 15d
  section AI (gated)
  045 Copilot foundation          :p7, after p4, 25d
  046-047 Ingestion + generation  :p8, after p7, 30d
  048 Controlled writes           :p9, after p8, 15d
  section Release
  049 Rollout                     :p10, after p6, 20d
```

Dates are illustrative, assuming a start on 2026-11-23. Phase 7's prototype step can run in parallel with Phase 5. It needs no legal gate because it only touches synthetic test data.
