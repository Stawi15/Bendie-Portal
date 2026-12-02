'use client';

import { Toaster } from 'react-hot-toast';

/**
 * Sign-in pages (login, sign-up, forgot and reset password). Their messages use toasts,
 * but the toaster was only mounted inside /portal, so errors such as a wrong password were
 * never shown. Same settings as the portal's toaster.
 */
export default function AuthRouteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster
        position="top-right"
        reverseOrder={false}
        gutter={8}
        toastOptions={{
          duration: 4000,
          style: {
            background: '#fff',
            color: '#000',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
            borderRadius: '0.5rem',
          },
          success: { duration: 3000 },
          error: { duration: 5000 },
        }}
      />
    </>
  );
}
