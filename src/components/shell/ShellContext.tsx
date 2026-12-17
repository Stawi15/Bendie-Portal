'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

/*
 * Feature 030 — the portal shell's state: the navigation drawer on small screens.
 * Feature 071: Bendie Studio has one layout, so there is no layout choice here any more.
 */

type ShellContextValue = {
  navOpen: boolean;
  openNav: () => void;
  closeNav: () => void;
  menuButtonRef: React.RefObject<HTMLButtonElement | null>;
};

const ShellContext = createContext<ShellContextValue>({
  navOpen: false,
  openNav: () => {},
  closeNav: () => {},
  menuButtonRef: { current: null },
});

export function useShell() {
  return useContext(ShellContext);
}

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [navOpen, setNavOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  // Close the drawer on every route change.
  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  const value = useMemo(
    () => ({
      navOpen,
      openNav: () => setNavOpen(true),
      closeNav: () => setNavOpen(false),
      menuButtonRef,
    }),
    [navOpen]
  );
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}
