import { StatusBadge } from '@/components/data/StatusBadge';
import { accessSummary, type TeamMember } from '@/lib/people/teamAccess';

/** Feature 042 — a person's Bendie Planner access (Team & access, Everyone). */
export function AccessBadge({ m }: { m: TeamMember }) {
  const s = accessSummary(m.state);
  if (s.tone === 'on') return <StatusBadge.Done icon="key">{s.label}</StatusBadge.Done>;
  if (s.tone === 'not_set') return <StatusBadge.Neutral icon="hourglass_empty">{s.label}</StatusBadge.Neutral>;
  return <StatusBadge.Neutral icon="block">{s.label}</StatusBadge.Neutral>;
}
