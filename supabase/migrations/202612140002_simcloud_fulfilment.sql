-- SIMcloud fulfilment metadata and atomic worker claims.
-- A separate text state avoids requiring a new PostgreSQL enum value.
alter table public.transactions
  add column if not exists meter_number text,
  add column if not exists provider_request_id text,
  add column if not exists provider_order_id text,
  add column if not exists provider_client_reference text,
  add column if not exists provider_service text,
  add column if not exists provider_submission_state text not null default 'not_started'
    check (provider_submission_state in ('not_started', 'submitting', 'submitted', 'unknown')),
  add column if not exists delivery_details jsonb,
  add column if not exists fulfilment_error text,
  add column if not exists fulfilment_attempted_at timestamptz,
  add column if not exists fulfilled_at timestamptz,
  add column if not exists next_status_check_at timestamptz;

drop index if exists public.transactions_provider_request_uidx;
drop index if exists public.transactions_provider_order_uidx;

create unique index if not exists transactions_provider_request_uidx
  on public.transactions(provider_service, provider_request_id)
  where provider_request_id is not null;

create unique index if not exists transactions_provider_order_uidx
  on public.transactions(provider_service, provider_order_id)
  where provider_order_id is not null;

create index if not exists transactions_fulfilment_due_idx
  on public.transactions(next_status_check_at)
  where payment_status = 'paid' and fulfilment_status = 'pending';

create or replace function public.claim_paid_topup(p_reference text)
returns setof public.transactions
language sql
security definer
set search_path = public
as $$
  with candidate as (
    select id
    from public.transactions
    where reference = p_reference
      and payment_status = 'paid'
      and fulfilment_status = 'not_submitted'
      and provider_submission_state = 'not_started'
    for update skip locked
  )
  update public.transactions as t
  set provider_submission_state = 'submitting',
      fulfilment_attempted_at = now(),
      updated_at = now()
  from candidate
  where t.id = candidate.id
  returning t.*;
$$;

create or replace function public.claim_due_topup_checks(p_limit integer default 10)
returns setof public.transactions
language sql
security definer
set search_path = public
as $$
  with candidates as (
    select id
    from public.transactions
    where payment_status = 'paid'
      and fulfilment_status = 'pending'
      and provider_service is not null
      and next_status_check_at is not null
      and next_status_check_at <= now()
    order by next_status_check_at asc
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update skip locked
  )
  update public.transactions as t
  set next_status_check_at = now() + interval '45 seconds',
      updated_at = now()
  from candidates
  where t.id = candidates.id
  returning t.*;
$$;

revoke all on function public.claim_paid_topup(text) from public, anon, authenticated;
revoke all on function public.claim_due_topup_checks(integer) from public, anon, authenticated;
grant execute on function public.claim_paid_topup(text) to service_role;
grant execute on function public.claim_due_topup_checks(integer) to service_role;
