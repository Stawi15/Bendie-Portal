'use client';

import { useShell } from '@/components/shell/ShellContext';
import { GalleryPageV1 } from '@/components/media/GalleryPageV1';
import { GalleryPageV2 } from '@/components/media/GalleryPageV2';

/** Gallery. Feature 037: current layout → GalleryPageV1 (today's page); Studio 2.0 → GalleryPageV2. */
export default function GalleryPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <GalleryPageV2 /> : <GalleryPageV1 />;
}
