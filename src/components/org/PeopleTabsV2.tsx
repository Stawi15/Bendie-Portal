'use client';

import Link from 'next/link';
import { SEGMENT_TRACK, segmentClass } from '@/components/data/FilterTabs';

/*
 * Feature 047b — People and Teams as tabs of one area (doc 17: "Teams becomes a tab: it only
 * exists to group people"). They are links (each tab is its own page and address), so this is a
 * navigation bar with aria-current, sharing the FilterTabs segment classes.
 */

const TABS = [
  { key: 'people', label: 'People', href: '/portal/people' },
  { key: 'teams', label: 'Teams', href: '/portal/teams' },
] as const;

export function PeopleTabsV2({ active }: { active: 'people' | 'teams' }) {
  return (
    <nav aria-label="People" className="mb-4">
      <ul className={SEGMENT_TRACK}>
        {TABS.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={active === t.key ? 'page' : undefined}
              className={`inline-flex items-center ${segmentClass(active === t.key)}`}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
