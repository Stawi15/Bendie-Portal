'use client';

import { useTeamsAdmin } from '@/lib/org/useTeamsAdmin';
import { TeamsPageV2 } from '@/components/org/TeamsPageV2';

export default function TeamsPage() {
  // Feature 047b: state and actions live in useTeamsAdmin (shared with the People › Teams tab).
  const admin = useTeamsAdmin();
  return <TeamsPageV2 admin={admin} />;
}
