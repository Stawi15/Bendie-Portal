'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/contexts/AuthContext';
import { authErrorMessage } from '@/lib/authMessages';
import { AuthLayout } from '@/components/auth/AuthLayout';

export default function LoginPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Feature 016: confirmation after a successful password reset (/auth/reset-password → here).
  const [justReset, setJustReset] = useState(false);
  useEffect(() => {
    setJustReset(new URLSearchParams(window.location.search).get('reset') === 'success');
  }, []);

  // Redirect if already logged in
  useEffect(() => {
    if (user && !authLoading) {
      router.push('/portal/events');
    }
  }, [user, authLoading, router]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email || !password) {
      toast.error('Please fill in all fields');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        // Plain-language, non-enumerating messages (Feature 016) — never raw Supabase text.
        toast.error(authErrorMessage(error, 'Sign in failed. Check your email and password and try again.'));
        return;
      }

      if (data.user) {
        toast.success('Signed in successfully');
        router.push('/portal/events');
      }
    } catch (err: any) {
      toast.error(authErrorMessage(err, 'Sign in failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-surface">
        <div className="text-center" role="status">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/icon-192.png" alt="" className="w-12 h-12 object-contain mx-auto mb-4" />
          <p className="text-on-surface-variant">Getting things ready…</p>
        </div>
      </div>
    );
  }

  // Feature 040: the shared sign-in look and Studio tokens; the sign-in logic above is unchanged.
  return (
    <AuthLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-on-surface">Welcome back</h1>
        <p className="text-on-surface-variant mt-1">Sign in to Bendie Studio.</p>
      </div>

      {justReset && (
        <div role="status" className="mb-6 flex items-start gap-2 rounded-ui-md border border-status-done-border bg-status-done-bg p-3 text-sm text-status-done-fg">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
          Your password has been updated. Sign in with your new password.
        </div>
      )}

      <form onSubmit={handleSignIn} className="space-y-5">
        <div>
          <label htmlFor="email" className="label">
            Email address
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            className="input"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="password" className="label">
              Password
            </label>
            <Link href="/auth/forgot-password" className="text-xs font-medium text-primary hover:underline">
              Forgot your password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              className="input pr-11"
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-ui-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              disabled={loading}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{showPassword ? 'visibility_off' : 'visibility'}</span>
            </button>
          </div>
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full justify-center">
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <p className="mt-6 pt-6 border-t border-outline-variant text-center text-sm text-on-surface-variant">
        Don&apos;t have an account?{' '}
        <Link href="/auth/signup" className="font-medium text-primary hover:underline">
          Create one
        </Link>
      </p>
    </AuthLayout>
  );
}
