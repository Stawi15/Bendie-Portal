'use client';

import { StatusBadge } from '@/components/data/StatusBadge';
import type { Finding } from '@/lib/ai/attachments';

const FINDING_LABELS: Record<Finding['kind'], string> = { instruction: 'Text aimed at the AI', hidden: 'Hidden text', formula: 'Formula' };

/** 067a: what was removed from an attachment and where (locations only, never the text). */
export function findingsHeadline(findings: Finding[]): string {
  const kinds = new Set(findings.map((f) => f.kind));
  if (kinds.size === 1 && kinds.has('formula')) return 'Formula cells were found. Their values aren’t used as examples.';
  if (kinds.size === 1 && kinds.has('hidden')) return 'Hidden text was found and removed. It isn’t shared with Copilot.';
  return 'Text aimed at the AI or hidden text was found and will be ignored. It isn’t shared with Copilot.';
}

export function FindingsList({ findings }: { findings: Finding[] }) {
  if (!findings.length) return null;
  return (
    <div className="rounded-ui-md border border-status-warning-border bg-status-warning-bg p-2 text-xs text-status-warning-fg space-y-1">
      <p className="font-medium inline-flex items-center gap-1">
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          warning
        </span>
        {findingsHeadline(findings)}
      </p>
      <ul className="flex flex-wrap gap-1">
        {findings.map((f, i) => (
          <li key={i}>
            <StatusBadge.Neutral icon="location_on">{`${FINDING_LABELS[f.kind]}: ${f.where}`}</StatusBadge.Neutral>
          </li>
        ))}
      </ul>
    </div>
  );
}
