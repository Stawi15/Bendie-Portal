'use client';

import { DataTable } from '@/components/data/DataTable';
import { Avatar } from '@/components/portal/Avatar';
import { formatRelativeTime } from '@/lib/formatRelativeTime';
import { areaLabel, describeEntry, summarizeChanges } from '@/lib/activityPresentation';
import type { OrgActivityLog } from '@/lib/org/useOrgActivityLog';
import Link from 'next/link';

/*
 * Feature 047c — organisation Activity (Studio 2.0; doc 17 "Activity"). The same log as today
 * (organisation-level changes: Teams and the Library), filters, pages and expandable details,
 * in the Studio 2.0 look, with an error state and retry. The technical details stay
 * platform-admin only. Per-event changes stay on each event's Activity page.
 */

const ACTIONS = [
  { value: 'INSERT', label: 'Added' },
  { value: 'UPDATE', label: 'Updated' },
  { value: 'DELETE', label: 'Removed' },
];

export function ActivityPageV2({ log }: { log: OrgActivityLog }) {
  const { isGlobalAdmin, orgLoading, entries, subjectNames, loading, loadFailed, total, page, setPage, tableFilter, setTableFilter, actionFilter, setActionFilter, expandedId, setExpandedId, technicalOpenId, setTechnicalOpenId, tables, fetchData, totalPages } = log;
  const filtered = tableFilter !== 'all' || actionFilter !== 'all';

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="font-headline-md text-headline-md text-on-surface">Activity</h1>
          <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">
            Who changed what across the organisation (Teams and the Library). Each event&apos;s own changes are on its Activity page.
          </p>
        </div>
        <button type="button" onClick={fetchData} className="btn-secondary">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            refresh
          </span>
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <DataTable.Filter
          label="Area"
          allLabel="All areas"
          value={tableFilter === 'all' ? '' : tableFilter}
          onChange={(v) => {
            setTableFilter(v || 'all');
            setPage(0);
          }}
          options={tables.map((t) => ({ value: t, label: areaLabel(t, true) }))}
        />
        <DataTable.Filter
          label="Action"
          allLabel="All actions"
          value={actionFilter === 'all' ? '' : actionFilter}
          onChange={(v) => {
            setActionFilter(v || 'all');
            setPage(0);
          }}
          options={ACTIONS}
        />
        {filtered && (
          <button
            type="button"
            className="h-control px-3 rounded-ui-md text-sm font-medium text-primary hover:bg-primary/5"
            onClick={() => {
              setTableFilter('all');
              setActionFilter('all');
              setPage(0);
            }}
          >
            Reset
          </button>
        )}
        {!loading && total > 0 && <span className="self-center text-sm text-on-surface-variant tabular-nums">{total} entries</span>}
      </div>

      {loading || orgLoading ? (
        <DataTable.Loading rows={5} />
      ) : loadFailed ? (
        <DataTable.Error title="Couldn’t load the activity" onRetry={fetchData} />
      ) : !isGlobalAdmin ? (
        // Feature 050 (047c review decision): the organisation log is readable by Stawi only for now.
        <DataTable.Empty icon="history" title="Organisation activity is kept by Stawi for now">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Each event keeps its own history: open an event and choose Activity Log to see who changed what. Organisation-wide changes (teams and the Library) are visible to the Stawi team.
          </p>
          <div className="mt-4">
            <Link href="/portal/events" className="btn-secondary">
              Go to events
            </Link>
          </div>
        </DataTable.Empty>
      ) : entries.length === 0 ? (
        <DataTable.Empty icon="history" title={filtered ? 'No activity matches these filters' : 'No activity yet'}>
          {!filtered && <p className="text-sm text-on-surface-variant mt-1">Creating or deleting teams, team members and Library images will show here.</p>}
        </DataTable.Empty>
      ) : (
        <>
          <ul aria-label="Activity" className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg overflow-hidden divide-y divide-outline-variant">
            {entries.map((entry) => {
              const p = entry.profiles;
              const isExpanded = expandedId === entry.id;
              const { actorName, actionLine, headline, area } = describeEntry(entry, subjectNames, true);
              const changes = isExpanded ? summarizeChanges(entry) : [];
              const showTechnical = technicalOpenId === entry.id;
              const detailsId = `activity-${entry.id}`;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={detailsId}
                    className="w-full flex items-start gap-3 px-4 py-3 hover:bg-surface-container-low/60 text-left"
                    onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                  >
                    <Avatar name={p?.full_name} email={p?.email} avatarUrl={p?.avatar_url} size={32} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm text-on-surface">
                        <span className="font-semibold">{actorName}</span> {actionLine}
                      </span>
                      {headline && <span className="block text-sm text-on-surface-variant truncate mt-0.5">{headline}</span>}
                      <span className="block text-xs text-on-surface-variant mt-1">
                        {area} ·{' '}
                        <time dateTime={entry.created_at} title={new Date(entry.created_at).toLocaleString()}>
                          {formatRelativeTime(entry.created_at)}
                        </time>
                      </span>
                    </span>
                    <span className="material-symbols-outlined text-on-surface-variant text-[18px] flex-shrink-0 mt-1" aria-hidden="true">
                      {isExpanded ? 'expand_less' : 'expand_more'}
                    </span>
                  </button>

                  {isExpanded && (
                    <div id={detailsId} className="px-4 pb-4 pl-[60px] bg-surface-container-low/40 border-t border-outline-variant">
                      {changes.length > 0 ? (
                        <dl className="mt-3 space-y-2">
                          {changes.map((c) => (
                            <div key={c.field} className="text-sm">
                              <dt className="text-xs text-on-surface-variant">{c.label}</dt>
                              <dd className="text-on-surface">
                                {c.from ? (
                                  <>
                                    {c.from} <span className="text-on-surface-variant" aria-label="changed to">→</span> {c.to}
                                  </>
                                ) : (
                                  c.to
                                )}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="text-xs text-on-surface-variant mt-3">No further details recorded.</p>
                      )}
                      {isGlobalAdmin && entry.diff && (
                        <div className="mt-3 pt-3 border-t border-outline-variant">
                          <button
                            type="button"
                            aria-expanded={showTechnical}
                            onClick={() => setTechnicalOpenId(showTechnical ? null : entry.id)}
                            className="text-xs font-semibold text-on-surface-variant hover:text-on-surface inline-flex items-center gap-1"
                          >
                            Technical details
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              {showTechnical ? 'expand_less' : 'expand_more'}
                            </span>
                          </button>
                          {showTechnical && (
                            <pre className="text-xs bg-surface-container-lowest border border-outline-variant rounded-ui-md p-3 overflow-x-auto text-on-surface max-h-48 mt-2">
                              {JSON.stringify({ table: entry.table_name, action: entry.action, row_id: entry.row_id, diff: entry.diff }, null, 2)}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <nav aria-label="Activity pages" className="flex items-center justify-between mt-4">
              <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="btn-secondary disabled:opacity-40">
                Previous
              </button>
              <span className="text-sm text-on-surface-variant tabular-nums">
                Page {page + 1} of {totalPages}
              </span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1} className="btn-secondary disabled:opacity-40">
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
