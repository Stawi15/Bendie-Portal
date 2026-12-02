'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import toast from 'react-hot-toast';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import type { PlannerParticipantClient } from '@/components/portal/PlannerPeopleModal';
import type { ParticipantLogisticsInfo } from '@/components/portal/PlannerPeopleList';
import { participantTravelGaps, matchesParticipant, type ParticipantFilter } from '@/lib/planner/participants';

/*
 * Feature 044a — Participants in the Studio 2.0 table: sortable, searchable, filterable
 * by travel gaps, a list on phones, the open participant highlighted. Same props and
 * actions as `PlannerPeopleList` (the page owns loading and saving); a row opens today's
 * participant editor, which Studio 2.0 shows in the side panel (043).
 */

type Props = {
  eventId: string;
  participants: PlannerParticipantClient[];
  canManage: boolean;
  busyId: number | null;
  onEdit: (participant: PlannerParticipantClient) => void;
  onRemove: (participant: PlannerParticipantClient) => void;
  addMenu?: React.ReactNode;
  logisticsById?: Map<number, ParticipantLogisticsInfo>;
  bendieAttendeeEmails?: Set<string>;
  /** The participant open in the editor (highlighted). */
  selectedId?: number | null;
};

const FILTERS: { value: ParticipantFilter; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'no_flight', label: 'No flight' },
  { value: 'no_hotel', label: 'No hotel' },
  { value: 'no_transport', label: 'No transport' },
];

const nameOf = (p: PlannerParticipantClient) => `${p.title ? `${p.title} ` : ''}${p.fullName}`;

function Travel({ eventId, p, info }: { eventId: string; p: PlannerParticipantClient; info: ParticipantLogisticsInfo | undefined | null }) {
  if (info === null) return <span className="text-on-surface-variant">Loading…</span>;
  const gaps = participantTravelGaps(info);
  const flight = info?.flightsLabel && info.flightsLabel !== 'Missing' ? info.flightsLabel : null;
  return (
    <span className="flex flex-col gap-1 min-w-0">
      <span className="flex flex-wrap gap-1">
        {flight ? <StatusBadge.Done icon="flight">{flight}</StatusBadge.Done> : <StatusBadge.Warning icon="flight">No flight</StatusBadge.Warning>}
        {info?.hotelLabel ? <StatusBadge.Done icon="hotel">{info.hotelLabel}</StatusBadge.Done> : <StatusBadge.Neutral icon="hotel">No hotel</StatusBadge.Neutral>}
        {info?.transportLabel ? (
          <StatusBadge.Done icon="directions_bus">{info.transportLabel}</StatusBadge.Done>
        ) : (
          <StatusBadge.Neutral icon="directions_bus">Unassigned</StatusBadge.Neutral>
        )}
      </span>
      {/* Today's quick links to add the missing pieces on Logistics. */}
      {(gaps.flight || gaps.hotel) && (
        <span className="flex gap-3 text-xs" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          {gaps.flight && (
            <Link href={`/portal/events/${eventId}/planner-logistics?product=planner&view=flights&participant=${p.id}`} className="font-medium text-primary hover:underline">
              Add flight<span className="sr-only"> for {p.fullName}</span>
            </Link>
          )}
          {gaps.hotel && (
            <Link href={`/portal/events/${eventId}/planner-logistics?product=planner&view=hotels&participant=${p.id}`} className="font-medium text-primary hover:underline">
              Add hotel<span className="sr-only"> for {p.fullName}</span>
            </Link>
          )}
        </span>
      )}
    </span>
  );
}

export function PlannerPeopleTableV2({ eventId, participants, canManage, busyId, onEdit, onRemove, addMenu, logisticsById, bendieAttendeeEmails, selectedId }: Props) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ParticipantFilter>('all');
  // undefined = travel not loaded yet → no travel filters until it is.
  const travelLoaded = logisticsById !== undefined;
  const shown = useMemo(
    () => participants.filter((p) => matchesParticipant(p, search, travelLoaded ? filter : 'all', logisticsById?.get(p.id))),
    [participants, search, filter, travelLoaded, logisticsById]
  );
  // Review fix 1: the open participant lives in the address (?participant=<id>), so a
  // refresh or a shared link reopens it. Restore once the list has loaded, then keep in step.
  const pathname = usePathname();
  // The browser's own history API (Next 15 keeps the router in step): instant, no server round trip.
  const setAddress = (next: URLSearchParams) => {
    const qs = next.toString();
    window.history.replaceState(window.history.state, '', qs ? `${pathname}?${qs}` : pathname);
  };
  const restored = useRef(false);
  // The id being restored: the sync below waits until the page has actually opened it
  // (opening is a state update, so in the same pass the open row still reads as none).
  const restoring = useRef<string | null>(null);
  useEffect(() => {
    if (restored.current || participants.length === 0) return;
    restored.current = true;
    const id = new URLSearchParams(window.location.search).get('participant');
    if (!id || !canManage) return;
    const p = participants.find((x) => String(x.id) === id);
    if (p) {
      restoring.current = id;
      return onEdit(p);
    }
    toast.error('That participant couldn’t be found.');
    const next = new URLSearchParams(window.location.search);
    next.delete('participant');
    setAddress(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restore once, on the first loaded list
  }, [participants]);
  useEffect(() => {
    if (!restored.current) return;
    const want = selectedId != null ? String(selectedId) : null;
    if (restoring.current) {
      if (want !== restoring.current) return;
      restoring.current = null;
    }
    const current = new URLSearchParams(window.location.search).get('participant');
    if (current === want) return;
    const next = new URLSearchParams(window.location.search);
    if (want) next.set('participant', want);
    else next.delete('participant');
    setAddress(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow the open participant only
  }, [selectedId]);

  const isBendie = (p: PlannerParticipantClient) => !!bendieAttendeeEmails && !!p.email && bendieAttendeeEmails.has(p.email.trim().toLowerCase());

  if (participants.length === 0) {
    return (
      <DataTable.Empty icon="groups" title="No participants yet">
        <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Add people you need to track for flights, hotels and transport.</p>
        {canManage && addMenu && <div className="flex justify-center mt-4">{addMenu}</div>}
      </DataTable.Empty>
    );
  }

  const columns: DataTableColumn<PlannerParticipantClient>[] = [
    {
      id: 'name',
      header: 'Name',
      sortValue: (p) => p.fullName.toLowerCase(),
      className: 'w-[26%]',
      cell: (p) => (
        <span className="block min-w-0">
          <span className="block font-medium text-on-surface truncate">{nameOf(p)}</span>
          <span className="flex flex-wrap items-center gap-1 mt-0.5">
            {p.gender && <span className="text-xs text-on-surface-variant">{p.gender}</span>}
            {isBendie(p) && <StatusBadge.Info icon="smartphone">Bendie attendee</StatusBadge.Info>}
          </span>
        </span>
      ),
    },
    {
      id: 'contact',
      header: 'Contact',
      priority: 'secondary',
      sortValue: (p) => (p.email ?? '').toLowerCase(),
      cell: (p) => <span className="block text-on-surface-variant truncate">{[p.email, p.phone].filter(Boolean).join(' · ') || '—'}</span>,
    },
    { id: 'travel', header: 'Travel', cell: (p) => <Travel eventId={eventId} p={p} info={travelLoaded ? logisticsById?.get(p.id) : null} /> },
    { id: 'passport', header: 'Passport', priority: 'secondary', sortValue: (p) => p.passport ?? '', cell: (p) => <span className="text-on-surface-variant">{p.passport || '—'}</span> },
    {
      id: 'dietary',
      header: 'Dietary needs',
      priority: 'secondary',
      sortValue: (p) => p.dietaryRequirements ?? '',
      cell: (p) => <span className="block text-on-surface-variant truncate">{p.dietaryRequirements || '—'}</span>,
    },
    ...(canManage
      ? ([
          {
            id: 'actions',
            header: 'Actions',
            hideHeader: true,
            className: 'w-[96px]',
            cell: (p: PlannerParticipantClient) => (
              <span className="inline-flex" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => onRemove(p)} disabled={busyId === p.id} className="h-8 px-2 rounded-ui-sm text-xs font-medium text-error hover:bg-error/5">
                  Remove<span className="sr-only"> {p.fullName}</span>
                </button>
              </span>
            ),
          },
        ] as DataTableColumn<PlannerParticipantClient>[])
      : []),
  ];

  return (
    <>
      <div className="flex flex-wrap items-end gap-2 mb-3">
        {travelLoaded && (
          <div role="tablist" aria-label="Travel gaps" className="inline-flex flex-wrap gap-1 p-1 rounded-ui-lg bg-surface-container-low">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                role="tab"
                aria-selected={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={`h-control px-3 rounded-ui-md text-sm font-medium ${filter === f.value ? 'bg-surface-container-lowest text-primary shadow-elev-1' : 'text-on-surface-variant hover:text-on-surface'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
        <div className="w-full sm:w-72">
          <label htmlFor="participants-search" className="sr-only">
            Search participants
          </label>
          <input id="participants-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email or phone…" className="input" />
        </div>
      </div>
      {shown.length === 0 ? (
        <DataTable.Empty icon="search" title="No participants match" />
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(p) => String(p.id)}
          // Today only managers can edit; viewers see the list.
          onOpenRow={canManage ? (p) => onEdit(p) : undefined}
          selectedRowId={selectedId != null ? String(selectedId) : null}
          label="Participants"
          rowLabel={(p) => (canManage ? `Edit ${nameOf(p)}` : nameOf(p))}
          renderListItem={(p) => {
            const info = logisticsById?.get(p.id);
            const gaps = participantTravelGaps(info);
            return (
              <span className="block min-w-0">
                <span className="block font-medium text-sm text-on-surface truncate">{nameOf(p)}</span>
                <span className="block text-xs text-on-surface-variant truncate">
                  {!travelLoaded ? 'Travel loading…' : [gaps.flight ? 'No flight' : 'Flight', gaps.hotel ? 'no hotel' : 'hotel', gaps.transport ? 'no transport' : 'transport'].join(' · ')}
                </span>
              </span>
            );
          }}
        >
          <DataTable.Body />
        </DataTable.Root>
      )}
    </>
  );
}
