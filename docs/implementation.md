# Topmeup MVP implementation notes

## Product scope
South African customer-facing top-ups for airtime, data, electricity and available SIMcloud vouchers. Currency is ZAR. Customers should be able to start without creating an account; accounts and shareable requests are follow-on MVP milestones.

## Integration boundaries
- SIMcloud credentials are server-only. Never expose the provider token to a browser.
- Payment status and fulfilment status are separate state machines.
- A Paystack success event confirms payment only; it does not prove SIMcloud delivery.
- Verify Paystack transactions server-side and validate webhook signatures.
- Persist an idempotency/reference key before contacting a provider.
- Do not retry an ambiguous provider purchase blindly. Query the original provider reference and reconcile first.
- Poll SIMcloud status according to its documented minimum delay and backoff guidance.
- Do not show a product as available until it is confirmed in the live SIMcloud catalogue.

## SIMcloud endpoints currently integrated
- `GET /api/data.php?products=1`: live mobile-data product catalogue.
- `GET /api/vas.php`: live voucher catalogue.
- `GET /api/electricity.php?meter_number=...`: electricity meter support check.
- The public app endpoints are `GET /api/catalog` and `POST /api/electricity/validate`.
- Airtime/data/electricity/voucher purchase routes are intentionally not exposed yet. They will be added behind verified payment and database idempotency.

## Environment
Copy `.env.example` to `.env.local`. Configure Supabase public URL and anon key for auth/database access. Configure service role, SIMcloud and Paystack secrets only in server-side deployment environment variables.

## Database
Run `supabase/schema.sql` in the Supabase SQL Editor. The initial schema separates payment and fulfilment status and intentionally does not grant browser clients permission to write transaction/provider records.

## Deployment
The application is designed for Vercel. Deployment and environment configuration are handled by the repository owner.

## Remaining work before accepting real payments
- Add server-side transaction creation and idempotent purchase orchestration.
- Implement Paystack initialize/verify/webhook routes with signature validation.
- Add provider purchase and status adapters for airtime, data, electricity and VAS.
- Add authenticated customer history, shareable request resolution and admin operations.
- Add rate limiting, audit logs, alerting, refund/reconciliation workflows and end-to-end tests.
