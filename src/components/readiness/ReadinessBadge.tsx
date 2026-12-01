import { StatusBadge } from '@/components/data/StatusBadge';
import type { Headline } from '@/lib/readiness/types';

/** Feature 034 — an event's readiness headline as a status badge (icon + text, never a percentage). */
export const HEADLINE_LABELS: Record<Headline, string> = {
  not_ready: 'Not ready',
  ready_with_warnings: 'Ready with warnings',
  ready: 'Ready',
};

export function ReadinessBadge({ headline, className }: { headline: Headline; className?: string }) {
  if (headline === 'not_ready') return <StatusBadge.Blocking className={className}>{HEADLINE_LABELS.not_ready}</StatusBadge.Blocking>;
  if (headline === 'ready_with_warnings')
    return <StatusBadge.Warning className={className}>{HEADLINE_LABELS.ready_with_warnings}</StatusBadge.Warning>;
  return <StatusBadge.Done className={className}>{HEADLINE_LABELS.ready}</StatusBadge.Done>;
}
