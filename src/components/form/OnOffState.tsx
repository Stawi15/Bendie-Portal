/** Feature 064/065 — On / Off for an organisation setting: icon + word, never colour alone. */
export function OnOffState({ on }: { on: boolean }) {
  return on ? (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        check_circle
      </span>
      On
    </span>
  ) : (
    <span className="text-xs text-on-surface-variant">Off</span>
  );
}
