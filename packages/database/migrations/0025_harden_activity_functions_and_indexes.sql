BEGIN;

-- Trigger code references tables with fully-qualified names. An empty
-- search_path prevents object-shadowing through writable schemas.
ALTER FUNCTION private.prevent_account_activity_log_mutation()
  SET search_path = '';
ALTER FUNCTION private.capture_admin_audit_log_activity()
  SET search_path = '';
ALTER FUNCTION private.capture_wallet_ledger_activity()
  SET search_path = '';

-- Cover the frequently used ownership/audit foreign-key lookup paths.
CREATE INDEX IF NOT EXISTS clans_owner_user_id_idx
  ON public.clans (owner_user_id);
CREATE INDEX IF NOT EXISTS wallet_ledger_actor_user_idx
  ON public.wallet_ledger (actor_user_id);

COMMIT;
