/**
 * Feature 035 — display order for content lists (FAQs within a section, support
 * contacts within a group, expo entries, emergency contacts, safety images).
 * A move rewrites a clean 0, 1, 2… sequence for the moved row's list or section,
 * so ties and gaps from older data are tidied; only changed rows are written.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type Ordered = { id: string; display_order: number };
export type OrderUpdate = { id: string; display_order: number };

/**
 * `rows` must be in the order the list shows. `groupOf` limits the move to the
 * row's section/group (rows in other groups are untouched).
 */
export function reorderWithin<T extends Ordered>(
  rows: T[],
  id: string,
  dir: 'up' | 'down',
  groupOf?: (row: T) => string
): OrderUpdate[] {
  const moving = rows.find((r) => r.id === id);
  if (!moving) return [];
  const group = groupOf ? groupOf(moving) : null;
  const list = groupOf ? rows.filter((r) => groupOf(r) === group) : rows;
  const i = list.findIndex((r) => r.id === id);
  const j = dir === 'up' ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return [];
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next.flatMap((r, index) => (r.display_order === index ? [] : [{ id: r.id, display_order: index }]));
}

/** The order a new row gets: the end of its list or section. */
export const nextOrder = (rows: Ordered[]) => rows.reduce((max, r) => Math.max(max, r.display_order + 1), 0);

/** Writes the new order. Zero rows changed = refused by the database (RLS). */
export async function saveOrder(client: SupabaseClient, table: string, updates: OrderUpdate[]): Promise<{ error?: string }> {
  for (const u of updates) {
    const { data, error } = await client.from(table).update({ display_order: u.display_order }).eq('id', u.id).select('id');
    if (error) return { error: error.message };
    if (!data?.length) return { error: 'You don’t have permission to change the order here.' };
  }
  return {};
}
