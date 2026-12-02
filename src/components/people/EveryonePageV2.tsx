'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { Avatar } from '@/components/portal/Avatar';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { useRecordParam } from '@/components/data/useRecordParam';
import { RightPanel } from '@/components/shell/RightPanel';
import { useWorkspaceProducts } from '@/components/shell/WorkspaceProducts';
import { getSectionMeta } from '@/lib/eventSectionMeta';
import { EVENT_MEMBER_ROLE_LABELS } from '@/lib/portalLabels';
import {
  EVERYONE_FILTERS,
  FLIGHT_LABEL,
  HOTEL_LABEL,
  appAccessLabel,
  buildEveryone,
  isLinked,
  matchesPerson,
  type EveryoneFilter,
  type Person,
} from '@/lib/people/everyone';
import { loadMembers, loadPlanner, type PlannerState } from '@/lib/people/loadEveryone';
import { loadTeamAccess, mayAdministerPlanner, type TeamMember } from '@/lib/people/teamAccess';
import { useAuth } from '@/contexts/AuthContext';
import { AccessBadge } from '@/components/people/AccessBadge';
import { v2ExtraSection } from '@/lib/eventAreas';

/*
 * Feature 041 — Everyone (Studio 2.0): one row per person across the attendee app and
 * Bendie Planner, joined only on an exact email. Read-only: the side panel links to the
 * page that owns each part (Attendees & access, Participants) for changes.
 */

const roleLabel = (p: Person, appEvent = true) =>
  p.member
    ? (EVENT_MEMBER_ROLE_LABELS[p.member.role] ?? p.member.role)
    : appEvent
      ? 'Not in the app'
      : '—';

function AppAccess({ p }: { p: Person }) {
  const label = appAccessLabel(p);
  if (!label) return <span className="text-on-surface-variant">—</span>;
  if (label === 'Ready') return <StatusBadge.Done>In the app · Ready</StatusBadge.Done>;
  return <StatusBadge.Info icon="smartphone">In the app · {label}</StatusBadge.Info>;
}
function ParticipantCell({ p }: { p: Person }) {
  if (!p.participant) return <span className="text-on-surface-variant">—</span>;
  return isLinked(p) ? (
    <StatusBadge.Done icon="link">Linked</StatusBadge.Done>
  ) : (
    <StatusBadge.Neutral icon="link_off" title="No app person with exactly the same email">
      Not linked
    </StatusBadge.Neutral>
  );
}
function TravelCell({ p }: { p: Person }) {
  if (!p.participant) return <span className="text-on-surface-variant">—</span>;
  if (!p.travel) return <span className="text-on-surface-variant">Unknown</span>;
  const t = p.travel;
  return (
    <span className="flex flex-wrap gap-1">
      {t.flights === 'none' ? (
        <StatusBadge.Warning icon="flight">No flight</StatusBadge.Warning>
      ) : (
        <StatusBadge.Done icon="flight">{FLIGHT_LABEL[t.flights]}</StatusBadge.Done>
      )}
      {t.hotel === 'booked' ? (
        <StatusBadge.Done icon="hotel">Hotel</StatusBadge.Done>
      ) : t.hotel === 'not_needed' ? (
        <StatusBadge.Neutral icon="hotel">Not needed</StatusBadge.Neutral>
      ) : (
        <StatusBadge.Neutral icon="hotel">No hotel</StatusBadge.Neutral>
      )}
    </span>
  );
}

export function EveryonePageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const ws = useWorkspaceProducts();
  const startRequest = useLatestRequest();
  const record = useRecordParam('person');
  const [people, setPeople] = useState<Person[]>([]);
  const [planner, setPlanner] = useState<PlannerState>({ state: 'off' });
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<EveryoneFilter>('all');
  // Feature 042: Planner access per app person, only for people who can administer it (the route says 403 otherwise).
  const [access, setAccess] = useState<Map<string, TeamMember> | null>(null);
  const { user, isGlobalAdmin } = useAuth();
  const userId = user?.id ?? null;
  const hasPlanner = !!ws?.moduleProducts.includes('planner');
  // Fix (041 review #3): a Planner-only event has no attendee app, so app columns and wording don't apply.
  const appEvent = !ws?.checked || ws.moduleProducts.includes('bendie');

  const load = useCallback(async () => {
    if (!ws?.checked) return;
    const signal = startRequest();
    try {
      const [members, plannerState, team] = await Promise.all([
        loadMembers(supabase, eventId, signal),
        hasPlanner ? loadPlanner(eventId, signal) : Promise.resolve<PlannerState>({ state: 'off' }),
        hasPlanner
          ? mayAdministerPlanner(supabase, eventId, userId, isGlobalAdmin).then((may) => (may ? loadTeamAccess(eventId, signal) : null))
          : Promise.resolve(null),
      ]);
      if (signal.aborted) return;
      setAccess(team?.kind === 'ok' ? new Map(team.members.map((m) => [m.userId, m])) : null);
      if (!members) return setStatus((s) => (s === 'ready' ? s : 'error'));
      setPlanner(plannerState);
      setPeople(
        buildEveryone(
          members,
          plannerState.state === 'ok' ? plannerState.participants : null,
          plannerState.state === 'ok' ? plannerState.logistics : null
        )
      );
      setStatus('ready');
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setStatus((s) => (s === 'ready' ? s : 'error'));
    }
  }, [eventId, hasPlanner, ws?.checked, startRequest, userId, isGlobalAdmin]);
  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);

  const plannerOk = planner.state === 'ok';
  const shown = useMemo(
    () => people.filter((p) => matchesPerson(p, search, filter)),
    [people, search, filter]
  );
  const counts = useMemo(
    () => ({
      app: people.filter((p) => p.member).length,
      participants: people.filter((p) => p.participant).length,
      linked: people.filter(isLinked).length,
    }),
    [people]
  );

  const openId = record.openId;
  const open = openId ? (people.find((p) => p.id === openId) ?? null) : null;
  useEffect(() => {
    if (status !== 'ready' || !openId) return;
    if (!people.some((p) => p.id === openId)) {
      toast.error('That person couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, people]);

  const href = (key: string) => {
    const meta = getSectionMeta(key);
    return meta && ws ? ws.sectionHref(meta) : `/portal/events/${eventId}/${key}`;
  };

  const columns: DataTableColumn<Person>[] = [
    {
      id: 'name',
      header: 'Name',
      sortValue: (p) => p.name.toLowerCase(),
      className: 'w-[30%]',
      cell: (p) => (
        <span className="flex items-center gap-3 min-w-0">
          <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={32} />
          <span className="min-w-0">
            <span className="block font-medium text-on-surface truncate">{p.name}</span>
            <span className="block text-xs text-on-surface-variant truncate">
              {p.email ?? 'No email'}
            </span>
          </span>
        </span>
      ),
    },
    {
      id: 'role',
      header: 'Role',
      sortValue: (p) => roleLabel(p, appEvent),
      cell: (p) => <span className="text-on-surface-variant">{roleLabel(p, appEvent)}</span>,
    },
    ...(appEvent
      ? ([
          {
            id: 'app',
            header: 'App access',
            sortValue: (p: Person) => appAccessLabel(p) ?? '',
            cell: (p: Person) => <AppAccess p={p} />,
          },
        ] as DataTableColumn<Person>[])
      : []),
    ...(plannerOk
      ? ([
          {
            id: 'participant',
            header: 'Participant',
            sortValue: (p: Person) => (p.participant ? (isLinked(p) ? 'a' : 'b') : ''),
            cell: (p: Person) => <ParticipantCell p={p} />,
          },
          {
            id: 'travel',
            header: 'Travel',
            priority: 'secondary',
            cell: (p: Person) => <TravelCell p={p} />,
          },
        ] as DataTableColumn<Person>[])
      : []),
    ...(access
      ? ([
          {
            id: 'planner-access',
            header: 'Planner access',
            priority: 'secondary',
            cell: (p: Person) => {
              const m = p.member ? access.get(p.member.userId) : undefined;
              return m ? <AccessBadge m={m} /> : <span className="text-on-surface-variant">—</span>;
            },
          },
        ] as DataTableColumn<Person>[])
      : []),
  ];

  const desc =
    status !== 'ready'
      ? 'Everyone at this event, in the app and in Bendie Planner.'
      : plannerOk
        ? `${people.length} people · ${counts.app} ${appEvent ? 'in the app' : 'in the event team'} · ${counts.participants} participants · ${counts.linked} linked by email`
        : `${people.length} people in the app`;

  return (
    <div>
      <div className="flex items-start gap-4 mb-4">
        <span
          className="w-10 h-10 rounded-ui-md bg-surface-container-low text-primary flex items-center justify-center flex-shrink-0"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[22px]">diversity_3</span>
        </span>
        <div className="min-w-0">
          <h1 className="font-headline-md text-headline-md text-on-surface">Everyone</h1>
          <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">{desc}</p>
        </div>
      </div>

      {hasPlanner && status === 'ready' && !plannerOk && (
        <p
          className="mb-3 rounded-ui-md border border-status-info-border bg-status-info-bg px-3 py-2 text-sm text-status-info-fg flex items-start gap-2"
          role="status"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            info
          </span>
          {planner.state === 'error'
            ? 'Bendie Planner details couldn’t be loaded, so participants and travel aren’t shown. '
            : 'Bendie Planner details aren’t available to you, so participants and travel aren’t shown. '}
          {planner.state === 'error' && (
            <button type="button" className="font-medium underline" onClick={() => void load()}>
              Try again
            </button>
          )}
        </p>
      )}
      {plannerOk && planner.state === 'ok' && !planner.logistics && (
        <p className="mb-3 text-xs text-on-surface-variant">
          Travel couldn’t be loaded, so it shows as Unknown.
        </p>
      )}

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error
          title="We couldn’t load the people at this event."
          onRetry={() => {
            setStatus('loading');
            void load();
          }}
        />
      ) : people.length === 0 ? (
        <DataTable.Empty icon="group" title="No one here yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Add attendees in{' '}
            <Link href={href('members')} className="text-primary font-medium hover:underline">
              Attendees & access
            </Link>
            {hasPlanner && (
              <>
                {' '}
                or participants in{' '}
                <Link
                  href={href('planner-people')}
                  className="text-primary font-medium hover:underline"
                >
                  Participants
                </Link>
              </>
            )}
            .
          </p>
        </DataTable.Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2 mb-3">
            {plannerOk && (
              <div
                role="tablist"
                aria-label="Who to show"
                className="inline-flex flex-wrap gap-1 p-1 rounded-ui-lg bg-surface-container-low"
              >
                {EVERYONE_FILTERS.filter((f) => appEvent || f.value !== 'app').map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    role="tab"
                    aria-selected={filter === f.value}
                    onClick={() => setFilter(f.value)}
                    className={`h-control px-3 rounded-ui-md text-sm font-medium ${filter === f.value ? 'bg-surface-container-lowest text-primary shadow-elev-1' : 'text-on-surface-variant hover:text-on-surface'}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
            <div className="w-full sm:w-72">
              <label htmlFor="everyone-search" className="sr-only">
                Search people
              </label>
              <input
                id="everyone-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email…"
                className="input"
              />
            </div>
          </div>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No one matches" />
          ) : (
            <DataTable.Root
              data={shown}
              columns={columns}
              getRowId={(p) => p.id}
              onOpenRow={(p) => void record.open(p.id)}
              selectedRowId={open?.id ?? null}
              label="Everyone"
              rowLabel={(p) => p.name}
              renderListItem={(p) => (
                <span className="flex items-center gap-3 min-w-0">
                  <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-sm text-on-surface truncate">
                      {p.name}
                    </span>
                    <span className="block text-xs text-on-surface-variant truncate">
                      {roleLabel(p, appEvent)}
                      {plannerOk && p.participant
                        ? isLinked(p)
                          ? ' · Participant (linked)'
                          : ' · Participant (not linked)'
                        : ''}
                    </span>
                  </span>
                </span>
              )}
            >
              <DataTable.Body />
            </DataTable.Root>
          )}
        </>
      )}

      <RightPanel.Portal open={!!open} title="Person" onClose={() => void record.close()}>
        {open && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar name={open.name} email={open.email} avatarUrl={open.avatarUrl} size={48} />
              <div className="min-w-0">
                <p className="font-semibold text-on-surface truncate">{open.name}</p>
                <p className="text-sm text-on-surface-variant truncate">
                  {open.jobTitle || roleLabel(open, appEvent)}
                </p>
              </div>
            </div>

            <Section title="Profile">
              <Row label="Email">{open.email ?? 'No email'}</Row>
              <Row label="Phone">{open.phone ?? '—'}</Row>
              {open.jobTitle && <Row label="Job title">{open.jobTitle}</Row>}
            </Section>

            {appEvent && (
              <Section
                title="App access"
                action={
                  open.member
                    ? { label: 'Open in Attendees & access', href: href('members') }
                    : undefined
                }
              >
                {open.member ? (
                  <>
                    <Row label="Role">{roleLabel(open)}</Row>
                    <Row label="Set-up">{appAccessLabel(open)}</Row>
                  </>
                ) : (
                  <p className="text-sm text-on-surface-variant">
                    Not in the attendee app. Add them from Attendees & access if they should be.
                  </p>
                )}
              </Section>
            )}

            {plannerOk && (
              <Section
                title="Participant and travel"
                action={
                  open.participant
                    ? { label: 'Open in Participants', href: href('planner-people') }
                    : undefined
                }
              >
                {open.participant ? (
                  <>
                    <Row label="Link">
                      {isLinked(open)
                        ? 'Linked by email to their app account'
                        : 'Not linked: no app person with exactly the same email'}
                    </Row>
                    {open.travel ? (
                      <>
                        <Row label="Flights">{FLIGHT_LABEL[open.travel.flights]}</Row>
                        <Row label="Hotel">
                          {open.travel.hotel === 'booked' && open.travel.hotelName
                            ? open.travel.hotelName
                            : HOTEL_LABEL[open.travel.hotel]}
                        </Row>
                        <Row label="Transport">{open.travel.transport ?? 'Not assigned'}</Row>
                      </>
                    ) : (
                      <Row label="Travel">Unknown</Row>
                    )}
                  </>
                ) : open.sharesEmailWith ? (
                  // Fix (041 review #2): a participant links to one person only.
                  <p className="text-sm text-on-surface-variant">
                    Not linked: {open.sharesEmailWith} has the same email and is already linked to
                    that participant. Give each person their own email to link them separately.
                  </p>
                ) : (
                  <p className="text-sm text-on-surface-variant">
                    Not a Bendie Planner participant.
                  </p>
                )}
              </Section>
            )}
            {access && open.member && access.get(open.member.userId) && (
              <Section
                title="Planner access"
                action={{ label: 'Open in Team & access', href: ws ? ws.sectionHref(v2ExtraSection('team-access')!) : `/portal/events/${eventId}/team-access` }}
              >
                <Row label="Access">
                  <AccessBadge m={access.get(open.member.userId)!} />
                </Row>
              </Section>
            )}
            <p className="text-xs text-on-surface-variant">
              Changes are made on each page that owns them, so nothing here is edited directly.
            </p>
          </div>
        )}
      </RightPanel.Portal>
    </div>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; href: string };
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-outline-variant pt-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
        {action && (
          <Link href={action.href} className="text-xs font-medium text-primary hover:underline">
            {action.label}
          </Link>
        )}
      </div>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2 text-sm">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="text-on-surface break-words">{children}</dd>
    </dl>
  );
}
