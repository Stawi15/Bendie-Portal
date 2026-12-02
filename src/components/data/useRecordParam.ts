'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useNavigationGuard } from '@/components/form/DirtyGuard';

/**
 * Feature 033 (from 031's SpeakersPageV2) — the open record of a list page kept in
 * the address as `?<param>=<id>|new`. Back closes it, reload and links reopen it.
 * Unsaved changes are guarded: every way of moving the open record goes through
 * confirmLeave(), and a guarded Back restores the address.
 */
export function useRecordParam(param: string) {
  const pathname = usePathname();
  // Feature 044b (review fix 2): the browser's history API, which Next 15 keeps in step with
  // useSearchParams. Next's router re-fetched the page from the server on every change,
  // so on slow pages the address trailed the open record by seconds.
  const navigate = (kind: 'push' | 'replace', href: string) => {
    if (kind === 'push') window.history.pushState(null, '', href);
    else window.history.replaceState(null, '', href);
  };
  const searchParams = useSearchParams();
  const { confirmLeave, isDirty } = useNavigationGuard();

  const urlId = searchParams.get(param);
  const [openId, setOpenId] = useState<string | null>(urlId);
  const openedFromList = useRef(false);
  // True while the deep-link history swap below runs, so its intermediate address is ignored.
  const swappingHistory = useRef(false);

  const hrefFor = useCallback(
    (id: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (id) params.set(param, id);
      else params.delete(param);
      const qs = params.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [param, pathname, searchParams]
  );

  // A deep link (page opened with the parameter): put the list underneath it, so Back
  // stays on this page (and is guarded) instead of leaving.
  useEffect(() => {
    if (!urlId) return;
    const current = window.location.pathname + window.location.search + window.location.hash;
    swappingHistory.current = true;
    window.history.replaceState(window.history.state, '', hrefFor(null));
    window.history.pushState(window.history.state, '', current);
    openedFromList.current = true;
    const t = window.setTimeout(() => (swappingHistory.current = false), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  // The address changed (Back/Forward, or our own push): move the open record,
  // but ask first if there are unsaved changes; "Keep editing" restores the address.
  useEffect(() => {
    if (urlId === openId || swappingHistory.current) return;
    let cancelled = false;
    (async () => {
      if (isDirty()) {
        const ok = await confirmLeave();
        if (cancelled) return;
        if (!ok) {
          navigate('push', hrefFor(openId));
          return;
        }
      }
      setOpenId(urlId);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- react to the address only
  }, [urlId]);

  /** Opens a record (or 'new'), asking first about unsaved changes. Resolves false if kept. */
  const open = async (id: string) => {
    if (id === openId) return true;
    if (!(await confirmLeave())) return false;
    if (openId) {
      // Switching records: replace the entry, so close/Back return to the list, not the previous record.
      navigate('replace', hrefFor(id));
    } else {
      openedFromList.current = true;
      navigate('push', hrefFor(id));
    }
    return true;
  };

  /** Closes and returns the address to the list (no prompt: callers ask first). */
  const leave = () => {
    setOpenId(null);
    if (openedFromList.current) {
      openedFromList.current = false;
      window.history.back();
    } else {
      navigate('replace', hrefFor(null));
    }
  };

  const close = async () => {
    if (!(await confirmLeave())) return;
    leave();
  };

  /** After saving a new record: show it (now saved) in place of "new". */
  const replaceWith = (id: string) => {
    setOpenId(id);
    navigate('replace', hrefFor(id));
  };

  /** The address names a record that isn't in the list. */
  const clearUnknown = () => {
    openedFromList.current = false;
    setOpenId(null);
    navigate('replace', hrefFor(null));
  };

  return { openId, open, close, leave, replaceWith, clearUnknown };
}
