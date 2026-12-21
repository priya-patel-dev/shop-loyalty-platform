-- ============================================================================
-- Migration 004: 3D Digital Cafe Menu Creator
-- ============================================================================

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  category text not null default 'Signature Specials',
  description text not null default '',
  price_rupees numeric(10, 2) not null default 120 check (price_rupees >= 0),
  image_url text not null,
  dietary text not null default 'veg' check (dietary in ('veg', 'non_veg', 'egg')),
  badge text,
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_menu_items_shop_order
  on public.menu_items(shop_id, sort_order asc, created_at asc);

alter table public.menu_items enable row level security;

create policy "Public can view available cafe menu items" on public.menu_items
  for select using (available = true);
