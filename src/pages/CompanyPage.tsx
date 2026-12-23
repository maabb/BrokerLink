import { useCallback, useEffect, useState } from 'react';
import { pageSize, usePagedRows } from '@/lib/usePagedRows';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Globe, MapPin, Star, TrendingUp, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Company, Review } from '@/lib/types';
import { CategoryIcon } from '@/lib/categoryIcons';
import { Stars } from '@/components/Stars';
import { useAuth } from '@/lib/useAuth';

type PublicReview = Pick<Review, 'id' | 'rating' | 'comment' | 'created_at'> & { reviewer_name: string | null };

export function CompanyPage() {
  const { id } = useParams<{ id: string }>();
  return id ? <CompanyDetails key={id} id={id} /> : null;
}

function CompanyDetails({ id }: { id: string }) {
  const { user, profile } = useAuth();
  const { search } = useLocation();
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [counts, setCounts] = useState<number[] | null>(null);
  const [countsError, setCountsError] = useState(false);

  const fetchReviews = useCallback(({ offset }: { offset: number }, signal: AbortSignal) =>
    supabase.from('company_reviews')
      .select('id, rating, comment, created_at, reviewer_name')
      .eq('company_id', id)
      .order('created_at', { ascending: false }).order('id')
      .range(offset, offset + pageSize).abortSignal(signal), [id]);
  const { rows: reviews, loading: loadingReviews, failed, hasMore, loadMore } = usePagedRows<PublicReview>(fetchReviews);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    (async () => {
      const { data, error } = await supabase.from('companies')
        .select('*, category:categories(name, slug, icon)').eq('id', id).abortSignal(signal).maybeSingle();
      if (signal.aborted) return;
      if (error && error.code !== '22P02') setLoadError(true);
      setCompany(data as Company | null);
      setLoading(false);

      // One page already contains every rating for smaller profiles.
      if (data && data.review_count > pageSize) {
        const result = await supabase.from('company_rating_counts').select('rating, total')
          .eq('company_id', id).abortSignal(signal);
        if (signal.aborted) return;
        if (result.error) return setCountsError(true);
        const totals = [0, 0, 0, 0, 0];
        for (const row of result.data) totals[row.rating - 1] = row.total;
        setCounts(totals);
      }
    })();
    return () => controller.abort();
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-40 animate-pulse rounded-2xl bg-peach-100" />
        <div className="mt-4 h-64 animate-pulse rounded-2xl bg-peach-100" />
      </div>
    );
  }

  if (!company) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center">
        <p className="text-lg font-semibold text-espresso-700">{loadError ? 'Could not load this company.' : 'Company not found'}</p>
        <Link to={`/${search}#results`} className="mt-2 inline-block text-sm font-semibold text-amber-600 hover:text-amber-500">
          Back to search
        </Link>
      </div>
    );
  }

  const isOwner = user?.id === company.owner_id;
  const websiteUrl = safeWebsiteUrl(company.website);
  const dist = counts ?? (reviews.length === company.review_count
    ? reviews.reduce((values, review) => {
        values[review.rating - 1]++;
        return values;
      }, [0, 0, 0, 0, 0])
    : null);
  const ratingTotal = dist?.reduce((sum, n) => sum + n, 0) ?? 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Link to={`/${search}#results`} className="text-sm font-medium text-espresso-500 hover:text-espresso-700">
        ← Back to search
      </Link>

      {/* Header card */}
      <div className="mt-3 rounded-2xl border border-espresso-100 bg-cream-50 p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-peach-100 text-espresso-600">
            <CategoryIcon icon={company.category?.icon ?? 'briefcase'} className="h-8 w-8" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl font-semibold text-espresso-900">{company.name}</h1>
              {isOwner && profile?.role === 'provider' && (
                <Link
                  to={`/dashboard/company/edit?id=${company.id}`}
                  className="rounded-full bg-peach-100 px-3 py-1 text-xs font-semibold text-espresso-700 hover:bg-peach-200"
                >
                  Edit profile
                </Link>
              )}
            </div>
            <p className="text-sm font-medium text-espresso-500">{company.category?.name ?? 'General'}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-espresso-600">
              <Stars value={company.avg_rating} />
              <span className="font-semibold text-espresso-800">
                {company.avg_rating ? Number(company.avg_rating).toFixed(1) : 'New'}
              </span>
              <span className="text-espresso-400">({company.review_count} {company.review_count === 1 ? 'review' : 'reviews'})</span>
              <span className="flex items-center gap-1">
                <TrendingUp size={14} /> {company.deal_count} {company.deal_count === 1 ? 'deal' : 'deals'} completed
              </span>
              <span className="flex items-center gap-1">
                <Users size={14} /> {company.num_partners} partners
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-espresso-500">
              {(company.city || company.country) && (
                <span className="flex items-center gap-1">
                  <MapPin size={14} />
                  {[company.city, company.country].filter(Boolean).join(', ')}
                </span>
              )}
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-amber-600 hover:text-amber-500"
                >
                  <Globe size={14} />
                  Website
                </a>
              )}
            </div>
          </div>
          {(!user || !profile || profile.role === 'customer') && (
            <Link
              to={company.category_id ? `/requests/new?category=${company.category_id}` : '/requests/new'}
              className="shrink-0 rounded-full bg-amber-400 px-5 py-2.5 text-center text-sm font-semibold text-espresso-700 shadow-sm hover:bg-amber-300"
            >
              Post an open request
            </Link>
          )}
        </div>

        {company.description && <p className="mt-4 leading-relaxed text-espresso-600">{company.description}</p>}

        {company.products_services?.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-espresso-700">Products &amp; Services</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {company.products_services.map((s, i) => (
                <span key={i} className="rounded-full bg-peach-50 px-3 py-1 text-xs font-medium text-espresso-600">
                  {s}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Reviews */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-espresso-100 bg-cream-50 p-6 shadow-sm lg:col-span-1">
          <h2 className="font-semibold text-espresso-900">Rating breakdown</h2>
          <div className="mt-3">
            <Stars value={company.avg_rating} />
          </div>
          {countsError && !dist && <p role="alert">Could not load rating counts.</p>}
          {dist && <div className="mt-4 space-y-2">
            {[5, 4, 3, 2, 1].map((star) => (
              <div key={star} className="flex items-center gap-2 text-xs text-espresso-500">
                <span className="flex w-8 items-center gap-0.5">
                  {star} <Star size={11} className="fill-amber-500 text-amber-500" />
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-espresso-100">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all"
                    style={{
                      width: `${ratingTotal ? (dist[star - 1] / ratingTotal) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span className="w-4 text-right">{dist[star - 1]}</span>
              </div>
            ))}
          </div>}
        </div>

        <div className="lg:col-span-2">
          <h2 className="font-semibold text-espresso-900">
            Reviews {company.review_count > 0 && <span className="text-espresso-400">({company.review_count})</span>}
          </h2>
          {loadingReviews && !reviews.length ? (
            <p role="status">Loading reviews…</p>
          ) : !failed && !reviews.length ? (
            <div className="mt-3 rounded-2xl border border-dashed border-espresso-200 bg-cream-50 p-8 text-center">
              <p className="text-sm text-espresso-500">No reviews yet. Be the first after completing a deal.</p>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {reviews.map((r) => (
                <div key={r.id} className="rounded-2xl border border-espresso-100 bg-cream-50 p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-peach-100 text-sm font-bold text-espresso-600">
                        {(r.reviewer_name || 'C').charAt(0).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-espresso-800">{r.reviewer_name || 'Customer'}</p>
                        <Stars value={r.rating} size={12} />
                      </div>
                    </div>
                    <span className="text-xs text-espresso-400">
                      {new Date(r.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  {r.comment && <p className="mt-3 text-sm leading-relaxed text-espresso-600">{r.comment}</p>}
                </div>
              ))}
            </div>
          )}
          {failed && <p role="alert" className="text-sm text-red-700">Could not load reviews.</p>}
          {(hasMore || failed) && (
            <button type="button" className="mt-3 underline" disabled={loadingReviews} onClick={loadMore}>
              {failed ? 'Try again' : loadingReviews ? 'Loading…' : 'Show more reviews'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function safeWebsiteUrl(value: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
