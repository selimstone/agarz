BEGIN;

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS evidence_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS evidence_captured_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS closed_without_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS close_reason varchar(160),
  ADD COLUMN IF NOT EXISTS close_note varchar(2000),
  ADD COLUMN IF NOT EXISTS idempotency_key varchar(64);

CREATE UNIQUE INDEX IF NOT EXISTS reports_reporter_idempotency_uidx
  ON public.reports (reporter_user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS reports_target_user_id_idx
  ON public.reports (target_user_id)
  WHERE target_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS reports_reviewed_by_user_id_idx
  ON public.reports (reviewed_by_user_id)
  WHERE reviewed_by_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL UNIQUE,
  sender_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  sender_membership_number bigint,
  sender_name varchar(24) NOT NULL,
  channel varchar(16) NOT NULL CHECK (channel IN ('general', 'team', 'clan')),
  room_id varchar(80) NOT NULL,
  team_id varchar(80),
  clan_tag varchar(16),
  message varchar(600) NOT NULL,
  sent_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_sender_sent_idx
  ON public.chat_messages (sender_user_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS chat_messages_room_channel_sent_idx
  ON public.chat_messages (room_id, channel, sent_at DESC);

CREATE TABLE IF NOT EXISTS public.report_gold_penalties (
  report_id uuid PRIMARY KEY REFERENCES public.reports(id) ON DELETE RESTRICT,
  target_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  ledger_id uuid NOT NULL UNIQUE REFERENCES public.wallet_ledger(id) ON DELETE RESTRICT,
  amount bigint NOT NULL CHECK (amount > 0),
  balance_before bigint NOT NULL CHECK (balance_before >= 0),
  balance_after bigint NOT NULL CHECK (balance_after >= 0 AND balance_after = balance_before - amount),
  reason varchar(500) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS report_gold_penalties_target_created_idx
  ON public.report_gold_penalties (target_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS report_gold_penalties_actor_user_id_idx
  ON public.report_gold_penalties (actor_user_id);

CREATE TABLE IF NOT EXISTS public.report_gold_penalty_refunds (
  report_id uuid PRIMARY KEY REFERENCES public.report_gold_penalties(report_id) ON DELETE RESTRICT,
  target_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  ledger_id uuid NOT NULL UNIQUE REFERENCES public.wallet_ledger(id) ON DELETE RESTRICT,
  amount bigint NOT NULL CHECK (amount > 0),
  balance_before bigint NOT NULL CHECK (balance_before >= 0),
  balance_after bigint NOT NULL CHECK (balance_after = balance_before + amount),
  reason varchar(500) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS report_gold_penalty_refunds_target_created_idx
  ON public.report_gold_penalty_refunds (target_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS report_gold_penalty_refunds_actor_user_id_idx
  ON public.report_gold_penalty_refunds (actor_user_id);

CREATE TABLE IF NOT EXISTS public.player_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type varchar(48) NOT NULL,
  title varchar(160) NOT NULL,
  message varchar(1000) NOT NULL,
  source_ref varchar(160) NOT NULL UNIQUE,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  shown_at timestamptz,
  read_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS player_notifications_user_created_idx
  ON public.player_notifications (user_id, created_at DESC);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_gold_penalties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_gold_penalty_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.chat_messages, public.report_gold_penalties, public.report_gold_penalty_refunds, public.player_notifications FROM PUBLIC;
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.chat_messages, public.report_gold_penalties, public.report_gold_penalty_refunds, public.player_notifications FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.chat_messages, public.report_gold_penalties, public.report_gold_penalty_refunds, public.player_notifications FROM authenticated';
  END IF;
END
$roles$;

CREATE OR REPLACE FUNCTION public.prevent_report_evidence_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.evidence_snapshot IS DISTINCT FROM NEW.evidence_snapshot
     OR OLD.evidence_captured_at IS DISTINCT FROM NEW.evidence_captured_at THEN
    RAISE EXCEPTION 'Report evidence snapshots are immutable';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS reports_evidence_immutable ON public.reports;
CREATE TRIGGER reports_evidence_immutable
  BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.prevent_report_evidence_mutation();

CREATE OR REPLACE FUNCTION public.prevent_admin_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Admin audit records are immutable';
END;
$$;
DROP TRIGGER IF EXISTS admin_audit_log_immutable ON public.admin_audit_log;
CREATE TRIGGER admin_audit_log_immutable
  BEFORE UPDATE OR DELETE ON public.admin_audit_log
  FOR EACH ROW EXECUTE FUNCTION public.prevent_admin_audit_mutation();

CREATE OR REPLACE FUNCTION public.prevent_account_activity_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Account activity records are immutable';
END;
$$;
DROP TRIGGER IF EXISTS account_activity_log_immutable ON public.account_activity_log;
CREATE TRIGGER account_activity_log_immutable
  BEFORE UPDATE OR DELETE ON public.account_activity_log
  FOR EACH ROW EXECUTE FUNCTION public.prevent_account_activity_mutation();

CREATE OR REPLACE FUNCTION public.prevent_report_penalty_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Report Gold penalty records are immutable';
END;
$$;
CREATE OR REPLACE FUNCTION public.prevent_report_penalty_ledger_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.metadata->>'source' IN ('report_gold_penalty', 'report_gold_penalty_refund') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Report Gold ledger records are immutable';
    END IF;
    IF (to_jsonb(NEW) - 'actor_user_id') IS DISTINCT FROM
       (to_jsonb(OLD) - 'actor_user_id')
       OR (
         OLD.actor_user_id IS DISTINCT FROM NEW.actor_user_id
         AND NEW.actor_user_id IS NOT NULL
       ) THEN
      RAISE EXCEPTION 'Report Gold ledger records are immutable';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS report_gold_ledger_immutable ON public.wallet_ledger;
CREATE TRIGGER report_gold_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION public.prevent_report_penalty_ledger_mutation();

DROP TRIGGER IF EXISTS report_gold_penalties_immutable ON public.report_gold_penalties;
CREATE TRIGGER report_gold_penalties_immutable
  BEFORE UPDATE OR DELETE ON public.report_gold_penalties
  FOR EACH ROW EXECUTE FUNCTION public.prevent_report_penalty_mutation();

DROP TRIGGER IF EXISTS report_gold_penalty_refunds_immutable ON public.report_gold_penalty_refunds;
CREATE TRIGGER report_gold_penalty_refunds_immutable
  BEFORE UPDATE OR DELETE ON public.report_gold_penalty_refunds
  FOR EACH ROW EXECUTE FUNCTION public.prevent_report_penalty_mutation();

CREATE OR REPLACE FUNCTION public.prevent_chat_message_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Chat evidence records are immutable';
  END IF;
  -- Account deletion may null the optional sender FK; message content and
  -- all evidence metadata remain immutable.
  IF (to_jsonb(NEW) - 'sender_user_id') IS DISTINCT FROM
     (to_jsonb(OLD) - 'sender_user_id') THEN
    RAISE EXCEPTION 'Chat evidence records are immutable';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS chat_messages_immutable ON public.chat_messages;
CREATE TRIGGER chat_messages_immutable
  BEFORE UPDATE OR DELETE ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.prevent_chat_message_mutation();

CREATE OR REPLACE FUNCTION public.prevent_notification_content_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (to_jsonb(NEW) - ARRAY['shown_at', 'read_at', 'closed_at']) IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['shown_at', 'read_at', 'closed_at']) THEN
    RAISE EXCEPTION 'Player notification content is immutable';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS player_notifications_content_immutable ON public.player_notifications;
CREATE TRIGGER player_notifications_content_immutable
  BEFORE UPDATE ON public.player_notifications
  FOR EACH ROW EXECUTE FUNCTION public.prevent_notification_content_mutation();

COMMIT;
