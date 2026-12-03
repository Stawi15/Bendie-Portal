'use client';

import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import type { PlannerAssignmentClient, PlannerGroundTransportMovement, PlannerGroundTransportVehicle } from '@/components/portal/PlannerGroundTransportList';
import { canDropOn, matchesMovement, occupancyTone, passengerMatches } from '@/lib/planner/transport';

/*
 * Feature 045 — Ground transport as a board (Studio 2.0; doc 19 J5). Each movement is a
 * card; its vehicles are columns with live occupancy; passengers are chips. A manager can
 * drag a chip onto another vehicle of the same movement (the same move endpoint as the
 * Move form; the server enforces capacity). The keyboard and screen-reader way stays
 * today's: each chip has Move… (the Move form, in the side panel) and Unassign. Same props
 * as today's PlannerGroundTransportList, plus `onMoveTo` for drops.
 */

type Props = {
  movements: PlannerGroundTransportMovement[];
  canManage: boolean;
  busyId: number | null;
  onEditMovement: (m: PlannerGroundTransportMovement) => void;
  onDeleteMovement: (m: PlannerGroundTransportMovement) => void;
  onAddVehicle: (m: PlannerGroundTransportMovement) => void;
  onEditVehicle: (v: PlannerGroundTransportVehicle) => void;
  onDeleteVehicle: (v: PlannerGroundTransportVehicle) => void;
  onAssign: (v: PlannerGroundTransportVehicle) => void;
  onMove: (a: PlannerAssignmentClient) => void;
  onUnassign: (a: PlannerAssignmentClient) => void;
  onAddMovement?: () => void;
  /** Drag-and-drop move; resolves true when saved. Omit to turn dragging off. */
  onMoveTo?: (a: PlannerAssignmentClient, toVehicleId: number) => Promise<boolean>;
};

const vehicleLabel = (v: PlannerGroundTransportVehicle) => `${v.vehicleType} #${v.vehicleNo}`;

function Occupancy({ v }: { v: PlannerGroundTransportVehicle }) {
  const tone = occupancyTone(v.occupancy, v.maxCapacity);
  const text = `${v.occupancy}/${v.maxCapacity} seats`;
  if (tone === 'over') return <StatusBadge.Blocking icon="error">{text} · over</StatusBadge.Blocking>;
  if (tone === 'full') return <StatusBadge.Warning icon="event_seat">{text} · full</StatusBadge.Warning>;
  if (tone === 'empty') return <StatusBadge.Neutral icon="event_seat">{text}</StatusBadge.Neutral>;
  return <StatusBadge.Done icon="event_seat">{text}</StatusBadge.Done>;
}

const textBtn = 'h-8 px-2 rounded-ui-sm text-xs font-medium text-primary hover:bg-primary/5 disabled:opacity-50';
const dangerBtn = 'h-8 px-2 rounded-ui-sm text-xs font-medium text-error hover:bg-error/5 disabled:opacity-50';

export function PlannerTransportBoardV2({ movements, canManage, busyId, onEditMovement, onDeleteMovement, onAddVehicle, onEditVehicle, onDeleteVehicle, onAssign, onMove, onUnassign, onAddMovement, onMoveTo }: Props) {
  const [search, setSearch] = useState('');
  const [dragging, setDragging] = useState<PlannerAssignmentClient | null>(null);
  const [overVehicle, setOverVehicle] = useState<number | null>(null);
  const [moving, setMoving] = useState<number | null>(null);
  const shown = useMemo(() => movements.filter((m) => matchesMovement(m, search)), [movements, search]);
  const canDrag = canManage && !!onMoveTo;

  if (movements.length === 0) {
    return (
      <DataTable.Empty icon="directions_bus" title="No transport movements yet">
        {canManage && (
          <>
            <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
              Start with a movement (e.g. “Airport pickup — Day 1”), then add vehicles and assign participants to them.
            </p>
            {onAddMovement && (
              <div className="mt-4">
                <button type="button" className="btn-primary" onClick={onAddMovement}>
                  Add Movement
                </button>
              </div>
            )}
          </>
        )}
      </DataTable.Empty>
    );
  }

  const drop = async (vehicle: PlannerGroundTransportVehicle) => {
    const a = dragging;
    setDragging(null);
    setOverVehicle(null);
    if (!a || !onMoveTo || !canDropOn(a, vehicle)) return;
    setMoving(a.id);
    try {
      await onMoveTo(a, vehicle.id);
    } finally {
      setMoving(null);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <div className="w-full sm:w-72">
          <label htmlFor="transport-search" className="sr-only">
            Search movements or passengers
          </label>
          <input id="transport-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search movement, route or passenger…" className="input" />
        </div>
        {canDrag && <p className="text-xs text-on-surface-variant">Drag a passenger to another vehicle in the same movement, or use Move….</p>}
      </div>

      {shown.length === 0 ? (
        <DataTable.Empty icon="search" title="No movements or passengers match" />
      ) : (
        <div className="space-y-4">
          {shown.map((m) => (
            <section key={m.id} aria-labelledby={`mv-${m.id}`} className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <h3 id={`mv-${m.id}`} className="text-sm font-semibold text-on-surface">
                    {m.movementName}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {m.route} · {m.movementDate}
                    {m.pickupTime ? ` · ${m.pickupTime.slice(0, 5)}` : ''} · {m.vehicles.length} vehicle{m.vehicles.length === 1 ? '' : 's'}
                  </p>
                </div>
                {canManage && (
                  <span className="flex gap-1">
                    <button type="button" className={textBtn} onClick={() => onAddVehicle(m)} disabled={busyId === m.id}>
                      Add vehicle<span className="sr-only"> to {m.movementName}</span>
                    </button>
                    <button type="button" className={textBtn} onClick={() => onEditMovement(m)} disabled={busyId === m.id}>
                      Edit<span className="sr-only"> {m.movementName}</span>
                    </button>
                    <button type="button" className={dangerBtn} onClick={() => onDeleteMovement(m)} disabled={busyId === m.id}>
                      Delete<span className="sr-only"> {m.movementName}</span>
                    </button>
                  </span>
                )}
              </div>

              {m.vehicles.length === 0 ? (
                <p className="text-xs text-on-surface-variant">No vehicles yet{canManage ? ' — add one to start assigning participants.' : '.'}</p>
              ) : (
                <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]">
                  {m.vehicles.map((v) => {
                    const droppable = !!dragging && canDropOn(dragging, v);
                    return (
                      <div
                        key={v.id}
                        aria-label={`${vehicleLabel(v)}, ${v.occupancy} of ${v.maxCapacity} seats`}
                        role="group"
                        onDragOver={(e) => {
                          if (!droppable) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (overVehicle !== v.id) setOverVehicle(v.id);
                        }}
                        onDragLeave={() => overVehicle === v.id && setOverVehicle(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          void drop(v);
                        }}
                        className={`rounded-ui-md border p-3 flex flex-col gap-2 transition-colors duration-motion-fast ${
                          overVehicle === v.id ? 'border-primary bg-primary/5' : droppable ? 'border-dashed border-primary/50' : 'border-outline-variant bg-surface-container-low/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-on-surface truncate">{vehicleLabel(v)}</p>
                            <p className="text-xs text-on-surface-variant truncate">
                              {v.route}
                              {v.status ? ` · ${v.status}` : ''}
                            </p>
                          </div>
                          <Occupancy v={v} />
                        </div>
                        {v.assignments.length === 0 ? (
                          <p className="text-xs text-on-surface-variant py-2">{droppable ? 'Drop here' : 'No passengers yet'}</p>
                        ) : (
                          <ul className="flex flex-col gap-1" aria-label={`Passengers in ${vehicleLabel(v)}`}>
                            {v.assignments.map((a) => {
                              const hit = passengerMatches(a.passengerName, search);
                              return (
                                <li
                                  key={a.id}
                                  draggable={canDrag && moving === null}
                                  onDragStart={(e) => {
                                    e.dataTransfer.effectAllowed = 'move';
                                    e.dataTransfer.setData('text/plain', String(a.id));
                                    setDragging(a);
                                  }}
                                  onDragEnd={() => {
                                    setDragging(null);
                                    setOverVehicle(null);
                                  }}
                                  className={`flex flex-col rounded-ui-sm bg-surface-container-lowest border px-2 py-1 text-xs ${hit ? 'border-primary ring-1 ring-primary/30' : 'border-outline-variant'} ${
                                    canDrag ? 'cursor-grab active:cursor-grabbing' : ''
                                  } ${moving === a.id ? 'opacity-50' : ''}`}
                                >
                                  {/* Two lines, so the name never gets squeezed out by the badge and actions in a narrow column. */}
                                  <span className="flex items-center gap-1 min-w-0">
                                    {canDrag && (
                                      <span className="material-symbols-outlined text-[16px] text-on-surface-variant flex-shrink-0" aria-hidden="true">
                                        drag_indicator
                                      </span>
                                    )}
                                    <span className="min-w-0 flex-1 truncate font-medium text-on-surface" title={a.passengerName}>
                                      {a.passengerName}
                                    </span>
                                    {a.boarded && (
                                      <span className="inline-flex items-center gap-0.5 text-[11px] text-status-done-fg flex-shrink-0">
                                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                          check_circle
                                        </span>
                                        Boarded
                                      </span>
                                    )}
                                  </span>
                                  {canManage && (
                                    <span className="flex justify-end -mr-1">
                                      <button type="button" className="h-7 px-1.5 rounded-ui-sm text-[11px] font-medium text-primary hover:bg-primary/5" onClick={() => onMove(a)} disabled={busyId === a.id || moving === a.id}>
                                        Move…<span className="sr-only"> {a.passengerName}</span>
                                      </button>
                                      <button type="button" className="h-7 px-1.5 rounded-ui-sm text-[11px] font-medium text-error hover:bg-error/5" onClick={() => onUnassign(a)} disabled={busyId === a.id || moving === a.id}>
                                        Unassign<span className="sr-only"> {a.passengerName}</span>
                                      </button>
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {canManage && (
                          <span className="mt-auto flex flex-wrap gap-1 pt-1 border-t border-outline-variant/60">
                            <button type="button" className={textBtn} onClick={() => onAssign(v)} disabled={busyId === v.id}>
                              Assign<span className="sr-only"> to {vehicleLabel(v)}</span>
                            </button>
                            <button type="button" className={textBtn} onClick={() => onEditVehicle(v)} disabled={busyId === v.id}>
                              Edit<span className="sr-only"> {vehicleLabel(v)}</span>
                            </button>
                            <button type="button" className={`${dangerBtn} ml-auto`} onClick={() => onDeleteVehicle(v)} disabled={busyId === v.id}>
                              Delete<span className="sr-only"> {vehicleLabel(v)}</span>
                            </button>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
