-- ============================================================================
-- Shop Loyalty Points Platform - Initial PostgreSQL / Supabase Schema
-- ============================================================================
-- Multi-tenant single-database architecture with strict per-shop isolation:
--   - Each customer gets ONE random QR code ID and a SEPARATE wallet per shop.
--   - A bill number is accepted only ONCE per shop (partial unique index).
--   - Transactions form an append-only ledger (history is never erased).
--   - Atomic RPC functions lock wallets with FOR UPDATE to handle concurrency
--     and idempotency safely across 5+ shops simultaneously.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. SHOPS
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  rupees_per_point integer not null default 10 check (rupees_per_point >= 1),
  points_expiry_days integer check (points_expiry_days is null or points_expiry_days >= 1),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. REWARDS (multiple rewards per shop)
create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  title text not null,
  description text not null default '',
  points_cost integer not null check (points_cost >= 1),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_rewards_shop on public.rewards(shop_id);

-- 3. CUSTOMERS (QR code holds a random ID, never the mobile number)
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  mobile_number text not null unique check (mobile_number ~ '^[0-9]{10}$'),
  qr_code_id text not null unique,
  consent_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists idx_customers_qr on public.customers(qr_code_id);

-- 4. STAFF (cashiers, shop owners, platform admins)
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.shops(id) on delete cascade,
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null check (role in ('cashier', 'shop_owner', 'platform_admin')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint staff_shop_required_for_non_admin check (
    (role = 'platform_admin' and shop_id is null) or
    (role in ('cashier', 'shop_owner') and shop_id is not null)
  )
);
create index if not exists idx_staff_shop on public.staff(shop_id);

-- 5. WALLETS (one wallet per customer per shop)
create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  points_balance integer not null default 0 check (points_balance >= 0),
  updated_at timestamptz not null default now(),
  unique (customer_id, shop_id)
);
create index if not exists idx_wallets_customer on public.wallets(customer_id);
create index if not exists idx_wallets_shop on public.wallets(shop_id);

-- 6. TRANSACTIONS (append-only ledger; corrections are saved as new rows)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  shop_id uuid not null references public.shops(id) on delete restrict,
  staff_id uuid references public.staff(id) on delete set null,
  staff_name text not null default 'System',
  type text not null check (type in ('earn', 'redeem', 'cancel', 'expire')),
  bill_number text,
  amount_rupees numeric(12, 2) not null default 0,
  points integer not null,
  reward_id uuid references public.rewards(id) on delete set null,
  reward_title text,
  reference_tx_id uuid references public.transactions(id) on delete restrict,
  note text,
  expires_at timestamptz,
  remaining_points integer not null default 0,
  cancelled boolean not null default false,
  created_at timestamptz not null default now()
);

-- A bill number is accepted only ONCE per shop for earning points
create unique index if not exists idx_unique_bill_per_shop
  on public.transactions (shop_id, upper(bill_number))
  where type = 'earn' and bill_number is not null;

create index if not exists idx_tx_shop_created on public.transactions(shop_id, created_at desc);
create index if not exists idx_tx_customer_created on public.transactions(customer_id, created_at desc);
create index if not exists idx_tx_wallet on public.transactions(wallet_id);

-- Prevent deletion of ledger rows (audit integrity)
create or replace function public.prevent_transaction_delete()
returns trigger language plpgsql as $$
begin
  raise exception 'Transactions are append-only and cannot be deleted. Record a cancel transaction instead.';
end;
$$;

drop trigger if exists trg_prevent_tx_delete on public.transactions;
create trigger trg_prevent_tx_delete
  before delete on public.transactions
  for each row execute function public.prevent_transaction_delete();

-- 7. OTP CODES (hashed single-use OTPs for signup/login & redemption approval)
create table if not exists public.otp_codes (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('customer_auth', 'redeem_approval')),
  mobile_number text not null,
  customer_id uuid references public.customers(id) on delete cascade,
  shop_id uuid references public.shops(id) on delete cascade,
  reward_id uuid references public.rewards(id) on delete set null,
  code_hash text not null,
  dev_plain_code text, -- NULL in production when MSG91 is active
  attempts integer not null default 0,
  consumed_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_otp_mobile_purpose on public.otp_codes(mobile_number, purpose, created_at desc);

-- 8. IDEMPOTENCY KEYS (prevent duplicate credits from repeated taps / retries)
create table if not exists public.idempotency_keys (
  key text primary key,
  shop_id uuid references public.shops(id) on delete cascade,
  response_json jsonb not null,
  created_at timestamptz not null default now()
);

-- 9. ACTIVITY LOGS (audit trail of allowed and blocked attempts)
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.shops(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  success boolean not null,
  details text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_logs_shop_created on public.activity_logs(shop_id, created_at desc);

-- ============================================================================
-- ATOMIC RPC FUNCTIONS (Safe under concurrent traffic across 5+ shops)
-- ============================================================================

create or replace function public.earn_points_rpc(
  p_shop_id uuid,
  p_customer_id uuid,
  p_staff_id uuid,
  p_staff_name text,
  p_bill_number text,
  p_amount_rupees numeric,
  p_note text default null,
  p_idempotency_key text default null
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_existing jsonb;
  v_shop public.shops%rowtype;
  v_wallet public.wallets%rowtype;
  v_bill text := upper(trim(p_bill_number));
  v_points integer;
  v_expires_at timestamptz;
  v_tx public.transactions%rowtype;
begin
  if p_idempotency_key is not null then
    select response_json into v_existing from public.idempotency_keys where key = p_idempotency_key;
    if found then
      return v_existing;
    end if;
  end if;

  select * into v_shop from public.shops where id = p_shop_id and active = true;
  if not found then
    raise exception 'SHOP_NOT_FOUND';
  end if;

  v_points := floor(p_amount_rupees / v_shop.rupees_per_point);
  if v_points < 1 then
    raise exception 'AMOUNT_TOO_SMALL';
  end if;

  -- Upsert and lock customer wallet for this specific shop
  insert into public.wallets (customer_id, shop_id, points_balance)
  values (p_customer_id, p_shop_id, 0)
  on conflict (customer_id, shop_id) do nothing;

  select * into v_wallet
  from public.wallets
  where customer_id = p_customer_id and shop_id = p_shop_id
  for update;

  if v_shop.points_expiry_days is not null then
    v_expires_at := now() + make_interval(days => v_shop.points_expiry_days);
  end if;

  insert into public.transactions (
    wallet_id, customer_id, shop_id, staff_id, staff_name,
    type, bill_number, amount_rupees, points, note, expires_at, remaining_points
  ) values (
    v_wallet.id, p_customer_id, p_shop_id, p_staff_id, p_staff_name,
    'earn', v_bill, p_amount_rupees, v_points, p_note, v_expires_at, v_points
  ) returning * into v_tx;

  update public.wallets
  set points_balance = points_balance + v_points,
      updated_at = now()
  where id = v_wallet.id
  returning * into v_wallet;

  v_existing := jsonb_build_object(
    'transaction', to_jsonb(v_tx),
    'walletBalance', v_wallet.points_balance
  );

  if p_idempotency_key is not null then
    insert into public.idempotency_keys (key, shop_id, response_json)
    values (p_idempotency_key, p_shop_id, v_existing)
    on conflict (key) do nothing;
  end if;

  return v_existing;
exception
  when unique_violation then
    raise exception 'DUPLICATE_BILL';
end;
$$;

create or replace function public.redeem_points_rpc(
  p_shop_id uuid,
  p_customer_id uuid,
  p_staff_id uuid,
  p_staff_name text,
  p_reward_id uuid
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_reward public.rewards%rowtype;
  v_wallet public.wallets%rowtype;
  v_tx public.transactions%rowtype;
begin
  select * into v_reward
  from public.rewards
  where id = p_reward_id and shop_id = p_shop_id and active = true;

  if not found then
    raise exception 'REWARD_NOT_FOUND';
  end if;

  select * into v_wallet
  from public.wallets
  where customer_id = p_customer_id and shop_id = p_shop_id
  for update;

  if not found or v_wallet.points_balance < v_reward.points_cost then
    raise exception 'INSUFFICIENT_POINTS';
  end if;

  update public.wallets
  set points_balance = points_balance - v_reward.points_cost,
      updated_at = now()
  where id = v_wallet.id
  returning * into v_wallet;

  insert into public.transactions (
    wallet_id, customer_id, shop_id, staff_id, staff_name,
    type, amount_rupees, points, reward_id, reward_title
  ) values (
    v_wallet.id, p_customer_id, p_shop_id, p_staff_id, p_staff_name,
    'redeem', 0, -v_reward.points_cost, v_reward.id, v_reward.title
  ) returning * into v_tx;

  return jsonb_build_object(
    'transaction', to_jsonb(v_tx),
    'walletBalance', v_wallet.points_balance
  );
end;
$$;

create or replace function public.cancel_bill_rpc(
  p_transaction_id uuid,
  p_expected_shop_id uuid, -- NULL for platform admin, shop_id for shop owner
  p_staff_id uuid,
  p_staff_name text,
  p_reason text default null
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_orig public.transactions%rowtype;
  v_wallet public.wallets%rowtype;
  v_cancel_tx public.transactions%rowtype;
begin
  select * into v_orig
  from public.transactions
  where id = p_transaction_id
  for update;

  if not found or v_orig.type <> 'earn' then
    raise exception 'TRANSACTION_NOT_FOUND';
  end if;

  if p_expected_shop_id is not null and v_orig.shop_id <> p_expected_shop_id then
    raise exception 'FORBIDDEN_SHOP';
  end if;

  if v_orig.cancelled then
    raise exception 'ALREADY_CANCELLED';
  end if;

  select * into v_wallet
  from public.wallets
  where id = v_orig.wallet_id
  for update;

  if v_wallet.points_balance < v_orig.points then
    raise exception 'POINTS_ALREADY_REDEEMED';
  end if;

  update public.transactions
  set cancelled = true, remaining_points = 0
  where id = v_orig.id;

  update public.wallets
  set points_balance = points_balance - v_orig.points,
      updated_at = now()
  where id = v_wallet.id
  returning * into v_wallet;

  insert into public.transactions (
    wallet_id, customer_id, shop_id, staff_id, staff_name,
    type, bill_number, amount_rupees, points, reference_tx_id, note
  ) values (
    v_wallet.id, v_orig.customer_id, v_orig.shop_id, p_staff_id, p_staff_name,
    'cancel', v_orig.bill_number, 0, -v_orig.points, v_orig.id, p_reason
  ) returning * into v_cancel_tx;

  return jsonb_build_object(
    'transaction', to_jsonb(v_cancel_tx),
    'walletBalance', v_wallet.points_balance
  );
end;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
-- Next.js server routes use the service role key with strict server-side
-- session verification; RLS provides defense-in-depth for direct Supabase access.

alter table public.shops enable row level security;
alter table public.rewards enable row level security;
alter table public.customers enable row level security;
alter table public.staff enable row level security;
alter table public.wallets enable row level security;
alter table public.transactions enable row level security;
alter table public.otp_codes enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.activity_logs enable row level security;

-- Public read of active shops & rewards for customer browsing
create policy "Active shops are viewable" on public.shops
  for select using (active = true);

create policy "Active rewards are viewable" on public.rewards
  for select using (active = true);

-- Staff can only see their own shop's wallets & transactions when using Supabase JWT claims
create policy "Shop staff read own shop wallets" on public.wallets
  for select using (
    shop_id::text = coalesce(auth.jwt() ->> 'shop_id', '')
    or (auth.jwt() ->> 'role') = 'platform_admin'
    or customer_id::text = coalesce(auth.jwt() ->> 'customer_id', '')
  );

create policy "Shop staff read own shop transactions" on public.transactions
  for select using (
    shop_id::text = coalesce(auth.jwt() ->> 'shop_id', '')
    or (auth.jwt() ->> 'role') = 'platform_admin'
    or customer_id::text = coalesce(auth.jwt() ->> 'customer_id', '')
  );
