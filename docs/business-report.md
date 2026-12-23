# BrokerLink business report

**Decision for the pilot** — Run a limited, supervised trial after applying the database update and checking a hosted staging environment. The local marketplace flow works from discovery through review. The largest business question is what happens after the customer chooses a provider.

## What customers and companies get

A customer can compare public listings, read reviews and send one brief to the whole provider marketplace. Providers can quote through any of their listed companies. A customer chooses one offer. The other pending offers close as rejected.

| Participant | Value today | Important limit |
| --- | --- | --- |
| Customer | Compare price, message and track record in one dashboard. | A request started on a company profile is open to all providers. |
| Provider | Publish services, find work and track proposals by company. | The board covers every category. Users revisit the dashboard for updates. |
| Operator | Inspect registered profiles, companies, requests, deals and reviews. | The portal is a reporting tool. It has no dispute or fulfillment queue. |

## A transaction in the demo

A bakery needs a mobile menu and online ordering. It posts a **$1,200** budget. Juniper Web Studio offers delivery in two weeks for **$950**. The customer accepts and later publishes a five-star review.

The $250 difference is headroom under the fictional budget. There is no evidence of realized savings, money collected or platform revenue. Customers and providers arrange payment directly.

> **How to read the deal count**  
> The system creates a deal and makes reviews available at acceptance. It has no independent record of delivery, payment or a signature. Treat the existing “Deals completed” display as accepted offers in business reporting.

---

# Pilot priorities

## What the audit changed

- **Duplicate demand and supply.** Retrying after a lost response and a refresh now keeps one request or listing. Existing records were left intact.
- **Quoting.** Providers retain drafts when switching between jobs and companies. Closed requests stop inviting submissions after the server rejects the stale quote. History includes the job title.
- **Customer confidence.** Confirmed acceptances clear contradictory failure feedback. The homepage describes the actual open board and deal-linked reviews.
- **Access.** Sign-in preserves a selected company. Signed-in providers can reach a second listing. Registration is usable by keyboard, and form labels focus their fields.

## What to measure during a pilot

| Measure | Definition | Decision it supports |
| --- | --- | --- |
| Quote coverage | Requests receiving a proposal within 48 hours ÷ requests at least 48 hours old | Which categories need more providers? |
| Time to first offer | Median time from posting to first quote, alongside the count with no quote | How soon can customers expect a response? |
| Acceptance | Requests with a deal within 14 days ÷ requests at least 14 days old | Are the offers a good fit? |
| Review participation | Reviewed deals ÷ accepted deals, using the same age window | Are customers sharing their experience? |

These are suggested cohort measures. The current portal shows counts. The test accounts and transactions provide no evidence of market traction.

## Decisions before wider release

1. **Product** should decide whether to require a delivery milestone before review. Changing that rule affects existing deals and reporting.
2. **Operations** should define a handoff for providers without a website or contact details in the offer. There is no built-in post-deal chat or payment step.
3. **Engineering** should rehearse the migration, sign-up confirmation and browser refreshes on staging. Confirm who manages the admin account and verify credential rotation before launch.
