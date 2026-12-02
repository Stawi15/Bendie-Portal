# Plan: Brand polish

| Part | Files |
|---|---|
| Assets and tokens | `public/brand/icon-32.png`, `icon-192.png` (from the mark, made with `sips`); `tailwind.config.js` `brand.navy/orange`; root `layout.tsx` icons |
| Sign-in | `src/components/auth/AuthLayout.tsx` (brand panel + card). Login rebuilt on it with tokens (logic unchanged). Sign-up, forgot and reset: outer wrapper replaced by `AuthLayout`, and their repeated label/input/button class strings swapped for `label`/`input`/`btn-primary` (exact-string swaps, no logic touched). |
| Studio 2.0 header | `AppShell.tsx`: new mark; `ProductChip` + product bar from `m.breadcrumbProduct`; transitions use the 029 motion tokens (global reduced-motion rule applies). |

Constitution v2.0.0: ✅ brownfield (v1 Studio layout unchanged; sign-in is shared and changed on request, FR-003) · ✅ no DB · ✅ tokens (brand tokens added for brand surfaces only) · ✅ product accent as marker only.
