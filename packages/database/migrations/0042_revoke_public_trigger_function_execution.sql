BEGIN;

REVOKE EXECUTE ON FUNCTION public.prevent_account_activity_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_admin_audit_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_chat_message_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_notification_content_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_report_evidence_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_ledger_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_mutation() FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_account_activity_mutation() FROM anon';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_admin_audit_mutation() FROM anon';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_chat_message_mutation() FROM anon';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_notification_content_mutation() FROM anon';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_report_evidence_mutation() FROM anon';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_ledger_mutation() FROM anon';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_mutation() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_account_activity_mutation() FROM authenticated';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_admin_audit_mutation() FROM authenticated';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_chat_message_mutation() FROM authenticated';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_notification_content_mutation() FROM authenticated';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_report_evidence_mutation() FROM authenticated';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_ledger_mutation() FROM authenticated';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_mutation() FROM authenticated';
  END IF;
END
$roles$;

COMMIT;
