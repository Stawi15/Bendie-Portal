# Plan: 049 Pilot

## 049a
- `supabase/migrations/studio2_organization_pilot.sql`: the table, RLS (select: members or platform admins; write: platform admins), and a who/when trigger. Applied to the **test** project by the developer (2026-12-04); production comes later, also by the developer.
- `src/lib/studio2Rules.ts` (pure, tested): `canUseStudio2`, `mustLeaveStudio2`.
- `src/lib/studio2Access.tsx`: `Studio2AccessProvider` in PortalShell, so there's one read per organisation.
- `src/components/shell/Studio2Pilot.tsx`:
  - `Studio2Guard` (inside ShellProvider);
  - `Studio2Invite` (current layout, top of the page);
  - `Studio2PilotCard` (admin page).
- `ShellToggle` and `ShellQueryOverride` consult the access.
