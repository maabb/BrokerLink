import { useEffect, useState } from 'react';
import { appendPage } from './pages';

export const pageSize = 24;

type PageResponse<T> = {
  data: T[] | null;
  error: unknown;
  count?: number | null;
};

type Cursor<T> = { offset: number; last?: T };

// Fetch one extra row to detect another page without counting the whole table.
// Key the owning component by its filters so a new search starts from scratch.
export function usePagedRows<T extends { id: string }>(
  fetchPage: (cursor: Cursor<T>, signal: AbortSignal) => PromiseLike<PageResponse<T>>,
  delay = 0,
) {
  const [cursor, setCursor] = useState<Cursor<T>>({ offset: 0 });
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [next, setNext] = useState<Cursor<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function read() {
      try {
        const { data, error, count } = await fetchPage(cursor, signal);
        if (signal.aborted) return;
        if (error || !data) {
          setFailed(true);
          return;
        }
        const page = data.slice(0, pageSize);
        setRows((previous) => appendPage(previous, page));
        if (count != null) setTotal(count);
        setNext(data.length > pageSize
          ? { offset: cursor.offset + pageSize, last: page[pageSize - 1] }
          : null);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    const timer = window.setTimeout(read, cursor.offset === 0 ? delay : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fetchPage, cursor, delay]);

  function loadMore() {
    const target = failed ? { ...cursor } : next;
    if (loading || !target) return;
    setLoading(true);
    setFailed(false);
    setCursor(target);
  }

  return { rows, total, loading, failed, hasMore: Boolean(next), loadMore };
}
