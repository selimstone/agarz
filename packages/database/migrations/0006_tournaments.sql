BEGIN;

DO $block$ BEGIN
  CREATE TYPE tournament_status AS ENUM ('registration', 'running', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $block$;

DO $block$ BEGIN
  CREATE TYPE tournament_game_status AS ENUM ('pending', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $block$;

CREATE TABLE IF NOT EXISTS tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80) NOT NULL,
  description varchar(1000) NOT NULL DEFAULT '',
  status tournament_status NOT NULL DEFAULT 'registration',
  capacity integer NOT NULL CHECK (capacity >= 4 AND capacity <= 64),
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  starts_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tournaments_status_created_idx
  ON tournaments(status, created_at);

CREATE TABLE IF NOT EXISTS tournament_entrants (
  tournament_id uuid NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seed integer,
  joined_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tournament_entrants_pk PRIMARY KEY (tournament_id, user_id)
);
CREATE INDEX IF NOT EXISTS tournament_entrants_user_idx
  ON tournament_entrants(user_id, joined_at);

CREATE TABLE IF NOT EXISTS tournament_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round_number integer NOT NULL CHECK (round_number > 0),
  match_number integer NOT NULL CHECK (match_number > 0),
  player_one_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  player_two_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  winner_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status tournament_game_status NOT NULL DEFAULT 'pending',
  played_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tournament_games_tournament_round_idx
  ON tournament_games(tournament_id, round_number, match_number);

COMMIT;
