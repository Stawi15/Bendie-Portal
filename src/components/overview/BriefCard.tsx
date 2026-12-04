'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { forgetBrief, readBrief, type KeptBrief } from '@/lib/ai/briefStore';
import type { BriefKind } from '@/lib/ai/eventBrief';

/*
 * Feature 056 — "From your brief" on a new event's Overview (Studio 2.0): what else the brief the
 * event was created from lists, with a link to each page. Speakers come first because the agenda
 * import links sessions to speakers by name. The brief is kept only in this tab (briefStore);
 * Dismiss forgets it.
 */
const PLACES: { kind: BriefKind; page: string; one: string; many: string; where: string }[] = [
  { kind: 'speakers', page: 'facilitators', one: 'speaker', many: 'speakers', where: 'Speakers' },
  { kind: 'sessions', page: 'agenda', one: 'session', many: 'sessions', where: 'Agenda' },
  { kind: 'faqs', page: 'faqs', one: 'FAQ', many: 'FAQs', where: 'FAQs' },
  { kind: 'sponsors', page: 'expo', one: 'sponsor', many: 'sponsors', where: 'Expo directory' },
  { kind: 'attendees', page: 'members', one: 'attendee', many: 'attendees', where: 'Attendees' },
];

export function BriefCard({ eventId }: { eventId: string }) {
  const [brief, setBrief] = useState<KeptBrief | null>(null);
  useEffect(() => setBrief(readBrief(eventId)), [eventId]);
  if (!brief) return null;
  const found = PLACES.filter((p) => (brief.counts?.[p.kind] ?? 0) > 0);
  if (!found.length) return null;

  return (
    <section aria-labelledby="brief-card-title" className="mb-4 rounded-ui-lg border border-outline-variant bg-surface-container-lowest p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="brief-card-title" className="text-sm font-semibold text-on-surface inline-flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
              auto_awesome
            </span>
            From your brief
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            “{brief.documentName}” also lists these. On each page, choose Import spreadsheet › Read a document › Use the brief, then check the rows before importing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            forgetBrief(eventId);
            setBrief(null);
          }}
          className="h-7 w-7 flex-shrink-0 inline-flex items-center justify-center rounded-ui-sm text-on-surface-variant hover:bg-surface-container-low"
          aria-label="Dismiss: forget the brief"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            close
          </span>
        </button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {found.map((p) => {
          const n = brief.counts[p.kind];
          return (
            <li key={p.kind}>
              <Link href={`/portal/events/${eventId}/${p.page}`} className="btn-secondary text-xs py-1.5 inline-flex items-center gap-1.5">
                <span className="tabular-nums font-semibold">{n}</span> {n === 1 ? p.one : p.many}
                <span className="text-on-surface-variant">· {p.where}</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
