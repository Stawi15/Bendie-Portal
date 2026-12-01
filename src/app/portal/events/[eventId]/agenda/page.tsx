'use client';

import { useShell } from '@/components/shell/ShellContext';
import { AgendaPageV1 } from '@/components/agenda/AgendaPageV1';
import { AgendaPageV2 } from '@/components/agenda/AgendaPageV2';

/**
 * Agenda. Feature 033: a thin switch by layout — the current layout renders
 * AgendaPageV1 (today's page); the Studio 2.0 layout renders AgendaPageV2
 * (table + session inspector).
 */
export default function AgendaPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <AgendaPageV2 /> : <AgendaPageV1 />;
}
