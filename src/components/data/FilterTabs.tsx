'use client';

/** The 037 view switch as a segmented filter (role=tablist): Planner tables (044), Run of show (046), the organisation Home (047a). */
export function FilterTabs<V extends string>({ label, options, value, onChange }: { label: string; options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 rounded-ui-lg bg-surface-container-low">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-control px-3 rounded-ui-md text-sm font-medium ${value === o.value ? 'bg-surface-container-lowest text-primary shadow-elev-1' : 'text-on-surface-variant hover:text-on-surface'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
