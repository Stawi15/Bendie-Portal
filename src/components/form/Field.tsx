/**
 * Feature 035 (extracted from the 031 SpeakerInspector) — a labelled inspector
 * field with an optional hint and an error tied to the control by id
 * (`{id}-error`, matching the control's aria-describedby).
 */
export function Field({
  id,
  label,
  error,
  hint,
  children,
  wide,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children}
      {hint && <p className="hint">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-xs text-error mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
