/**
 * Feature 035 — the sticky footer of a record inspector (031 pattern): primary
 * save, optional "Save and add another" (new records only), Cancel, and a
 * right-aligned text Delete for saved records.
 */
export function InspectorFooter({
  busy,
  saving,
  isNew,
  saveLabel,
  onCancel,
  onSaveAndAdd,
  onDelete,
  deleting,
  deleteLabel = 'Delete',
}: {
  busy: boolean;
  saving: boolean;
  isNew: boolean;
  /** e.g. "Add FAQ" for new records; "Save changes" otherwise. */
  saveLabel: string;
  onCancel: () => void;
  onSaveAndAdd?: () => void;
  onDelete?: () => void;
  deleting?: boolean;
  deleteLabel?: string;
}) {
  return (
    <div className="sticky -bottom-4 -mx-4 -mb-4 mt-6 px-4 py-3 bg-surface-container-lowest border-t border-outline-variant flex flex-wrap items-center gap-2">
      <button type="submit" className="btn-primary" disabled={busy}>
        {saving ? 'Saving…' : isNew ? saveLabel : 'Save changes'}
      </button>
      {isNew && onSaveAndAdd && (
        <button type="button" className="btn-secondary" disabled={busy} onClick={onSaveAndAdd}>
          Save and add another
        </button>
      )}
      <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>
        Cancel
      </button>
      {!isNew && onDelete && (
        <button
          type="button"
          onClick={onDelete}
          disabled={busy}
          className="ml-auto h-control px-3 rounded-ui-md text-sm font-medium text-error hover:bg-error/5"
        >
          {deleting ? 'Deleting…' : deleteLabel}
        </button>
      )}
    </div>
  );
}
