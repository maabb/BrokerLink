# Marketplace audit

**Scope** — Local production preview on Windows with an isolated Supabase Auth, API and PostgreSQL stack. This record covers the working tree on 23 December 2026, including the changes already present at the start. No hosted data was used.

## 01   Duplicate listings and requests

**Reproduction.** Let the company or request POST commit, drop the response and fail its confirmation read. Refresh the form and retry the same submission. One saved record was expected. The form went blank, and re-entering it produced two identical company options or two request cards.

**Cause and fix.** React generated the retry UUID on mount. The new submission helper preserves the attempted payload and UUID in the current history entry, scoped to user and table. Successful confirmation clears it. A fresh visit gets a new ID.

**Verification.** Repeated the lost-response sequence for both forms. The form retained values, the company edit URL used the original ID, and there was one request after reload. A new company form started empty.

## 02   Lost quote drafts

Open a proposal, enter a price and message, open another job and return. The first draft disappeared when its form unmounted. The board now keeps terms by company and request until cancellation or submission. Verified that the first company kept its $123 quote, another job opened blank, and a second company's $222 draft stayed separate.

## 03   Conflicting acceptance feedback

Let acceptance commit, then abort the response. The customer saw a closed request, an accepted offer and “Failed to fetch” together. The error was independent of the refreshed status. The dashboard now explains an uncertain result while open and clears the warning once closure is confirmed. Verified the review action, accepted status and absence of a contradictory alert. Also verified changed terms and a failed follow-up read.

---

# Workflow findings

## 04   Stale request still accepted input

Keep a second provider tab open while the customer accepts another offer. Submitting from the stale tab correctly failed in PostgreSQL, but the board kept showing Submit Proposal. It now replaces that form with a closed notice after the server rejects it. Verified that the action disappeared.

## 05   Proposal history lost the job identity

Submit without a message and let the job close. The history showed only “Proposal”, date, price and status. Closed briefs no longer appeared on the board. The migration copies titles onto existing proposals and records the title for each new quote. The history shows it alongside the message. SQL verified the title remained readable while the closed request remained inaccessible to the provider.

## 06   Wrong company after sign-in

Sign out and revisit the second company’s dashboard URL. Sign-in opened the first listing because the redirect dropped the query string. The dashboard now forwards the query through the allowed return path. Verified the second company stayed selected after sign-in, edit and refresh.

## 07   No direct route to another listing

A signed-in provider clicking the listing link reached registration, which redirected to the dashboard. The dashboard offered only Edit profile. Added Add company and routed the homepage links by role. Guests retain provider registration. Confirmed a fresh second listing and the active-company selector.

## 08   Home navigation appeared unresponsive

At the bottom of search results, choosing Find Services changed the URL but left the search input thousands of pixels above the screen. The app only reset scroll when the pathname changed. Both home links now explicitly scroll to the top on the same path. Verified the search field returned to the viewport at 320 pixels.

---

# Access and setup findings

## 09   Registration keyboard controls

The registration overlay left focus on the background, and Escape did nothing. A native modal dialog now handles focus containment and cancellation. It closes before unmounting and explicitly focuses the opening control on activation for WebKit. The browser test checks the initial Close button and restored Get Started focus.

## 10   Labels did not focus their fields

Clicking Full name left focus on the document body. The three registration labels and 16 related labels lacked control associations. Added matching IDs and label references, unique registration IDs for simultaneous forms and an accessible review name. The browser suite selects fields by their labels and checks click-to-focus.

## 11   Admin setup broke client configuration

Copying the original example to both env files put placeholder client values in the higher-priority admin file. Vite loaded the placeholder even with a configured client file. Split the examples. Repeated the Vite load and checked the original client values remained effective. The Node suite now checks the admin example. Provisioning twice created then updated the isolated administrator and seeded one demo listing.

## 12   Marketplace claims and price context

The homepage described signed deals, verified providers and category-targeted leads. A provider could publish directly, see requests across categories and receive a deal at acceptance. There is no signing stage. Updated the copy to describe the observed flow. Both request cards now mark dollar budgets consistently with offer prices. Verified the rendered sample budget and quote in the recorded flow.

> **Remaining product decision**  
> What event should make a review eligible? Existing behavior permits review at acceptance. No delivery, payment or dispute stage was added. The business report describes the implications for reporting.

---

# Verification record

## Baseline and final checks

| Check | Outcome |
| --- | --- |
| TypeScript, ESLint and Vite | Passed before and after changes. Used Node 24.18.0 and the installed dependencies. |
| Node tests | Six passed initially. Seven passed after adding the configuration regression. |
| PostgreSQL | Applied the original seven migrations to a fresh stack, then the eighth as an upgrade. The transactional suite passed before and after, including the title and closed-request assertions. |
| Chrome | Original and expanded workflows passed on a production preview at 320 px. Added synthetic listings to force directory pagination. |
| WebKit | Expanded suite passed at 320 px on Windows WebKit 2388. A reload now waits for the dependent offer read. Browser error assertions remain enabled. |
| Admin | Created and updated the test account, signed in, checked totals, simulated a failed profile read, retried and opened page two. Checked widths from 320 to 900 px. |
| Demo | Used a guest and separate fictional customer and provider sessions. Checked the public review and rating after acceptance. Decoded the MP4 and inspected sampled frames. |

## Other scenarios exercised

Blank names and titles, an invalid website scheme, repeated submissions after lost responses, an empty search, multi-word service searches, category retry, two-tab company edits, price and message changes, deal and review refresh failures, request history pagination, wrong password, expired session restoration and customer denial at the admin route.

## Limits

- No hosted deployment, production account, real confirmation email, credential rotation, Cloudflare routing or live data migration was exercised.
- Local fixtures do not establish production capacity. The suite simulates failures and multiple tabs. It is not a sustained concurrency or load test.
- No physical mobile device or assistive technology was used. The browser suite blocks third-party requests, including remote photos. The walkthrough uses fictional data and edited screen captures.
- The audit did not remove historical duplicates. Refresh recovery covers the same submitted form entry. Unsaved drafts do not persist across browser restarts. The quick start describes how to repeat the tests.
