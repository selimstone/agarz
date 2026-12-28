ALTER TABLE name_ownerships
  ADD COLUMN sort_order integer NOT NULL DEFAULT 0;

WITH ranked_names AS (
  SELECT
    id,
    (
      ROW_NUMBER() OVER (
        PARTITION BY owner_user_id
        ORDER BY created_at DESC, id DESC
      ) - 1
    )::integer AS sort_order
  FROM name_ownerships
  WHERE owner_user_id IS NOT NULL
)
UPDATE name_ownerships AS names
SET sort_order = ranked_names.sort_order
FROM ranked_names
WHERE names.id = ranked_names.id;

CREATE INDEX name_ownerships_owner_sort_idx
  ON name_ownerships (owner_user_id, sort_order, created_at DESC);
