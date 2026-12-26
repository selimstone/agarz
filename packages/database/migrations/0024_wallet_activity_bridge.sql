BEGIN;

CREATE OR REPLACE FUNCTION private.capture_wallet_ledger_activity()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  INSERT INTO public.account_activity_log (
    actor_user_id,
    subject_user_id,
    action,
    target_type,
    target_id,
    outcome,
    source,
    before_state,
    after_state,
    metadata,
    created_at
  )
  VALUES (
    NEW.actor_user_id,
    NEW.user_id,
    'wallet.' || NEW.currency::text || '.' || NEW.entry_type::text,
    'wallet',
    NEW.user_id::text,
    'success',
    'wallet_ledger',
    NULL,
    jsonb_build_object(
      'currency', NEW.currency::text,
      'entryType', NEW.entry_type::text,
      'amount', NEW.amount,
      'balanceAfter', NEW.balance_after
    ),
    jsonb_build_object(
      'reason', NEW.reason,
      'referenceId', NEW.reference_id,
      'walletLedgerId', NEW.id,
      'metadata', NEW.metadata
    ),
    NEW.created_at
  );

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.capture_wallet_ledger_activity()
  FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION private.capture_wallet_ledger_activity() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION private.capture_wallet_ledger_activity() FROM authenticated';
  END IF;
END
$roles$;

DROP TRIGGER IF EXISTS wallet_ledger_to_account_activity
  ON public.wallet_ledger;
CREATE TRIGGER wallet_ledger_to_account_activity
  AFTER INSERT ON public.wallet_ledger
  FOR EACH ROW
  EXECUTE FUNCTION private.capture_wallet_ledger_activity();

COMMIT;
