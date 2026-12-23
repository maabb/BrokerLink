# Developer quick start

Use PowerShell at the repository root. Start Docker Desktop with Linux containers. Use Node.js 22.12 or newer within 22.x, or 24+. The audit used Node 24.18.0.

## 1   Start a local marketplace

```powershell
node --version
npm.cmd ci
npx.cmd supabase start
npx.cmd supabase status
```

The CLI applies migrations and seeds categories on a fresh database. For an existing **local development** database, inspect pending migrations with `npx.cmd supabase migration list --local`, then run `npx.cmd supabase migration up --local`. The latest migration adds proposal titles. Preserve existing data.

## 2   Connect the browser

Create `.env` from `.env.example` if absent. Fill the two values using the local API origin and public client key from the CLI. Keep the CLI’s private values out of client configuration.

```ini
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<local publishable or legacy anon key>
```

Run `npm.cmd run dev -- --host 127.0.0.1` and open the printed address, normally `http://127.0.0.1:5173`. Scroll to the categories. An empty directory is normal before the first listing.

## 3   Make a first deal

1. Open a provider account via **List your company free**. Supply a company name, category and service. Save the profile.
2. In a separate browser profile, find that company. Choose **Post an open request**, register a customer, enter a title and publish.
3. Refresh the provider dashboard. Use **Send Proposal**, enter a price and submit. Refresh the customer dashboard, accept, then submit a star rating.
4. Reopen the public profile. Check for one deal, the new review and an updated rating. Use the [demo](BrokerLink-demo.mp4) as a walkthrough.

---

# Verify a change

## Frontend checks

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1
```

Keep preview running. Use a second terminal for integration tests. Both test targets must point at the same disposable local stack. The SQL test rolls back. The browser suite leaves fixtures, including new accounts. Local email confirmation must be disabled, as in the supplied config.

## Integration checks

```powershell
Get-Content -Raw tests/marketplace.sql |
  docker exec -i supabase_db_BrokerLink psql -U postgres -v ON_ERROR_STOP=1

python -m pip install playwright
python -m playwright install chromium
python tests/marketplace.py --app http://127.0.0.1:4173 --api http://127.0.0.1:54321
```

With Chrome installed, skip the Chromium download and append `--channel chrome` to the last command. Use the actual preview and API ports if they differ. To exercise directory pagination, start with at least 25 companies.

## Optional administrator

Create `.env.local` from `.env.admin.example`. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 16 characters and at most 72 bytes. Verify the destination, then run `npm.cmd run setup:admin`. This creates or updates the fixed administrator and seeds Aliif Software. Sign in and open **Admin**.

> **Quick diagnosis**  
> For a rejected build configuration, check both env files and remove stale VITE_ placeholders in .env.local. Restart Vite after changes. For empty categories, check Docker, the API port and migration history. For stale dashboards, refresh the page. Rebuild preview after changing client settings.

Stop Vite with Ctrl+C. Run `npx.cmd supabase stop` to stop the local stack when finished.
