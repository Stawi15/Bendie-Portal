'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'next/navigation';
import { useCopilotSelection } from '@/lib/copilotSelection';
import { CopilotSelectionChip } from '@/components/copilot/CopilotSelectionChip';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { CellControls, FilterTabs, useRecordAddress } from '@/components/planner/plannerTableParts';
import type { PlannerFlightClient } from '@/components/portal/PlannerFlightModal';
import type { PlannerHotelBookingClient } from '@/components/portal/PlannerHotelModal';
import { legLabel, matchesFlight, matchesHotel, needsHotel, type FlightFilter, type HotelFilter } from '@/lib/planner/logistics';

/*
 * Feature 044d — Flights and Hotels on the Logistics page as Studio 2.0 tables. Same
 * props and actions as today's PlannerFlightList / PlannerHotelList (the page owns loading
 * and saving): one row per passenger leg / booking (never merged), the Confirmed tick
 * inline as today. A row opens today's editor in the side panel (043), highlighted and kept
 * in the address (`?flight=` / `?booking=`; `?participant=` stays the page's own
 * "add for this participant" link from Participants).
 */

function Empty({ icon, title, text, canManage, addLabel, onAdd, onImportCsv }: { icon: string; title: string; text: string; canManage: boolean; addLabel: string; onAdd?: () => void; onImportCsv?: () => void }) {
  return (
    <DataTable.Empty icon={icon} title={title}>
      {canManage && (onAdd || onImportCsv) && (
        <>
          <p className="text-sm text-on-surface-variant mt-1">{text}</p>
          <div className="flex justify-center gap-2 mt-4">
            {onImportCsv && (
              <button type="button" className="btn-secondary" onClick={onImportCsv}>
                Import spreadsheet
              </button>
            )}
            {onAdd && (
              <button type="button" className="btn-primary" onClick={onAdd}>
                {addLabel}
              </button>
            )}
          </div>
        </>
      )}
    </DataTable.Empty>
  );
}

function Toolbar<F extends string>({ id, label, filters, filter, setFilter, search, setSearch, placeholder, lead }: { id: string; label: string; filters: { value: F; label: string }[]; filter: F; setFilter: (f: F) => void; search: string; setSearch: (s: string) => void; placeholder: string; lead?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-2 mb-3">
      {lead}
      <FilterTabs label={label} options={filters} value={filter} onChange={setFilter} />
      <div className="w-full sm:w-72">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <input id={id} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={placeholder} className="input" />
      </div>
    </div>
  );
}

const deleteCell = <T,>(name: (t: T) => string, busy: (t: T) => boolean, onDelete: (t: T) => void) => ({
  id: 'actions',
  header: 'Actions',
  hideHeader: true,
  className: 'w-[84px]',
  cell: (t: T) => (
    <CellControls className="inline-flex">
      <button type="button" onClick={() => onDelete(t)} disabled={busy(t)} className="h-8 px-2 rounded-ui-sm text-xs font-medium text-error hover:bg-error/5">
        Delete<span className="sr-only"> {name(t)}</span>
      </button>
    </CellControls>
  ),
});

type FlightProps = {
  flights: PlannerFlightClient[];
  canManage: boolean;
  busyId: number | null;
  onEdit: (f: PlannerFlightClient) => void;
  onDelete: (f: PlannerFlightClient) => void;
  onToggleMarked: (f: PlannerFlightClient, next: boolean) => void;
  onAdd?: () => void;
  onImportCsv?: () => void;
  selectedId?: number | null;
};

const FLIGHT_FILTERS: { value: FlightFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'arrivals', label: 'Arrivals' },
  { value: 'departures', label: 'Departures' },
  { value: 'not_confirmed', label: 'Not confirmed' },
];
const flightName = (f: PlannerFlightClient) => `${f.passengerName} — ${legLabel(f.flightType)}${f.flightCode ? ` ${f.flightCode}` : ''}`;

export function PlannerFlightTableV2({ flights, canManage, busyId, onEdit, onDelete, onToggleMarked, onAdd, onImportCsv, selectedId }: FlightProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FlightFilter>('all');
  // 067b: opened from the Copilot's "Show these" → only those flights until cleared.
  const { eventId } = useParams<{ eventId: string }>();
  const selection = useCopilotSelection(eventId, 'flights');
  const picked = useMemo(() => (selection.ids ? flights.filter((f) => selection.ids!.has(String(f.id))) : flights), [flights, selection.ids]);
  const shown = useMemo(() => picked.filter((f) => matchesFlight(f, search, filter)), [picked, search, filter]);
  useRecordAddress({ param: 'flight', items: flights, getId: (f) => String(f.id), selectedId: selectedId != null ? String(selectedId) : null, canOpen: canManage, onOpen: onEdit, notFoundMessage: 'That flight couldn’t be found.' });

  if (flights.length === 0)
    return <Empty icon="flight" title="No flights yet" text="Add flights one at a time, or import several using the spreadsheet template." canManage={canManage} addLabel="Add Flight" onAdd={onAdd} onImportCsv={onImportCsv} />;

  const columns: DataTableColumn<PlannerFlightClient>[] = [
    { id: 'participant', header: 'Participant', sortValue: (f) => f.passengerName.toLowerCase(), className: 'w-[24%]', cell: (f) => <span className="block font-medium text-on-surface truncate">{f.passengerName}</span> },
    {
      id: 'leg',
      header: 'Leg',
      sortValue: (f) => legLabel(f.flightType),
      cell: (f) => {
        const leg = legLabel(f.flightType);
        return leg === 'Arrival' ? <StatusBadge.Info icon="flight_land">Arrival</StatusBadge.Info> : leg === 'Departure' ? <StatusBadge.Info icon="flight_takeoff">Departure</StatusBadge.Info> : <span className="text-on-surface-variant">{leg}</span>;
      },
    },
    { id: 'flight', header: 'Flight', sortValue: (f) => f.flightCode ?? '', cell: (f) => <span className="text-on-surface-variant">{[f.flightCode, f.region].filter(Boolean).join(' · ') || '—'}</span> },
    { id: 'date', header: 'Date', priority: 'secondary', sortValue: (f) => f.flightDate ?? '', cell: (f) => <span className="text-on-surface-variant tabular-nums">{f.flightDate ?? '—'}</span> },
    {
      id: 'times',
      header: 'Depart → arrive',
      priority: 'secondary',
      cell: (f) => <span className="text-on-surface-variant tabular-nums">{[f.departureTime?.slice(0, 5), f.arrivalTime?.slice(0, 5)].filter(Boolean).join(' → ') || '—'}</span>,
    },
    {
      id: 'confirmed',
      header: 'Confirmed',
      sortValue: (f) => (f.marked ? 1 : 0),
      cell: (f) => (
        <CellControls>
          <label className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant cursor-pointer">
            <input type="checkbox" className="w-4 h-4 accent-primary rounded" checked={f.marked} disabled={!canManage || busyId === f.id} onChange={(e) => onToggleMarked(f, e.target.checked)} aria-label={`Confirmed: ${flightName(f)}`} />
            <span aria-hidden="true">{f.marked ? 'Yes' : 'No'}</span>
          </label>
        </CellControls>
      ),
    },
    ...(canManage ? [deleteCell<PlannerFlightClient>(flightName, (f) => busyId === f.id, onDelete)] : []),
  ];

  return (
    <>
      <Toolbar id="flights-search" label="Which flights" filters={FLIGHT_FILTERS} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} placeholder="Search participant or flight…" lead={selection.ids && <CopilotSelectionChip count={picked.length} onClear={selection.clear} />} />
      {shown.length === 0 ? (
        <DataTable.Empty icon="search" title="No flights match" />
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(f) => String(f.id)}
          onOpenRow={canManage ? onEdit : undefined}
          selectedRowId={selectedId != null ? String(selectedId) : null}
          label="Flights"
          rowLabel={(f) => (canManage ? `Edit ${flightName(f)}` : flightName(f))}
          renderListItem={(f) => (
            <span className="block min-w-0">
              <span className="block font-medium text-sm text-on-surface truncate">{f.passengerName}</span>
              <span className="block text-xs text-on-surface-variant truncate">
                {[legLabel(f.flightType), f.flightCode, f.flightDate].filter(Boolean).join(' · ')} · {f.marked ? 'Confirmed' : 'Not confirmed'}
              </span>
            </span>
          )}
        >
          <DataTable.Body />
        </DataTable.Root>
      )}
    </>
  );
}

type HotelProps = {
  bookings: PlannerHotelBookingClient[];
  canManage: boolean;
  busyId: number | null;
  onEdit: (b: PlannerHotelBookingClient) => void;
  onDelete: (b: PlannerHotelBookingClient) => void;
  onAdd?: () => void;
  onImportCsv?: () => void;
  selectedId?: number | null;
};

const HOTEL_FILTERS: { value: HotelFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'needs_hotel', label: 'Needs a hotel' },
  { value: 'not_required', label: 'Not required' },
];
const bookingName = (b: PlannerHotelBookingClient) => `${b.passengerName}${b.hotelName ? ` — ${b.hotelName}` : ''}`;

export function PlannerHotelTableV2({ bookings, canManage, busyId, onEdit, onDelete, onAdd, onImportCsv, selectedId }: HotelProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HotelFilter>('all');
  const { eventId } = useParams<{ eventId: string }>();
  const selection = useCopilotSelection(eventId, 'hotels');
  const picked = useMemo(() => (selection.ids ? bookings.filter((b) => selection.ids!.has(String(b.id))) : bookings), [bookings, selection.ids]);
  const shown = useMemo(() => picked.filter((b) => matchesHotel(b, search, filter)), [picked, search, filter]);
  useRecordAddress({ param: 'booking', items: bookings, getId: (b) => String(b.id), selectedId: selectedId != null ? String(selectedId) : null, canOpen: canManage, onOpen: onEdit, notFoundMessage: 'That hotel booking couldn’t be found.' });

  if (bookings.length === 0)
    return <Empty icon="hotel" title="No hotel bookings yet" text="Add bookings one at a time, or import several using the spreadsheet template." canManage={canManage} addLabel="Add Hotel Booking" onAdd={onAdd} onImportCsv={onImportCsv} />;

  const columns: DataTableColumn<PlannerHotelBookingClient>[] = [
    { id: 'participant', header: 'Participant', sortValue: (b) => b.passengerName.toLowerCase(), className: 'w-[24%]', cell: (b) => <span className="block font-medium text-on-surface truncate">{b.passengerName}</span> },
    {
      id: 'stay',
      header: 'Stay',
      sortValue: (b) => (needsHotel(b) ? 0 : b.accommodationRequired ? 1 : 2),
      cell: (b) =>
        !b.accommodationRequired ? (
          <StatusBadge.Neutral icon="hotel">Not required</StatusBadge.Neutral>
        ) : needsHotel(b) ? (
          <StatusBadge.Warning icon="hotel">Pending</StatusBadge.Warning>
        ) : (
          <StatusBadge.Done icon="hotel">Booked</StatusBadge.Done>
        ),
    },
    {
      id: 'hotel',
      header: 'Hotel / room',
      sortValue: (b) => b.hotelName ?? '',
      cell: (b) => <span className="block text-on-surface-variant truncate">{b.accommodationRequired ? [b.hotelName, b.roomNumber ? `Room ${b.roomNumber}` : null].filter(Boolean).join(' · ') || '—' : '—'}</span>,
    },
    { id: 'dates', header: 'Check-in → out', priority: 'secondary', sortValue: (b) => b.checkInDate ?? '', cell: (b) => <span className="text-on-surface-variant tabular-nums">{[b.checkInDate, b.checkOutDate].filter(Boolean).join(' → ') || '—'}</span> },
    { id: 'nights', header: 'Nights', priority: 'secondary', sortValue: (b) => b.nightsCount ?? -1, cell: (b) => <span className="text-on-surface-variant tabular-nums">{b.nightsCount ?? '—'}</span> },
    ...(canManage ? [deleteCell<PlannerHotelBookingClient>(bookingName, (b) => busyId === b.id, onDelete)] : []),
  ];

  return (
    <>
      <Toolbar id="hotels-search" label="Which bookings" filters={HOTEL_FILTERS} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} placeholder="Search participant, hotel or room…" lead={selection.ids && <CopilotSelectionChip count={picked.length} onClear={selection.clear} />} />
      {shown.length === 0 ? (
        <DataTable.Empty icon="search" title="No bookings match" />
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(b) => String(b.id)}
          onOpenRow={canManage ? onEdit : undefined}
          selectedRowId={selectedId != null ? String(selectedId) : null}
          label="Hotel bookings"
          rowLabel={(b) => (canManage ? `Edit ${bookingName(b)}` : bookingName(b))}
          renderListItem={(b) => (
            <span className="block min-w-0">
              <span className="block font-medium text-sm text-on-surface truncate">{b.passengerName}</span>
              <span className="block text-xs text-on-surface-variant truncate">
                {!b.accommodationRequired ? 'Not required' : needsHotel(b) ? 'Hotel pending' : [b.hotelName, b.roomNumber ? `Room ${b.roomNumber}` : null].filter(Boolean).join(' · ')}
              </span>
            </span>
          )}
        >
          <DataTable.Body />
        </DataTable.Root>
      )}
    </>
  );
}
