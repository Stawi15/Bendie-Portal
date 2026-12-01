'use client';

import Link from 'next/link';
import type { EventRow } from '@/lib/eventColumns';
import { SETUP_BASICS_DESCRIPTION, type EventStats } from '@/lib/eventStats';
import type { ProductKey } from '@/lib/productNavigation';
import { useShell } from '@/components/shell/ShellContext';
import { useReadinessSummary } from '@/lib/useReadinessSummary';
import { ReadinessBadge } from '@/components/readiness/ReadinessBadge';

type Event = EventRow;

type NextMilestoneCardProps = {
  event: Event | null;
  stats: EventStats | undefined;
  loading: boolean;
  /** Feature 006: carries the product-origin signal, same as EventsOverviewPanel's entry link. */
  product?: ProductKey;
};

export function NextMilestoneCard({ event, stats, loading, product }: NextMilestoneCardProps) {
  // Feature 034 — readiness in the Studio 2.0 layout; "Setup basics" in the current one.
  const { shell } = useShell();
  const v2 = shell === 'v2';
  const readiness = useReadinessSummary(v2 && event ? [event.id] : []);
  if (loading) {
    return <div className="h-52 bg-white rounded-[20px] border border-[#E4EAF0] panel-shadow animate-pulse" />;
  }

  if (!event) {
    return (
      <div className="bg-white p-5 rounded-[20px] border border-[#E4EAF0] panel-shadow text-center">
        <p className="text-on-surface-variant text-sm">No upcoming events scheduled.</p>
      </div>
    );
  }

  const daysLeft = event.starts_at
    ? Math.max(0, Math.ceil((new Date(event.starts_at).getTime() - Date.now()) / 86_400_000))
    : null;
  const progress = stats?.progress ?? 0;

  const dateRange =
    event.starts_at && event.ends_at
      ? `${new Date(event.starts_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })} - ${new Date(
          event.ends_at
        ).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}`
      : event.starts_at
        ? new Date(event.starts_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })
        : 'Date TBC';

  return (
    <div className="bg-white rounded-[20px] border border-[#E4EAF0] panel-shadow overflow-hidden">
      <div className="h-24 bg-primary relative">
        <div className="absolute inset-0 px-5 py-4 flex flex-col justify-end text-white">
          <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-[10px] font-bold uppercase tracking-wider self-start mb-2">
            Next Milestone
          </span>
          <h5 className="font-headline-sm text-headline-sm leading-tight truncate">{event.name}</h5>
        </div>
      </div>
      <div className="p-5">
        <div className="flex items-center gap-4 mb-4">
          <div className="text-center">
            <p className="text-headline-md font-headline-md text-primary leading-none">{daysLeft ?? '—'}</p>
            <p className="text-[10px] font-bold uppercase text-on-surface-variant tracking-wider">Days left</p>
          </div>
          {v2 ? (
            <div className="flex-1">
              <p className="text-label-sm font-label-sm text-on-surface-variant mb-1.5">Readiness</p>
              {!readiness ? (
                <span className="block h-5 w-24 rounded-full bg-surface-container-low animate-pulse" aria-label="Checking readiness" />
              ) : readiness[event.id] ? (
                <span className="flex flex-wrap items-center gap-2">
                  <ReadinessBadge headline={readiness[event.id].headline} />
                  {(readiness[event.id].blocking > 0 || readiness[event.id].warnings > 0) && (
                    <span className="text-xs text-on-surface-variant">
                      {[readiness[event.id].blocking > 0 && `${readiness[event.id].blocking} blocking`, readiness[event.id].warnings > 0 && `${readiness[event.id].warnings} warning${readiness[event.id].warnings === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-xs text-on-surface-variant">—</span>
              )}
            </div>
          ) : (
          <div className="flex-1" title={SETUP_BASICS_DESCRIPTION}>
            <div className="flex justify-between items-center mb-1.5">
              <p className="text-label-sm font-label-sm text-on-surface-variant">Setup basics</p>
              <p className="text-label-sm font-label-sm text-on-surface">{stats ? `${stats.checksPassed} of ${stats.checksTotal}` : '—'}</p>
            </div>
            <div className="h-2 bg-surface-container-low rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full" style={{ width: `${progress}%` }} />
            </div>
          </div>
          )}
        </div>
        <div className="space-y-2 pt-3 border-t border-outline-variant/30">
          <div className="flex items-center gap-3 text-on-surface-variant">
            <span className="material-symbols-outlined text-[18px]">calendar_month</span>
            <span className="text-body-sm font-body-sm">{dateRange}</span>
          </div>
          <div className="flex items-center gap-3 text-on-surface-variant">
            <span className="material-symbols-outlined text-[18px]">location_on</span>
            <span className="text-body-sm font-body-sm">{event.location ?? 'Location TBC'}</span>
          </div>
        </div>
        <Link
          href={
            product
              ? `/portal/events/${event.id}/${product === 'planner' ? 'planner-overview' : 'dashboard'}?product=${product}`
              : `/portal/events/${event.id}/dashboard`
          }
          className="block text-center w-full mt-4 py-2 border border-outline-variant rounded-xl font-label-md text-label-md hover:bg-surface-container-low transition-colors"
        >
          Manage Event
        </Link>
      </div>
    </div>
  );
}
