'use client';

/**
 * Feature 037 — a grid of media cards (Gallery, Event photos). Each card is a button
 * that opens the item (Enter/Space), with a selected state; optional per-card actions
 * sit outside the button so they stay separate controls. 2 / 3 / 4 columns by width.
 */
export function MediaGrid<T>({
  items,
  getId,
  label,
  itemLabel,
  imageOf,
  onOpen,
  selectedId,
  overlay,
  meta,
  actions,
  dimmed,
}: {
  items: T[];
  getId: (item: T) => string;
  /** Accessible name of the grid. */
  label: string;
  /** Accessible name of a card's open button. */
  itemLabel: (item: T) => string;
  imageOf: (item: T) => string;
  onOpen: (item: T) => void;
  selectedId?: string | null;
  /** Badges over the image (top left). */
  overlay?: (item: T) => React.ReactNode;
  /** Text under the image. */
  meta?: (item: T) => React.ReactNode;
  /** Controls under the card (outside the open button). */
  actions?: (item: T) => React.ReactNode;
  dimmed?: (item: T) => boolean;
}) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
      {items.map((item) => {
        const id = getId(item);
        const selected = id === selectedId;
        return (
          <li
            key={id}
            className={`bg-surface-container-lowest border rounded-ui-lg overflow-hidden flex flex-col ${
              selected ? 'border-primary ring-2 ring-primary/30' : 'border-outline-variant'
            } ${dimmed?.(item) ? 'opacity-70' : ''}`}
          >
            <button
              type="button"
              onClick={() => onOpen(item)}
              aria-label={itemLabel(item)}
              aria-current={selected ? 'true' : undefined}
              className="relative block text-left w-full hover:bg-surface-container-low/40 focus-visible:outline-offset-[-2px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageOf(item)}
                alt=""
                loading="lazy"
                className="w-full aspect-[4/3] object-cover bg-surface-container-low"
                onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')}
              />
              {overlay && <span className="absolute top-2 left-2 flex flex-wrap gap-1">{overlay(item)}</span>}
              {meta && <span className="block px-3 py-2 min-w-0">{meta(item)}</span>}
            </button>
            {actions && <div className="mt-auto px-2 pb-2 flex items-center gap-1">{actions(item)}</div>}
          </li>
        );
      })}
    </ul>
  );
}
