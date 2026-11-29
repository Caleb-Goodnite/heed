-- Heed v1 schema. No note content is ever stored here.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text unique,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id text primary key, -- Stripe subscription id
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null,
  plan text check (plan in ('monthly', 'yearly')),
  price_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id);

create table public.overview_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index overview_usage_user_time_idx on public.overview_usage (user_id, created_at desc);

create table public.stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

-- RLS: users may read their own rows. No client writes anywhere; the server uses the service role.
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.overview_usage enable row level security;
alter table public.stripe_events enable row level security; -- no policies: service role only

create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own subscriptions" on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "own usage" on public.overview_usage for select to authenticated using (user_id = (select auth.uid()));

-- Profile row for every new auth user.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_paid(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user
      and s.status in ('active', 'trialing', 'past_due') -- past_due keeps access while Stripe retries
      and (s.current_period_end is null or s.current_period_end > now())
  );
$$;

-- Atomically check and consume one summary. A per-user advisory lock serialises rapid taps,
-- so the count and the insert can't race. Free: rolling 7 days. Paid: rolling 30-day soft cap.
create function public.consume_summary(p_user uuid, p_free_limit int, p_paid_limit int)
returns table (ok boolean, usage_id bigint, reason text, remaining int, resets_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_paid boolean;
  v_limit int;
  v_window interval;
  v_used int;
  v_oldest timestamptz;
  v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  v_paid := public.is_paid(p_user);
  if v_paid then v_limit := p_paid_limit; v_window := interval '30 days';
  else v_limit := p_free_limit; v_window := interval '7 days'; end if;

  select count(*), min(u.created_at) into v_used, v_oldest
  from public.overview_usage u
  where u.user_id = p_user and u.created_at > now() - v_window;

  if v_used >= v_limit then
    return query select false, null::bigint, (case when v_paid then 'soft_cap' else 'quota' end)::text, 0, v_oldest + v_window;
    return;
  end if;

  insert into public.overview_usage (user_id) values (p_user) returning id into v_id;
  return query select true, v_id, null::text, v_limit - v_used - 1, null::timestamptz;
end $$;

-- Give back a unit when generation fails or the note was too thin.
create function public.refund_summary(p_usage_id bigint, p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.overview_usage where id = p_usage_id and user_id = p_user;
$$;

revoke all on function public.consume_summary(uuid, int, int) from public, anon, authenticated;
revoke all on function public.refund_summary(bigint, uuid) from public, anon, authenticated;
revoke all on function public.is_paid(uuid) from public, anon, authenticated;
grant execute on function public.consume_summary(uuid, int, int) to service_role;
grant execute on function public.refund_summary(bigint, uuid) to service_role;
grant execute on function public.is_paid(uuid) to service_role;
