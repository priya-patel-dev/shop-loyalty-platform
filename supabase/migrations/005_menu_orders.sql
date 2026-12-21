-- ============================================================================
-- Migration 005: Digital Menu Guest Ordering
-- ============================================================================

create table if not exists public.menu_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_name text not null,
  table_number text not null,
  mobile_number text,
  note text,
  items_json jsonb not null,
  total_rupees numeric(12, 2) not null check (total_rupees >= 0),
  status text not null default 'pending' check (status in ('pending', 'preparing', 'ready', 'served', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_menu_orders_shop_created
  on public.menu_orders(shop_id, created_at desc);

alter table public.menu_orders enable row level security;

create policy "Shop staff read own cafe menu orders" on public.menu_orders
  for select using (
    shop_id::text = coalesce(auth.jwt() ->> 'shop_id', '')
    or (auth.jwt() ->> 'role') = 'platform_admin'
  );
