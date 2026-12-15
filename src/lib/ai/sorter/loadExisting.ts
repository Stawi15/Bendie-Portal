/**
 * Feature 067c — loads, in the browser and with the organiser's own access, the records the
 * sorter matches against ("Already there"), and which destinations they can't add to (FR-010).
 * Reuses the 067b loaders (same routes and RLS); nothing is cached.
 */
import { ListUnavailableError, loadChecklist, loadList, type LoadContext } from '../analysis/load';
import type { AnalysisRow } from '../analysis/match';
import type { ListKey } from '../analysis/catalog';
import type { ImportDestination } from './destinations';

export type Existing = { existing: Partial<Record<ImportDestination, AnalysisRow[]>>; cannotAdd: ImportDestination[] };

const LIST_OF: Record<Exclude<ImportDestination, 'checklist'>, ListKey> = {
  speakers: 'speakers',
  sessions: 'sessions',
  participants: 'participants',
  flights: 'flights',
  hotels: 'hotels',
  vendors: 'vendors',
  tasks: 'tasks',
};

/** `studioCanEdit`: whether the organiser may change the event's Studio content (from the server). */
export async function loadExisting(ctx: LoadContext, destinations: ImportDestination[], studioCanEdit: boolean): Promise<Existing> {
  const canManage = new Map<string, boolean>();
  const c: LoadContext = { ...ctx, canManage };
  const wanted = new Set(destinations);
  // Flights and hotels name people: emails are turned into names through the participants list.
  if (wanted.has('flights') || wanted.has('hotels')) wanted.add('participants');
  const existing: Existing['existing'] = {};
  const cannotAdd = new Set<ImportDestination>();
  await Promise.all(
    [...wanted].map(async (d) => {
      try {
        existing[d] = d === 'checklist' ? await loadChecklist(c) : await loadList(c, LIST_OF[d]);
      } catch (err) {
        if (err instanceof ListUnavailableError) cannotAdd.add(d);
        else throw err;
      }
    })
  );
  for (const d of destinations) {
    if (d === 'speakers' || d === 'sessions') {
      if (!studioCanEdit) cannotAdd.add(d);
    } else if (canManage.get(d === 'checklist' ? 'checklist' : LIST_OF[d]) === false) cannotAdd.add(d);
  }
  return { existing, cannotAdd: destinations.filter((d) => cannotAdd.has(d)) };
}
