'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useConfirm } from '@/contexts/ConfirmContext';
import type { PlannerProductionSessionClient, PlannerProductionFormValues, PlannerProductionPresetContext } from '@/components/portal/PlannerProductionModal';
import { useLatestRequest, isAbortError } from '@/lib/useLatestRequest';

/*
 * Feature 046 — moved verbatim from the planner-production page so the page and Run of show
 * (Studio 2.0) share one copy of the load, save and delete logic.
 */

export type ProductionCapability = { hasPlannerIdentity: false } | { hasPlannerIdentity: true; canView: boolean; canManage: boolean };
export type ConfigStatus = 'pending' | 'stale' | 'failed' | 'unavailable' | 'backend_error';

export type PageState =
  | { kind: 'loading' }
  | { kind: 'denied' }
  | { kind: 'configuring'; status: ConfigStatus }
  | { kind: 'loaded'; capability: Extract<ProductionCapability, { hasPlannerIdentity: true }>; sessions: PlannerProductionSessionClient[] };

export function usePlannerProduction(eventId: string) {
  const confirm = useConfirm();
  const [state, setState] = useState<PageState>({ kind: 'loading' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlannerProductionSessionClient | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<{ category: string; message: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [modalResetKey, setModalResetKey] = useState(0);
  const [lastProductionContext, setLastProductionContext] = useState<PlannerProductionPresetContext | undefined>(undefined);

  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  // Rapid-navigation performance pass — see src/lib/useLatestRequest.ts.
  const startRequest = useLatestRequest();

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    const signal = startRequest();
    setState({ kind: 'loading' });
    try {
      const res = await fetch(`/api/events/${eventId}/planner-production`, { signal });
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
      setState({ kind: 'loaded', capability: data.capability, sessions: data.sessions ?? [] });
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      if (isAbortError(err)) return;
      console.error('Failed to load Planner Production', err);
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
    setLastProductionContext(undefined);
    setModalError(null);
    setModalOpen(true);
  };
  const openEdit = (session: PlannerProductionSessionClient) => {
    setEditing(session);
    setModalError(null);
    setModalOpen(true);
  };
  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setModalError(null);
  };

  const handleSubmit = async (values: PlannerProductionFormValues, keepOpen: boolean) => {
    setSubmitting(true);
    setModalError(null);
    const status = values.status === 'auto' ? null : values.status;
    const body = {
      sessionTitle: values.sessionTitle,
      sessionDate: values.sessionDate,
      dayNumber: values.dayNumber ? Number(values.dayNumber) : null,
      startTime: values.startTime || null,
      endTime: values.endTime || null,
      taskType: values.taskType || null,
      trackName: values.trackName || null,
      roomName: values.roomName || null,
      isParallel: values.isParallel,
      parentProductionId: values.parentProductionId ? Number(values.parentProductionId) : null,
      sortOrder: values.sortOrder ? Number(values.sortOrder) : null,
      participants: values.participants || null,
      mode: values.mode || null,
      micType: values.micType || null,
      presentation: values.presentation || null,
      mainScreen: values.mainScreen || null,
      notes: values.notes || null,
      stageHandNotes: values.stageHandNotes || null,
      guestExperience: values.guestExperience || null,
      status,
    };
    try {
      const res = editing
        ? await fetch(`/api/events/${eventId}/planner-production/${editing.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await fetch(`/api/events/${eventId}/planner-production`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      const data = await res.json();
      if (!mountedRef.current) return;
      if (!res.ok) {
        setModalError({ category: data.error ?? 'planner_write_failed', message: data.message ?? 'Could not save — try again.' });
        return;
      }
      toast.success(editing ? 'Session updated' : 'Session added');
      if (!editing && keepOpen) {
        setModalResetKey((k) => k + 1);
        setLastProductionContext({ sessionDate: values.sessionDate, dayNumber: values.dayNumber, trackName: values.trackName, roomName: values.roomName });
      } else {
        setModalOpen(false);
      }
      await load();
    } catch (err) {
      if (!mountedRef.current) return;
      console.error('Planner Production: save failed', err);
      setModalError({ category: 'planner_write_failed', message: 'Could not save — try again.' });
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
  };


  const handleDelete = async (session: PlannerProductionSessionClient) => {
    const ok = await confirm({ message: `Delete "${session.sessionTitle}"? This cannot be undone.`, confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    setBusyId(session.id);
    try {
      const res = await fetch(`/api/events/${eventId}/planner-production/${session.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!mountedRef.current) return;
      if (!res.ok) {
        toast.error(data.message ?? 'Could not delete session.');
        return;
      }
      toast.success('Session deleted');
      await load();
    } catch (err) {
      if (!mountedRef.current) return;
      console.error('Planner Production: delete failed', err);
      toast.error('Could not delete session.');
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  };

  return { state, modalOpen, editing, submitting, modalError, busyId, modalResetKey, lastProductionContext, load, openCreate, openEdit, closeModal, handleSubmit, handleDelete };
}
