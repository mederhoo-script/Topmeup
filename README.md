# Topmeup

A lightweight South African airtime, data, electricity and voucher top-up platform.

## Stack

- Next.js App Router and TypeScript
- Tailwind CSS
- Supabase (Auth and PostgreSQL)
- Vercel deployment
- SIMcloud fulfilment API
- Paystack payments

## Getting started

1. Copy `.env.example` to `.env.local`.
2. Install dependencies with `npm install`.
3. Configure the environment variables.
4. Run `npm run dev`.

See `docs/implementation.md` and `supabase/schema.sql` for the MVP architecture and database setup.

Never expose SIMcloud or Paystack secret keys in client-side code.
