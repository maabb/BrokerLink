import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { Building2, CheckCircle2, FileText, Loader2, Send, Star } from 'lucide-react';
import { pageSize, usePagedRows } from '@/lib/usePagedRows';
import { loadRows } from '@/lib/pages';
import { insertOnce } from '@/lib/save';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/useAuth';
import type { Company, Deal, Proposal, ServiceRequest } from '@/lib/types';
import { Stars } from '@/components/Stars';

export function DashboardPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const { search } = useLocation();
  if (authLoading) return null;
  if (!user) return <Navigate to="/login" state={{ from: '/dashboard' + search }} replace />;
  if (!profile) return <Navigate to="/register" replace />;
  if (profile.role === 'admin') return <Navigate to="/admin" replace />;
  return profile.role === 'provider'
    ? <ProviderDashboard key={user.id} userId={user.id} />
    : <CustomerDashboard key={user.id} userId={user.id} />;
}

function DashboardLoading() {
  return <Loader2 className="mx-auto my-12 animate-spin" aria-label="Loading dashboard" />;
}

function DashboardError({ retry }: { retry: () => void }) {
  return (
    <div className="py-12 text-center">
      <p role="alert">Could not load your dashboard.</p>
      <button type="button" className="mt-2 underline" onClick={retry}>Try again</button>
    </div>
  );
}

/* ---------------- Provider view ---------------- */

type ProviderCompany = Pick<Company, 'id' | 'name' | 'avg_rating' | 'review_count' | 'deal_count'>;

function ProviderDashboard({ userId }: { userId: string }) {
  const [companies, setCompanies] = useState<ProviderCompany[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [params, setParams] = useSearchParams();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      loadRows((from, to) => supabase.from('companies')
        .select('id, name, avg_rating, review_count, deal_count').eq('owner_id', userId)
        .order('created_at').order('id').range(from, to).abortSignal(signal)),
      loadRows((from, to) => supabase.from('proposals').select('*').eq('provider_id', userId)
        .order('created_at', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
    ]).then(([compRes, propRes]) => {
      if (signal.aborted) return;
      setError(Boolean(compRes.error || propRes.error));
      setCompanies(compRes.data);
      setProposals(propRes.data as Proposal[]);
      setLoading(false);
    });
    return () => controller.abort();
  }, [userId, reload]);

  if (loading) return <DashboardLoading />;
  if (error) return <DashboardError retry={() => { setLoading(true); setReload((n) => n + 1); }} />;

  function onProposal(proposal: Proposal) {
    setProposals((current) => [proposal, ...current.filter((p) => p.id !== proposal.id)]);
  }

  const selected = params.get('company');
  const company = companies.find((c) => c.id === selected) ?? companies[0];
  const companyProposals = proposals.filter((p) => p.company_id === company?.id);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-3xl font-semibold text-espresso-900">Provider Dashboard</h1>

      {!company ? (
        <div className="mt-6 rounded-2xl border border-dashed border-espresso-200 bg-cream-50 p-10 text-center">
          <Building2 className="mx-auto h-10 w-10 text-espresso-300" />
          <p className="mt-3 font-medium text-espresso-700">You haven't set up your company yet</p>
          <p className="mt-1 text-sm text-espresso-500">
            Create your company profile so customers can find you and you can send proposals.
          </p>
          <Link
            to="/dashboard/company/new"
            className="mt-4 inline-block rounded-full bg-amber-400 px-5 py-2.5 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300"
          >
            Create Company Profile
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            {companies.length > 1 && (
              <select aria-label="Active company" className="max-w-full rounded-lg border p-2"
                value={company.id} onChange={(e) => setParams({ company: e.target.value }, { replace: true })}>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            <Link className="font-semibold underline" to={`/companies/${company.id}`}>{company.name}</Link>
            <Link className="underline" to={`/dashboard/company/edit?id=${company.id}`}>Edit profile</Link>
            <Link className="underline" to="/dashboard/company/new">Add company</Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <StatCard label="Deals completed" value={company.deal_count} icon={<CheckCircle2 size={18} />} />
            <StatCard label="Average rating" value={company.avg_rating ? Number(company.avg_rating).toFixed(1) : '—'} icon={<Star size={18} />} />
            <StatCard label="Reviews received" value={company.review_count} icon={<FileText size={18} />} />
          </div>

          <OpenRequestsBoard proposals={companyProposals} companyId={company.id} onProposal={onProposal} />

          <section className="mt-10">
            <h2 className="font-display text-xl font-semibold text-espresso-900">My proposals</h2>
            {companyProposals.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-espresso-200 bg-cream-50 p-8 text-center text-sm text-espresso-500">
                No proposals yet. Submit one from the open requests above.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {companyProposals.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-2xl border border-espresso-100 bg-cream-50 p-4 shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-espresso-800">{p.request_title || 'Proposal'}</p>
                      {p.message && <p className="text-sm text-espresso-600">{p.message}</p>}
                      <p className="text-xs text-espresso-500">
                        {p.price != null ? `$${Number(p.price).toLocaleString()}` : 'Price not set'} ·{' '}
                        {new Date(p.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <StatusPill status={p.status} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number | string; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-espresso-100 bg-cream-50 p-5 shadow-sm">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-peach-100 text-espresso-600">{icon}</span>
      <div>
        <p className="font-display text-2xl font-semibold text-espresso-900">{value}</p>
        <p className="text-xs text-espresso-500">{label}</p>
      </div>
    </div>
  );
}

type OpenRequest = Pick<ServiceRequest, 'id' | 'title' | 'description' | 'budget' | 'created_at'> & {
  category: { name: string } | null;
};

type RequestItem = OpenRequest & Pick<ServiceRequest, 'status'>;

function requestPage(last: OpenRequest | undefined) {
  const query = supabase.from('service_requests')
    .select('id, title, description, budget, created_at, status, category:categories(name)')
    .order('created_at', { ascending: false, nullsFirst: false }).order('id')
    .limit(pageSize + 1);

  // Seek past the last row so new or closed requests don't shift later pages.
  if (last) {
    if (last.created_at) {
      query.or(`created_at.lt.${last.created_at},and(created_at.eq.${last.created_at},id.gt.${last.id}),created_at.is.null`);
    } else {
      query.is('created_at', null).gt('id', last.id);
    }
  }
  return query;
}

function fetchOpenRequests({ last }: { last?: RequestItem }, signal: AbortSignal) {
  return requestPage(last).eq('status', 'open').abortSignal(signal).overrideTypes<RequestItem[], { merge: false }>();
}

function OpenRequestsBoard({ companyId, proposals, onProposal }: {
  companyId: string;
  proposals: Proposal[];
  onProposal: (proposal: Proposal) => void;
}) {
  const { rows: openRequests, loading, failed, hasMore, loadMore } = usePagedRows<RequestItem>(fetchOpenRequests);
  const [expanded, setExpanded] = useState('');
  const [drafts, setDrafts] = useState<Record<string, ProposalDraft>>({});
  const [closed, setClosed] = useState<string[]>([]);

  function discard(key: string) {
    setExpanded((current) => current === key ? '' : current);
    setDrafts((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }
  const myProposals = new Map(proposals.map((p) => [p.request_id, p]));

  function onSubmitted(proposal: Proposal) {
    discard(`${proposal.company_id}:${proposal.request_id}`);
    onProposal(proposal);
  }

  return (
    <section className="mt-10">
      <h2 className="font-display text-xl font-semibold text-espresso-900">Open requests</h2>
      {loading && !openRequests.length ? <p>Loading requests…</p> : !failed && !openRequests.length ? (
        <p className="mt-3 rounded-2xl border border-dashed border-espresso-200 bg-cream-50 p-8 text-center text-sm text-espresso-500">
          No open requests right now. Check back soon.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {openRequests.map((r) => {
            const existing = myProposals.get(r.id);
            const key = `${companyId}:${r.id}`;
            const editing = expanded === key;
            if (closed.includes(r.id)) {
              return <p key={r.id} role="alert">{r.title} — This request is no longer open.</p>;
            }
            return (
              <div key={r.id} className="rounded-2xl border border-espresso-100 bg-cream-50 p-5 shadow-sm">
                <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-espresso-900">{r.title}</h3>
                    <p className="mt-0.5 text-xs text-espresso-500">
                      {r.category?.name ?? 'General'}
                      {r.budget != null && ` · Budget up to $${Number(r.budget).toLocaleString()}`} ·{' '}
                      {new Date(r.created_at).toLocaleDateString()}
                    </p>
                    {r.description && <p className="mt-2 text-sm text-espresso-600">{r.description}</p>}
                  </div>
                  {existing ? (
                    <StatusPill status={existing.status} />
                  ) : (
                    <button
                      onClick={() => editing ? discard(key) : setExpanded(key)}
                      className="shrink-0 rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300"
                    >
                      {editing ? 'Cancel' : 'Send Proposal'}
                    </button>
                  )}
                </div>
                {editing && !existing && (
                  <ProposalForm
                    key={companyId}
                    requestId={r.id}
                    companyId={companyId}
                    onSubmitted={onSubmitted}
                    draft={drafts[key] ?? { price: '', message: '' }}
                    onChange={(draft) => setDrafts((current) => ({ ...current, [key]: draft }))}
                    onCancel={() => discard(key)}
                    onClosed={() => {
                      discard(key);
                      setClosed((current) => [...current, r.id]);
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      {failed && <p role="alert" className="mt-3 text-sm text-red-700">Could not load open requests.</p>}
      {(hasMore || failed) && (
        <button type="button" disabled={loading} className="mt-3 underline" onClick={loadMore}>
          {failed ? 'Try again' : loading ? 'Loading…' : 'Show more requests'}
        </button>
      )}
    </section>
  );
}

type ProposalDraft = { price: string; message: string };

function ProposalForm({
  draft,
  onChange,
  onClosed,
  requestId,
  companyId,
  onSubmitted,
  onCancel,
}: {
  requestId: string;
  companyId: string;
  draft: ProposalDraft;
  onChange: (draft: ProposalDraft) => void;
  onClosed: () => void;
  onSubmitted: (p: Proposal) => void;
  onCancel: () => void;
}) {
  const { price, message } = draft;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await insertOnce('proposals', { request_id: requestId, company_id: companyId }, {
        price: Number(price),
        message,
      });
      onSubmitted(data as Proposal);
    } catch (err) {
      if (err instanceof Error && err.message === 'This request is no longer open') {
        onClosed();
        return;
      }
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3 rounded-2xl bg-peach-50 p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="proposal-price" className="block text-xs font-medium text-espresso-600">Your price ($)</label>
          <input
            id="proposal-price"
            type="number"
            min="0"
            max="9999999999.99"
            step="0.01"
            value={price}
            onChange={(e) => onChange({ ...draft, price: e.target.value })}
            required
            className="mt-1 w-full rounded-xl border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="proposal-message" className="block text-xs font-medium text-espresso-600">Message to the customer</label>
          <input
            id="proposal-message"
            value={message}
            onChange={(e) => onChange({ ...draft, message: e.target.value })}
            placeholder="How you'll deliver, timeline, what's included..."
            className="mt-1 w-full rounded-xl border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
          />
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="flex items-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300 disabled:opacity-60"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          Submit Proposal
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="rounded-full px-4 py-2 text-sm font-medium text-espresso-600 hover:bg-espresso-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

/* ---------------- Customer view ---------------- */

type CompanyStats = Pick<Company, 'id' | 'avg_rating' | 'review_count' | 'deal_count'>;
type ReviewableDeal = Deal & { request: { title: string } | null };

function CustomerDashboard({ userId }: { userId: string }) {
  const fetchPage = useCallback(({ last }: { last?: RequestItem }, signal: AbortSignal) =>
    requestPage(last).eq('customer_id', userId).abortSignal(signal)
      .overrideTypes<RequestItem[], { merge: false }>(), [userId]);
  const { rows: requests, loading, failed, hasMore, loadMore } = usePagedRows<RequestItem>(fetchPage);
  const [reviewable, setReviewable] = useState<ReviewableDeal[]>([]);
  const [reviewError, setReviewError] = useState(false);
  const [reload, setReload] = useState(0);
  const reviewed = useRef(new Set<string>());
  const [stats, setStats] = useState(new Map<string, CompanyStats>());
  const [pendingStats, setPendingStats] = useState<string[]>([]);
  const [statsError, setStatsError] = useState(false);

  // A company can have offers across many pages. Refresh just its counters.
  function refreshStats(companyId: string) {
    setPendingStats((ids) => [...new Set([...ids, companyId])]);
  }

  useEffect(() => {
    if (!pendingStats.length) return;
    const controller = new AbortController();
    supabase.from('companies').select('id, avg_rating, review_count, deal_count')
      .in('id', pendingStats).abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setStatsError(Boolean(error));
        if (error) return;
        setStats((current) => {
          const updated = new Map(current);
          for (const company of data) updated.set(company.id, company);
          return updated;
        });
        setPendingStats([]);
      });
    return () => controller.abort();
  }, [pendingStats]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // The review queue spans the whole history, including unloaded pages.
    loadRows((from, to) => supabase.from('deals')
      .select('*, company:companies(id, name), request:service_requests(title), reviews()')
      .eq('customer_id', userId).is('reviews', null)
      .order('created_at', { ascending: false }).order('id')
      .range(from, to).abortSignal(signal).overrideTypes<ReviewableDeal[], { merge: false }>())
      .then(({ data, error }) => {
        if (signal.aborted) return;
        setReviewError(Boolean(error));
        if (!error) setReviewable(data.filter((deal) => !reviewed.current.has(deal.id)));
      });
    return () => controller.abort();
  }, [userId, reload]);

  const groups: RequestItem[][] = [];
  for (let i = 0; i < requests.length; i += pageSize) groups.push(requests.slice(i, i + pageSize));

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold text-espresso-900">My Requests</h1>
        <Link
          to="/requests/new"
          className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300"
        >
          New Request
        </Link>
      </div>

      {statsError && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          Could not refresh company ratings and deal counts.{' '}
          <button type="button" className="underline" onClick={() => setPendingStats((ids) => [...ids])}>Try again</button>
        </p>
      )}

      {reviewError && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          Could not load deals awaiting review.{' '}
          <button type="button" className="underline" onClick={() => setReload((n) => n + 1)}>Try again</button>
        </p>
      )}

      {reviewable.length > 0 && (
        <div className="mt-4 rounded-2xl border border-peach-200 bg-peach-50 p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-espresso-900">
            <Star size={16} className="fill-amber-500 text-amber-500" />
            Leave a review ({reviewable.length})
          </h2>
          <p className="mt-1 text-sm text-espresso-600">You completed deals — share your experience.</p>
          <div className="mt-3 space-y-2">
            {reviewable.map((d) => (
              <ReviewRow key={d.id} deal={d} title={d.request?.title} onDone={() => {
                reviewed.current.add(d.id);
                setReviewable((current) => current.filter((deal) => deal.id !== d.id));
                refreshStats(d.company_id);
              }} />
            ))}
          </div>
        </div>
      )}

      {loading && !requests.length ? <DashboardLoading /> : !failed && !requests.length ? (
        <div className="mt-6 rounded-2xl border border-dashed border-espresso-200 bg-cream-50 p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-espresso-300" />
          <p className="mt-3 font-medium text-espresso-700">You haven't posted any requests yet</p>
          <p className="mt-1 text-sm text-espresso-500">
            Post what you need and companies will send you proposals with prices.
          </p>
          <Link
            to="/requests/new"
            className="mt-4 inline-block rounded-full bg-amber-400 px-5 py-2.5 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300"
          >
            Post Your First Request
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {groups.map((group) => (
            <RequestGroup key={group[0].id} requests={group} stats={stats} onRefresh={(companyId) => {
              setReload((n) => n + 1);
              refreshStats(companyId);
            }} />
          ))}
        </div>
      )}
      {failed && <p role="alert" className="mt-3 text-red-700">Could not load your requests.</p>}
      {(hasMore || failed) && (
        <button type="button" disabled={loading} className="mt-3 underline" onClick={loadMore}>
          {failed ? 'Try again' : loading ? 'Loading…' : 'Show more requests'}
        </button>
      )}
    </div>
  );
}

// Each page fetches only its own offers. A failed page remains retryable
// without dropping other pages or a draft review.
function RequestGroup({ requests, stats, onRefresh }: {
  requests: RequestItem[];
  stats: Map<string, CompanyStats>;
  onRefresh: (companyId: string) => void;
}) {
  const ids = requests.map((r) => r.id).join(',');
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [offers, setOffers] = useState<{ attempt: number; byRequest: Map<string, Proposal[]> }>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadRows((from, to) => supabase.from('proposals')
      .select('*, company:companies(id, name, avg_rating, review_count, deal_count)')
      .in('request_id', ids.split(','))
      .order('price', { ascending: true, nullsFirst: false }).order('id').range(from, to).abortSignal(signal))
      .then(({ data, error }) => {
        if (signal.aborted) return;
        setFailed(Boolean(error));
        if (error) return;
        const byRequest = new Map<string, Proposal[]>();
        for (const p of data as Proposal[]) {
          const list = byRequest.get(p.request_id) ?? [];
          list.push(p);
          byRequest.set(p.request_id, list);
        }
        setOffers({ attempt, byRequest });
      });
    return () => controller.abort();
  }, [ids, attempt]);

  return (
    <>
      {failed && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          Could not load your proposals.{' '}
          <button type="button" className="underline" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      )}
      {requests.map((r) => (
        <RequestWithProposals key={r.id} request={r} detailsLoaded={!failed && offers?.attempt === attempt}
          stats={stats} proposals={offers?.byRequest.get(r.id)} onRefresh={(companyId) => {
            setAttempt((n) => n + 1);
            onRefresh(companyId);
          }} />
      ))}
    </>
  );
}

function RequestWithProposals({ request, proposals, stats, detailsLoaded, onRefresh }: {
  stats: Map<string, CompanyStats>;
  detailsLoaded: boolean;
  request: RequestItem;
  proposals?: Proposal[];
  onRefresh: (companyId: string) => void;
}) {
  const [accepted, setAccepted] = useState<string | null>(null);
  const items = (proposals ?? []).map((p) => {
    const current = stats.get(p.company_id);
    const status = accepted && p.status === 'pending'
      ? p.id === accepted ? 'accepted' as const : 'rejected' as const
      : p.status;
    return { ...p, status, company: current && p.company ? { ...p.company, ...current } : p.company };
  });
  // The initial request page predates an acceptance made here or in another tab.
  const status = items.some((p) => p.status === 'accepted') ? 'closed' : request.status;
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleAccept(proposal: Proposal) {
    setError('');
    setBusyId(proposal.id);
    try {
      const { error: rpcErr, status: rpcStatus } = await supabase.rpc('accept_proposal', {
        p_proposal_id: proposal.id,
        p_expected_price: proposal.price,
        p_expected_message: proposal.message,
      });
      // Reload the actual outcome even if a competing tab accepted first.
      if (!rpcErr) setAccepted(proposal.id);
      onRefresh(proposal.company_id);
      if (rpcErr) {
        throw new Error(!rpcStatus || rpcStatus >= 500
          ? 'Could not confirm acceptance. Check the latest proposal status before retrying.'
          : rpcErr.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="rounded-2xl border border-espresso-100 bg-cream-50 p-5 shadow-sm">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold text-espresso-900">{request.title}</h3>
          <p className="mt-0.5 text-xs text-espresso-500">
            {request.category?.name ?? 'General'}
            {request.budget != null && ` · Budget up to $${Number(request.budget).toLocaleString()}`} ·{' '}
            {new Date(request.created_at).toLocaleDateString()}
          </p>
          {request.description && <p className="mt-2 text-sm text-espresso-600">{request.description}</p>}
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
            status === 'open' ? 'bg-espresso-700 text-cream-50' : 'bg-espresso-100 text-espresso-500'
          }`}
        >
          {status === 'open' ? 'Open' : 'Closed'}
        </span>
      </div>

      {items.length > 0 && (
        <div className="mt-4 border-t border-espresso-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-espresso-400">
            Proposals ({items.length})
          </p>
          <div className="mt-2 space-y-2">
            {items.map((p) => (
              <div
                key={p.id}
                className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                  p.status === 'accepted' ? 'border-amber-400 bg-peach-50' : 'border-espresso-100 bg-cream-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/companies/${p.company_id}`}
                      className="truncate text-sm font-semibold text-espresso-800 hover:text-amber-600"
                    >
                      {p.company?.name ?? 'Company'}
                    </Link>
                    <Stars value={p.company?.avg_rating ?? null} size={12} />
                    <span className="text-xs text-espresso-400">
                      {p.company?.review_count ? `(${p.company.review_count})` : 'New'} · {p.company?.deal_count ?? 0}{' '}
                      {p.company?.deal_count === 1 ? 'deal' : 'deals'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-espresso-600">{p.message}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-bold text-espresso-900">
                    {p.price != null ? `$${Number(p.price).toLocaleString()}` : '—'}
                  </span>
                  {detailsLoaded && status === 'open' && p.status === 'pending' ? (
                    <button
                      onClick={() => handleAccept(p)}
                      disabled={busyId !== null}
                      className="flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-2 text-xs font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300 disabled:opacity-60"
                    >
                      {busyId === p.id && <Loader2 size={12} className="animate-spin" />}
                      Accept Deal
                    </button>
                  ) : (
                    <StatusPill status={p.status} />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {detailsLoaded && items.length === 0 && status === 'open' && (
        <p className="mt-3 rounded-2xl bg-peach-50 p-3 text-sm text-espresso-500">
          Waiting for proposals — providers can see your open request.
        </p>
      )}

      {error && status === 'open' && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}

function ReviewRow({ deal, title, onDone }: { deal: Deal; title?: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating === 0) {
      setError('Please pick a star rating.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await insertOnce('reviews', { deal_id: deal.id }, {
        company_id: deal.company_id,
        rating,
        comment,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl bg-cream-50 p-4 shadow-sm">
      <p className="text-sm font-semibold text-espresso-800">{deal.company?.name ?? 'Company'}</p>
      <p className="text-sm text-espresso-600">{title}</p>
      <div className="mt-2 flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" onClick={() => setRating(i)} aria-label={`${i} stars`}>
            <Star
              size={22}
              className={i <= rating ? 'fill-amber-500 text-amber-500' : 'fill-espresso-100 text-espresso-100'}
            />
          </button>
        ))}
      </div>
      <textarea
        aria-label="Review comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={2}
        placeholder="How was your experience?"
        className="mt-2 w-full rounded-xl border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
      />
      {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="mt-2 flex items-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300 disabled:opacity-60"
      >
        {busy && <Loader2 size={14} className="animate-spin" />}
        Submit Review
      </button>
    </form>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-peach-100 text-espresso-700',
    accepted: 'bg-espresso-700 text-cream-50',
    rejected: 'bg-espresso-100 text-espresso-500',
  };
  return (
    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold capitalize ${styles[status] ?? ''}`}>
      {status}
    </span>
  );
}
