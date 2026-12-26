BEGIN;

CREATE TABLE IF NOT EXISTS match_frames (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  frame_number integer NOT NULL CHECK (frame_number > 0),
  captured_at timestamptz NOT NULL DEFAULT now(),
  state jsonb NOT NULL,
  CONSTRAINT match_frames_match_frame_unique UNIQUE (match_id, frame_number)
);

CREATE INDEX IF NOT EXISTS match_frames_match_captured_idx
  ON match_frames(match_id, captured_at);

COMMIT;
