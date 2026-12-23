import type { Company } from './types';

type Editable = Pick<Company, 'name' | 'description' | 'category_id' | 'city' | 'country' |
  'website' | 'num_partners' | 'employees_count' | 'products_services'>;

// The form renders legacy null text fields as empty strings. Retain the
// original database value for comparison when the user actually edits one.
export function companyEdits(before: Editable, after: Editable) {
  const original: Record<string, unknown> = {};
  const changes: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof Editable)[]) {
    const previous = before[key];
    const displayed = previous === null && key !== 'category_id' ? '' : previous;
    if (JSON.stringify(displayed) !== JSON.stringify(after[key])) {
      original[key] = previous;
      changes[key] = after[key];
    }
  }
  return { original, changes };
}
