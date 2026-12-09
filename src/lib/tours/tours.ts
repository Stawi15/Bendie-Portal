/**
 * Feature 065 — guided tours (Studio 2.0 only). Pure definitions and state rules; unit-tested in
 * tours.test.ts. Each tour is split into short chapters, one per kind of page, so every step points
 * at something on the page you're on (bendie-design: context-specific tips over one upfront flow).
 * A tour that is skipped never starts on its own again; Settings and ⌘K replay it.
 */

export type TourId = 'studio2' | 'platform';

export type TourStep = {
  /** CSS selector of the control the step points at; none = a centred note. Steps whose target isn't on screen are left out. */
  target?: string;
  /** Show the step as a centred note when its target isn't on screen (instead of leaving it out). */
  noteIfMissing?: boolean;
  title: string;
  body: string;
};

export type TourChapter = { id: string; match: (path: string) => boolean; steps: TourStep[] };

export type TourDef = {
  id: TourId;
  title: string;
  /** How Settings and ⌘K offer a replay. */
  replayLabel: string;
  /** Who it's for: everyone in Studio 2.0, or platform admins only. */
  audience: 'everyone' | 'platform';
  /** Where a replay starts when the current page has no chapter. */
  home: string;
  chapters: TourChapter[];
};

/** Per user, in this browser: chapters seen, and whether the tour was skipped. */
export type TourState = Partial<Record<TourId, { done: string[]; skipped?: boolean }>>;

export const TOUR_STORAGE_PREFIX = 'bendie.tours.v1:';

const clean = (path: string) => path.replace(/\/+$/, '') || '/portal';
export const isEventPage = (path: string) => /^\/portal\/events\/[^/]+\/.+/.test(clean(path));
const isAdminPage = (path: string) => clean(path).startsWith('/portal/admin');
const isOrgPage = (path: string) => clean(path).startsWith('/portal') && !isEventPage(path);

export const TOURS: TourDef[] = [
  {
    id: 'studio2',
    title: 'What’s new in Studio 2.0',
    replayLabel: 'Take the Studio 2.0 tour',
    audience: 'everyone',
    home: '/portal',
    chapters: [
      {
        id: 'org',
        match: (p) => isOrgPage(p) && !isAdminPage(p),
        steps: [
          {
            title: 'Welcome to Studio 2.0',
            body: 'A one-minute look at what’s new. You can skip it, and replay it any time from Settings.',
          },
          {
            target: 'nav[aria-label="Organisation"]',
            title: 'Your organisation',
            body: 'Home, Events, People, Library and Activity are all here. Teams is a tab of People.',
          },
          {
            target: '[data-tour="product-switch"]',
            noteIfMissing: true,
            title: 'Bendie and Bendie Planner',
            body: 'On Events, People and other pages, the switch at the top moves between the attendee app (Bendie) and logistics (Bendie Planner).',
          },
          {
            target: 'header button[aria-keyshortcuts]',
            title: 'Search or jump to anything',
            body: 'Find pages, events, speakers and sessions, or run an action. The shortcut is ⌘K (Ctrl K on Windows).',
          },
          {
            target: 'header button[aria-label="New event"]',
            title: 'Create an event',
            body: 'Start from scratch, or let the Copilot read a brief or document and fill in the details for you to check.',
          },
          {
            target: 'button[aria-label="Account menu"]',
            title: 'Switch back any time',
            body: 'Your account menu lets you go back to the current layout, and return to Studio 2.0 later.',
          },
          {
            title: 'Next: inside an event',
            body: 'Open any event and the tour continues there, with the event’s pages, guided build and the Copilot.',
          },
        ],
      },
      {
        id: 'event',
        match: isEventPage,
        steps: [
          {
            target: 'nav[aria-label="Event"]',
            title: 'The event’s pages',
            body: 'Everything for this event, grouped. Pages you can turn on are listed at the end.',
          },
          {
            target: 'aside button[role="switch"]',
            title: 'Guided build',
            body: 'Turn this on to set the event up step by step, with what’s left to do at the top of each page.',
          },
          {
            target: '#copilot-launcher',
            title: 'The Copilot',
            body: 'Ask about this event, or have it draft an agenda or details. It suggests; nothing changes until you approve it.',
          },
          {
            title: 'Lists and side panels',
            body: 'Speakers, sessions and other lists open records in a side panel, so you keep your place. Unsaved changes are never lost without asking.',
          },
        ],
      },
    ],
  },
  {
    id: 'platform',
    title: 'Platform tools',
    replayLabel: 'Take the platform tour',
    audience: 'platform',
    home: '/portal/admin/organisations',
    chapters: [
      {
        id: 'sidebar',
        match: isOrgPage,
        steps: [
          {
            target: '[aria-labelledby="shell-platform-heading"]',
            title: 'Platform tools',
            body: 'Only platform admins see this section. Organisations, Moderation and the Games library are here, and in ⌘K.',
          },
          {
            target: 'a[href="/portal/admin/organisations"]',
            title: 'Organisations',
            body: 'Every client organisation: its products, its Planner connection, and whether Studio 2.0 and the Copilot are on.',
          },
          {
            target: 'a[href="/portal/admin/moderation"]',
            title: 'Moderation',
            body: 'Reports and blocks from the Bendie app, for every event.',
          },
          {
            target: 'a[href="/portal/admin/games"]',
            title: 'Games library',
            body: 'The default Human Bingo prompts and Connects cards. Events without their own copy use these.',
          },
          {
            target: 'a[href="/portal/bin"]',
            title: 'Bin',
            body: 'Deleted events and organisations stay here for 30 days, so they can be restored. Then they’re deleted for good.',
          },
        ],
      },
      {
        id: 'organisations',
        match: (p) => clean(p) === '/portal/admin/organisations',
        steps: [
          {
            target: '[data-tour="org-switch-columns"]',
            title: 'Studio 2.0 and the Copilot at a glance',
            body: 'On or Off for every organisation. Open an organisation to change them.',
          },
        ],
      },
      {
        id: 'organisation',
        match: (p) => /^\/portal\/admin\/organisations\/[^/]+$/.test(clean(p)),
        steps: [
          {
            target: '[data-tour="org-switches"]',
            title: 'Turn them on or off',
            body: 'Studio 2.0 lets this organisation’s members switch layouts; the Copilot adds the assistant to their event pages. Changes apply straight away.',
          },
        ],
      },
    ],
  },
];

export const tourById = (id: TourId) => TOURS.find((t) => t.id === id)!;

export function chapterFor(tour: TourDef, path: string): TourChapter | null {
  return tour.chapters.find((c) => c.match(path)) ?? null;
}

/**
 * The chapter that should start on its own on this page, if any: the Studio 2.0 tour first;
 * the platform tour (platform admins only) once the Studio 2.0 tour's first chapter is seen or skipped.
 */
export function nextAutoChapter(state: TourState, path: string, isPlatformAdmin: boolean): { tour: TourDef; chapter: TourChapter } | null {
  const studio2 = state.studio2;
  const order = TOURS.filter((t) => t.audience === 'everyone' || isPlatformAdmin);
  for (const tour of order) {
    const s = state[tour.id];
    if (s?.skipped) continue;
    if (tour.id === 'platform' && !(studio2?.skipped || studio2?.done.includes('org'))) continue;
    const chapter = tour.chapters.find((c) => c.match(path) && !s?.done.includes(c.id));
    if (chapter) return { tour, chapter };
  }
  return null;
}

export function markChapterDone(state: TourState, id: TourId, chapterId: string): TourState {
  const s = state[id] ?? { done: [] };
  return s.done.includes(chapterId) ? state : { ...state, [id]: { ...s, done: [...s.done, chapterId] } };
}

export function markSkipped(state: TourState, id: TourId): TourState {
  return { ...state, [id]: { done: state[id]?.done ?? [], skipped: true } };
}

export function resetTour(state: TourState, id: TourId): TourState {
  return { ...state, [id]: { done: [] } };
}

export function parseTourState(raw: string | null): TourState {
  try {
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? (v as TourState) : {};
  } catch {
    return {};
  }
}
