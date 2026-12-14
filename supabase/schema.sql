-- Topmeup MVP database foundation
-- Run in the Supabase SQL Editor. Review policies before production launch.

create extension if not exists pgcrypto;

create type public.topup_service as enum ('airtime', 'data', 'electricity', 'voucher');
create type public.transaction_payment_status as enum ('pending', 'paid', 'failed', 'refunded');
create type public.transaction_fulfilment_status as enum ('not_submitted', 'pending', 'successful', 'failed', 'manual_review');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.topup_requests (
  id uuid primary key default gen_random_uuid(),
  public_code text not null unique default upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10)),
  created_by uuid references auth.users(id) on delete set null,
  service public.topup_service not null,
  recipient text,
  network text,
  amount numeric(12,2) not null check (amount > 0),
  currency char(3) not null default 'ZAR',
  note text,
  status text not null default 'open' check (status in ('open', 'paid', 'fulfilled', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  idempotency_key text unique,
  user_id uuid references auth.users(id) on delete set null,
  request_id uuid references public.topup_requests(id) on delete set null,
  customer_email text,
  service public.topup_service not null,
  recipient text,
  network text,
  product_id bigint,
  amount numeric(12,2) not null check (amount > 0),
  fee numeric(12,2) not null default 0 check (fee >= 0),
  total numeric(12,2) not null check (total >= amount),
  currency char(3) not null default 'ZAR',
  payment_status public.transaction_payment_status not null default 'pending',
  fulfilment_status public.transaction_fulfilment_status not null default 'not_submitted',
  paystack_reference text unique,
  paystack_access_code text,
  paystack_authorization_url text,
  provider_reference text unique,
  provider_response jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transactions_user_created_idx on public.transactions(user_id, created_at desc);
create index transactions_status_idx on public.transactions(payment_status, fulfilment_status);
create index topup_requests_code_idx on public.topup_requests(public_code);

alter table public.profiles enable row level security;
alter table public.topup_requests enable row level security;
alter table public.transactions enable row level security;

create policy "Users can read own profile"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

create policy "Request owners can read their requests"
  on public.topup_requests for select to authenticated
  using (auth.uid() = created_by);

create policy "Request owners can create requests"
  on public.topup_requests for insert to authenticated
  with check (auth.uid() = created_by);

create policy "Customers can read their own transactions"
  on public.transactions for select to authenticated
  using (auth.uid() = user_id);

-- No browser write policies for transactions or provider fields.
-- Create and update transactions only through trusted server routes using
-- validated payment webhooks and the Supabase service role key.
