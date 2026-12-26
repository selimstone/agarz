BEGIN;

CREATE TABLE IF NOT EXISTS gold_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bundle_id varchar(64) NOT NULL,
  gold_amount bigint NOT NULL CHECK (gold_amount > 0),
  amount_kurus integer NOT NULL CHECK (amount_kurus > 0),
  currency varchar(3) NOT NULL DEFAULT 'TRY',
  conversation_id varchar(80) NOT NULL UNIQUE,
  provider_token varchar(128) UNIQUE,
  provider_payment_id varchar(80) UNIQUE,
  status varchar(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'reviewing', 'paid', 'failed')),
  failure_reason varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS gold_payments_user_created_idx
  ON gold_payments(user_id, created_at);

COMMIT;
