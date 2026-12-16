/**
 * Feature 067b — what the Copilot may plan over (the catalog). Pure; shared by the server (to
 * check plans and describe sources to the model) and the browser (to check them again).
 *
 * Only field names and types: never records, never examples for lists. Sensitive fields
 * (participants' passport, dietary requirements and gender) and free-text notes are not listed,
 * and the browser never copies them into analysis rows (load.ts).
 */
import { ATTACHMENT_CAPS, cleanString, type ColumnType } from '../attachments';
import { isInjection } from '../attachmentGuard';

export type FieldType = ColumnType;
export type CatalogField = { name: string; type: FieldType; label: string };

export type ListKey = 'participants' | 'flights' | 'hotels' | 'transport' | 'vendors' | 'tasks' | 'sessions' | 'speakers';

export type ListCatalog = {
  kind: 'list';
  list: ListKey;
  label: string;
  /** What one row is, for figures ("12 of 300 participants"). */
  noun: [string, string];
  planner: boolean;
  fields: CatalogField[];
  /** The id the list's own table uses for a row ("Show these"); null when the page can't narrow. */
  rowKey: string | null;
  /** Fields that exist but can never be used (names only). */
  withheld?: string[];
};

export type SheetCatalog = {
  kind: 'sheet';
  name: string;
  tab: string;
  rows: number;
  fields: CatalogField[];
  withheld: { sensitive: string[]; unticked: string[] };
};

export type CatalogSource = ListCatalog | SheetCatalog;
export type Catalog = { sources: CatalogSource[] };

const f = (name: string, type: FieldType, label: string): CatalogField => ({ name, type, label });

export const LIST_CATALOG: Record<ListKey, ListCatalog> = {
  participants: {
    kind: 'list',
    list: 'participants',
    label: 'Participants',
    noun: ['participant', 'participants'],
    planner: true,
    rowKey: 'id',
    withheld: ['passport', 'dietaryRequirements', 'gender'],
    fields: [
      f('fullName', 'text', 'Name'),
      f('title', 'text', 'Title'),
      f('email', 'email', 'Email'),
      f('phone', 'phone', 'Phone'),
      f('hasFlight', 'yesno', 'Has flight'),
      f('hasHotel', 'yesno', 'Has hotel'),
      f('hasTransport', 'yesno', 'Has transport'),
      f('addedAt', 'date', 'Added'),
    ],
  },
  flights: {
    kind: 'list',
    list: 'flights',
    label: 'Flights',
    noun: ['flight', 'flights'],
    planner: true,
    rowKey: 'id',
    fields: [
      f('passengerName', 'text', 'Participant'),
      f('flightType', 'text', 'Arrival or departure'),
      f('flightCode', 'text', 'Flight'),
      f('region', 'text', 'Region'),
      f('flightDate', 'date', 'Date'),
      f('departureTime', 'text', 'Departs'),
      f('arrivalTime', 'text', 'Arrives'),
      f('stops', 'text', 'Stops'),
      f('confirmed', 'yesno', 'Confirmed'),
    ],
  },
  hotels: {
    kind: 'list',
    list: 'hotels',
    label: 'Hotel stays',
    noun: ['hotel stay', 'hotel stays'],
    planner: true,
    rowKey: 'id',
    fields: [
      f('passengerName', 'text', 'Participant'),
      f('country', 'text', 'Country'),
      f('hotelName', 'text', 'Hotel'),
      f('roomNumber', 'number', 'Room'),
      f('roomingLabel', 'text', 'Rooming'),
      f('accommodationRequired', 'yesno', 'Needs a room'),
      f('checkInDate', 'date', 'Check-in'),
      f('checkOutDate', 'date', 'Check-out'),
      f('nightsCount', 'number', 'Nights'),
    ],
  },
  transport: {
    kind: 'list',
    list: 'transport',
    label: 'Ground transport',
    noun: ['transport seat', 'transport seats'],
    planner: true,
    rowKey: null,
    fields: [
      f('passengerName', 'text', 'Participant'),
      f('movementName', 'text', 'Movement'),
      f('movementDate', 'date', 'Date'),
      f('route', 'text', 'Route'),
      f('vehicleType', 'text', 'Vehicle'),
      f('vehicleNo', 'number', 'Vehicle no.'),
      f('vehicleCapacity', 'number', 'Seats'),
      f('vehicleOccupancy', 'number', 'Seats taken'),
      f('boarded', 'yesno', 'Boarded'),
    ],
  },
  vendors: {
    kind: 'list',
    list: 'vendors',
    label: 'Vendors',
    noun: ['vendor item', 'vendor items'],
    planner: true,
    rowKey: 'id',
    fields: [
      f('category', 'text', 'Vendor or category'),
      f('description', 'text', 'Item'),
      f('quantityText', 'text', 'Quantity'),
      f('unit', 'text', 'Unit'),
      f('packed', 'yesno', 'Packed'),
      f('loaded', 'yesno', 'Loaded'),
      f('onSite', 'yesno', 'On site'),
    ],
  },
  tasks: {
    kind: 'list',
    list: 'tasks',
    label: 'Tasks',
    noun: ['task', 'tasks'],
    planner: true,
    rowKey: 'taskId',
    fields: [
      f('taskCode', 'text', 'Code'),
      f('task', 'text', 'Task'),
      f('category', 'text', 'Category'),
      f('status', 'text', 'Status'),
      f('priority', 'text', 'Priority'),
      f('dueDate', 'date', 'Due'),
      f('assignee', 'text', 'Owner'),
      f('overdue', 'yesno', 'Overdue'),
    ],
  },
  sessions: {
    kind: 'list',
    list: 'sessions',
    label: 'Sessions',
    noun: ['session', 'sessions'],
    planner: false,
    rowKey: null,
    fields: [
      f('title', 'text', 'Title'),
      f('startsAt', 'date', 'Starts'),
      f('endsAt', 'date', 'Ends'),
      f('location', 'text', 'Location'),
      f('blockType', 'text', 'Type'),
      f('audience', 'text', 'Audience'),
      f('speakerCount', 'number', 'Speakers'),
    ],
  },
  speakers: {
    kind: 'list',
    list: 'speakers',
    label: 'Speakers',
    noun: ['speaker', 'speakers'],
    planner: false,
    rowKey: 'id',
    fields: [
      f('fullName', 'text', 'Name'),
      f('jobTitle', 'text', 'Job title'),
      f('organisation', 'text', 'Organisation'),
      f('hasBio', 'yesno', 'Has bio'),
      f('hasPhoto', 'yesno', 'Has photo'),
      f('sessionCount', 'number', 'Sessions'),
    ],
  },
};

export const LIST_KEYS = Object.keys(LIST_CATALOG) as ListKey[];

/** A sheet attached in this conversation, as its catalog (sent with each request; contract). */
export type SheetCatalogInput = Omit<SheetCatalog, 'kind'>;

const TYPES: FieldType[] = ['text', 'number', 'date', 'email', 'phone', 'yesno'];
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const names = (v: unknown): string[] | null =>
  v === undefined ? [] : Array.isArray(v) && v.length <= ATTACHMENT_CAPS.sheetColumns && v.every((x) => typeof x === 'string') ? v.map((x) => cleanString(x, ATTACHMENT_CAPS.heading)) : null;

/** Checks the `sheets` field of a Copilot request: names and types only (≤ 3 sheets, ≤ 100 fields). Null when invalid. */
export function validateSheetCatalogs(raw: unknown): SheetCatalog[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > ATTACHMENT_CAPS.perMessage) return null;
  const out: SheetCatalog[] = [];
  for (const s of raw) {
    if (!isObj(s) || typeof s.name !== 'string' || typeof s.tab !== 'string') return null;
    if (typeof s.rows !== 'number' || !Number.isInteger(s.rows) || s.rows < 0 || s.rows > ATTACHMENT_CAPS.sheetRows) return null;
    if (!Array.isArray(s.fields) || s.fields.length > ATTACHMENT_CAPS.sheetColumns) return null;
    const fields: CatalogField[] = [];
    for (const x of s.fields) {
      if (!isObj(x) || typeof x.name !== 'string' || !TYPES.includes(x.type as FieldType)) return null;
      const name = cleanString(x.name, ATTACHMENT_CAPS.heading);
      if (!name) return null;
      // 070: these names go into the instructions on every later turn; one aimed at the AI is dropped.
      if (isInjection(name)) continue;
      fields.push({ name, type: x.type as FieldType, label: name });
    }
    const w = isObj(s.withheld) ? s.withheld : {};
    const sensitive = names(w.sensitive);
    const unticked = names(w.unticked);
    if (!sensitive || !unticked) return null;
    const name = cleanString(s.name, ATTACHMENT_CAPS.name);
    const tab = cleanString(s.tab, ATTACHMENT_CAPS.heading);
    // A sheet named with text aimed at the AI is left out (renaming it would break plans that use the name).
    if (isInjection(name) || isInjection(tab)) continue;
    const label = (h: string) => (isInjection(h) ? '(heading removed)' : h);
    out.push({ kind: 'sheet', name, tab, rows: s.rows, fields, withheld: { sensitive: sensitive.map(label), unticked: unticked.map(label) } });
  }
  return out;
}

/** The sources the Copilot may plan over for this event and conversation. */
export function catalogFor(opts: { planner: boolean; sheets: SheetCatalog[] }): Catalog {
  const lists = LIST_KEYS.map((k) => LIST_CATALOG[k]).filter((l) => opts.planner || !l.planner);
  return { sources: [...opts.sheets, ...lists] };
}

export function findSource(catalog: Catalog, ref: { kind: 'sheet'; name: string; tab?: string } | { kind: 'list'; list: string }): CatalogSource | null {
  if (ref.kind === 'list') return catalog.sources.find((s): s is ListCatalog => s.kind === 'list' && s.list === ref.list) ?? null;
  const name = ref.name.trim().toLowerCase();
  const tab = ref.tab?.trim().toLowerCase();
  // A later sheet with the same name replaces the earlier one (sheets are in attach order).
  const matches = catalog.sources.filter((s): s is SheetCatalog => s.kind === 'sheet' && s.name.toLowerCase() === name && (!tab || s.tab.toLowerCase() === tab));
  return matches[matches.length - 1] ?? null;
}

export const sourceLabel = (s: CatalogSource) => (s.kind === 'list' ? s.label : `“${s.name}”`);

/** Compact description of the sources for the system prompt (names and types only). */
export function catalogPrompt(catalog: Catalog): string {
  const lines = ['Sources for plan_analysis (field name: type). Use these names exactly.'];
  for (const s of catalog.sources) {
    const fields = s.fields.map((x) => `${x.name}: ${x.type}`).join(', ');
    if (s.kind === 'list') {
      lines.push(`- list "${s.list}" (${s.label}): ${fields}.${s.withheld?.length ? ` Not available (sensitive): ${s.withheld.join(', ')}.` : ''}`);
    } else {
      const w = [
        s.withheld.sensitive.length ? `sensitive, never usable: ${s.withheld.sensitive.join(', ')}` : '',
        s.withheld.unticked.length ? `not shared by the organiser (they can tick it): ${s.withheld.unticked.join(', ')}` : '',
      ].filter(Boolean);
      lines.push(`- sheet "${s.name}" tab "${s.tab}", ${s.rows} rows: ${fields || '(no columns shared)'}.${w.length ? ` Withheld: ${w.join('; ')}.` : ''}`);
    }
  }
  if (!catalog.sources.some((s) => s.kind === 'list' && s.planner)) lines.push('This event is not linked to Bendie Planner: there are no participant, flight, hotel, transport, vendor or task lists.');
  return lines.join('\n');
}
