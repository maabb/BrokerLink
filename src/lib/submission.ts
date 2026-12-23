import { insertOnce } from './save';

// A browser history entry survives refresh, but a new visit to the form
// should start a distinct submission, even with identical field values.
export function newSubmission<T extends Record<string, unknown>>(
  table: 'service_requests' | 'companies',
  userId: string | undefined,
) {
  const pending = window.history.state?.pendingInsert;
  const retry = userId && pending?.userId === userId && pending.table === table ? pending : null;
  const id: string = retry?.id ?? crypto.randomUUID();
  return {
    draft: retry?.values as T | undefined,
    async save(values: T) {
      const history = window.history;
      history.replaceState({ ...history.state, pendingInsert: { table, userId, id, values } }, '');
      await insertOnce(table, { id }, values);
      if (history.state?.pendingInsert?.id === id) {
        history.replaceState({ ...history.state, pendingInsert: null }, '');
      }
      return id;
    },
  };
}
