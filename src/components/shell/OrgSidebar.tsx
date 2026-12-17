'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HeaderOrgSwitcher } from '@/components/header/HeaderParts';
import { useShellHeaderModel } from '@/components/shell/AppShell';
import { HELP_HREF, PLATFORM_NAV, isOrgNavActive, isPlatformNavActive } from '@/lib/orgNav';

/*
 * Feature 030 — Studio 2.0 organisation sidebar (IA doc 17): Home, Events,
 * People (Teams is a tab of it, 047b), Library, Activity; Settings and Help in the footer. The
 * organisation switcher sits in its header; the product switch is in the top bar (051). Same routes and active rules as v1.
 */

type Item = { label: string; href: string; icon: string; children?: Item[]; /** Other pages this item is active on. */ also?: string[] };

const ITEMS: Item[] = [
  { label: 'Home', href: '/portal', icon: 'home' },
  { label: 'Events', href: '/portal/events', icon: 'event' },
  // Feature 047b: Teams is a tab of People (doc 17), so it has no item of its own.
  { label: 'People', href: '/portal/people', icon: 'group', also: ['/portal/teams'] },
  { label: 'Library', href: '/portal/assets', icon: 'inventory_2' },
  { label: 'Activity', href: '/portal/activity-log', icon: 'history' },
];

const FOOTER: Item[] = [{ label: 'Settings', href: '/portal/settings', icon: 'settings' }];

export const SHELL_ITEM =
  'relative flex items-center gap-3 h-control-touch shellwide:h-row-compact shellrail:h-row-compact px-3 rounded-ui-md whitespace-nowrap text-sm transition-colors duration-motion-fast';
export const SHELL_ITEM_IDLE =
  'text-on-surface-variant hover:bg-on-surface/[0.05] hover:text-on-surface';
export const SHELL_ITEM_ACTIVE = 'bg-primary/10 text-primary font-semibold';

function NavLink({ item, active, nested }: { item: Item; active: boolean; nested?: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      title={item.label}
      className={`${SHELL_ITEM} ${nested ? 'shell-expanded-only pl-11' : ''} ${active ? SHELL_ITEM_ACTIVE : SHELL_ITEM_IDLE}`}
    >
      {!nested && (
        <span className="material-symbols-outlined text-[20px] flex-shrink-0" aria-hidden="true">
          {item.icon}
        </span>
      )}
      <span className="shell-label truncate">{item.label}</span>
    </Link>
  );
}

export function OrgSidebar() {
  const pathname = usePathname();
  const m = useShellHeaderModel();
  return (
    <>
      {/* The header's vertical separator (a direct child) has no meaning in a stacked sidebar. */}
      <div className="shell-expanded-only flex-shrink-0 p-3 space-y-2 border-b border-outline-variant [&>*]:max-w-full [&>.w-px]:!hidden">
        <HeaderOrgSwitcher m={m} />
        {/* Feature 051: the product switch is in the top bar now (one control). */}
      </div>
      <nav
        aria-label="Organisation"
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar p-3 space-y-0.5"
      >
        {/* Feature 072: Activity only for org admins (m.showActivity); Library only for org admins and event organisers (m.showLibrary). */}
        {ITEMS.filter((item) => (m.showActivity || item.href !== '/portal/activity-log') && (m.showLibrary || item.href !== '/portal/assets')).map((item) => (
          <div key={item.href} className="space-y-0.5">
            <NavLink item={item} active={isOrgNavActive(pathname, item.href) || !!item.also?.some((h) => isOrgNavActive(pathname, h))} />
            {item.children?.map((child) => (
              <NavLink
                key={child.href}
                item={child}
                nested
                active={isOrgNavActive(pathname, child.href)}
              />
            ))}
          </div>
        ))}
        {/* Feature 064: platform tools, for platform admins only (they used to be at the bottom of the organisation switcher). */}
        {m.isGlobalAdmin && (
          <div role="group" aria-labelledby="shell-platform-heading" className="mt-3 pt-3 border-t border-outline-variant space-y-0.5">
            <p id="shell-platform-heading" className="shell-label px-3 pb-1 text-xs font-semibold text-on-surface-variant truncate">
              Platform
            </p>
            {PLATFORM_NAV.map((p) => (
              <NavLink key={p.href} item={{ label: p.label, href: p.href, icon: p.icon }} active={isPlatformNavActive(pathname, p.href)} />
            ))}
          </div>
        )}
      </nav>
      <div className="flex-shrink-0 p-3 space-y-0.5 border-t border-outline-variant">
        {FOOTER.map((item) => (
          <NavLink key={item.href} item={item} active={isOrgNavActive(pathname, item.href)} />
        ))}
        <a href={HELP_HREF} title="Help" className={`${SHELL_ITEM} ${SHELL_ITEM_IDLE}`}>
          <span className="material-symbols-outlined text-[20px] flex-shrink-0" aria-hidden="true">
            help
          </span>
          <span className="shell-label truncate">Help</span>
        </a>
      </div>
    </>
  );
}
