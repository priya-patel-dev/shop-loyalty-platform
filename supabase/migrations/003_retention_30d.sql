-- ============================================================================
-- Migration 003: 1-Month (30-Day) Automatic Data Retention Cleanup
-- ============================================================================
-- Removes transactions, cafe_expenses, activity_logs, otp_codes, and
-- idempotency_keys older than 30 days while keeping customer wallet point
-- balances intact.
-- ============================================================================

-- Allow deletion of transactions ONLY when older than 30 days (retention policy)
create or replace function public.prevent_transaction_delete()
returns trigger language plpgsql as $$
begin
  if old.created_at > now() - interval '30 days' then
    raise exception 'Recent transactions (<30 days) cannot be deleted. Record a cancel transaction instead.';
  end if;
  return old;
end;
$$;

create or replace function public.purge_old_data_rpc(
  p_retention_days integer default 30
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_cutoff timestamptz := now() - make_interval(days => p_retention_days);
  v_cutoff_date date := (v_cutoff at time zone 'UTC')::date;
  v_tx_deleted integer := 0;
  v_exp_deleted integer := 0;
  v_logs_deleted integer := 0;
begin
  -- Detach self-references before purging old transactions
  update public.transactions
  set reference_tx_id = null
  where reference_tx_id in (
    select id from public.transactions where created_at < v_cutoff
  );

  delete from public.transactions where created_at < v_cutoff;
  get diagnostics v_tx_deleted = row_count;

  delete from public.cafe_expenses
  where expense_date < v_cutoff_date or created_at < v_cutoff;
  get diagnostics v_exp_deleted = row_count;

  delete from public.activity_logs where created_at < v_cutoff;
  get diagnostics v_logs_deleted = row_count;

  delete from public.otp_codes where created_at < v_cutoff;
  delete from public.idempotency_keys where created_at < v_cutoff;

  return jsonb_build_object(
    'transactionsRemoved', v_tx_deleted,
    'expensesRemoved', v_exp_deleted,
    'logsRemoved', v_logs_deleted,
    'cutoffIso', v_cutoff
  );
end;
$$;
