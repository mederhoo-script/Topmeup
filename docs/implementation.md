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

## SIMcloud integration
- `GET /api/catalog` loads current data bundles and vouchers.
- `POST /api/electricity/validate` checks whether a prepaid meter is supported.
- Checkout rechecks data, voucher and meter availability on the server.
- Provider purchase and status adapters are the next fulfilment milestone.

## Paystack integration
- `POST /api/checkout` validates service details, persists an idempotent pending transaction, and initializes hosted Paystack checkout.
- `GET /api/paystack/verify?reference=...` verifies the transaction directly with Paystack before marking it paid.
- `POST /api/paystack/webhook` validates the raw webhook signature and applies idempotent payment-state updates.
- ZAR values are converted to cents (amount × 100) for Paystack.
- A successful payment does not yet trigger SIMcloud fulfilment.
- `PAYMENTS_ENABLED` must remain `false` until fulfilment, reconciliation and customer notifications are implemented and tested.
- If Paystack initialization times out, the transaction stays pending for reconciliation; do not blindly initialize a second payment.

## Environment
Copy `.env.example` to `.env.local`. Configure Supabase public URL and anon key for auth/database access. Configure service role, SIMcloud and Paystack secrets only in server-side deployment environment variables.

## Database
For a fresh Supabase project, run `supabase/schema.sql`. For a project that already ran the earlier schema, run `supabase/migrations/202612140001_paystack_checkout.sql`.

## Deployment
The application is designed for Vercel. Deployment and environment configuration are handled by the repository owner.

## Remaining work before accepting real payments
- Add the customer checkout UI and payment callback page.
- Add provider purchase and status adapters for airtime, data, electricity and VAS, triggered only after verified payment.
- Add authenticated customer history, shareable request resolution and admin operations.
- Add rate limiting, audit logs, alerting, refund/reconciliation workflows and end-to-end tests.
