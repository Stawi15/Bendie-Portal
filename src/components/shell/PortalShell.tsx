'use client';

import { usePathname } from 'next/navigation';
import { Toaster } from 'react-hot-toast';
import { EventProvider } from '@/contexts/EventContext';
import { OrganizationProvider } from '@/contexts/OrganizationContext';
import { ProductProvider } from '@/contexts/ProductContext';
import { AvailableProductsProvider } from '@/contexts/AvailableProductsContext';
import { ConfirmProvider } from '@/contexts/ConfirmContext';
import { CreateEventProvider } from '@/contexts/CreateEventContext';
import { DirtyGuardProvider } from '@/components/form/DirtyGuard';
import { AppShell, ShellCanvas, ShellSidebar } from '@/components/shell/AppShell';
import { OrgBreadcrumbs } from '@/components/shell/Breadcrumbs';
import { OrgSidebar } from '@/components/shell/OrgSidebar';
import { ShellProvider } from '@/components/shell/ShellContext';
import { SentryTags } from '@/components/shell/SentryTags';

/** Toast settings for the portal. */
const TOASTER = (
  <Toaster
    position="top-right"
    reverseOrder={false}
    gutter={8}
    toastOptions={{
      duration: 4000,
      style: {
        background: '#fff',
        color: '#000',
        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
        borderRadius: '0.5rem',
      },
      success: {
        duration: 3000,
      },
      error: {
        duration: 5000,
      },
    }}
  />
);

/** Event workspace routes get their sidebar from the event layout (it owns useEventWorkspace). */
const EVENT_ROUTE = /^\/portal\/events\/[^/]+/;

/**
 * Feature 030 — the portal's client shell (providers, sidebar, canvas, toaster).
 * Feature 071: one layout for everyone (the Studio 2.0 shell); no layout choice or pilot switch.
 */
export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <OrganizationProvider>
      <ProductProvider>
        <AvailableProductsProvider>
          <EventProvider>
            <ConfirmProvider>
              {/* Feature 016: one canonical event-creation flow for every "New Event" entry point. */}
              {/* Feature 031: unsaved-changes guard (inert unless a form is dirty). */}
              <DirtyGuardProvider>
                {/* Feature 030: the small-screen navigation drawer state. */}
                <ShellProvider>
                  <CreateEventProvider>
                    {/* Feature 049c: Sentry tags (organisation, page). */}
                    <SentryTags />
                    <AppShell>
                      {EVENT_ROUTE.test(pathname) ? (
                        children
                      ) : (
                        <>
                          <ShellSidebar label="Organisation">
                            <OrgSidebar />
                          </ShellSidebar>
                          <ShellCanvas breadcrumbs={<OrgBreadcrumbs />}>{children}</ShellCanvas>
                        </>
                      )}
                    </AppShell>
                    {TOASTER}
                  </CreateEventProvider>
                </ShellProvider>
              </DirtyGuardProvider>
            </ConfirmProvider>
          </EventProvider>
        </AvailableProductsProvider>
      </ProductProvider>
    </OrganizationProvider>
  );
}
