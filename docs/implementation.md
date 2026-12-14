# Topmeup MVP implementation notes

## Product scope
South African customer-facing top-ups for airtime, data, electricity and available SIMcloud vouchers. Currency is ZAR. Customers can start without creating an account; accounts and shareable requests are follow-on milestones.

## Integration boundaries
- SIMcloud credentials are server-only. Never expose the provider token to a browser.
- Payment status and fulfilment status are separate state machines.
- A Paystack success event confirms payment only; it does not prove SIMcloud delivery.
- Verify Paystack transactions server-side and validate webhook signatures.
- Persist a unique local reference before contacting a provider.
- A provider POST that times out or has an uncertain response is never automatically resubmitted. It moves to manual review to prevent duplicate fulfilment.
- Airtime/data are queued and polled by request_id; electricity is queried by the original client_reference; VAS vouchers are polled by order_id.
- Poll accepted orders after an initial delay and keep pending orders pending until the provider returns a final result.
- Electricity checkouts collect a meter number and a separate mobile number for order notification.
- Voucher PINs and electricity tokens are stored in server-only transaction delivery_details; never return them from a public status endpoint.

## Storefront
- The home page loads live data bundles and voucher denominations from `GET /api/catalog`.
- Airtime, data, electricity and voucher choices are validated again on the server before checkout.
- Electricity checkout checks meter support and collects a separate contact mobile number.
- The checkout form sends a unique idempotency key and redirects to Paystack when checkout is enabled.
- The payment callback verifies the transaction directly with Paystack.
- Checkout is intentionally unavailable while `PAYMENTS_ENABLED=false`.

## SIMcloud fulfilment worker
- `GET /api/internal/fulfilment/run` is a protected worker endpoint. It requires `Authorization: Bearer <CRON_SECRET>`.
- It claims paid, not-yet-submitted transactions through an atomic Supabase RPC before calling SIMcloud.
- It also claims due pending orders and checks their provider status.
- The worker submits airtime, data, electricity and VAS orders only after payment_status is paid.
- Configure a trusted scheduler to call the endpoint periodically. Choose a schedule compatible with your Vercel plan or use an external scheduler. Set `CRON_SECRET` as a server-only environment variable.
- A stale in-progress provider submission is moved to manual review; it is never automatically sent a second time.
- Run `supabase/migrations/202612140002_simcloud_fulfilment.sql` after the checkout migration.

## Paystack integration
- `POST /api/checkout` validates service details, persists an idempotent pending transaction, and initializes hosted Paystack checkout.
- `GET /api/paystack/verify?reference=...` verifies the transaction directly with Paystack before marking it paid.
- `POST /api/paystack/webhook` validates the raw webhook signature and applies idempotent payment-state updates.
- ZAR values are converted to cents (amount × 100) for Paystack.
- Successful payment does not itself prove fulfilment. The protected worker handles provider delivery separately.
- `PAYMENTS_ENABLED` must remain `false` until provider credentials, database migrations, webhook, worker, scheduler and end-to-end tests are verified.

## Environment
Copy `.env.example` to `.env.local`. Configure Supabase public URL and anon key for auth/database access. Configure service role, SIMcloud, Paystack and CRON secrets only in server-side deployment environment variables.

## Database
For a fresh Supabase project, run `supabase/schema.sql`. For a project that already ran the earlier schema, run the migrations in order:
1. `202612140001_paystack_checkout.sql`
2. `202612140002_simcloud_fulfilment.sql`

## Deployment
The application is designed for Vercel. Deployment and environment configuration are handled by the repository owner.

## Remaining work before accepting real payments
- Add secure customer order lookup and customer delivery notifications without exposing provider secrets.
- Add admin operations for refunds, manual review and reconciliation.
- Add rate limiting, audit logs, monitoring and end-to-end tests against SIMcloud and Paystack test/live credentials.
- Verify the scheduler actually invokes the worker on the production deployment.
