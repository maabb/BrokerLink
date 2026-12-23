import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Loader2, LogIn } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { returnPath } from '@/lib/redirect';
import { useAuth } from '@/lib/useAuth';

export function LoginPage() {
  const { user, profile } = useAuth();
  const { state } = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) throw signInErr;
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes('Invalid login')
          ? 'Wrong email or password. Please try again.'
          : err instanceof Error
            ? err.message
            : 'Something went wrong. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  if (user) {
    return <Navigate to={profile ? returnPath(state) : '/register'} state={state} replace />;
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-espresso-100 bg-cream-50 p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-peach-100 text-espresso-600">
            <LogIn size={22} />
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold text-espresso-900">Welcome back</h1>
            <p className="text-sm text-espresso-500">Sign in to your account</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-espresso-700">Email</label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-espresso-700">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
            />
          </div>

          {error && <p className="text-sm text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300 disabled:opacity-60"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            Sign In
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-espresso-500">
          New to BrokerLink?{' '}
          <Link to="/register" state={state} className="font-semibold text-amber-600 hover:text-amber-500">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
