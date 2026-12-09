'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import {
  TOUR_STORAGE_PREFIX,
  chapterFor,
  markChapterDone,
  markSkipped,
  nextAutoChapter,
  parseTourState,
  resetTour,
  tourById,
  type TourDef,
  type TourId,
  type TourState,
  type TourStep,
} from '@/lib/tours/tours';

/*
 * Feature 065 — runs the guided tours in Studio 2.0 (mounted by AppShell, so the current layout
 * never shows them). A chapter starts on its own a moment after a page settles, never over an open
 * dialog, and never in automated browsers (navigator.webdriver) so checks aren't interrupted.
 * Progress is kept per user in this browser.
 */

type TourCtx = { start: (id: TourId) => void; available: TourDef[] };
const Ctx = createContext<TourCtx | null>(null);

/** Null outside Studio 2.0. */
export const useTours = () => useContext(Ctx);

type Running = { tour: TourDef; chapterId: string; steps: TourStep[]; index: number };

const visible = (sel: string) => {
  const el = document.querySelector(sel);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

export function TourProvider({ children }: { children: React.ReactNode }) {
  const { user, isGlobalAdmin } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const key = user?.id ? `${TOUR_STORAGE_PREFIX}${user.id}` : null;
  const [state, setState] = useState<TourState | null>(null);
  const [running, setRunning] = useState<Running | null>(null);

  useEffect(() => {
    if (!key) return setState(null);
    setState(parseTourState(window.localStorage.getItem(key)));
  }, [key]);

  const save = useCallback(
    (next: TourState) => {
      setState(next);
      if (key) {
        try {
          window.localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* storage full or blocked: the tour just shows again next time */
        }
      }
    },
    [key]
  );

  const begin = useCallback((tour: TourDef, chapterId: string, steps: TourStep[]) => {
    const shown = steps
      .filter((s) => !s.target || s.noteIfMissing || visible(s.target))
      .map((s) => (s.target && !visible(s.target) ? { ...s, target: undefined } : s));
    // A chapter needs at least one step that points at something here.
    if (!shown.some((s) => s.target)) return false;
    setRunning({ tour, chapterId, steps: shown, index: 0 });
    return true;
  }, []);

  // Start a chapter on its own once the page has settled.
  useEffect(() => {
    if (!state || running || typeof navigator === 'undefined' || navigator.webdriver) return;
    const next = nextAutoChapter(state, pathname, isGlobalAdmin);
    if (!next) return;
    // Parts of a page (e.g. the event sidebar's guided build switch) appear a moment after it
    // loads: wait up to ~4 s for every control the chapter points at, then show what's there.
    const targets = next.chapter.steps.filter((s) => s.target && !s.noteIfMissing).map((s) => s.target!);
    let tries = 0;
    let t = 0;
    const attempt = () => {
      if (document.querySelector('[aria-modal="true"]') || document.visibilityState !== 'visible') return;
      if (tries++ < 7 && !targets.every(visible)) {
        t = window.setTimeout(attempt, 400);
        return;
      }
      if (!begin(next.tour, next.chapter.id, next.chapter.steps)) save(markChapterDone(state, next.tour.id, next.chapter.id));
    };
    t = window.setTimeout(attempt, 1200);
    return () => window.clearTimeout(t);
  }, [state, running, pathname, isGlobalAdmin, begin, save]);

  // Leaving the page ends the chapter (it counts as seen).
  const pathRef = useRef(pathname);
  useEffect(() => {
    if (pathRef.current !== pathname && running && state) {
      save(markChapterDone(state, running.tour.id, running.chapterId));
      setRunning(null);
    }
    pathRef.current = pathname;
  }, [pathname, running, state, save]);

  const finishChapter = useCallback(() => {
    if (running && state) save(markChapterDone(state, running.tour.id, running.chapterId));
    setRunning(null);
  }, [running, state, save]);

  const skipTour = useCallback(() => {
    if (running && state) save(markSkipped(state, running.tour.id));
    setRunning(null);
  }, [running, state, save]);

  const start = useCallback(
    (id: TourId) => {
      if (!state) return;
      const tour = tourById(id);
      const fresh = resetTour(state, id);
      save(fresh);
      setRunning(null);
      const chapter = chapterFor(tour, pathname);
      if (chapter && begin(tour, chapter.id, chapter.steps)) return;
      // Nothing to point at here: go where the tour starts; it picks up there on its own.
      router.push(tour.home);
    },
    [state, pathname, begin, save, router]
  );

  const value = useMemo<TourCtx>(
    () => ({ start, available: [tourById('studio2'), ...(isGlobalAdmin ? [tourById('platform')] : [])] }),
    [start, isGlobalAdmin]
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {running && (
        <TourOverlay
          key={`${running.tour.id}:${running.chapterId}`}
          tourTitle={running.tour.title}
          steps={running.steps}
          index={running.index}
          onIndex={(index) => setRunning((r) => (r ? { ...r, index } : r))}
          onDone={finishChapter}
          onSkip={skipTour}
        />
      )}
    </Ctx.Provider>
  );
}

const W = 320;
const GAP = 12;
const PAD = 6;

function TourOverlay({
  tourTitle,
  steps,
  index,
  onIndex,
  onDone,
  onSkip,
}: {
  tourTitle: string;
  steps: TourStep[];
  index: number;
  onIndex: (i: number) => void;
  onDone: () => void;
  onSkip: () => void;
}) {
  const step = steps[index];
  const last = index === steps.length - 1;
  const box = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<Element | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  // Remember where focus was; give it back when the tour closes.
  useEffect(() => {
    returnTo.current = document.activeElement;
    return () => (returnTo.current as HTMLElement | null)?.focus?.();
  }, []);

  // Follow the target (scrolling, resizing, sidebars widening).
  useEffect(() => {
    const el = step.target ? document.querySelector(step.target) : null;
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    let frame = 0;
    const tick = () => {
      const r = el?.getBoundingClientRect() ?? null;
      setRect((prev) =>
        prev && r && prev.top === r.top && prev.left === r.left && prev.width === r.width && prev.height === r.height ? prev : r
      );
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [step.target]);

  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 180;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
    if (!rect) return setPos({ left: (vw - W) / 2, top: Math.max(GAP, (vh - h) / 2) });
    if (rect.right + GAP + W <= vw - 8) return setPos({ left: rect.right + GAP + PAD, top: clamp(rect.top, 8, vh - h - 8) });
    if (rect.bottom + GAP + h <= vh - 8) return setPos({ left: clamp(rect.left, 8, vw - W - 8), top: rect.bottom + GAP + PAD });
    if (rect.top - GAP - h >= 8) return setPos({ left: clamp(rect.left, 8, vw - W - 8), top: rect.top - GAP - h - PAD });
    setPos({ left: clamp(rect.left - W - GAP - PAD, 8, vw - W - 8), top: clamp(rect.top, 8, vh - h - 8) });
  }, [rect, index]);

  useEffect(() => {
    primary.current?.focus();
  }, [index]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onDone();
    }
  };

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" data-tour-overlay>
      {rect ? (
        <div
          aria-hidden="true"
          className="tour-spotlight fixed rounded-ui-md ring-2 ring-primary"
          style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-on-surface/30" />
      )}
      <div
        ref={box}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        onKeyDown={onKeyDown}
        className="tour-card fixed pointer-events-auto bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-2 p-4"
        style={{ width: W, left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
      >
        <p className="text-xs text-on-surface-variant mb-1">
          {tourTitle} · <span className="tabular-nums">{index + 1} of {steps.length}</span>
        </p>
        <h2 id="tour-title" className="font-semibold text-on-surface mb-1">
          {step.title}
        </h2>
        <p id="tour-body" className="text-sm text-on-surface-variant">
          {step.body}
        </p>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" onClick={onSkip} className="text-sm text-on-surface-variant hover:text-on-surface underline-offset-2 hover:underline">
            Skip tour
          </button>
          <div className="flex-1" />
          {index > 0 && (
            <button type="button" className="btn-secondary" onClick={() => onIndex(index - 1)}>
              Back
            </button>
          )}
          <button ref={primary} type="button" className="btn-primary" onClick={() => (last ? onDone() : onIndex(index + 1))}>
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
