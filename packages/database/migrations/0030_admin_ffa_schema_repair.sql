BEGIN;
DO $roles$
BEGIN
 IF to_regclass('public.admin_roles') IS NOT NULL AND EXISTS(
  SELECT 1 FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid
  WHERE t.typname='admin_role' AND e.enumlabel='auditor'
 ) THEN
  DELETE FROM public.admin_roles WHERE role::text='auditor';
  ALTER TYPE public.admin_role RENAME TO admin_role_with_auditor;
  CREATE TYPE public.admin_role AS ENUM('owner','administrator','moderator','support');
  ALTER TABLE public.admin_roles ALTER COLUMN role TYPE public.admin_role USING role::text::public.admin_role;
  DROP TYPE public.admin_role_with_auditor;
 END IF;
END
$roles$;
CREATE TABLE IF NOT EXISTS public.match_rewards(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 match_id uuid NOT NULL UNIQUE REFERENCES public.matches(id) ON DELETE CASCADE,
 winner_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 amount_gold bigint NOT NULL CHECK(amount_gold>0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS match_rewards_winner_created_idx ON public.match_rewards(winner_user_id,created_at DESC);
ALTER TABLE public.match_rewards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.match_rewards FROM PUBLIC;
CREATE TABLE IF NOT EXISTS public.game_announcements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title varchar(120) NOT NULL CHECK(length(trim(title))>0),
 message varchar(2000) NOT NULL CHECK(length(trim(message))>0),
 is_published boolean NOT NULL DEFAULT false,
 starts_at timestamptz, ends_at timestamptz,
 created_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT game_announcements_valid_window CHECK(ends_at IS NULL OR starts_at IS NULL OR ends_at>starts_at)
);
CREATE INDEX IF NOT EXISTS game_announcements_published_window_idx ON public.game_announcements(is_published,starts_at,ends_at);
ALTER TABLE public.game_announcements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.game_announcements FROM PUBLIC;
DO $roles$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
  EXECUTE 'REVOKE ALL ON TABLE public.match_rewards FROM anon';
  EXECUTE 'REVOKE ALL ON TABLE public.game_announcements FROM anon';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
  EXECUTE 'REVOKE ALL ON TABLE public.match_rewards FROM authenticated';
  EXECUTE 'REVOKE ALL ON TABLE public.game_announcements FROM authenticated';
 END IF;
END
$roles$;
DO $audit$
BEGIN
 IF to_regclass('public.admin_audit_log') IS NOT NULL AND to_regclass('public.account_activity_log') IS NOT NULL THEN
  CREATE SCHEMA IF NOT EXISTS private;
  REVOKE ALL ON SCHEMA private FROM PUBLIC;
  CREATE OR REPLACE FUNCTION private.capture_admin_audit_log_activity()
  RETURNS trigger LANGUAGE plpgsql AS $function$
  DECLARE subject_id uuid;
  BEGIN
   subject_id:=NULL;
   IF NEW.target_type='user' AND NEW.target_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   THEN subject_id:=NEW.target_id::uuid; END IF;
   INSERT INTO public.account_activity_log(actor_user_id,subject_user_id,action,target_type,target_id,outcome,source,before_state,after_state,metadata,created_at)
   VALUES(NEW.actor_user_id,subject_id,'admin.'||NEW.action,NEW.target_type,NEW.target_id,'success','admin_audit_log',NEW.before_state,NEW.after_state,jsonb_strip_nulls(jsonb_build_object('reason',NEW.reason,'adminAuditLogId',NEW.id)),NEW.created_at);
   RETURN NEW;
  END;
  $function$;
  REVOKE ALL ON FUNCTION private.capture_admin_audit_log_activity() FROM PUBLIC;
  DROP TRIGGER IF EXISTS admin_audit_log_to_account_activity ON public.admin_audit_log;
  CREATE TRIGGER admin_audit_log_to_account_activity AFTER INSERT ON public.admin_audit_log FOR EACH ROW EXECUTE FUNCTION private.capture_admin_audit_log_activity();
 END IF;
END
$audit$;
UPDATE public.app_settings AS setting
SET value=jsonb_set(setting.value,'{rooms}',(
 SELECT jsonb_object_agg(room_key,CASE WHEN jsonb_typeof(room_value)='object' THEN room_value||jsonb_build_object('winnerRewardGold',50000) ELSE room_value END)
 FROM jsonb_each(COALESCE(setting.value->'rooms','{}'::jsonb)) AS rooms(room_key,room_value)
),true),updated_at=now()
WHERE setting.key='game_system' AND jsonb_typeof(setting.value->'rooms')='object';
COMMIT;
