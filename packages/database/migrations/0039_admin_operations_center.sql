CREATE TYPE record_review_status AS ENUM ('pending', 'verified', 'void');
CREATE TYPE admin_alert_severity AS ENUM ('critical', 'warning', 'info');
CREATE TYPE admin_alert_status AS ENUM ('active', 'resolved');

ALTER TABLE player_records
  ADD COLUMN review_status record_review_status NOT NULL DEFAULT 'verified',
  ADD COLUMN review_note varchar(500),
  ADD COLUMN reviewed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN reviewed_at timestamptz;

CREATE INDEX player_records_review_created_idx
  ON player_records (review_status, created_at DESC);

CREATE TABLE admin_report_workflow (
  report_id uuid PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  assigned_to_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  priority varchar(16) NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  internal_note varchar(4000),
  updated_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_report_workflow_assignee_idx
  ON admin_report_workflow (assigned_to_user_id, updated_at DESC);

CREATE TABLE admin_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_key varchar(160) NOT NULL UNIQUE,
  category varchar(48) NOT NULL,
  severity admin_alert_severity NOT NULL,
  title varchar(160) NOT NULL,
  message varchar(1000) NOT NULL,
  target_type varchar(64),
  target_id varchar(120),
  status admin_alert_status NOT NULL DEFAULT 'active',
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_alerts_status_last_seen_idx ON admin_alerts (status, last_seen_at DESC);
CREATE INDEX admin_alerts_category_created_idx ON admin_alerts (category, created_at DESC);

-- These admin-only tables are not directly exposed to client roles.
ALTER TABLE admin_report_workflow ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_alerts ENABLE ROW LEVEL SECURITY;
DO $admin_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE admin_report_workflow, admin_alerts FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE admin_report_workflow, admin_alerts FROM authenticated';
  END IF;
END
$admin_roles$;
