# System architecture

BrokerLink is a browser-based marketplace. The React application handles interaction and navigation. Supabase Auth establishes identity. PostgREST exposes PostgreSQL tables, views and functions. Database policies, grants, triggers and transactions govern who can see or change records.

## Follow a browser request

1. **Boot.** `index.html` loads `src/main.tsx`, which mounts React in StrictMode. `src/App.tsx` wraps the router with AuthProvider. Browse is eager. Other route components are lazy imports with a loading fallback and reload boundary.
2. **Resolve identity.** `src/lib/auth.tsx` subscribes to auth changes. A user change clears stale profile state. A request number prevents an older result taking precedence. A failed profile read offers retry. A missing profile goes through completion on protected paths.
3. **Read and write.** `src/lib/supabase.ts` creates the browser client. Route components query the Data API directly. Database migrations define its contract. `src/lib/types.ts` describes the frontend models.
4. **Publish.** Vite bundles the app to `dist`. `wrangler.jsonc` configures Workers static assets and the SPA fallback for direct route loads. Build with the destination’s client configuration.

## Route map

| Path | Owner and responsibility |
| --- | --- |
| / | BrowsePage handles search, category chips and paged cards. |
| /companies/:id | CompanyPage handles the public listing, ratings and owner edit link. |
| /login and /register | LoginPage, RegisterPage and RegisterCard handle auth and profile setup. |
| /requests/new | NewRequestPage posts an open customer brief. |
| /dashboard | DashboardPage chooses customer history, provider board or admin navigation. |
| /dashboard/company/new and /edit | CompanyFormPage creates or edits an owned listing. The edit link carries its ID. |
| /admin | AdminPage reports accounts, marketplace totals and recent activity. |

---

# Data model and boundaries

## How records relate

| Record | Relationship and lifecycle |
| --- | --- |
| profiles | Uses the Auth user ID. The sign-up trigger creates a customer or provider profile from complete metadata. Admin provisioning uses the separate server script. |
| companies | Each belongs to one owner. A provider can have many. A category groups related listings and requests. Products and services form a text array. |
| service_requests | Each belongs to a customer. Providers can read open requests across categories. A published budget is optional. |
| proposals | One per request and company. Stores provider, price, optional message, status and the job title captured at submission. |
| deals | Connect the winning proposal, request, company and customer. The acceptance function controls creation. |
| reviews | Unique per deal. The customer and company must match the deal. Database triggers maintain the company average and counts. |

## Read paths to keep separate

**Public directory.** Guests can browse companies and categories. The company_reviews view returns the display name and review fields. Customers should understand that their reviewer name and comment appear publicly.

**Participant data.** Private offer reads are scoped to the provider, request owner and administrators. Closing a job removes the open-board read path. Proposal history retains the job title without fetching the closed brief.

**Administration.** The portal checks the UI role and calls admin_get_profiles. That function checks the current session against Auth sessions and the administrator profile. Email comes from Auth. The portal also requests exact counts, recent deals and recent reviews.

> **Configuration boundary**  
> Vite explicitly injects the two public client values. Keep the service key and admin password in server-only configuration. The setup script reads .env.local and process variables. Process variables take precedence. Never include privileged values in a client build or a shared test log.

---

# Writes and recovery

## Create and retry

The new-listing and new-request forms generate a UUID per visit. Before submitting they store the attempted values, ID, user and table on that browser history entry. An interrupted response followed by refresh restores the matching attempt. A confirmed save clears the pending state and replaces the form route with the dashboard.

`src/lib/save.ts` runs an insert and asks for the saved row. On a unique conflict, network failure or server error it looks up the same key. An exact match confirms success. Different saved values produce a conflict instead of overwriting the row.

| Operation | Identity used to reconcile |
| --- | --- |
| Company or request | Client UUID. The browser restores the last submitted values only. |
| Proposal | Request ID and company ID. Drafts remain separate by this pair while the board stays mounted. |
| Review | Deal ID. Database uniqueness enforces a single review for that deal. |

## Edit and accept

**Company editing.** companyEdits compares editable fields and preserves the original null values for comparison. The edit_company function locks the row and checks each changed field. Independent edits merge. Conflicting writes return false and keep the draft visible. Repeating an already applied change succeeds.

**Acceptance.** The dashboard submits the proposal ID, displayed price and displayed message. The database locks the request before the proposal, checks ownership and availability, creates a deal, closes the request and resolves pending proposals. A changed price or message raises an exception and rolls back the transaction. Repeating the winning acceptance returns its existing deal.

**After a write.** The customer dashboard refreshes offers, the review queue and company counters. A known acceptance stays visible through a failed offer read. An uncertain result is reconciled with the returned offer status. Different browser sessions need a refresh to see changes.

---

# Queries and change management

## Where to investigate slow or missing data

- **Directory.** The URL holds q and category. searchTerms removes duplicate words. The search_companies RPC matches literal words across listing fields, service names and category. Search waits 200 ms. Ordering uses deal count and ID.
- **Paged reads.** usePagedRows fetches 25 records to display 24 and detect another page. The directory, admin companies and reviews use offsets and deduplicate by ID. A changing sort order can still shift results between reads.
- **Requests.** requestPage seeks by descending creation time and ascending ID. RequestGroup fetches offers for each customer page. The review queue spans unloaded pages. The provider board loads open requests independently of the active company.
- **Large histories.** loadRows reads 500 records at a time below the configured API limit of 1,000. Provider offers, owned companies and outstanding reviews can still accumulate in memory. admin_get_profiles returns a single JSON array. Measure these with representative volume before scaling.

## Rollout and verification

1. Check the destination and review migration history. Earlier migrations cover the schema, roles, marketplace integrity, search, counters and concurrency. Apply all missing migrations in order.
2. Apply `20261223000000_proposal_titles.sql` before the frontend. It adds a nullable title, copies current request titles onto existing offers and updates the existing insert trigger. Historical titles reflect the backfill date. New titles reflect quote time. Allow for the table update on large deployments.
3. Run the SQL assertions against a disposable database. Run type checking, lint, Node tests and the production build. Use the [quick start](developer-quick-start.md) for the preview and browser suite.
4. Rehearse a fresh profile, a second-company login, lost-save recovery and one completed marketplace cycle. Check public results in a separate guest session. If a frontend rollback is needed, the additive title column is compatible with the prior UI.

See the [audit record](audit-report.md) for reproduction steps and test limits. The project README also records a legacy administrator credential in repository history. Confirm rotation and session cleanup with the environment owner.
