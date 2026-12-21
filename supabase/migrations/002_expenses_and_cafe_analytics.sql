-- ============================================================================
-- Migration 002: Cafe Expense Tracking, Reward Cost (INR), & Financial Analytics
-- ============================================================================

-- Add rupee cost per reward so owners & admins see exact reward expense in INR
alter table public.rewards
  add column if not exists cost_rupees numeric(12, 2) not null default 0 check (cost_rupees >= 0);

-- Snapshot the reward rupee expense on each redeem transaction
alter table public.transactions
  add column if not exists expense_rupees numeric(12, 2) not null default 0;

-- Cafe expense ledger (for shop owners & platform admins to track cafe expenses)
create table if not exists public.cafe_expenses (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  category text not null check (category in ('rewards_promo', 'supplies', 'staff', 'utilities', 'rent', 'other')),
  title text not null,
  amount_rupees numeric(12, 2) not null check (amount_rupees > 0),
  expense_date date not null default current_date,
  note text,
  recorded_by_id uuid references public.staff(id) on delete set null,
  recorded_by_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_cafe_expenses_shop_date
  on public.cafe_expenses(shop_id, expense_date desc, created_at desc);

alter table public.cafe_expenses enable row level security;

create policy "Owners and admins read cafe expenses" on public.cafe_expenses
  for select using (
    shop_id::text = coalesce(auth.jwt() ->> 'shop_id', '')
    or (auth.jwt() ->> 'role') = 'platform_admin'
  );

-- Update redeem_points_rpc to record reward expense_rupees on redemption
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
    type, amount_rupees, expense_rupees, points, reward_id, reward_title
  ) values (
    v_wallet.id, p_customer_id, p_shop_id, p_staff_id, p_staff_name,
    'redeem', 0, v_reward.cost_rupees, -v_reward.points_cost, v_reward.id, v_reward.title
  ) returning * into v_tx;

  return jsonb_build_object(
    'transaction', to_jsonb(v_tx),
    'walletBalance', v_wallet.points_balance
  );
end;
$$;
