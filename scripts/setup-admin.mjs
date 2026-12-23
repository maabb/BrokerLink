/**
 * Creates (or repairs) the BrokerLink admin account using server-only secrets.
 *
 * Usage:
 *   1. Copy .env.admin.example to .env.local and fill in the SUPABASE_* / ADMIN_* values.
 *   2. Run `npm run setup:admin`.
 *
 * .env.local is gitignored. Never use VITE_ variables for these values — Vite
 * embeds every VITE_ variable into the public browser bundle.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const DEMO_COMPANY_NAME = 'Aliif Software';

function readEnvFile(path) {
  try {
    return parseEnv(readFileSync(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    console.error('Could not read .env.local.');
    process.exit(1);
  }
}

const env = {
  ...readEnvFile(resolve(process.cwd(), '.env.local')),
  ...process.env,
};

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
const missing = required.filter((key) => !env[key] || env[key].startsWith('your-'));
if (missing.length > 0) {
  console.error(`Missing or placeholder config in .env.local: ${missing.join(', ')}`);
  process.exit(1);
}

const url = URL.parse(env.SUPABASE_URL);
const isLocal = url?.hostname === 'localhost' || url?.hostname === '127.0.0.1';
if (!url || url.username || url.password || url.search || url.hash ||
    (url.protocol !== 'https:' && !(isLocal && url.protocol === 'http:'))) {
  console.error('SUPABASE_URL must be an HTTPS Supabase URL or the local Supabase URL.');
  process.exit(1);
}
if (env.ADMIN_EMAIL === 'you@example.com' || env.ADMIN_PASSWORD === 'choose-a-long-random-password' ||
    env.ADMIN_PASSWORD.length < 16 || Buffer.byteLength(env.ADMIN_PASSWORD) > 72) {
  console.error('Use your own admin email and a unique password of at least 16 characters and at most 72 bytes.');
  process.exit(1);
}

function fail(action, error) {
  const code = error.code ?? error.status;
  console.error(code ? `${action} (code ${code}).` : `${action}.`);
  process.exit(1);
}

const supabase = createClient(url.href, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: existing, error: lookupError } = await supabase.auth.admin.getUserById(ADMIN_ID);
if (lookupError && lookupError.code !== 'user_not_found' && lookupError.status !== 404) {
  fail('Could not look up the admin user', lookupError);
}

if (existing?.user) {
  const { error } = await supabase.auth.admin.updateUserById(ADMIN_ID, {
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    email_confirm: true,
  });
  if (error) {
    fail('Could not update the admin user', error);
  }
  console.log('Updated existing admin user credentials.');
} else {
  const { error } = await supabase.auth.admin.createUser({
    id: ADMIN_ID,
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: env.ADMIN_FULL_NAME || 'BrokerLink Admin' },
  });
  if (error) {
    fail('Could not create the admin user', error);
  }
  console.log('Created admin user.');
}

const { error: profileError } = await supabase
  .from('profiles')
  .upsert(
    {
      id: ADMIN_ID,
      full_name: env.ADMIN_FULL_NAME || 'BrokerLink Admin',
      role: 'admin',
    },
    { onConflict: 'id' }
  );

if (profileError) {
  fail('Could not create the admin profile', profileError);
}

const { count, error: countError } = await supabase
  .from('companies')
  .select('id', { count: 'exact', head: true })
  .eq('owner_id', ADMIN_ID)
  .eq('name', DEMO_COMPANY_NAME);

if (countError) {
  fail('Could not check for the demo company', countError);
}

if (count === 0) {
  const { data: category, error: categoryError } = await supabase
    .from('categories')
    .select('id')
    .eq('slug', 'software-development')
    .maybeSingle();

  if (categoryError) fail('Could not look up the demo company category', categoryError);
  if (category) {
    const { error: companyError } = await supabase.from('companies').insert({
      owner_id: ADMIN_ID,
      name: DEMO_COMPANY_NAME,
      description:
        'Idea to product. We design, build and ship custom software — from first concept to a production-ready product.',
      category_id: category.id,
      num_partners: 3,
      employees_count: 12,
      products_services: ['Web applications', 'Mobile apps', 'Product design', 'MVP development'],
    });
    if (companyError) {
      fail('Could not seed the demo company', companyError);
    }
    console.log('Seeded demo company.');
  }
}

console.log('Admin setup complete. Keep .env.local private and never commit it.');
