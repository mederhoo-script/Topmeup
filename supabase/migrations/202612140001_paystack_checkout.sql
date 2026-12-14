-- Paystack hosted checkout metadata and idempotency.
alter table public.transactions
  add column if not exists idempotency_key text,
  add column if not exists customer_email text,
  add column if not exists product_id bigint,
  add column if not exists paystack_reference text,
  add column if not exists paystack_access_code text,
  add column if not exists paystack_authorization_url text;

create unique index if not exists transactions_idempotency_key_uidx
  on public.transactions(idempotency_key)
  where idempotency_key is not null;

create unique index if not exists transactions_paystack_reference_uidx
  on public.transactions(paystack_reference)
  where paystack_reference is not null;
