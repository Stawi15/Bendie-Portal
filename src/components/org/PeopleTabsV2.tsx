'use client';

import Link from 'next/link';

/*
 * Feature 047b — People and Teams as tabs of one area (doc 17: "Teams becomes a tab: it only
 * exists to group people"). They are links (each tab is its own page and address), so this is a
 * navigation bar with aria-current, styled like the FilterTabs segmented control.
 */

const TABS = [
  { key: 'people', label: 'People', href: '/portal/people' },
  { key: 'teams', label: 'Teams', href: '/portal/teams' },
] as const;

export function PeopleTabsV2({ active }: { active: 'people' | 'teams' }) {
  return (
    <nav aria-label="People" className="mb-4">
      <ul className="inline-flex flex-wrap gap-1 p-1 rounded-ui-lg bg-surface-container-low">
        {TABS.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={active === t.key ? 'page' : undefined}
              className={`inline-flex items-center h-control px-3 rounded-ui-md text-sm font-medium ${
                active === t.key ? 'bg-surface-container-lowest text-primary shadow-elev-1' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
