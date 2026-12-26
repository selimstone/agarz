BEGIN;

ALTER TABLE tournament_games
  ADD COLUMN IF NOT EXISTS room_id varchar(80),
  ADD COLUMN IF NOT EXISTS match_id uuid REFERENCES matches(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS tournament_games_room_id_unique
  ON tournament_games(room_id) WHERE room_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS tournament_games_match_id_idx
  ON tournament_games(match_id) WHERE match_id IS NOT NULL;

COMMIT;
