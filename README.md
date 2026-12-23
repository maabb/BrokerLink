# BrokerLink

A marketplace connecting customers with service providers. Built with React + Vite + TypeScript and Supabase (Postgres, Auth, RLS). Deployed as static assets on Cloudflare Workers.

## Guides and demo

- [Business report](docs/business-report.md) · [PDF](docs/business-report.pdf)
- [Developer quick start](docs/developer-quick-start.md) · [PDF](docs/developer-quick-start.pdf)
- [Architecture and developer report](docs/developer-report.md) · [PDF](docs/developer-report.pdf)
- [Audit and verification record](docs/audit-report.md) · [PDF](docs/audit-report.pdf)
- [Narrated marketplace demo](docs/BrokerLink-demo.mp4) · [English captions](docs/BrokerLink-demo.srt)

Apply migrations through `20261223000000_proposal_titles.sql` before deploying this build. The new migration backfills proposal titles and captures the request title when a provider submits a quote. The provider can then identify a closed job without access to the closed brief.

## Setup

1. Use Node.js 22.12 or later in the 22.x line, or Node.js 24 or later. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env` and fill in the client values.
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (a Supabase **publishable** key)
3. Run the app with `npm run dev`.

Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` to verify the frontend.

### Browser regression test

Use a disposable local Supabase project with all migrations applied and email confirmation disabled. The test creates accounts, companies, requests, proposals, deals and reviews. It leaves those test records in place. Configure the frontend for that instance, then run `npm run build` and `npm run preview -- --host 127.0.0.1`. In a second terminal, adjust the local ports as needed and run

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/marketplace.py --app http://127.0.0.1:4173 --api http://127.0.0.1:54321
```

Use `--channel chrome` to run with an installed Chrome browser. The suite exercises registration, multi-word search, publishing, proposal acceptance, reviews, failed reads, lost save responses, session expiry and narrow screens. When the database contains more than 24 companies the suite also checks page loading and retry.

### Database regression tests

With a disposable Supabase stack running and all migrations applied, run the SQL checks as the local database owner. In PowerShell use

```powershell
Get-Content -Raw tests/marketplace.sql | docker exec -i supabase_db_BrokerLink psql -U postgres -v ON_ERROR_STOP=1
```

The script creates temporary accounts in a transaction, switches to the authenticated database role, checks ownership, stale edits, acceptance, retries, counters and legacy offers, then rolls back. The browser suite writes its own test data and includes two-tab editing, changed offers, failed follow-up reads and paginated request history.

### Concurrent changes and customer history

Apply `20261221020000_marketplace_consistency.sql` before deploying the matching frontend. The customer dashboard loads 24 requests at a time, fetches their proposals together, and keeps unreviewed deals from older pages visible. Company edits compare the original values of changed fields under a row lock. Disjoint edits merge and overlapping edits leave the local draft available for comparison.

The dashboard calls the three-argument `accept_proposal` with the price and message displayed to the customer. A changed offer rolls back the attempted deal and requires a new acceptance. The original one-argument RPC remains available for existing callers. Those clients should upgrade to the checked overload to detect changes since their last read.

### Marketplace queries

Apply `20261221010000_marketplace_queries.sql` before deploying this frontend. It adds the public directory search function, aggregate review counts and indexes. The search function uses the caller's permissions and matches each word as a literal substring across company, location, service and category fields. Directory results, public reviews, open requests and the admin company table load 24 rows at a time. The request board uses creation time and ID as the cursor to keep a consistent position as requests open and close.

## Database / admin account

Apply the migrations in `supabase/migrations` before deploying the matching frontend. For local development, `npx supabase start` starts the Docker-backed stack and runs migrations on a fresh database. Categories are seeded by the schema migration.

1. Copy `.env.admin.example` to `.env.local` and fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. Use a new, unique admin password. Remove any old client placeholders from this file because Vite gives it priority over `.env`.
2. Run `npm run setup:admin`.

The script provisions the admin account and seeds the demo company. Sign in again if the migration revoked an existing legacy admin session.

## Secrets and the public repository

- `.env` and `.env.local` are gitignored. Both example files contain placeholders only.
- The frontend build embeds the Supabase URL and publishable or legacy anon key. It rejects privileged Supabase keys in the client configuration. Keep all privileged credentials in server-only configuration.
- Server-side setup secrets are read from `.env.local` by `scripts/setup-admin.mjs` and never shipped to the browser. This is the equivalent of a .NET `appsettings` file for this stack.
- Git history contains a legacy admin credential. For hosted projects, apply the migrations to invalidate the legacy password and revoke its sessions, then rotate the admin credential with `npm run setup:admin`. Review Supabase Auth logs and existing admin role assignments for unexpected activity.
- Keep database dumps in the ignored `backup/` directory or in approved private storage. Dumps can contain password hashes and personal data.

## Security model

- Public browsing includes companies, categories, and the public fields of company reviews.
- Open requests are visible to signed-in providers. Proposal and deal records are restricted to participants and administrators.
- Profiles are visible to their owners. Administrators with a current Auth session can view profile emails through the admin portal.
- A request owner accepts proposals through the database RPC. Triggers maintain deal counters and ratings, and reviews must match the signed-in customer's deal.
