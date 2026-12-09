'use client';

import { useEffect, useRef, useState } from 'react';

/*
 * Feature 063 — the Save bar of the Studio 2.0 setup pages (Event details, App appearance,
 * Wording, Modules & visibility), one component instead of four copies.
 *
 * Apple's "scroll edge" behaviour instead of a floating card: the bar is attached to the bottom
 * edge of the content column (no card corners, side borders or shadow). While content scrolls
 * under it, it becomes a material: blurred and translucent, more solid towards the bottom edge,
 * with a hairline on top (`.save-bar-glass`, globals.css). When nothing is under it (scrolled to
 * the end of the form) it blends into the page. With "Reduce transparency", or where the browser
 * can't blur, it is a plain solid bar (globals.css). Design rules: translucency only on floating
 * chrome such as sticky toolbars over scrolling content (bendie-design).
 *
 * It sticks to the scroll area's real bottom edge: the canvas has `p-4 sm:p-gutter`, and a
 * `bottom-0` sticky element stops that far above the edge, with content showing beneath it (the
 * "floating" look). The negative offset matches that padding (as the side panel's footer does).
 */
export function SaveBar({
  children,
  layout = 'row',
  className = '',
  ...rest
}: {
  children: React.ReactNode;
  /** row: buttons and status side by side; column: e.g. a "What will change" list above the buttons. */
  layout?: 'row' | 'column';
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [overContent, setOverContent] = useState(false);

  // The bar's natural place is where the sentinel is. When the sentinel is below the visible
  // area, the bar is stuck to the bottom edge with content scrolling under it.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setOverContent(!e.isIntersecting && e.boundingClientRect.top > 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div
        {...rest}
        data-over-content={overContent ? 'true' : 'false'}
        className={`save-bar sticky -bottom-4 sm:-bottom-gutter z-10 px-4 py-3 ${overContent ? 'save-bar-glass' : ''} ${
          layout === 'row' ? 'flex flex-wrap items-center gap-3' : ''
        } ${className}`}
      >
        {children}
      </div>
      <div ref={sentinel} aria-hidden="true" className="h-px -mt-px" />
    </>
  );
}
