import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Loader2, Search } from 'lucide-react';
import { RegisterCard, RoleCard } from '@/components/RegisterCard';
import { returnPath } from '@/lib/redirect';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/useAuth';

export function RegisterPage() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();

  const [role, setRole] = useState<'customer' | 'provider'>(params.get('role') === 'provider' ? 'provider' : 'customer');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // If a signed-in user without a profile lands here (e.g. just registered), complete setup
  async function completeSignup(userId: string) {
    const { error: pErr } = await supabase.from('profiles').insert({
      id: userId,
      full_name: fullName.trim(),
      role,
    });
    if (pErr) throw new Error(pErr.message);
    await refreshProfile();
  }

  async function handleCompleteProfile(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) return setError('Enter your full name.');
    setBusy(true);
    try {
      if (!user) throw new Error('Not signed in');
      await completeSignup(user.id);
      navigate(role === 'provider' ? '/dashboard/company/new' : returnPath(state), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (user && profile && !busy) return <Navigate to="/dashboard" replace />;

  if (user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-espresso-100 bg-cream-50 p-8 shadow-sm">
          <h1 className="font-display text-2xl font-semibold text-espresso-900">Complete your profile</h1>
          <p className="mt-1 text-sm text-espresso-500">Signed in as {user.email}</p>
          <form onSubmit={handleCompleteProfile} className="mt-6 space-y-4">
            <div>
              <label htmlFor="full-name" className="block text-sm font-medium text-espresso-700">Full name</label>
              <input
                id="full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <RoleCard
                active={role === 'customer'}
                onClick={() => setRole('customer')}
                icon={<Search size={18} />}
                title="Customer"
                desc="I need a service"
              />
              <RoleCard
                active={role === 'provider'}
                onClick={() => setRole('provider')}
                icon={<Building2 size={18} />}
                title="Provider"
                desc="I offer a service"
              />
            </div>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300 disabled:opacity-60"
            >
              {busy && <Loader2 size={16} className="animate-spin" />}
              Continue
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <RegisterCard />
    </div>
  );
}
