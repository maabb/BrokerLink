import { supabase } from '@/lib/supabase';

type Table = 'service_requests' | 'companies' | 'proposals' | 'reviews';

// A POST can commit even if its response never reaches the browser.
// Reconcile only the same submission, without overwriting any later changes.
export async function insertOnce(
  table: Table,
  key: Record<string, string>,
  values: Record<string, unknown>,
) {
  const { data, error, status } = await supabase.from(table).insert({ ...key, ...values }).select().single();
  if (!error) return data;

  if (error.code === '23505' || status === 0 || status >= 500) {
    const { data: saved } = await supabase.from(table).select().match(key).maybeSingle();
    if (saved) {
      const matches = Object.entries(values).every(([field, value]) =>
        JSON.stringify(saved[field]) === JSON.stringify(value));
      if (matches) return saved;
      throw new Error('A different version was already saved. Check your dashboard before continuing.');
    }
  }
  if (!status || status >= 500) throw new Error('Could not confirm the save. Please try again.');
  throw new Error(error.message);
}
