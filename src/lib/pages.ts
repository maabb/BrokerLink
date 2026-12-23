import type { PostgrestResponse } from '@supabase/supabase-js';

// Keep pages below the configured PostgREST row cap. Callers order by a
// unique tie-breaker so rows with equal dates, prices or ratings stay put.
export async function loadRows<T>(
  page: (from: number, to: number) => PromiseLike<PostgrestResponse<T>>,
) {
  const rows: T[] = [];
  const size = 500;
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + size - 1);
    if (error) return { data: rows, error };
    rows.push(...data);
    if (data.length < size) return { data: rows, error: null };
  }
}

// A company's rank can change while the visitor pages through the directory.
export function appendPage<T extends { id: string }>(previous: T[], page: T[]) {
  const seen = new Set(previous.map((row) => row.id));
  return [...previous, ...page.filter((row) => !seen.has(row.id))];
}

export function searchTerms(query: string) {
  return [...new Set(query.trim().split(/\s+/).filter(Boolean))];
}
