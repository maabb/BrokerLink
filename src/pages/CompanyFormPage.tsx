import { CategorySelect } from '@/components/CategorySelect';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Loader2, Plus, X } from 'lucide-react';
import { companyEdits } from '@/lib/companyEdits';
import { newSubmission } from '@/lib/submission';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/useAuth';
import type { Company } from '@/lib/types';

export function CompanyFormPage({ mode }: { mode: 'new' | 'edit' }) {
  const [params] = useSearchParams();
  const requestedId = mode === 'edit' ? params.get('id') : null;
  return <CompanyForm key={`${mode}:${requestedId ?? ''}`} mode={mode} requestedId={requestedId} />;
}

function CompanyForm({ mode, requestedId }: { mode: 'new' | 'edit'; requestedId: string | null }) {
  const { user, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [submission] = useState(() => mode === 'new' ? newSubmission<Pick<Company,
    'name' | 'description' | 'category_id' | 'city' | 'country' | 'website' |
    'num_partners' | 'employees_count' | 'products_services'>>('companies', user?.id) : null);
  const draft = submission?.draft;
  const [name, setName] = useState(draft?.name ?? '');
  const [description, setDescription] = useState(draft?.description ?? '');
  const [categoryId, setCategoryId] = useState(draft?.category_id ?? '');
  const [city, setCity] = useState(draft?.city ?? '');
  const [country, setCountry] = useState(draft?.country ?? '');
  const [website, setWebsite] = useState(draft?.website ?? '');
  const [numPartners, setNumPartners] = useState(String(draft?.num_partners ?? ''));
  const [employeesCount, setEmployeesCount] = useState(String(draft?.employees_count ?? ''));
  const [services, setServices] = useState<string[]>(draft?.products_services ?? []);
  const [serviceInput, setServiceInput] = useState('');
  const [loadingCompany, setLoadingCompany] = useState(mode === 'edit');
  const [originalCompany, setOriginalCompany] = useState<Company | null>(null);
  const [conflict, setConflict] = useState(false);
  const [companyId, setCompanyId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!authLoading && !user) {
      const search = requestedId ? `?id=${encodeURIComponent(requestedId)}` : '';
      navigate('/login', { replace: true, state: { from: `/dashboard/company/${mode}${search}` } });
    }
  }, [authLoading, user, navigate, mode, requestedId]);

  useEffect(() => {
    if (mode !== 'edit' || !userId) return;
    let alive = true;
    (async () => {
      let query = supabase.from('companies').select('*').eq('owner_id', userId);
      if (requestedId) query = query.eq('id', requestedId);
      const { data, error } = await query.order('created_at').order('id').limit(1).maybeSingle();
      if (!alive) return;
      if (data) {
        const c = data as Company;
        setOriginalCompany(c);
        setCompanyId(c.id);
        setName(c.name);
        setDescription(c.description ?? '');
        setCategoryId(c.category_id ?? '');
        setCity(c.city ?? '');
        setCountry(c.country ?? '');
        setWebsite(c.website ?? '');
        setNumPartners(String(c.num_partners));
        setEmployeesCount(String(c.employees_count));
        setServices(c.products_services ?? []);
      } else {
        setError(error && error.code !== '22P02' ? 'Could not load the company profile.' : 'Company profile not found.');
      }
      setLoadingCompany(false);
    })();
    return () => { alive = false; };
  }, [mode, requestedId, userId]);

  if (authLoading || !user || loadingCompany) return null;
  if (!profile) return <Navigate to="/register" replace />;

  if (profile.role !== 'provider') {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-lg font-semibold text-espresso-800">Only service providers have company profiles</p>
      </div>
    );
  }

  if (mode === 'edit' && !companyId) {
    return <p role="alert" className="mx-auto max-w-md px-4 py-16 text-center">{error}</p>;
  }

  function addService() {
    const v = serviceInput.trim();
    if (!v) return setError('Enter a product or service.');
    if (services.includes(v)) return setError('This service is already listed.');
    if (services.length >= 12) return setError('List up to 12 products and services.');
    setError('');
    setServices([...services, v]);
    setServiceInput('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Enter a company name.');
    if (website && !/^https?:\/\//i.test(website)) {
      return setError('Enter a website starting with https:// or http://.');
    }
    const pending = serviceInput.trim();
    const products = pending && !services.includes(pending) ? [...services, pending] : services;
    if (products.length > 12) return setError('List up to 12 products and services.');
    setBusy(true);
    try {
      const payload = {
        name: originalCompany?.name === name ? name : name.trim(),
        description,
        category_id: categoryId || null,
        city,
        country,
        website,
        num_partners: Number(numPartners) || 0,
        employees_count: Number(employeesCount) || 0,
        products_services: products,
      };
      let savedId = companyId;
      if (submission) {
        savedId = await submission.save(payload);
      } else {
        if (!originalCompany) throw new Error('Company profile not loaded.');
        const { original, changes } = companyEdits(originalCompany, payload);
        if (Object.keys(changes).length) {
          const { data: saved, error: updateErr } = await supabase.rpc('edit_company', {
            p_id: companyId, p_original: original, p_changes: changes,
          });
          if (updateErr) throw new Error(updateErr.message);
          if (!saved) {
            setConflict(true);
            throw new Error('This field was changed elsewhere. Your edits are still here and have not been saved.');
          }
        }
      }
      navigate(`/dashboard?company=${savedId}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-2xl border border-espresso-100 bg-cream-50 p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-peach-100 text-espresso-600">
            <Building2 size={22} />
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold text-espresso-900">
              {mode === 'new' ? 'Create your company profile' : 'Edit company profile'}
            </h1>
            <p className="text-sm text-espresso-500">
              This is what customers see when they search
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {draft && <p role="status">We restored your last submission. Retry it to confirm the save or check your dashboard.</p>}
          <div>
            <label htmlFor="company-name" className="block text-sm font-medium text-espresso-700">Company name</label>
            <input
              id="company-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
            />
          </div>

          <CategorySelect value={categoryId} onChange={setCategoryId} />

          <div>
            <label htmlFor="company-description" className="block text-sm font-medium text-espresso-700">What you do</label>
            <textarea
              id="company-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Describe your business, experience, and what makes you great..."
              className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="city" className="block text-sm font-medium text-espresso-700">City</label>
              <input
                id="city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
              />
            </div>
            <div>
              <label htmlFor="country" className="block text-sm font-medium text-espresso-700">Country</label>
              <input
                id="country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="partners" className="block text-sm font-medium text-espresso-700">Number of partners</label>
              <input
                id="partners"
                type="number"
                min="0"
                max="2147483647"
                value={numPartners}
                onChange={(e) => setNumPartners(e.target.value)}
                className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
              />
            </div>
            <div>
              <label htmlFor="employees" className="block text-sm font-medium text-espresso-700">Employees</label>
              <input
                id="employees"
                type="number"
                min="0"
                max="2147483647"
                value={employeesCount}
                onChange={(e) => setEmployeesCount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="website" className="block text-sm font-medium text-espresso-700">Website (optional)</label>
            <input
              id="website"
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
            />
          </div>

          <div>
            <label htmlFor="service" className="block text-sm font-medium text-espresso-700">Products &amp; services</label>
            <div className="mt-1 flex gap-2">
              <input
                id="service"
                value={serviceInput}
                onChange={(e) => setServiceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addService();
                  }
                }}
                placeholder="e.g. Mobile apps"
                className="w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
              />
              <button
                type="button"
                aria-label="Add service"
                onClick={addService}
                className="shrink-0 rounded-lg border border-espresso-200 px-3 text-espresso-600 transition hover:bg-peach-50"
              >
                <Plus size={16} />
              </button>
            </div>
            {services.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {services.map((s) => (
                  <span
                    key={s}
                    className="flex items-center gap-1 rounded-full bg-peach-100 px-3 py-1 text-xs font-medium text-espresso-700"
                  >
                    {s}
                    <button type="button" aria-label={`Remove ${s}`} onClick={() => setServices(services.filter((x) => x !== s))}>
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {conflict && (
            <button type="button" className="text-sm underline" onClick={() => window.location.reload()}>
              Discard my edits and reload the saved profile
            </button>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-semibold text-espresso-700 transition hover:-translate-y-px hover:bg-amber-300 disabled:opacity-60"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {mode === 'new' ? 'Create Profile' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}
