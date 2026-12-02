/**
 * Feature 040 — the shared sign-in look (login, sign-up, forgot and reset password):
 * a navy brand panel with the 2026 mark and Bendie's two products, and the form card.
 * On phones the panel shrinks to a header above the card. Brand colours come from the
 * mark (`brand-navy`, `brand-orange`); actions stay primary.
 */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface">
      <aside className="relative overflow-hidden bg-brand-navy text-white lg:w-[44%] lg:min-h-screen px-6 py-6 lg:p-12 flex flex-col">
        {/* Soft glows in the mark's two colours. */}
        <span className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-orange/25 blur-3xl" aria-hidden="true" />
        <span className="pointer-events-none absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-primary/30 blur-3xl" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          <span className="w-11 h-11 rounded-ui-md bg-white flex items-center justify-center shadow-elev-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/icon-192.png" alt="" className="w-8 h-8 object-contain" />
          </span>
          <span className="text-lg font-bold tracking-tight">Bendie Studio</span>
        </div>
        <div className="relative hidden lg:block mt-auto mb-auto max-w-md">
          <p className="text-3xl font-bold leading-tight">
            Plan the event. <span className="text-brand-orange">Shape the app.</span> Run the day.
          </p>
          <p className="mt-4 text-white/75">One place for your events, the attendee app and event operations.</p>
          <ul className="mt-8 space-y-3 text-sm" aria-label="Products">
            <li className="flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-primary-container" aria-hidden="true" />
              <span>
                <span className="font-semibold">Bendie</span> <span className="text-white/70">· the attendee app</span>
              </span>
            </li>
            <li className="flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-brand-orange" aria-hidden="true" />
              <span>
                <span className="font-semibold">Bendie Planner</span> <span className="text-white/70">· travel, logistics and operations</span>
              </span>
            </li>
          </ul>
        </div>
        <p className="relative hidden lg:block text-xs text-white/60">© {new Date().getFullYear()} Bendie Studio</p>
      </aside>
      <main className="flex-1 flex items-start lg:items-center justify-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="w-full max-w-md">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-1 p-6 sm:p-8">{children}</div>
          <p className="lg:hidden text-center text-xs text-on-surface-variant mt-6">© {new Date().getFullYear()} Bendie Studio</p>
        </div>
      </main>
    </div>
  );
}
