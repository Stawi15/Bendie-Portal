'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useProductEntitlement } from '@/contexts/AvailableProductsContext';
import { useCreateEvent } from '@/contexts/CreateEventContext';
import { supabase } from '@/lib/supabaseClient';
import { useOrgEvents } from '@/lib/useOrgEvents';
import { useOrgPeople } from '@/lib/useOrgPeople';
import { useReadinessSummary } from '@/lib/useReadinessSummary';
import { useOrgActivity } from '@/lib/org/useOrgActivity';
import { comingUp, isCurrentEvent, matchesProduct, needsAttention, type EventProducts, type ProductFilter } from '@/lib/org/home';
import { deriveEventLifecycle } from '@/lib/eventLifecycle';
import { DataTable } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { FilterTabs } from '@/components/data/FilterTabs';
import { OrgPeoplePanel } from '@/components/portal/OrgPeoplePanel';
import { RecentActivityCard } from '@/components/portal/RecentActivityCard';
import { QuickActionsCard } from '@/components/portal/QuickActionsCard';
import { AddPersonModal } from '@/components/portal/AddPersonModal';
import type { ProductKey } from '@/lib/productNavigation';

/*
 * Feature 047a — one Home for the organisation (Studio 2.0; doc 17), instead of one per
 * product. "Needs attention" comes from the readiness summaries (034); "Coming up" lists
 * the next events; recent activity, people and quick actions are today's cards. A product
 * filter appears when the organisation has both products.
 */

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date';
const SECTION = 'bg-surface-container-lowest border border-outline-variant rounded-ui-lg';

function ProductTags({ p }: { p?: { bendie: boolean; planner: boolean } }) {
  if (!p) return null;
  return (
    <span className="inline-flex gap-1">
      {p.bendie && <span className="rounded-full px-2 py-0.5 text-[11px] font-medium bg-product-bendie-bg text-product-bendie-fg">Bendie</span>}
      {p.planner && <span className="rounded-full px-2 py-0.5 text-[11px] font-medium bg-product-planner-bg text-product-planner-fg">Planner</span>}
    </span>
  );
}

export function OrgHomeV2({ initialProduct = 'all' }: { initialProduct?: ProductFilter }) {
  const { profile } = useAuth();
  const { organizationId, organization, loading: orgLoading, error: orgError } = useOrganization();
  const entitlement = useProductEntitlement();
  const { events, loading: eventsLoading, addEvent } = useOrgEvents(organizationId, orgLoading, null);
  const { people, loading: peopleLoading, refetch: refetchPeople, total: peopleTotal } = useOrgPeople(organizationId, orgLoading, { limit: 5 });
  const { canCreateEvent, openCreateEvent, subscribeEventCreated } = useCreateEvent();
  useEffect(() => subscribeEventCreated(addEvent), [subscribeEventCreated, addEvent]);
  const [addPersonOpen, setAddPersonOpen] = useState(false);
  const [filter, setFilter] = useState<ProductFilter>(initialProduct);

  // Products per event: one read of event_products for this organisation's events.
  // If that read fails, the tags are hidden and the filter is turned off (with a note),
  // rather than the filter silently hiding every event.
  const [products, setProducts] = useState<EventProducts>({});
  const [productsFailed, setProductsFailed] = useState(false);
  const idsKey = events.map((e) => e.id).sort().join(',');
  useEffect(() => {
    if (!idsKey) {
      setProductsFailed(false);
      return setProducts({});
    }
    let cancelled = false;
    void supabase
      .from('event_products')
      .select('event_id, product_key')
      .in('event_id', idsKey.split(','))
      .then(({ data, error }) => {
        if (cancelled) return;
        setProductsFailed(!!error);
        if (error) return setProducts({});
        const map: EventProducts = {};
        for (const r of (data ?? []) as { event_id: string; product_key: string }[]) {
          map[r.event_id] ??= { bendie: false, planner: false };
          if (r.product_key === 'bendie' || r.product_key === 'planner') map[r.event_id][r.product_key] = true;
        }
        setProducts(map);
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  const activeFilter: ProductFilter = productsFailed ? 'all' : filter;
  const shown = useMemo(() => events.filter((e) => matchesProduct(e.id, products, activeFilter)), [events, products, activeFilter]);
  const currentIds = useMemo(
    () => events.filter((e) => isCurrentEvent(e)).map((e) => e.id),
    [events]
  );
  const summaries = useReadinessSummary(currentIds);
  const attention = useMemo(() => (summaries ? needsAttention(shown, summaries) : []), [shown, summaries]);
  const next = useMemo(() => comingUp(shown, 5), [shown]);
  const { activityEntries, activityLoading } = useOrgActivity(events, eventsLoading);

  const both = entitlement.status === 'ready' && entitlement.available.bendie && entitlement.available.planner;
  const activeCount = shown.filter((e) => deriveEventLifecycle(e) === 'active').length;
  // Drafts with future dates count too (organisers plan them before publishing).
  const upcomingCount = shown.filter((e) => isCurrentEvent(e) && deriveEventLifecycle(e) !== 'active').length;
  const greetingName = (profile?.full_name ?? profile?.email ?? '').split(' ')[0] || 'there';
  const hour = new Date().getHours();
  const timeOfDay = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const eventHref = (id: string) => `/portal/events/${id}/dashboard`;

  if (!orgLoading && !organizationId) {
    return (
      <DataTable.Empty icon="domain_disabled" title="No organisation found">
        <p className="text-sm text-on-surface-variant mt-1">{orgError ?? 'Contact an administrator to get set up.'}</p>
      </DataTable.Empty>
    );
  }

  const metric = (label: string, value: number | string, icon: string) => (
    <div className={`${SECTION} px-4 py-3 flex items-center gap-3`}>
      <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
        {icon}
      </span>
      <span>
        <span className="block text-xl font-semibold text-on-surface tabular-nums">{value}</span>
        <span className="block text-xs text-on-surface-variant">{label}</span>
      </span>
    </div>
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="font-headline-md text-headline-md text-on-surface">
            Good {timeOfDay}, {greetingName}
          </h1>
          <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">{organization?.name ?? 'Your organisation'} · everything across your events, in one place.</p>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {both && !productsFailed && <FilterTabs label="Products" options={[{ value: 'all', label: 'All' }, { value: 'bendie', label: 'Bendie' }, { value: 'planner', label: 'Bendie Planner' }]} value={filter} onChange={setFilter} />}
          {canCreateEvent && (
            <button type="button" className="btn-primary" onClick={() => openCreateEvent(filter === 'all' ? undefined : (filter as ProductKey))}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              New event
            </button>
          )}
        </span>
      </div>

      {productsFailed && (
        <p role="status" className="mb-4 rounded-ui-md border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface-variant">
          Couldn’t load which products your events use, so all events are shown and the product filter is off. Reload to try again.
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {metric('Live now', eventsLoading ? '—' : activeCount, 'radio_button_checked')}
        {metric('Upcoming', eventsLoading ? '—' : upcomingCount, 'event_upcoming')}
        {metric('Need attention', summaries ? attention.length : '—', 'flag')}
        {metric('People', peopleLoading ? '—' : (peopleTotal ?? people.length), 'group')}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <section aria-labelledby="home-attention" className={SECTION}>
            <h2 id="home-attention" className="px-4 pt-3 pb-2 text-sm font-semibold text-on-surface">
              Needs attention
            </h2>
            {eventsLoading || !summaries ? (
              <div className="px-4 pb-4 space-y-2" aria-busy="true">
                {[1, 2].map((i) => (
                  <div key={i} className="h-10 rounded-ui-md bg-surface-container-low animate-pulse" />
                ))}
              </div>
            ) : attention.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-on-surface-variant flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-status-done-fg" aria-hidden="true">
                  check_circle
                </span>
                Nothing blocking or flagged on your current events.
              </p>
            ) : (
              <ul>
                {attention.map((r) => (
                  <li key={r.event.id} className="border-t border-outline-variant">
                    <Link href={eventHref(r.event.id)} className="flex flex-wrap items-center gap-2 px-4 py-2.5 hover:bg-surface-container-low/60">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-on-surface truncate">{r.event.name}</span>
                        <span className="block text-xs text-on-surface-variant">{fmtDate(r.event.starts_at)}</span>
                      </span>
                      <ProductTags p={products[r.event.id]} />
                      {r.blocking > 0 && <StatusBadge.Blocking>{r.blocking} blocking</StatusBadge.Blocking>}
                      {r.warnings > 0 && <StatusBadge.Warning>{r.warnings} warning{r.warnings === 1 ? '' : 's'}</StatusBadge.Warning>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="home-next" className={SECTION}>
            <div className="flex items-center justify-between px-4 pt-3 pb-2">
              <h2 id="home-next" className="text-sm font-semibold text-on-surface">
                Coming up
              </h2>
              <Link href="/portal/events" className="text-xs font-medium text-primary hover:underline">
                All events
              </Link>
            </div>
            {eventsLoading ? (
              <div className="px-4 pb-4" aria-busy="true">
                <div className="h-10 rounded-ui-md bg-surface-container-low animate-pulse" />
              </div>
            ) : next.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-on-surface-variant">No upcoming events{activeFilter !== 'all' ? ' for this product' : ''}.</p>
            ) : (
              <ul>
                {next.map((e) => {
                  const r = summaries?.[e.id];
                  return (
                    <li key={e.id} className="border-t border-outline-variant">
                      <Link href={eventHref(e.id)} className="flex flex-wrap items-center gap-2 px-4 py-2.5 hover:bg-surface-container-low/60">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-on-surface truncate">{e.name}</span>
                          <span className="block text-xs text-on-surface-variant">
                            {fmtDate(e.starts_at)}
                            {deriveEventLifecycle(e) === 'active' ? ' · live now' : ''}
                          </span>
                        </span>
                        <ProductTags p={products[e.id]} />
                        {r ? (
                          r.headline === 'ready' ? (
                            <StatusBadge.Done>Ready</StatusBadge.Done>
                          ) : r.blocking > 0 ? (
                            <StatusBadge.Blocking>Not ready</StatusBadge.Blocking>
                          ) : (
                            <StatusBadge.Warning>Warnings</StatusBadge.Warning>
                          )
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="lg:col-span-4 space-y-4 min-w-0">
          <RecentActivityCard entries={activityEntries} loading={activityLoading} />
          <OrgPeoplePanel people={people} loading={peopleLoading} onAddPerson={() => setAddPersonOpen(true)} />
          <QuickActionsCard onCreateEvent={canCreateEvent ? () => openCreateEvent(filter === 'all' ? undefined : (filter as ProductKey)) : undefined} onAddPerson={() => setAddPersonOpen(true)} />
        </div>
      </div>

      {organizationId && <AddPersonModal open={addPersonOpen} organizationId={organizationId} onClose={() => setAddPersonOpen(false)} onAdded={() => refetchPeople()} />}
    </div>
  );
}
