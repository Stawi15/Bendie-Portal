/**
 * Feature 038 — "Who's coming?" audience presets (`context/updatedmobilefeatures.md` §1f).
 * A preset sets Event type, Networking and Interests together; Custom keeps whatever is
 * set. Event type and the networking fields are independent (Teambuilding outbound).
 */

export type AudienceFields = { event_type: string; networking_mode: string; interests_enabled: boolean };

export type AudiencePresetKey = 'external' | 'internal' | 'team_in_house' | 'team_outbound' | 'custom';

type Preset = {
  key: Exclude<AudiencePresetKey, 'custom'>;
  label: string;
  when: string;
  eventTypes: string[];
  networkingModes: string[];
  interests: boolean;
};

/** Most specific first: Teambuilding in-house also fits Internal. */
const PRESETS: Preset[] = [
  {
    key: 'team_in_house',
    label: 'Teambuilding, in-house',
    when: 'A team offsite in one place. People already know each other.',
    eventTypes: ['teambuilding'],
    networkingModes: ['attendees_only'],
    interests: false,
  },
  {
    key: 'team_outbound',
    label: 'Teambuilding, outbound',
    when: 'One company across several locations or teams that don’t know each other yet.',
    eventTypes: ['teambuilding'],
    networkingModes: ['full'],
    interests: true,
  },
  {
    key: 'external',
    label: 'External conference',
    when: 'Attendees are mostly strangers. Full matchmaking and the interests questions.',
    eventTypes: ['conference'],
    networkingModes: ['full'],
    interests: true,
  },
  {
    key: 'internal',
    label: 'Internal event',
    when: 'Attendees already know each other. A simple attendee list, or no networking.',
    eventTypes: ['conference', 'teambuilding'],
    networkingModes: ['attendees_only', 'disabled'],
    interests: false,
  },
];

export const AUDIENCE_PRESETS: { key: AudiencePresetKey; label: string; when: string }[] = [
  ...['external', 'internal', 'team_in_house', 'team_outbound'].map((k) => {
    const p = PRESETS.find((x) => x.key === k)!;
    return { key: p.key, label: p.label, when: p.when };
  }),
  { key: 'custom', label: 'Custom', when: 'Set each option yourself.' },
];

export function matchPreset(f: AudienceFields): AudiencePresetKey {
  const p = PRESETS.find((x) => x.eventTypes.includes(f.event_type) && x.networkingModes.includes(f.networking_mode) && x.interests === f.interests_enabled);
  return p?.key ?? 'custom';
}

/** The fields a preset sets. Where a preset allows two values (Internal), today's value is kept if it fits. */
export function applyPreset(key: AudiencePresetKey, f: AudienceFields): AudienceFields {
  const p = PRESETS.find((x) => x.key === key);
  if (!p) return f;
  return {
    event_type: p.eventTypes.includes(f.event_type) ? f.event_type : p.eventTypes[0],
    networking_mode: p.networkingModes.includes(f.networking_mode) ? f.networking_mode : p.networkingModes[0],
    interests_enabled: p.interests,
  };
}

export const EVENT_TYPE_OPTIONS = [
  { value: 'conference', label: 'Conference', effect: 'The app’s agenda is grouped by time.' },
  { value: 'teambuilding', label: 'Teambuilding', effect: 'The app’s agenda is grouped by block, and Speakers and Presenters become one Facilitators list.' },
  { value: 'hybrid', label: 'Hybrid', effect: 'The app treats it like a conference today.' },
];

export const NETWORKING_OPTIONS = [
  { value: 'full', label: 'Full networking', effect: 'Matches, connections and the attendee list.' },
  { value: 'attendees_only', label: 'Attendee list only', effect: 'Just the list (the menu says “Attendees”). No match scores or Connect button.' },
  { value: 'disabled', label: 'Off', effect: 'Networking is removed from the app menu.' },
];

export const INTERESTS_EFFECT = {
  on: 'After signing up, attendees answer the interests questions (used for matches).',
  off: 'Attendees skip the interests questions and go straight into the app.',
};

export const IN_HOUSE_EFFECT = {
  on: 'The interests form asks for “Department / business unit”.',
  off: 'The interests form asks for “Organisation name”.',
};

export function optionEffect(options: { value: string; effect: string }[], value: string): string {
  return options.find((o) => o.value === value)?.effect ?? '';
}
