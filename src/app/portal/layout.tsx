import { PortalShell } from '@/components/shell/PortalShell';

/**
 * Portal layout (server component). Feature 030 moved the client shell into `PortalShell`.
 * Feature 071: Bendie Studio has one layout, so no layout cookie is read here.
 * `/portal/*` stays rendered per request, as it was while the cookie was read (071 research R1):
 * the pages are behind sign-in and several read the URL outside a Suspense boundary.
 */
export const dynamic = 'force-dynamic';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return <PortalShell>{children}</PortalShell>;
}
