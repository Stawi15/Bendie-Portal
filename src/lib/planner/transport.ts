import type { PlannerMovementClient } from '@/components/portal/PlannerMovementModal';
import type { PlannerVehicleClient } from '@/components/portal/PlannerVehicleModal';

/**
 * Feature 045 — Ground transport board (pure). Occupancy uses the live count the data
 * layer already computes (`vehicle.occupancy`, never a stored counter). A passenger can
 * be dropped only on a different vehicle of the same movement (the Move form's scope);
 * the server still enforces capacity and every other rule.
 */

/** Ground transport shapes the Logistics page loads. Moved here from the retired PlannerGroundTransportList (071). */
export type PlannerAssignmentClient = {
  id: number;
  passengerId: number;
  passengerName: string;
  vehicleId: number;
  movementId: number;
  boarded: boolean;
  assignedAt: string;
  boardedAt: string | null;
  movedFromVehicleId: number | null;
  notes: string | null;
  flightRecordId: number | null;
};

export type PlannerGroundTransportMovement = Omit<PlannerMovementClient, 'vehicles'> & { vehicles: PlannerGroundTransportVehicle[] };
export type PlannerGroundTransportVehicle = Omit<PlannerVehicleClient, 'assignments'> & { assignments: PlannerAssignmentClient[] };

export type OccupancyTone = 'empty' | 'ok' | 'full' | 'over';

export function occupancyTone(occupancy: number, maxCapacity: number): OccupancyTone {
  if (occupancy === 0) return 'empty';
  if (occupancy > maxCapacity) return 'over';
  if (occupancy === maxCapacity) return 'full';
  return 'ok';
}

export function canDropOn(assignment: { vehicleId: number; movementId: number }, vehicle: { id: number; movementId: number }): boolean {
  return assignment.movementId === vehicle.movementId && assignment.vehicleId !== vehicle.id;
}

type MovementLike = { movementName: string; route: string; vehicles: { assignments: { passengerName: string }[] }[] };

/** Search a movement by its name/route or any passenger on it. */
export function matchesMovement(m: MovementLike, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return `${m.movementName} ${m.route}`.toLowerCase().includes(q) || m.vehicles.some((v) => v.assignments.some((a) => a.passengerName.toLowerCase().includes(q)));
}

export const passengerMatches = (name: string, search: string) => !!search.trim() && name.toLowerCase().includes(search.trim().toLowerCase());
