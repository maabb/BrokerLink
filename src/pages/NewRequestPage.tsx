import { CategorySelect } from '@/components/CategorySelect';
import { useState } from 'react';
import { Navigate, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { FileText, Loader2 } from 'lucide-react';
import { newSubmission } from '@/lib/submission';
import type { ServiceRequest } from '@/lib/types';
import { useAuth } from '@/lib/useAuth';

export function NewRequestPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [params] = useSearchParams();

  const [submission] = useState(() => newSubmission<Pick<ServiceRequest,
    'title' | 'description' | 'category_id' | 'budget'>>('service_requests', user?.id));
  const { draft } = submission;
  const [title, setTitle] = useState(draft?.title ?? '');
  const [description, setDescription] = useState(draft?.description ?? '');
  const [categoryId, setCategoryId] = useState(draft?.category_id ?? params.get('category') ?? '');
  const [budget, setBudget] = useState(String(draft?.budget ?? ''));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!title.trim()) return setError('Enter a request title.');
    setBusy(true);
    try {
      await submission.save({
        title: title.trim(),
        description,
        category_id: categoryId,
        budget: budget ? Number(budget) : null,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) return null;
  if (!user) return <Navigate to="/login" state={{ from: '/requests/new' + search }} replace />;
  if (!profile) return <Navigate to="/register" state={{ from: '/requests/new' + search }} replace />;

  if (profile.role !== 'customer') {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-lg font-semibold text-espresso-800">Only customers can post service requests</p>
        <p className="mt-2 text-sm text-espresso-500">
          Use a customer account to publish a request.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-2xl border border-espresso-100 bg-cream-50 p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-peach-100 text-espresso-600">
            <FileText size={22} />
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold text-espresso-900">Post a service request</h1>
            <p className="text-sm text-espresso-500">All signed-in providers can see your open request and send proposals.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {draft && <p role="status">We restored your last submission. Retry it to confirm the save or check your dashboard.</p>}
          <div>
            <label htmlFor="request-title" className="block text-sm font-medium text-espresso-700">Title</label>
            <input
              id="request-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g. Need a company website built"
              className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
            />
          </div>
          <CategorySelect value={categoryId} onChange={setCategoryId} />
          <div>
            <label htmlFor="request-description" className="block text-sm font-medium text-espresso-700">Description</label>
            <textarea
              id="request-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Describe the work, timeline, and any requirements..."
              className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
            />
          </div>
          <div>
            <label htmlFor="budget" className="block text-sm font-medium text-espresso-700">Budget (optional)</label>
            <input
              id="budget"
              type="number"
              min="0"
              max="9999999999.99"
              step="0.01"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="e.g. 5000"
              className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
            />
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300 disabled:opacity-60"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            Publish Request
          </button>
        </form>
      </div>
    </div>
  );
}
