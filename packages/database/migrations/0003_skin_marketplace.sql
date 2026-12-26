BEGIN;

ALTER TABLE skins
  ADD COLUMN IF NOT EXISTS price_gold bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS skin_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  skin_id uuid NOT NULL REFERENCES skins(id) ON DELETE RESTRICT,
  buyer_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  price_gold bigint NOT NULL CHECK (price_gold > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS skin_purchases_buyer_created_idx
  ON skin_purchases(buyer_user_id, created_at);
CREATE INDEX IF NOT EXISTS skin_purchases_seller_created_idx
  ON skin_purchases(seller_user_id, created_at);

COMMIT;
