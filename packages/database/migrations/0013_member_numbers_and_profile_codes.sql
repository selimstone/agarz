-- Stable, gap-tolerant member numbering and independently editable public profile codes.
-- PostgreSQL sequences allocate unique values atomically under concurrent registrations.
CREATE SEQUENCE IF NOT EXISTS player_membership_number_seq AS bigint START WITH 1;
CREATE SEQUENCE IF NOT EXISTS player_profile_code_seq AS bigint START WITH 1;

ALTER TABLE player_profiles
  ADD COLUMN IF NOT EXISTS membership_number bigint,
  ADD COLUMN IF NOT EXISTS profile_code varchar(32),
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true;

WITH ordered_profiles AS (
  SELECT user_id, row_number() OVER (ORDER BY created_at ASC, user_id ASC) AS member_number
  FROM player_profiles
)
UPDATE player_profiles AS profile
SET membership_number = ordered_profiles.member_number
FROM ordered_profiles
WHERE profile.user_id = ordered_profiles.user_id
  AND profile.membership_number IS NULL;

WITH ordered_codes AS (
  SELECT user_id, row_number() OVER (ORDER BY created_at ASC, user_id ASC)::text AS code
  FROM player_profiles
)
UPDATE player_profiles AS profile
SET profile_code = ordered_codes.code
FROM ordered_codes
WHERE profile.user_id = ordered_codes.user_id
  AND profile.profile_code IS NULL;

SELECT setval(
  'player_membership_number_seq',
  GREATEST(COALESCE((SELECT MAX(membership_number) FROM player_profiles), 0) + 1, 1),
  false
);
SELECT setval(
  'player_profile_code_seq',
  GREATEST(COALESCE((SELECT MAX(profile_code::bigint) FROM player_profiles), 0) + 1, 1),
  false
);

ALTER TABLE player_profiles
  ALTER COLUMN membership_number SET DEFAULT nextval('player_membership_number_seq'),
  ALTER COLUMN membership_number SET NOT NULL,
  ALTER COLUMN profile_code SET DEFAULT nextval('player_profile_code_seq')::text,
  ALTER COLUMN profile_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS player_profiles_profile_code_uidx
  ON player_profiles(profile_code);
CREATE UNIQUE INDEX IF NOT EXISTS player_profiles_membership_number_uidx
  ON player_profiles(membership_number);
CREATE INDEX IF NOT EXISTS player_profiles_public_name_idx
  ON player_profiles(public_name);
