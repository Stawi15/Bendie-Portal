# Data model: 071 Retire the old layout

No tables, columns, policies or functions change. No migration.

| Item | Before | After |
|---|---|---|
| `studio_shell` cookie (browser, path `/portal`) | Read on the server to choose the layout; written by the account-menu toggle and `?shell=` | Never read or written. Existing cookies are ignored and expire within a year. |
| `organization_studio2` (TEST only; production never had it) | Read by the access provider, the admin Organisations list, the org page card and the Settings read-only view; written by the pilot switch | Not read or written by the app. The table stays on TEST, unused. The migration file stays in the repo as history and is taken off the production runbook. |
| `organization_ai` (Copilot switch) | Read and written as today | Unchanged |
| Tour progress (`localStorage`, prefix `bendie.tours.v1:`, tour id `studio2`) | As today | Unchanged (research R4) |
| Sentry tags | `studio_layout`, `studio_org`, `studio_page` | `studio_org`, `studio_page` (research R5) |
