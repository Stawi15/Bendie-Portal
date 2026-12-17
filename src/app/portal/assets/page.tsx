'use client';

import { useOrgAssets } from '@/lib/org/useOrgAssets';
import { LibraryPageV2 } from '@/components/org/LibraryPageV2';

export default function AssetsPage() {
  // Feature 047c: state and actions live in useOrgAssets.
  const lib = useOrgAssets();
  return <LibraryPageV2 lib={lib} />;
}
