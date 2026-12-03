/** Feature 048b: the create flow's product options, moved unchanged from CreateEventModal so the Studio 2.0 sheet shares them. */
export type ProductChoice = 'bendie' | 'planner' | 'both';

export const PRODUCT_OPTIONS: { key: ProductChoice; label: string; desc: string; icon: string }[] = [
  { key: 'bendie', label: 'Bendie', desc: 'The attendee experience — the event app your guests use.', icon: 'smartphone' },
  { key: 'planner', label: 'Bendie Planner', desc: 'Event operations — participants, travel, logistics and production.', icon: 'event_note' },
  { key: 'both', label: 'Both', desc: 'Attendee experience + event operations, linked as one event.', icon: 'join' },
];
