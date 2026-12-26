BEGIN;

DO $block$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'users'
      AND column_name = 'email_verified_at'
  ) THEN
    ALTER TABLE users ADD COLUMN email_verified_at timestamptz;
    -- Existing accounts predate mandatory verification; preserve access for them.
    UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL;
  END IF;
END
$block$;

CREATE TABLE IF NOT EXISTS auth_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL UNIQUE,
  token_type varchar(32) NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_tokens_user_type_idx
  ON auth_tokens(user_id, token_type, created_at);
CREATE INDEX IF NOT EXISTS auth_tokens_expiry_idx
  ON auth_tokens(expires_at);

COMMIT;
