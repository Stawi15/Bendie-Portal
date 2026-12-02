/**
 * Feature 044b — Vendors and Checklist tables (pure): search and "still to do" stage
 * filters over today's item fields.
 */

export type VendorFilter = 'all' | 'not_packed' | 'not_loaded' | 'not_on_site';
export type ChecklistFilter = 'all' | 'not_sourced' | 'not_on_site';

type VendorLike = { category: string; description: string; notes: string | null; isPacked: boolean; isLoaded: boolean; isOnSite: boolean };
type ChecklistLike = { category: string; itemName: string; notes: string | null; ownerName: string | null; isSourced: boolean; isOnSite: boolean };

const has = (text: string, q: string) => text.toLowerCase().includes(q);

export function matchesVendor(v: VendorLike, search: string, filter: VendorFilter): boolean {
  const q = search.trim().toLowerCase();
  if (q && !has(`${v.description} ${v.category} ${v.notes ?? ''}`, q)) return false;
  if (filter === 'not_packed') return !v.isPacked;
  if (filter === 'not_loaded') return !v.isLoaded;
  if (filter === 'not_on_site') return !v.isOnSite;
  return true;
}

export function matchesChecklist(c: ChecklistLike, search: string, filter: ChecklistFilter): boolean {
  const q = search.trim().toLowerCase();
  if (q && !has(`${c.itemName} ${c.category} ${c.ownerName ?? ''} ${c.notes ?? ''}`, q)) return false;
  if (filter === 'not_sourced') return !c.isSourced;
  if (filter === 'not_on_site') return !c.isOnSite;
  return true;
}

/** "3 of 8 packed" style progress for the page description. */
export const countDone = <T,>(items: T[], done: (x: T) => boolean) => ({ done: items.filter(done).length, total: items.length });
