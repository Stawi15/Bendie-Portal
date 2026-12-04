'use client';

/**
 * Feature 054 — the on/off switch used on an organisation's admin page (Studio 2.0 pilot,
 * Copilot). Extracted unchanged from Studio2PilotCard (049a): switch, "On"/"Off" and when it
 * last changed.
 */
export function OrgSwitch({
  label,
  enabled,
  saving,
  changedAt,
  onChange,
}: {
  label: string;
  enabled: boolean;
  saving: boolean;
  changedAt: string | null;
  onChange: (enabled: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={label}
        disabled={saving}
        onClick={() => onChange(!enabled)}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full transition-colors duration-motion-fast disabled:opacity-50 ${enabled ? 'bg-primary' : 'bg-outline-variant'}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface-container-lowest shadow-elev-1 transition-transform duration-motion-fast ${enabled ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
      </button>
      <span className="text-sm font-medium text-on-surface">{enabled ? 'On' : 'Off'}</span>
      {changedAt && (
        <span className="text-xs text-on-surface-variant">
          Changed {new Date(changedAt).toLocaleString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
    </div>
  );
}
