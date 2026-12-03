'use client';

import Link from 'next/link';
import { SHELL_ITEM, SHELL_ITEM_ACTIVE, SHELL_ITEM_IDLE } from '@/components/shell/OrgSidebar';
import type { GuidedBuild } from '@/lib/guided/useGuidedBuild';

/*
 * Feature 048a — Guided build in the Studio 2.0 event sidebar (doc 19; developer decision
 * 2026-12-03: in the sidebar, not a third column). The switch sits in the sidebar header; when
 * on, the steps replace the area menu. Each step opens the real page and nothing is blocked.
 * "All pages" shows the normal menu for now (with a way back) without changing the setting.
 * Steps come from the event's readiness (lib/guided/steps).
 */

export function GuidedSwitch({ g }: { g: GuidedBuild }) {
  if (!g.ready) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={g.on}
      onClick={() => g.setOn(!g.on)}
      className="shell-expanded-only w-full flex items-center justify-between gap-2 h-control px-2 rounded-ui-md text-sm text-on-surface hover:bg-on-surface/[0.05]"
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
          checklist
        </span>
        <span className="truncate font-medium">Guided build</span>
      </span>
      <span aria-hidden="true" className={`relative inline-flex h-5 w-9 flex-shrink-0 rounded-full transition-colors duration-motion-fast ${g.on ? 'bg-primary' : 'bg-outline-variant'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-surface-container-lowest shadow-elev-1 transition-transform duration-motion-fast ${g.on ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

export function GuidedSteps({ g, eventId }: { g: GuidedBuild; eventId: string }) {
  const done = g.steps.filter((s) => s.done).length;
  const allPages = (
    <button type="button" onClick={() => g.setPeek(true)} title="All pages" className={`${SHELL_ITEM} w-full text-left ${SHELL_ITEM_IDLE}`}>
      <span className="material-symbols-outlined text-[20px] flex-shrink-0" aria-hidden="true">
        menu
      </span>
      <span className="shell-label truncate">All pages</span>
    </button>
  );

  if (!g.report) {
    return g.state === 'error' ? (
      <div className="space-y-2">
        <p className="shell-expanded-only px-3 text-sm text-on-surface-variant">Couldn’t load the checklist.</p>
        <button type="button" className={`${SHELL_ITEM} w-full text-left ${SHELL_ITEM_IDLE}`} onClick={() => void g.load()} title="Try again">
          <span className="material-symbols-outlined text-[20px] flex-shrink-0" aria-hidden="true">
            refresh
          </span>
          <span className="shell-label truncate">Try again</span>
        </button>
        {allPages}
      </div>
    ) : (
      <div className="space-y-2" aria-busy="true" aria-label="Loading the checklist">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-8 rounded-ui-md bg-surface-container-low animate-pulse" />
        ))}
      </div>
    );
  }

  if (g.steps.length === 0) {
    return (
      <div className="space-y-2">
        <p className="shell-expanded-only px-3 text-sm text-on-surface-variant">Nothing to set up for this event yet.</p>
        {allPages}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="shell-expanded-only px-3">
        <p className="text-xs text-on-surface-variant tabular-nums" id="guided-progress">
          {done} of {g.steps.length} steps done
        </p>
        <div
          role="progressbar"
          aria-labelledby="guided-progress"
          aria-valuemin={0}
          aria-valuemax={g.steps.length}
          aria-valuenow={done}
          className="mt-1 h-1.5 rounded-full bg-surface-container-low overflow-hidden"
        >
          <div className="h-full bg-primary transition-[width] duration-motion-fast" style={{ width: `${(done / g.steps.length) * 100}%` }} />
        </div>
      </div>
      <ol className="space-y-0.5" aria-label="Guided build steps">
        {g.steps.map((s) => {
          const current = s.id === g.current;
          const status = s.done ? 'done' : s.blocking > 0 ? `${s.blocking} blocking` : `${s.open} to do`;
          return (
            <li key={s.id}>
              <Link
                href={`/portal/events/${eventId}/${s.page}`}
                aria-current={current ? 'step' : undefined}
                title={`${s.label}: ${status}`}
                className={`${SHELL_ITEM} ${current ? SHELL_ITEM_ACTIVE : SHELL_ITEM_IDLE}`}
              >
                <span
                  className={`material-symbols-outlined text-[20px] flex-shrink-0 ${s.done ? 'text-status-done-fg' : s.blocking > 0 ? 'text-status-blocking-fg' : current ? 'text-primary' : ''}`}
                  aria-hidden="true"
                >
                  {s.done ? 'check_circle' : s.blocking > 0 ? 'error' : current ? 'radio_button_checked' : 'radio_button_unchecked'}
                </span>
                <span className="shell-label truncate flex-1">{s.label}</span>
                <span className="shell-label text-[11px] text-on-surface-variant tabular-nums">{s.done ? 'Done' : s.blocking > 0 ? `${s.blocking} blocking` : `${s.open} to do`}</span>
              </Link>
            </li>
          );
        })}
      </ol>
      {allPages}
    </div>
  );
}

/** Shown above the normal menu while guided build is on but "All pages" is open. */
export function GuidedBackToSteps({ g }: { g: GuidedBuild }) {
  return (
    <button type="button" onClick={() => g.setPeek(false)} title="Guided build steps" className={`${SHELL_ITEM} w-full text-left mb-1 text-primary hover:bg-primary/5`}>
      <span className="material-symbols-outlined text-[20px] flex-shrink-0" aria-hidden="true">
        checklist
      </span>
      <span className="shell-label truncate">Guided build steps</span>
    </button>
  );
}
