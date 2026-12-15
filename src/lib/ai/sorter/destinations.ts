/**
 * Feature 067c — where the Copilot's "Where this goes" sorter may place material (FR-002), in
 * the card's order. Each import destination's fields are its import window's own column keys,
 * so rows handed to a preview parse with that page's own rules. Pure.
 */
import type { ColumnSpec } from '@/lib/csvImport';
import { SPEAKER_CSV_COLUMNS } from '@/lib/speakers';
import { AGENDA_CSV_COLUMNS } from '@/lib/agenda';
import {
  CHECKLIST_CSV_COLUMNS,
  FLIGHT_CSV_COLUMNS,
  HOTEL_CSV_COLUMNS,
  PEOPLE_CSV_COLUMNS,
  TASK_CSV_COLUMNS,
  VENDOR_CSV_COLUMNS,
} from '@/lib/planner/importColumns';
import { EVENT_FIELDS, FAQ_FIELDS, SPEAKER_FIELDS } from '../proposals';

export type DestinationKey = 'event_details' | 'speakers' | 'faqs' | 'sessions' | 'participants' | 'flights' | 'hotels' | 'vendors' | 'tasks' | 'checklist';
export type ImportDestination = Exclude<DestinationKey, 'event_details' | 'faqs'>;

export type DestinationField = { key: string; label: string; required: boolean; max: number };
export type Destination = {
  key: DestinationKey;
  label: string;
  /** Singular/plural nouns for the card ("participant", "participants"). */
  noun: [string, string];
  /** How a group is saved: the 059 approval card, the list's import window, or both (speakers). */
  path: 'proposal' | 'import' | 'both';
  /** Section (Studio) or page slug (Planner) the Review opens. */
  page: string;
  /** Planner sub-view, where a page holds several imports (flights, hotels). */
  view?: string;
  planner: boolean;
  /** Fields the AI may fill (never sensitive ones). */
  fields: DestinationField[];
  /** Import column keys only the browser fills (sensitive participant fields, see sensitivePlacement). */
  browserOnly: string[];
  /** Fields of the approval card, for path 'proposal' / 'both'. */
  proposalFields?: string[];
};

const MAX = 300;
const fromColumns = (cols: ColumnSpec[], drop: string[] = [], max: Record<string, number> = {}): DestinationField[] =>
  cols.filter((c) => !drop.includes(c.key)).map((c) => ({ key: c.key, label: c.label, required: !!c.required, max: max[c.key] ?? MAX }));
const fromSpec = (spec: Record<string, { label: string; max: number }>, required: string[] = []): DestinationField[] =>
  Object.entries(spec).map(([key, s]) => ({ key, label: s.label, required: required.includes(key), max: s.max }));

/** Participant import columns that are sensitive: never offered to the AI; placed by the browser from the heading. */
export const SENSITIVE_PARTICIPANT_FIELDS = ['passport', 'dietaryRequirements', 'gender'] as const;

/** FR-002 order. */
export const DESTINATIONS: Destination[] = [
  { key: 'event_details', label: 'Event details', noun: ['change', 'changes'], path: 'proposal', page: 'basics', planner: false, fields: fromSpec(EVENT_FIELDS), browserOnly: [], proposalFields: Object.keys(EVENT_FIELDS) },
  {
    key: 'speakers',
    label: 'Speakers',
    noun: ['speaker', 'speakers'],
    path: 'both',
    page: 'facilitators',
    planner: false,
    fields: fromColumns(SPEAKER_CSV_COLUMNS, ['avatar_url'], { bio: SPEAKER_FIELDS.bio.max }),
    browserOnly: [],
    proposalFields: Object.keys(SPEAKER_FIELDS),
  },
  { key: 'faqs', label: 'FAQs', noun: ['FAQ', 'FAQs'], path: 'proposal', page: 'faqs', planner: false, fields: fromSpec(FAQ_FIELDS, ['question', 'answer']), browserOnly: [], proposalFields: Object.keys(FAQ_FIELDS) },
  {
    key: 'sessions',
    label: 'Agenda sessions',
    noun: ['session', 'sessions'],
    path: 'import',
    page: 'agenda',
    planner: false,
    fields: fromColumns(AGENDA_CSV_COLUMNS, ['accent_color', 'breakout_room', 'room_capacity', 'room_facilitator'], { description: 2000 }),
    browserOnly: [],
  },
  {
    key: 'participants',
    label: 'Participants',
    noun: ['participant', 'participants'],
    path: 'import',
    page: 'planner-people',
    planner: true,
    fields: fromColumns(PEOPLE_CSV_COLUMNS, [...SENSITIVE_PARTICIPANT_FIELDS]),
    browserOnly: [...SENSITIVE_PARTICIPANT_FIELDS],
  },
  { key: 'flights', label: 'Flights', noun: ['flight', 'flights'], path: 'import', page: 'planner-logistics', view: 'flights', planner: true, fields: fromColumns(FLIGHT_CSV_COLUMNS), browserOnly: [] },
  { key: 'hotels', label: 'Hotel stays', noun: ['hotel stay', 'hotel stays'], path: 'import', page: 'planner-logistics', view: 'hotels', planner: true, fields: fromColumns(HOTEL_CSV_COLUMNS), browserOnly: [] },
  { key: 'vendors', label: 'Vendors', noun: ['vendor item', 'vendor items'], path: 'import', page: 'planner-vendors', planner: true, fields: fromColumns(VENDOR_CSV_COLUMNS, ['sortOrder']), browserOnly: [] },
  { key: 'tasks', label: 'Tasks', noun: ['task', 'tasks'], path: 'import', page: 'planner-tasks', planner: true, fields: fromColumns(TASK_CSV_COLUMNS), browserOnly: [] },
  { key: 'checklist', label: 'Checklist', noun: ['checklist item', 'checklist items'], path: 'import', page: 'planner-checklist', planner: true, fields: fromColumns(CHECKLIST_CSV_COLUMNS, ['sortOrder', 'ownerName']), browserOnly: [] },
];

export const DESTINATION_KEYS = DESTINATIONS.map((d) => d.key);
export const destination = (key: string): Destination | undefined => DESTINATIONS.find((d) => d.key === key);
export const isImportDestination = (key: DestinationKey): key is ImportDestination => key !== 'event_details' && key !== 'faqs';

/** Fixed-choice fields: the only fields a placement may set to a constant value. */
export const FIXED_CHOICES: Partial<Record<DestinationKey, Record<string, string[]>>> = {
  flights: { flightType: ['arrival', 'departure'] },
  hotels: { accommodationRequired: ['true', 'false'] },
};

/** The flights/hotels column that names the participant; filled by the browser for sheets. */
export const PARTICIPANT_LINK_FIELD = 'participant';

export function destinationsFor(opts: { planner: boolean }): Destination[] {
  return DESTINATIONS.filter((d) => opts.planner || !d.planner);
}

/** Compact text for the system prompt: names and labels only, never values. */
export function destinationPrompt(list: Destination[], opts: { planner: boolean }): string {
  const lines = ['Destinations for sort_material (destination: field names). Use these names exactly.'];
  for (const d of list) {
    const fields = d.fields.map((f) => `${f.key}${f.required ? '*' : ''}`).join(', ');
    const how = d.key === 'speakers' ? ' Existing speakers: only bio, job_title, organization change.' : '';
    lines.push(`- ${d.key} (${d.label}): ${fields}.${how}`);
  }
  lines.push('* = required. Fixed choices: flights.flightType is arrival or departure; hotels.accommodationRequired is true or false (set them with constants).');
  lines.push('Sheet columns can be placed on: sessions, speakers, participants, flights, hotels, vendors, tasks, checklist. Event details and FAQs come from text only.');
  if (!opts.planner) lines.push('This event is not linked to Bendie Planner: participants, flights, hotels, vendors, tasks and checklist are not available; list such material in notPlaced.');
  lines.push('Never placed (list in notPlaced): ground transport, Planner agenda, run of show, expo directory, attendee app accounts, and sensitive details (passport/ID, dietary, gender, emergency contacts, medical).');
  return lines.join('\n');
}
