import { memo, useCallback, useEffect, useState } from 'react';
import { searchTerms } from '@/lib/pages';
import { pageSize, usePagedRows } from '@/lib/usePagedRows';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Building2, MapPin, Search, TrendingUp, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Category, Company } from '@/lib/types';
import { CategoryIcon } from '@/lib/categoryIcons';
import { RatingBadge } from '@/components/Stars';
import { HowItWorksSection } from '@/components/home/HowItWorksSection';
import { ForCustomersSection } from '@/components/home/ForCustomersSection';
import { ForProvidersSection } from '@/components/home/ForProvidersSection';

const MarketplaceGuide = memo(function MarketplaceGuide() {
  return (
    <>
      <HowItWorksSection />
      <ForCustomersSection />
      <ForProvidersSection />
    </>
  );
});

export function BrowsePage() {
  const [categories, setCategories] = useState<Pick<Category, 'id' | 'icon' | 'name'>[]>([]);
  const [categoryError, setCategoryError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [params, setParams] = useSearchParams();
  const { hash, search } = useLocation();
  const query = params.get('q') ?? '';
  const selectedCategory = params.get('category') ?? '';

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  useEffect(() => {
    if (hash === '#results') document.getElementById('results')?.scrollIntoView();
  }, [hash, categories]);

  useEffect(() => {
    const controller = new AbortController();
    supabase.from('categories').select('id, icon, name').order('name')
      .abortSignal(controller.signal).then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setCategoryError(Boolean(error));
        setCategories(data ?? []);
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div>
      {/* Hero + search */}
      <section className="border-b border-espresso-100 bg-gradient-to-b from-peach-50 to-cream-100">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center">
          <span className="rounded-full bg-peach-100 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-espresso-600">
            Discover · Trust · Connect
          </span>
          <h1 className="mx-auto mt-4 max-w-2xl font-display text-4xl font-semibold leading-tight tracking-tight text-espresso-900 sm:text-5xl">
            Find the right company for the job
          </h1>
          <p className="mx-auto mt-4 max-w-2xl leading-relaxed text-espresso-500">
            Browse service providers, compare real customer reviews, and get proposals — all in one place.
          </p>
          <form onSubmit={(event) => {
            event.preventDefault();
            document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
          }} className="mx-auto mt-8 flex max-w-2xl items-center gap-2 rounded-full border border-espresso-200 bg-cream-50 p-2 shadow-sm">
            <Search size={20} className="ml-2 shrink-0 text-espresso-400" />
            <input
              value={query}
              aria-label="Search companies"
              onChange={(e) => setFilter('q', e.target.value)}
              placeholder="Search for software, architecture, office rental..."
              className="min-w-0 w-full bg-transparent py-2 text-sm text-espresso-900 placeholder:text-espresso-400 focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 rounded-full bg-amber-400 px-5 py-2.5 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300"
            >
              Search
            </button>
          </form>
        </div>
      </section>

      <MarketplaceGuide />

      {/* Category chips */}
      <section id="results" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-8">
        {categoryError && (
          <p role="alert" className="mb-3 text-sm text-espresso-700">
            Could not load categories.{' '}
            <button type="button" className="underline" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              aria-pressed={selectedCategory === cat.id}
              onClick={() => setFilter('category', selectedCategory === cat.id ? '' : cat.id)}
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition ${
                selectedCategory === cat.id
                  ? 'bg-espresso-700 text-cream-50 shadow-sm'
                  : 'bg-cream-50 text-espresso-600 ring-1 ring-espresso-200 hover:bg-peach-50'
              }`}
            >
              <CategoryIcon icon={cat.icon} className="h-4 w-4" />
              {cat.name}
            </button>
          ))}
        </div>
      </section>

      <CompanyResults key={search} query={query.trim()} category={selectedCategory} search={search} />
    </div>
  );
}

const cardFields = 'id, name, description, city, country, deal_count, avg_rating, review_count, num_partners, category:categories(name, slug, icon)';
type Listing = Pick<Company, 'id' | 'name' | 'description' | 'city' | 'country' | 'deal_count' | 'avg_rating' | 'review_count' | 'num_partners' | 'category'>;

function CompanyResults({ query, category, search }: { query: string; category: string; search: string }) {
  const fetchPage = useCallback(async ({ offset }: { offset: number }, signal: AbortSignal) => {
    const options = { count: offset ? undefined : 'exact' as const };
    const request = query
      ? supabase.rpc('search_companies', { terms: searchTerms(query) }, options).select(cardFields)
      : supabase.from('companies').select(cardFields, options);
    if (category) request.eq('category_id', category);
    const response = await request.order('deal_count', { ascending: false }).order('id')
      .range(offset, offset + pageSize).abortSignal(signal);
    return { ...response, data: response.data as Listing[] | null };
  }, [query, category]);

  const { rows, total, hasMore, loading, failed, loadMore } = usePagedRows<Listing>(fetchPage, query ? 200 : 0);
  const filtered = Boolean(query || category);

  return (
    <section aria-busy={loading} className="mx-auto max-w-6xl scroll-mt-20 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold text-espresso-900">Companies for you</h2>
        <p className="text-sm text-espresso-500">
          {total === null ? (loading ? 'Loading…' : '') : `${total} compan${total === 1 ? 'y' : 'ies'}`}
        </p>
      </div>
      {loading && !rows.length ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-peach-100" />
          ))}
        </div>
      ) : !rows.length && !failed ? (
        <div className="mt-6 rounded-2xl border border-dashed border-espresso-200 bg-cream-50 p-12 text-center">
          <Building2 className="mx-auto h-10 w-10 text-espresso-200" />
          <p className="mt-3 font-display text-lg font-semibold text-espresso-700">{filtered ? 'No matching companies' : 'Coming soon'}</p>
          <p className="mt-1 text-sm text-espresso-500">{filtered ? 'Try another search or category.' : 'New companies are joining — check back shortly.'}</p>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((c) => (
            <CompanyCard key={c.id} company={c} search={search} />
          ))}
        </div>
      )}
      {filtered && !rows.length && !loading && (
        <Link to="/#results" className="mt-4 inline-block underline">Clear filters</Link>
      )}
      {failed && <p role="alert" className="mt-4 text-red-700">Could not load companies.</p>}
      {(hasMore || failed) && (
        <button type="button" disabled={loading} className="mt-4 font-semibold underline" onClick={loadMore}>
          {failed ? 'Try again' : loading ? 'Loading…' : 'Show more companies'}
        </button>
      )}
    </section>
  );
}

function CompanyCard({ company, search }: { company: Listing; search: string }) {
  return (
    <Link
      to={`/companies/${company.id}${search}`}
      className="group flex flex-col rounded-2xl border border-espresso-100 bg-cream-50 p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-peach-300 hover:shadow-md"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-peach-100 text-espresso-600 group-hover:bg-peach-200">
          <CategoryIcon icon={company.category?.icon ?? 'briefcase'} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-lg font-semibold text-espresso-900 group-hover:text-amber-600">{company.name}</h3>
          <p className="text-xs font-medium text-espresso-500">{company.category?.name ?? 'General'}</p>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-espresso-600">
        {company.description || 'No description yet.'}
      </p>

      {(company.city || company.country) && (
        <p className="mt-2 flex items-center gap-1 text-xs text-espresso-500">
          <MapPin size={13} />
          {[company.city, company.country].filter(Boolean).join(', ')}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-espresso-100 pt-3">
        <RatingBadge avg={company.avg_rating} count={company.review_count} />
        <div className="flex items-center gap-3 text-xs text-espresso-400">
          <span className="flex items-center gap-1" title="Completed deals">
            <TrendingUp size={13} />
            {company.deal_count}
          </span>
          <span className="flex items-center gap-1" title="Partners">
            <Users size={13} />
            {company.num_partners}
          </span>
        </div>
      </div>
    </Link>
  );
}
