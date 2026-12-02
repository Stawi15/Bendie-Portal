/**
 * Feature 039 — App appearance and Wording (pure). Field lists, save payloads and the
 * attendee app's fallbacks (`context/updatedmobilefeatures.md` §1b), so the preview
 * shows exactly what the app would show for empty fields.
 */

export const APPEARANCE_FIELDS = [
  'hero_title',
  'hero_description',
  'hero_image_url',
  'category_label',
  'theme_label',
  'theme_icon',
  'image_url',
  'profile_banner_image_url',
  'gallery_background',
  'gallery_external_url',
] as const;
export type AppearanceField = (typeof APPEARANCE_FIELDS)[number];
export type AppearanceForm = Record<AppearanceField, string>;

export const WORDING_FIELDS = ['facilitator_label_singular', 'facilitator_label_plural', 'feedback_form_url'] as const;
export type WordingField = (typeof WORDING_FIELDS)[number];
export type WordingForm = Record<WordingField, string>;

type Row = Record<string, unknown>;

function formFrom<K extends string>(fields: readonly K[], row: Row): Record<K, string> {
  return Object.fromEntries(fields.map((f) => [f, typeof row[f] === 'string' ? (row[f] as string) : ''])) as Record<K, string>;
}
/** Empty text is saved as null (today's rule on every setup page). */
function payloadFrom<K extends string>(fields: readonly K[], form: Record<K, string>): Record<K, string | null> {
  return Object.fromEntries(fields.map((f) => [f, form[f].trim() ? form[f].trim() : null])) as Record<K, string | null>;
}

export const appearanceFormFrom = (row: Row) => formFrom(APPEARANCE_FIELDS, row);
export const appearancePayload = (form: AppearanceForm) => payloadFrom(APPEARANCE_FIELDS, form);
export const wordingFormFrom = (row: Row) => formFrom(WORDING_FIELDS, row);
export const wordingPayload = (form: WordingForm) => payloadFrom(WORDING_FIELDS, form);

/** What the app shows when a field is empty (§1b). */
export const FALLBACK_HINT: Partial<Record<AppearanceField | WordingField, string>> = {
  hero_title: 'Empty: the app shows the event name.',
  hero_description: 'Empty: the app shows the event description.',
  hero_image_url: 'Empty: the app uses the card image, then Bendie’s default picture. Landscape, at least 1200 px wide.',
  category_label: 'The pill on the main image. Empty: “Event”.',
  theme_label: 'The second pill on the main image, e.g. “Energy”. Empty: no pill.',
  theme_icon: 'An emoji (e.g. 🚀) or an app icon name, shown before the theme. Empty: a lightning icon.',
  image_url: 'Shown on event cards, and on the home screen when there’s no main image.',
  profile_banner_image_url: 'Behind attendees’ profile screens.',
  gallery_background: 'Behind the photo gallery screen.',
  gallery_external_url: 'Optional link to an outside album (Google Photos, Flickr…). Empty: the button is hidden.',
  facilitator_label_singular: 'Empty: “Speaker”.',
  facilitator_label_plural: 'Used for section titles and empty lists. Empty: “Speakers”.',
  feedback_form_url: 'Shown to attendees after the event. When set, they also get a “share your feedback” push at 18:00 on the last day.',
};

export type PreviewHero = {
  title: string;
  subtitle: string;
  imageUrl: string | null;
  categoryLabel: string;
  themeLabel: string | null;
  themeIcon: string;
};

/** The home-screen hero as the app would render it, with §1b fallbacks. */
export function previewHero(form: AppearanceForm, event: { name?: string | null; description?: string | null }): PreviewHero {
  const t = (v: string) => v.trim();
  return {
    title: t(form.hero_title) || event.name?.trim() || 'Your event',
    subtitle: t(form.hero_description) || event.description?.trim() || '',
    imageUrl: t(form.hero_image_url) || t(form.image_url) || null,
    categoryLabel: t(form.category_label) || 'Event',
    themeLabel: t(form.theme_label) || null,
    themeIcon: t(form.theme_icon) || 'flash',
  };
}

/**
 * The theme icon as the preview can draw it. The app accepts an Ionicons name or an emoji
 * (§1b); Studio has Material Symbols, so common Ionicons names map to their closest match
 * and anything else shows a neutral icon (the app itself draws the real one).
 */
const IONICON_TO_MATERIAL: Record<string, string> = {
  flash: 'bolt',
  rocket: 'rocket_launch',
  star: 'star',
  heart: 'favorite',
  leaf: 'eco',
  trophy: 'emoji_events',
  sparkles: 'auto_awesome',
  bulb: 'lightbulb',
  people: 'group',
  globe: 'public',
  flame: 'local_fire_department',
  sunny: 'sunny',
  musical: 'music_note',
  'musical-notes': 'music_note',
  ribbon: 'workspace_premium',
  diamond: 'diamond',
  compass: 'explore',
  airplane: 'flight',
  calendar: 'calendar_month',
  briefcase: 'work',
  school: 'school',
  medal: 'military_tech',
};
export type PreviewIcon = { kind: 'emoji'; text: string } | { kind: 'icon'; name: string };
export function previewIcon(value: string): PreviewIcon {
  const v = value.trim();
  if (!/^[a-z0-9-]+$/i.test(v)) return { kind: 'emoji', text: v };
  const base = v.toLowerCase().replace(/-(outline|sharp)$/, '');
  return { kind: 'icon', name: IONICON_TO_MATERIAL[base] ?? 'label' };
}

/** A short sample of how the speaker wording reads in the app. */
export function wordingSample(form: WordingForm): { singular: string; plural: string } {
  return { singular: form.facilitator_label_singular.trim() || 'Speaker', plural: form.facilitator_label_plural.trim() || 'Speakers' };
}

export const sameForm = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).every((k) => a[k] === b[k]);
