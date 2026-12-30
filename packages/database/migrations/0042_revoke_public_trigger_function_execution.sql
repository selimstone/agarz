BEGIN;

REVOKE EXECUTE ON FUNCTION public.prevent_account_activity_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_admin_audit_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_chat_message_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_notification_content_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_report_evidence_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_ledger_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_mutation() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.prevent_account_activity_mutation() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_admin_audit_mutation() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_chat_message_mutation() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_notification_content_mutation() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_report_evidence_mutation() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_ledger_mutation() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_report_penalty_mutation() FROM anon, authenticated;

COMMIT;
