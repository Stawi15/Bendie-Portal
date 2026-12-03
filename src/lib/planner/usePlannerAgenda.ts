'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useConfirm } from '@/contexts/ConfirmContext';
import type { PlannerAgendaItemClient, PlannerAgendaFormValues } from '@/components/portal/PlannerAgendaModal';
import { useLatestRequest, isAbortError } from '@/lib/useLatestRequest';

/*
 * Feature 046 — moved verbatim from the planner-agenda page so the page and Run of show
 * (Studio 2.0) share one copy of the load, save and delete logic.
 */

export type AgendaCapability = { hasPlannerIdentity: false } | { hasPlannerIdentity: true; canView: boolean; canManage: boolean };
export type ConfigStatus = 'pending' | 'stale' | 'failed' | 'unavailable' | 'backend_error';

export type PageState =
  | { kind: 'loading' }
  | { kind: 'denied' }
  | { kind: 'configuring'; status: ConfigStatus }
  | { kind: 'loaded'; canManage: boolean; items: PlannerAgendaItemClient[] };

export const orNull = (v: string) => (v.trim() ? v.trim() : null);

/** The organiser's time zone, so the server works out day numbers from the event's local start date. */
export const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

export function bodyFromValues(v: PlannerAgendaFormValues) {
  return {
    title: v.title.trim(),
    date: v.date,
    startTime: v.startTime || null,
    endTime: v.endTime || null,
    dayNumber: v.dayNumber ? Number(v.dayNumber) : null,
    dayLabel: orNull(v.dayLabel),
    subtitle: orNull(v.subtitle),
    speakers: orNull(v.speakers),
    mc: orNull(v.mc),
    roomName: orNull(v.roomName),
    trackName: orNull(v.trackName),
    itemType: orNull(v.itemType),
    description: orNull(v.description),
    notes: orNull(v.notes),
    timeZone: browserTimeZone(),
  };
}

export function usePlannerAgenda(eventId: string) {
  const confirm = useConfirm();
  const [state, setState] = useState<PageState>({ kind: 'loading' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlannerAgendaItemClient | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [lastDate, setLastDate] = useState<string | undefined>(undefined);

  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const startRequest = useLatestRequest();

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    const signal = startRequest();
    setState((s) => (s.kind === 'loaded' ? s : { kind: 'loading' }));
    try {
      const res = await fetch(`/api/events/${eventId}/planner-agenda`, { signal });
      if (requestIdRef.current !== requestId) return;
      if (!res.ok) {
        setState({ kind: 'denied' });
        return;
      }
      const data = await res.json();
      if (requestIdRef.current !== requestId) return;
      if (data.status) {
        setState({ kind: 'configuring', status: data.status });
        return;
      }
      const capability = data.capability as AgendaCapability;
      if (!capability?.hasPlannerIdentity || !capability.canView) {
        setState({ kind: 'denied' });
        return;
      }
      setState({ kind: 'loaded', canManage: capability.canManage, items: data.items ?? [] });
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      if (isAbortError(err)) return;
      console.error('Failed to load Planner Agenda', err);
      setState({ kind: 'configuring', status: 'backend_error' });
    }
  }, [eventId, startRequest]);

  useEffect(() => {
    load();
    return () => {
      requestIdRef.current += 1;
    };
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setLastDate(undefined);
    setModalError(null);
    setModalOpen(true);
  };
  const openEdit = (item: PlannerAgendaItemClient) => {
    setEditing(item);
    setModalError(null);
    setModalOpen(true);
  };
  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setModalError(null);
  };

  const handleSubmit = async (values: PlannerAgendaFormValues, keepOpen: boolean) => {
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await fetch(editing ? `/api/events/${eventId}/planner-agenda/${editing.id}` : `/api/events/${eventId}/planner-agenda`, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyFromValues(values)),
      });
      const data = await res.json().catch(() => ({}));
      if (!mountedRef.current) return;
      if (!res.ok) {
        setModalError(data.message ?? 'Could not save — try again.');
        return;
      }
      toast.success(editing ? 'Agenda item updated' : 'Agenda item added');
      if (!editing && keepOpen) {
        setLastDate(values.date);
        setResetKey((k) => k + 1);
      } else {
        setModalOpen(false);
      }
      await load();
    } catch (err) {
      if (!mountedRef.current) return;
      console.error('Planner Agenda: save failed', err);
      setModalError('Could not save — try again.');
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
  };


  const handleDelete = async (item: PlannerAgendaItemClient) => {
    const ok = await confirm({ message: `Delete "${item.title}" from the agenda? This cannot be undone.`, confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/events/${eventId}/planner-agenda/${item.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!mountedRef.current) return;
      if (!res.ok) {
        toast.error(data.message ?? 'Could not delete this item.');
        return;
      }
      toast.success('Agenda item deleted');
      await load();
    } catch (err) {
      if (!mountedRef.current) return;
      console.error('Planner Agenda: delete failed', err);
      toast.error('Could not delete this item.');
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  };

  return { state, modalOpen, editing, submitting, modalError, busyId, resetKey, lastDate, load, openCreate, openEdit, closeModal, handleSubmit, handleDelete };
}
