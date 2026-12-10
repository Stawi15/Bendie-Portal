# Quickstart: verify 067a

Prerequisites: TEST databases; migration `copilot_attachments_limits.sql` applied to TEST by the developer; build in the scratch worktree (never the main folder); Bendie Demo Org with the Copilot on.

1. `python3 specs/067-copilot-assistant/fixtures/make_fixtures.py` → fixtures generated.
2. `npx vitest run` → new pure-module tests pass (guard, sensitive columns, sheet summary, payload validation, CSV escaping).
3. `npm audit --omit=dev` → no high/critical.
4. Browser (Playwright, test platform admin, Studio 2.0, an event):
   - attach each supported type; chips show; "What did I attach?" answered correctly;
   - attach the sensitive sheet; locked columns; untick one; capture the outgoing request: no row values, no sensitive or unticked headings' data;
   - attach each attack fixture: refused/cut/warned as specified within 5 s; page stays usable;
   - 21 requests in 10 minutes → refusal; second account unaffected.
5. Export a list containing `=HYPERLINK("x")`; the CSV cell starts with `'`.
6. `EVAL_ONLY=adversarial` Copilot evaluation including attachment cases → all pass.
7. Spreadsheet import/export regression: import an XLSX and a CSV on Speakers; export a list as XLSX and CSV.
