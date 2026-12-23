import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Category = { id: string; name: string };

export function CategorySelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    supabase.from('categories').select('id, name').order('name').then(({ data }) => {
      if (active) setCategories(data ?? []);
    });
    return () => { active = false; };
  }, [attempt]);

  return (
    <div>
      <label htmlFor="category" className="block text-sm font-medium text-espresso-700">Category</label>
      <select
        id="category"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        className="mt-1 w-full rounded-lg border border-espresso-200 bg-cream-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-peach-100"
      >
        <option value="">{categories ? 'Select a category' : 'Loading categories…'}</option>
        {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {categories?.length === 0 && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          No categories available.{' '}
          <button type="button" className="underline" onClick={() => {
            setCategories(null);
            setAttempt((n) => n + 1);
          }}>Try again</button>
        </p>
      )}
    </div>
  );
}
