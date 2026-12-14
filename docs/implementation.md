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

## Environment
Copy `.env.example` to `.env.local`. Configure Supabase public URL and anon key for auth/database access. Configure service role, SIMcloud and Paystack secrets only in server-side deployment environment variables.

## Database
Run `supabase/schema.sql` in the Supabase SQL Editor. The initial schema separates payment and fulfilment status and intentionally does not grant browser clients permission to write transaction/provider records.

## Deploy to Vercel
1. Import `mederhoo-script/Topmeup` into Vercel.
2. Use the Next.js framework preset.
3. Add environment variables from `.env.example` to Preview and Production as appropriate.
4. Deploy and verify `/api/health`.
5. Configure the production site URL and payment webhook URL after payment routes are implemented.

## Remaining work before accepting real payments
- Confirm exact SIMcloud endpoint payloads and response schemas from the current OpenAPI spec.
- Build provider catalogue, meter validation and purchase/status adapters.
- Implement order creation, Paystack initialize/verify/webhook routes and idempotency.
- Add authenticated customer history, shareable request resolution and admin operations.
- Add rate limiting, audit logs, alerting, refund/reconciliation workflows and end-to-end tests.
