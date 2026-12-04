/** Feature 050: why a vehicle can't be deleted (pure; tested in vehicleMessages.test.ts). */
export function vehicleDeleteBlockedMessage(activePassengers: number): string {
  return activePassengers > 0
    ? `Unassign the ${activePassengers} passenger${activePassengers === 1 ? '' : 's'} on this vehicle first.`
    : 'This vehicle has trip history, so it’s kept to preserve that history. Set its status to show it’s not in use instead.';
}

