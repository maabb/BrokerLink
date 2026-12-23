import { useId, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Loader2, Search } from 'lucide-react';
import { returnPath } from '@/lib/redirect';
import { supabase } from '@/lib/supabase';

export function RegisterCard({ onDone }: { onDone?: () => void }) {
  const prefix = useId();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();

  const [role, setRole] = useState<'customer' | 'provider'>(params.get('role') === 'provider' ? 'provider' : 'customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!fullName.trim()) return setError('Enter your full name.');
    setBusy(true);
    try {
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim(), role } },
      });
      if (signUpErr) throw signUpErr;
      if (!data.session) {
        setNotice('Check your email to confirm your account, then sign in.');
        return;
      }
      if (data.user) {
        onDone?.();
        navigate(role === 'provider' ? '/dashboard/company/new' : returnPath(state), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-espresso-100 bg-cream-50 p-8 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-peach-100 text-espresso-600">
          <UserPlusIcon />
        </span>
        <div>
          <h1 className="font-display text-2xl font-semibold text-espresso-900">Create your account</h1>
          <p className="text-sm text-espresso-500">Join BrokerLink for free</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor={prefix + '-name'} className="block text-sm font-medium text-espresso-700">Full name</label>
          <input
            id={prefix + '-name'}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
          />
        </div>
        <div>
          <label htmlFor={prefix + '-email'} className="block text-sm font-medium text-espresso-700">Email</label>
          <input
            id={prefix + '-email'}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
          />
        </div>
        <div>
          <label htmlFor={prefix + '-password'} className="block text-sm font-medium text-espresso-700">Password</label>
          <input
            id={prefix + '-password'}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
          />
        </div>

        <div>
          <span className="block text-sm font-medium text-espresso-700">I am a...</span>
          <div className="mt-1 grid grid-cols-2 gap-3">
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
              title="Service Provider"
              desc="I offer a service"
            />
          </div>
        </div>

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="text-sm text-amber-700">{notice}</p>}

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300 disabled:opacity-60"
        >
          {busy && <Loader2 size={16} className="animate-spin" />}
          Create Account
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-espresso-500">
        Already have an account?{' '}
        <Link to="/login" state={state} onClick={onDone} className="font-semibold text-amber-600 hover:text-amber-500">
          Sign in
        </Link>
      </p>
    </div>
  );
}

function UserPlusIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <line x1="19" x2="19" y1="8" y2="14" />
      <line x1="22" x2="16" y1="11" y2="11" />
    </svg>
  );
}

export function RoleCard({
  active,
  onClick,
  icon,
  title,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-xl border-2 p-3 text-left transition ${
        active
          ? 'border-amber-500 bg-peach-50 ring-2 ring-peach-100'
          : 'border-espresso-200 bg-cream-50 hover:border-espresso-400'
      }`}
    >
      <span className={active ? 'text-amber-600' : 'text-espresso-400'}>{icon}</span>
      <p className={`mt-1 text-sm font-semibold ${active ? 'text-espresso-900' : 'text-espresso-700'}`}>{title}</p>
      <p className="text-xs text-espresso-500">{desc}</p>
    </button>
  );
}
