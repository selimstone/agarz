BEGIN;

CREATE TABLE IF NOT EXISTS app_settings (
  key varchar(96) PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO app_settings (key, value)
VALUES (
  'game',
  '{"maintenanceMode":false,"chatEnabled":true,"maxPlayersPerRoom":100,"matchDurationMinutes":10}'::jsonb
)
ON CONFLICT (key) DO NOTHING;

COMMIT;
