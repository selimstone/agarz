-- Pin the trigger function to an empty search path.
-- All application objects referenced by the function are schema-qualified.
ALTER FUNCTION private.capture_admin_audit_log_activity()
  SET search_path = '';
