-- ============================================================================
-- Migration 006: Security Hardening (RPC Access Control, Atomic OTP, Search Path)
-- ============================================================================

-- 1. Lock down SECURITY DEFINER functions against unsafe search_path hijacking
alter function public.prevent_transaction_delete() set search_path = public;
alter function public.earn_points_rpc(uuid, uuid, uuid, text, text, numeric, text, text) set search_path = public;
alter function public.redeem_points_rpc(uuid, uuid, uuid, text, uuid) set search_path = public;
alter function public.cancel_bill_rpc(uuid, uuid, uuid, text, text) set search_path = public;
alter function public.purge_old_data_rpc(integer) set search_path = public;

-- 2. Revoke direct anon/authenticated execution of privileged SECURITY DEFINER RPCs.
--    Only backend API routes using the Supabase service_role key may invoke them.
revoke all on function public.earn_points_rpc(uuid, uuid, uuid, text, text, numeric, text, text) from public, anon, authenticated;
revoke all on function public.redeem_points_rpc(uuid, uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.cancel_bill_rpc(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.purge_old_data_rpc(integer) from public, anon, authenticated;

grant execute on function public.earn_points_rpc(uuid, uuid, uuid, text, text, numeric, text, text) to service_role;
grant execute on function public.redeem_points_rpc(uuid, uuid, uuid, text, uuid) to service_role;
grant execute on function public.cancel_bill_rpc(uuid, uuid, uuid, text, text) to service_role;
grant execute on function public.purge_old_data_rpc(integer) to service_role;

-- 3. Atomic OTP verification RPC (prevents brute-force race conditions, replay,
--    and cross-reward redemption OTP reuse).
create or replace function public.verify_and_consume_otp_rpc(
  p_purpose text,
  p_mobile_number text,
  p_code_hash text,
  p_shop_id uuid default null,
  p_reward_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_otp public.otp_codes%rowtype;
  v_consumed_at timestamptz := now();
begin
  if p_shop_id is not null then
    select * into v_otp
    from public.otp_codes
    where purpose = p_purpose
      and mobile_number = p_mobile_number
      and shop_id = p_shop_id
      and consumed_at is null
    order by created_at desc
    limit 1
    for update;
  else
    select * into v_otp
    from public.otp_codes
    where purpose = p_purpose
      and mobile_number = p_mobile_number
      and consumed_at is null
    order by created_at desc
    limit 1
    for update;
  end if;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'OTP_NOT_FOUND');
  end if;

  if v_otp.expires_at < now() then
    return jsonb_build_object('ok', false, 'code', 'OTP_EXPIRED');
  end if;

  if v_otp.attempts >= 5 then
    return jsonb_build_object('ok', false, 'code', 'OTP_LOCKED');
  end if;

  if p_reward_id is not null and v_otp.reward_id is not null and v_otp.reward_id <> p_reward_id then
    return jsonb_build_object('ok', false, 'code', 'OTP_REWARD_MISMATCH');
  end if;

  if v_otp.code_hash <> p_code_hash then
    -- Return JSON instead of raising so Postgres COMMITS the incremented attempts count
    update public.otp_codes
    set attempts = attempts + 1
    where id = v_otp.id;
    return jsonb_build_object('ok', false, 'code', 'OTP_INVALID');
  end if;

  update public.otp_codes
  set consumed_at = v_consumed_at
  where id = v_otp.id
  returning * into v_otp;

  return jsonb_build_object('ok', true, 'record', to_jsonb(v_otp));
end;
$$;

revoke all on function public.verify_and_consume_otp_rpc(text, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.verify_and_consume_otp_rpc(text, text, text, uuid, uuid) to service_role;

-- 4. Update defense-in-depth RLS policies to read custom claims from app_metadata
--    (standard Supabase JWT claim path if direct Supabase Auth JWTs are enabled later).
drop policy if exists "Shop staff read own shop wallets" on public.wallets;
create policy "Shop staff read own shop wallets" on public.wallets
  for select using (
    shop_id::text = coalesce(auth.jwt() -> 'app_metadata' ->> 'shop_id', '')
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_admin'
    or customer_id::text = coalesce(auth.jwt() -> 'app_metadata' ->> 'customer_id', '')
  );

drop policy if exists "Shop staff read own shop transactions" on public.transactions;
create policy "Shop staff read own shop transactions" on public.transactions
  for select using (
    shop_id::text = coalesce(auth.jwt() -> 'app_metadata' ->> 'shop_id', '')
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_admin'
    or customer_id::text = coalesce(auth.jwt() -> 'app_metadata' ->> 'customer_id', '')
  );

drop policy if exists "Owners and admins read cafe expenses" on public.cafe_expenses;
create policy "Owners and admins read cafe expenses" on public.cafe_expenses
  for select using (
    shop_id::text = coalesce(auth.jwt() -> 'app_metadata' ->> 'shop_id', '')
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_admin'
  );

drop policy if exists "Shop staff read own cafe menu orders" on public.menu_orders;
create policy "Shop staff read own cafe menu orders" on public.menu_orders
  for select using (
    shop_id::text = coalesce(auth.jwt() -> 'app_metadata' ->> 'shop_id', '')
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_admin'
  );
