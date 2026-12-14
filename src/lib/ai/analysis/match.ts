/**
 * Feature 067b — matching rows between two sources for "compare" (FR-007). Pure.
 *
 * Email first (trimmed, lower-case, exact), then full name (lower-case, accents removed, spaces
 * collapsed). A row with more than one candidate is "unclear", never guessed. Nothing is linked
 * or changed: matches are only reported (the project's safe-matching rule for writes is in
 * plannerParticipantMatching.ts).
 */
export type Cell = string | number | boolean | null;
export type AnalysisRow = { id: string; cells: Record<string, Cell> };

export const normEmail = (v: Cell): string => (typeof v === 'string' ? v.trim().toLowerCase() : '');
export const normName = (v: Cell): string =>
  typeof v === 'string'
    ? v
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : '';

export type CompareOutcome = {
  onlyInSource: AnalysisRow[];
  onlyInOther: AnalysisRow[];
  matched: AnalysisRow[];
  unclear: AnalysisRow[];
  byEmail: number;
  byName: number;
};

function index(rows: AnalysisRow[], col: string, norm: (v: Cell) => string) {
  const map = new Map<string, AnalysisRow[]>();
  for (const r of rows) {
    const k = norm(r.cells[col] ?? null);
    if (!k) continue;
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return map;
}

export function compareRows(a: AnalysisRow[], b: AnalysisRow[], on: { email?: [string, string]; name?: [string, string] }): CompareOutcome {
  const byEmailIdx = on.email ? index(b, on.email[1], normEmail) : null;
  const byNameIdx = on.name ? index(b, on.name[1], normName) : null;
  const out: CompareOutcome = { onlyInSource: [], onlyInOther: [], matched: [], unclear: [], byEmail: 0, byName: 0 };
  const used = new Set<string>();
  for (const row of a) {
    const email = on.email ? normEmail(row.cells[on.email[0]] ?? null) : '';
    const emailHits = email && byEmailIdx ? (byEmailIdx.get(email) ?? []) : [];
    if (emailHits.length === 1) {
      out.matched.push(row);
      out.byEmail += 1;
      used.add(emailHits[0].id);
      continue;
    }
    if (emailHits.length > 1) {
      out.unclear.push(row);
      emailHits.forEach((h) => used.add(h.id));
      continue;
    }
    const name = on.name ? normName(row.cells[on.name[0]] ?? null) : '';
    const nameHits = name && byNameIdx ? (byNameIdx.get(name) ?? []) : [];
    if (nameHits.length === 1) {
      out.matched.push(row);
      out.byName += 1;
      used.add(nameHits[0].id);
    } else if (nameHits.length > 1) {
      out.unclear.push(row);
      nameHits.forEach((h) => used.add(h.id));
    } else out.onlyInSource.push(row);
  }
  out.onlyInOther = b.filter((r) => !used.has(r.id));
  return out;
}
