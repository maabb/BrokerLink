import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { appendPage, loadRows, searchTerms } from '../src/lib/pages.ts';
import { companyEdits } from '../src/lib/companyEdits.ts';
import { returnPath } from '../src/lib/redirect.ts';

test('the admin setup template leaves Vite client configuration intact', () => {
  const admin = parseEnv(readFileSync(new URL('../.env.admin.example', import.meta.url), 'utf8'));
  assert.ok(admin.SUPABASE_SERVICE_ROLE_KEY);
  assert.equal(Object.keys(admin).some((key) => key.startsWith('VITE_')), false);
});

test('dashboard history includes rows past the API limit, once each', async () => {
  for (const length of [0, 50, 101, 500, 1001]) {
    const rows = Array.from({ length }, (_, id) => ({ id }));
    const result = await loadRows(async (from, to) => {
      assert.ok(to - from < 1000);
      return { data: rows.slice(from, to + 1), error: null };
    });
    assert.deepEqual(result, { data: rows, error: null });
  }
});

test('a failed later page is reported with the partial results', async () => {
  const error = { message: 'offline' };
  const result = await loadRows(async (from, to) => from === 0
    ? { data: Array.from({ length: to + 1 }, (_, id) => ({ id })), error: null }
    : { data: null, error });
  assert.ok(result.data.length > 0);
  assert.equal(result.error, error);
});

test('sign-in preserves request and company context only on supported routes', () => {
  for (const from of ['/dashboard', '/requests/new?category=123', '/dashboard/company/edit?id=456']) {
    assert.equal(returnPath({ from }), from);
  }
  for (const from of [undefined, 42, '/login', '//example.com', 'https://example.com']) {
    assert.equal(returnPath({ from }), '/');
  }
});

test('a company moving between pages is displayed only once in the original order', () => {
  const first = [{ id: 'A' }, { id: 'B' }];
  const next = [{ id: 'B' }, { id: 'C' }];
  assert.deepEqual(appendPage(first, next), [...first, { id: 'C' }]);
  assert.equal(first.length, 2);
});

test('search keeps punctuation literal and ignores duplicate words and whitespace', () => {
  assert.deepEqual(searchTerms('   '), []);
  assert.deepEqual(searchTerms(' Galway\t%_*  office  office '), ['Galway', '%_*', 'office']);
});

test('company edits compare only touched fields, preserving legacy nulls and unchanged lists', () => {
  const original = { name: 'Studio', city: null, website: null, products_services: ['Design'] };
  const form = { ...original, city: '', website: '', products_services: ['Design'] };
  assert.deepEqual(companyEdits(original, form), { original: {}, changes: {} });
  assert.deepEqual(companyEdits(original, { ...form, city: 'Galway', products_services: [] }), {
    original: { city: null, products_services: ['Design'] },
    changes: { city: 'Galway', products_services: [] },
  });
});
