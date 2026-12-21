-- ============================================================================
-- Seed Data: 5 Participating Shops + Rewards (Matches PDF Specification)
-- ============================================================================

insert into public.shops (name, rupees_per_point, points_expiry_days, active)
values
  ('Chai Corner', 10, 180, true),
  ('Fresh Mart', 20, 365, true),
  ('Style Salon', 10, 180, true),
  ('Book Nook', 10, 365, true),
  ('Sweet House', 15, 180, true)
on conflict (name) do nothing;

insert into public.rewards (shop_id, title, description, points_cost, active)
select id, 'Free Masala Chai', 'One freshly brewed masala chai on the house', 50, true
from public.shops where name = 'Chai Corner'
union all
select id, 'Chai + Samosa Combo', 'Masala chai paired with two hot samosas', 90, true
from public.shops where name = 'Chai Corner'
union all
select id, '₹50 Grocery Discount', 'Instant ₹50 discount on any grocery bill', 100, true
from public.shops where name = 'Fresh Mart'
union all
select id, '₹150 Basket Discount', 'Instant ₹150 off on bills above ₹500', 250, true
from public.shops where name = 'Fresh Mart'
union all
select id, 'Free Hair Wash', 'Complimentary relaxing hair wash & blow-dry', 150, true
from public.shops where name = 'Style Salon'
union all
select id, '₹100 Book Voucher', '₹100 off any paperback or hardcover book', 100, true
from public.shops where name = 'Book Nook'
union all
select id, 'Free 250g Sweet Box', 'Assorted festive mithai box (250g)', 80, true
from public.shops where name = 'Sweet House';
