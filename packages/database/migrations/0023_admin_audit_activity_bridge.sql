BEGIN;

-- Keep historical actor/subject UUIDs even if a user account is later deleted.
-- This preserves append-only audit evidence without changing user-table deletes.
ALTER TABLE public.account_activity_log
  DROP CONSTRAINT IF EXISTS account_activity_log_actor_user_id_fkey,
  DROP CONSTRAINT IF EXISTS account_activity_log_subject_user_id_fkey;

CREATE OR REPLACE FUNCTION private.capture_admin_audit_log_activity()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  subject_id uuid;
BEGIN
  subject_id := NULL;
  IF NEW.target_type = 'user'
    AND NEW.target_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  THEN
    subject_id := NEW.target_id::uuid;
  END IF;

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
    subject_id,
    'admin.' || NEW.action,
    NEW.target_type,
    NEW.target_id,
    'success',
    'admin_audit_log',
    NEW.before_state,
    NEW.after_state,
    jsonb_strip_nulls(
      jsonb_build_object(
        'reason', NEW.reason,
        'adminAuditLogId', NEW.id
      )
    ),
    NEW.created_at
  );

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.capture_admin_audit_log_activity()
  FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION private.capture_admin_audit_log_activity() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION private.capture_admin_audit_log_activity() FROM authenticated';
  END IF;
END
$roles$;

DROP TRIGGER IF EXISTS admin_audit_log_to_account_activity
  ON public.admin_audit_log;
CREATE TRIGGER admin_audit_log_to_account_activity
  AFTER INSERT ON public.admin_audit_log
  FOR EACH ROW
  EXECUTE FUNCTION private.capture_admin_audit_log_activity();

COMMIT;
