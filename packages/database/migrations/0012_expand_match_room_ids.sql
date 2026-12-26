BEGIN;

ALTER TABLE matches
  ALTER COLUMN room_id TYPE varchar(80);

ALTER TABLE player_records
  ALTER COLUMN room_id TYPE varchar(80);

COMMIT;
