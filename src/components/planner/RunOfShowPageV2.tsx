'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { DataTable } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { PlannerAgendaModal, type PlannerAgendaItemClient } from '@/components/portal/PlannerAgendaModal';
import { PlannerProductionModal, type PlannerProductionSessionClient } from '@/components/portal/PlannerProductionModal';
import { CellControls, FilterTabs, useRecordAddress } from '@/components/planner/plannerTableParts';
import { useWorkspaceProducts } from '@/components/shell/WorkspaceProducts';
import { getSectionMeta } from '@/lib/eventSectionMeta';
import { usePlannerAgenda } from '@/lib/planner/usePlannerAgenda';
import { usePlannerProduction } from '@/lib/planner/usePlannerProduction';
import { buildRunOfShow, countEntries, type Entry, type LayerFilter } from '@/lib/planner/runOfShow';

/*
 * Feature 046 — Run of show (Studio 2.0; docs 17/19 J6): one timeline per day with two
 * layers, the Planner agenda and Production. Nothing is guessed: agenda items and
 * production sessions are never nested under each other (no data link exists); only
 * Production's parallel tracks sit under their parent session. Production notes are marked
 * internal (team only). Add / edit / delete use today's editors (side panel) and the same
 * logic as the Agenda and Production pages (shared hooks); imports stay on those pages.
 */

const NO_AGENDA: PlannerAgendaItemClient[] = [];
const NO_SESSIONS: PlannerProductionSessionClient[] = [];
const NO_ENTRIES: { key: string; open: () => void; editable: boolean }[] = [];

const LAYERS: { value: LayerFilter; label: string }[] = [
  { value: 'both', label: 'Both' },
  { value: 'agenda', label: 'Agenda' },
  { value: 'production', label: 'Production' },
];

function dayTitle(date: string | null, label: string) {
  if (!date) return label || 'No date';
  const d = new Date(`${date}T00:00:00`);
  const pretty = Number.isNaN(d.getTime()) ? date : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return label ? `${label} · ${pretty}` : pretty;
}

export function RunOfShowPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const ws = useWorkspaceProducts();
  const ag = usePlannerAgenda(eventId);
  const pr = usePlannerProduction(eventId);
  const [layer, setLayer] = useState<LayerFilter>('both');
  const [search, setSearch] = useState('');

  // Production's load resets to "loading" on every refresh (today's page logic); keep the last
  // loaded lists on screen meanwhile so the timeline doesn't blink after each save.
  const lastAgenda = useRef<PlannerAgendaItemClient[]>(NO_AGENDA);
  const lastSessions = useRef<PlannerProductionSessionClient[]>(NO_SESSIONS);
  const everLoaded = useRef(false);
  const agendaItemsNow = ag.state.kind === 'loaded' ? ag.state.items : null;
  const sessionsNow = pr.state.kind === 'loaded' ? pr.state.sessions : null;
  if (agendaItemsNow) lastAgenda.current = agendaItemsNow;
  if (sessionsNow) lastSessions.current = sessionsNow;
  if (agendaItemsNow || sessionsNow) everLoaded.current = true;
  const agendaItems = agendaItemsNow ?? (ag.state.kind === 'loading' ? lastAgenda.current : NO_AGENDA);
  const sessions = sessionsNow ?? (pr.state.kind === 'loading' ? lastSessions.current : NO_SESSIONS);
  const canManageAgenda = ag.state.kind === 'loaded' && ag.state.canManage;
  const canManageProduction = pr.state.kind === 'loaded' && pr.state.capability.canManage;
  const days = useMemo(() => buildRunOfShow(agendaItems, sessions, layer, search), [agendaItems, sessions, layer, search]);
  const loading = !everLoaded.current && (ag.state.kind === 'loading' || pr.state.kind === 'loading');
  const settled = ag.state.kind !== 'loading' && pr.state.kind !== 'loading';
  const bothFailed = settled && ag.state.kind !== 'loaded' && pr.state.kind !== 'loaded';

  // The open entry in the address (?entry=agenda:<id> | production:<id>).
  const all = useMemo(
    () => [...agendaItems.map((a) => ({ key: `agenda:${a.id}`, open: () => ag.openEdit(a), editable: canManageAgenda && !a.readOnly })), ...sessions.map((s) => ({ key: `production:${s.id}`, open: () => pr.openEdit(s), editable: canManageProduction }))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agendaItems, sessions, canManageAgenda, canManageProduction]
  );
  const selectedKey = ag.modalOpen && ag.editing ? `agenda:${ag.editing.id}` : pr.modalOpen && pr.editing ? `production:${pr.editing.id}` : null;
  // Restore only once both layers have settled: otherwise an agenda entry could be looked up
  // while only Production has arrived, and be reported missing.
  const bothSettled = ag.state.kind !== 'loading' && pr.state.kind !== 'loading';
  useRecordAddress({
    param: 'entry',
    items: bothSettled ? all.filter((x) => x.editable) : NO_ENTRIES,
    getId: (x) => x.key,
    selectedId: selectedKey,
    canOpen: true,
    onOpen: (x) => x.open(),
    notFoundMessage: 'That run-of-show entry couldn’t be found.',
  });

  const open = (e: Entry) => {
    if (e.layer === 'agenda') {
      const a = agendaItems.find((x) => x.id === e.id);
      if (a && canManageAgenda && !a.readOnly) ag.openEdit(a);
    } else {
      const s = sessions.find((x) => x.id === e.id);
      if (s && canManageProduction) pr.openEdit(s);
    }
  };
  const editable = (e: Entry) => (e.layer === 'agenda' ? canManageAgenda && !e.readOnly : canManageProduction);
  const remove = (e: Entry) => {
    if (e.layer === 'agenda') {
      const a = agendaItems.find((x) => x.id === e.id);
      if (a) void ag.handleDelete(a);
    } else {
      const s = sessions.find((x) => x.id === e.id);
      if (s) void pr.handleDelete(s);
    }
  };
  const busy = (e: Entry) => (e.layer === 'agenda' ? ag.busyId === e.id : pr.busyId === e.id);
  const href = (key: string) => {
    const meta = getSectionMeta(key);
    return meta && ws ? ws.sectionHref(meta) : `/portal/events/${eventId}/${key}`;
  };

  const row = (e: Entry, nested = false) => {
    const isOpen = selectedKey === e.key;
    const canOpen = editable(e);
    return (
      <li key={e.key} className={nested ? 'ml-6 border-l-2 border-outline-variant pl-3' : ''}>
        <div className={`flex items-start gap-3 px-3 py-2.5 rounded-ui-md ${isOpen ? 'bg-primary/5 ring-1 ring-primary/30' : 'hover:bg-surface-container-low/60'}`}>
          <span className="w-[92px] flex-shrink-0 text-sm tabular-nums text-on-surface-variant pt-0.5">{e.start ? `${e.start}${e.end ? `–${e.end}` : ''}` : '—'}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              {e.layer === 'agenda' ? (
                <StatusBadge.Info icon="event_note">Agenda</StatusBadge.Info>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium bg-product-planner-bg text-product-planner-fg">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {nested ? 'call_split' : 'theaters'}
                  </span>
                  {nested ? 'Parallel track' : 'Production'}
                </span>
              )}
              {canOpen ? (
                <button type="button" onClick={() => open(e)} aria-current={isOpen ? 'true' : undefined} className="text-left text-sm font-medium text-on-surface hover:underline">
                  {e.title}
                </button>
              ) : (
                <span className="text-sm font-medium text-on-surface">{e.title}</span>
              )}
              {e.readOnly && <StatusBadge.Neutral icon="sync">From Bendie agenda</StatusBadge.Neutral>}
              {e.internal && <StatusBadge.Warning icon="lock">Internal notes</StatusBadge.Warning>}
              {e.status && e.layer === 'production' && <span className="text-xs text-on-surface-variant capitalize">{e.status}</span>}
            </span>
            {e.detail && <span className="block text-xs text-on-surface-variant mt-0.5 truncate">{e.detail}</span>}
          </span>
          {canOpen && (
            <CellControls className="flex-shrink-0">
              <button type="button" onClick={() => remove(e)} disabled={busy(e)} className="h-8 px-2 rounded-ui-sm text-xs font-medium text-error hover:bg-error/5">
                Delete<span className="sr-only"> {e.title}</span>
              </button>
            </CellControls>
          )}
        </div>
        {e.children.length > 0 && <ul className="mt-1 space-y-1">{e.children.map((c) => row(c, true))}</ul>}
      </li>
    );
  };

  const total = countEntries(days);
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-4 min-w-0">
          <span className="w-10 h-10 rounded-ui-md bg-product-planner-bg text-product-planner-fg flex items-center justify-center flex-shrink-0" aria-hidden="true">
            <span className="material-symbols-outlined text-[22px]">view_timeline</span>
          </span>
          <div className="min-w-0">
            <h1 className="font-headline-md text-headline-md text-on-surface">Run of show</h1>
            <p className="text-body-sm font-body-sm text-on-surface-variant mt-1 max-w-2xl">
              The Planner agenda and what production needs to happen, on one timeline per day.{' '}
              <Link href={href('planner-agenda')} className="font-medium text-primary hover:underline">
                Agenda list
              </Link>{' '}
              ·{' '}
              <Link href={href('planner-production')} className="font-medium text-primary hover:underline">
                Production list
              </Link>{' '}
              for imports.
            </p>
          </div>
        </div>
        <span className="flex flex-wrap gap-2">
          {canManageAgenda && (
            <button type="button" className="btn-secondary" onClick={ag.openCreate}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              Agenda item
            </button>
          )}
          {canManageProduction && (
            <button type="button" className="btn-primary" onClick={pr.openCreate}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              Production session
            </button>
          )}
        </span>
      </div>

      {settled && (ag.state.kind !== 'loaded') !== (pr.state.kind !== 'loaded') && (
        <p className="mb-3 rounded-ui-md border border-status-info-border bg-status-info-bg px-3 py-2 text-sm text-status-info-fg" role="status">
          {ag.state.kind !== 'loaded' ? 'The Planner agenda isn’t available to you, so only Production is shown.' : 'Production isn’t available to you, so only the agenda is shown.'}
        </p>
      )}

      {loading ? (
        <DataTable.Loading />
      ) : bothFailed ? (
        <DataTable.Error title="We couldn’t load the run of show." onRetry={() => { void ag.load(); void pr.load(); }} />
      ) : agendaItems.length + sessions.length === 0 ? (
        <DataTable.Empty icon="view_timeline" title="Nothing on the run of show yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Add agenda items and production sessions; they appear here in time order, day by day.</p>
        </DataTable.Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2 mb-3">
            <FilterTabs label="Layers" options={LAYERS} value={layer} onChange={setLayer} />
            <div className="w-full sm:w-72">
              <label htmlFor="ros-search" className="sr-only">
                Search the run of show
              </label>
              <input id="ros-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, room, speaker…" className="input" />
            </div>
            <span className="text-xs text-on-surface-variant">{total} shown</span>
          </div>
          {days.length === 0 ? (
            <DataTable.Empty icon="search" title="Nothing matches" />
          ) : (
            <div className="space-y-4">
              {days.map((d) => (
                <section key={d.date ?? 'none'} aria-label={dayTitle(d.date, d.label)} className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-3">
                  <h2 className="px-3 pt-1 pb-2 text-sm font-semibold text-on-surface">{dayTitle(d.date, d.label)}</h2>
                  <ul className="space-y-1">{d.entries.map((e) => row(e))}</ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      <PlannerAgendaModal open={ag.modalOpen} editing={ag.editing} submitting={ag.submitting} error={ag.modalError} resetKey={ag.resetKey} lastDate={ag.lastDate} onClose={ag.closeModal} onSubmit={ag.handleSubmit} />
      <PlannerProductionModal
        key={`ros-production-${pr.modalResetKey}`}
        open={pr.modalOpen}
        editing={pr.editing}
        parallelOptions={sessions.map((s) => ({ id: s.id, label: s.sessionTitle ?? `Session #${s.id}` }))}
        submitting={pr.submitting}
        serverError={pr.modalError}
        onClose={pr.closeModal}
        onSubmit={pr.handleSubmit}
        presetContext={pr.lastProductionContext}
      />
    </div>
  );
}
