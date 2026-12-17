# T038 — TEST account check (read-only, 2026-12-16)

| Need | Found on TEST | OK? |
|---|---|---|
| Platform admin | stawi.admin@studio-test.local, global_role admin, no organisation membership | yes |
| Org admin, org with Studio 2.0 switch **off** | org.admin@studio-test.local is owner of Studio Test Org, but that org's switch is **on**. Both TEST orgs (Studio Test Org, Bendie Demo Org) have it on | **no** |
| Plain member | event.staff@studio-test.local, role member of Studio Test Org | yes |
| Person or org with no product (for /portal/no-product) | Both orgs have 2 active products; no test account without a product | **no** (the page can still be opened directly by URL) |

Copilot switch (organization_ai) for Studio Test Org: on (restore to on after T018).
Stopped here to ask the developer, per T038.

**Developer decision (2026-12-16):** "yes, turn it off, run the walk-through, then turn it back on". Studio Test Org's `organization_studio2.enabled` was set to false on TEST for T018, then set back to true afterwards (confirmed: enabled true, Copilot on). /portal/no-product was opened directly by URL.
