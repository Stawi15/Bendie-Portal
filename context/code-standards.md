# Code Standards

Implementation rules and conventions for this project, reflecting what's actually established in the codebase today — not an aspirational pattern from an earlier planning pass. Follow these in every session.

---

## Engineering Mindset

- **Read context files first** — verify against `architecture.md` and `project-overview.md` before assuming.
- **Match the existing pattern, don't introduce a new one** — this codebase already has an established shape for content-editor pages (see `ui-registry.md`'s "Event Basics form pattern"). A new section page should look like a sibling of the existing 16, not a fresh design.
- **Scope is sacred** — only build what the current feature requires.
- **Clean over clever** — this codebase favors plain `useState` + direct Supabase calls over abstraction layers (no Server Actions, no repository/ORM layer). Don't add an abstraction layer for its own sake just because it "would be cleaner" — match the grain of the existing code.
- **Domain modules when logic has a second caller** (constitution v2.0.0, Principle II) — when the same read/write logic is needed by more than one caller (a page, an inspector, a bulk action, an importer, an AI tool), it moves into `src/lib/<domain>.ts` (the pattern `src/lib/planner*.ts` already follows). A domain module takes the Supabase client as an argument so it runs under the caller's RLS in the browser or in a route; it never creates its own client or uses the service role. Create one only when the second caller appears — never copy the logic instead, and never refactor everything up front.

---

## TypeScript

- Explicit types for form state (a `type XForm = {...}` per page, see `basics/page.tsx`).
- `Database` type (`src/types/database.ts`) is **hand-maintained**, not auto-generated from the live schema — when the schema changes (see `schema-reference.md`'s changelog), update this file manually. Consider `mcp__supabase__generate_typescript_types` to regenerate and diff against it when drift is suspected.
- Prefer `unknown` + narrowing over `any`; existing code uses a few `as any`/`as unknown as X` casts around Supabase join results — avoid adding more than necessary, and don't treat them as sanctioned style.

---

## Next.js 15 Conventions

Stack: Next.js 15 App Router + React 19 (updated from Next.js 14 in constitution v2.0.0).

- App Router only.
- **Every content-editor page is a Client Component** (`'use client'` at the top) that fetches and mutates data via the shared `supabase` browser client (directly, or through a `src/lib/<domain>.ts` module when the logic has a second caller — see Engineering Mindset). This project does **not** use the Server Components + Server Actions split that an earlier, now-superseded planning pass assumed. Don't introduce Server Actions.
- Route handlers are reserved for privileged operations that need the Supabase **service-role** key — never expose the service-role key to client code, and never do a privileged mutation from a page component. Platform-wide operations live in `app/api/admin/*` (platform admin only); organization-scoped ones live under `app/api/events/*` or `app/api/organizations/*` (platform admin or owner/admin of the target's own organization) — constitution v2.0.0, Principle II (authorization tiers unchanged since v1.1.0).
- Dynamic event routes: `app/portal/events/[eventId]/...`, read via `useParams<{ eventId: string }>()`.

---

## File and Folder Naming

- Folders: kebab-case (`info-center`, `activity-log`).
- Component files: PascalCase (`SectionHeader.tsx`, `MetricCard.tsx`).
- Utility/lib files: camelCase (`portalAuth.ts`, `eventSectionMeta.ts`).
- API route files: always `route.ts`.
- One component per file, named exports for shared components (`export function ComponentName(...)`), default export for page components (Next.js requires this).
- `components/portal/` stays flat for existing one-off components. Studio 2.0 code uses the folders approved in doc 21 (recorded by Feature 031):
  - `components/shell/`: the app shell (Feature 030).
  - `components/header/`: the header model and parts (Feature 030).
  - `components/data/`: list building blocks (`DataTable`, `StatusBadge`).
  - `components/form/`: form building blocks (`DirtyGuard`, resolvers).
  - `components/entities/`: per-entity inspectors (`SpeakerInspector`).
  - `components/<page>/`: a migrated page's v1/v2 components (`components/speakers/`).
- A migrated page's route file is a thin switch on the layout choice (`useShell().shell`): v1 renders the old page, v2 the new one.

---

## Page Component Structure

The established shape (see `basics/page.tsx`, `theme/page.tsx` as reference implementations):

```typescript
'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { SectionHeader } from '@/components/portal/SectionHeader';
import toast from 'react-hot-toast';

type XForm = { /* fields matching the relevant columns */ };
const EMPTY: XForm = { /* defaults */ };

export default function XPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [form, setForm] = useState<XForm>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    supabase.from('table').select('*').eq('id', eventId).single().then(({ data, error }) => {
      if (error) toast.error('Failed to load');
      else if (data) setForm({ /* map data → form, with ?? fallbacks */ });
      setLoading(false);
    });
  }, [eventId]);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase.from('table').update({ /* form → payload */ }).eq('id', eventId);
    if (error) toast.error(error.message); else toast.success('Saved');
    setSaving(false);
  };

  if (loading) return <div className="animate-pulse h-96 bg-surface-container-low rounded-[20px]" />;

  return (
    <div>
      <div className="mb-6"><SectionHeader sectionKey="x" /></div>
      <div className="bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow p-6 sm:p-8 space-y-6">
        {/* fields */}
        <div className="pt-2 border-t border-outline-variant">
          <button onClick={handleSave} disabled={saving} className="btn-primary">
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
```

---

## API Route Handlers (privileged operations only)

```typescript
// app/api/admin/create-user/route.ts pattern (platform-wide)
// org-scoped variant: app/api/events/[eventId]/members/[memberId]/planner-permissions/enable/route.ts
export async function POST(request: NextRequest) {
  // 1. Parse + validate the body
  // 2. Build a cookie-based server client, call auth.getUser()
  // 3. Authorize — reject 401/403 otherwise:
  //    platform-wide: profiles.global_role = 'admin'
  //    org-scoped:    platform admin OR owner/admin of the organization that owns the target
  //                   record, resolved server-side (never a client-supplied org id)
  // 4. Only then build the service-role client and perform the privileged write
  // 5. Return NextResponse.json(...) with an explicit status code on every branch
}
```

Org-scoped routes must never escalate: no platform-admin grants, no org owner/admin grants unless an approved spec allows it, no reads or writes in another organization.

Never skip step 3 because "the UI already checks this" — the route must re-verify itself; the client cannot be trusted.

---

## Supabase Usage

- One shared browser client: `import { supabase } from '@/lib/supabaseClient'`. Do not instantiate a second client in page code.
- Always `.eq('id', eventId)` (or the relevant scoping column) on every read and write — never query a content table without scoping to the current event/organization.
- Always handle the `error` return explicitly — never assume success. Surface it via `toast.error(error.message)`, never render the raw error object.
- Use `.single()` when expecting exactly one row.
- Service-role client (`SUPABASE_SERVICE_ROLE_KEY`) only inside privileged route handlers (or a `server-only` helper they call), constructed with `auth: { autoRefreshToken: false, persistSession: false }`, and only after verifying the caller server-side.

---

## Error Handling

- Never use empty catch blocks — `portalAuth.ts`'s helpers all `console.error` inside `catch` before returning a safe default (`false`/`null`/`[]`).
- User-facing errors go through `react-hot-toast` with a human-readable message — never a raw Supabase/Postgres error string beyond `error.message`.
- Loading states use the `animate-pulse h-96 bg-surface-container-low rounded-[20px]` skeleton — don't invent a new loading pattern per page.

---

## Dependencies

Installed **and actively used**: `@supabase/ssr`, `@supabase/supabase-js`, `react-hot-toast`, `papaparse`, `exceljs` (lazy-loaded for `.xlsx` import, Feature 023), `clsx`, `tailwind-merge`, `@tanstack/react-table` **9.3.1, pinned exact** (Feature 031: headless sorting and row models for `components/data/DataTable`; filtering and search stay in pure domain functions), `react-hook-form` (Feature 031: new inspectors, with a resolver around the domain module's own validator).

Feature 067a additions:
- `jszip` **3.10.2, pinned exact, direct dependency**: reads DOCX/XLSX ZIP entries for the Copilot (zip-bomb checks run on the central directory first, in `src/lib/ai/documentImport.ts`). It was already installed through `exceljs`; now it's declared directly.
- `exceljs` **overrides** in `package.json` (`uuid` 11.1.1, `unzipper` 0.12.5, `archiver` 7.0.1 with `glob` 14.0.9) clear the high-severity Zip Slip and `cross-spawn` advisories. Keep them until exceljs ships fixed versions. `npm audit --omit=dev` must stay at 0.
- The `@aws-sdk/client-s3` webpack alias in `next.config.js` (`false`) stops the build from bundling unzipper's optional S3 code.
- **Web Worker for spreadsheets** (`src/lib/sheetParse.worker.ts`, loaded with `new Worker(new URL(..., import.meta.url))`): Copilot sheet parsing runs off the main thread, so a large or hostile file can't freeze the page and the 15-second limit really stops it (`worker.terminate()`). Reuse this pattern for any other heavy parsing in the browser.

Installed **but not yet wired up anywhere** — available for future features, don't assume they're the current convention until something actually uses them:
- `@hookform/resolvers` — unused; inspectors use `components/form/resolverFrom.ts`. Note: `zod` is **not** installed (earlier docs assumed it was). Add it, pinned, only when a form needs nested or async schemas.
- `@dnd-kit/*` — intended for drag-to-reorder (e.g. the Networking Questionnaire Builder), not used yet.
- `react-color` — Theme Colors uses a native `<input type="color">` instead.
- `zustand` — state today is React Context (`AuthContext`, `EventContext`, `OrganizationContext`, `ConfirmContext`).

Allowed when needed (constitution v2.0.0, Principle V): headless, unstyled primitives — Radix UI primitives, TanStack Virtual and `cmdk` (TanStack Table is installed, see above). Each must be added at a pinned version and listed here when first used. A second *visual* design system or styled component library is still not allowed.

Before installing anything new: check if an existing dependency already covers it, and update this list if you do add something.

---

## Repository & Migration Hygiene

(Carried forward from the project's maintenance rules — apply these continuously, not just at session end.)

- Create a Supabase migration only when the database schema actually changes — never for frontend/backend logic or documentation changes.
- Review `supabase/migrations/` regularly; delete local migrations that are empty, duplicate, temporary, or fully superseded. **Never** delete a migration already applied to production or required to recreate the current schema.
- After every completed feature, update the relevant file(s) in `context/` — at minimum `progress-tracker.md`, and `architecture.md`/`project-overview.md` if the feature changed structure, scope, or schema usage.
- Keep the repo clean on an ongoing basis: remove dead code (e.g. audit whether `ComingSoonPanel.tsx` is still needed — it currently has zero usages), remove unused files/assets, eliminate duplicate code.
- A task is not complete until: migrations are clean, `context/` reflects the current implementation, and no stray files created during development are left behind.
