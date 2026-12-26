BEGIN;

-- The Storage schema exists in Supabase. The guard keeps local PostgreSQL CI
-- independent from Supabase-managed schemas.
DO $storage$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    EXECUTE $insert$
      INSERT INTO storage.buckets (
        id, name, public, file_size_limit, allowed_mime_types
      )
      VALUES (
        'profile-avatars',
        'profile-avatars',
        false,
        5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp']
      )
      ON CONFLICT (id) DO UPDATE SET
        public = false,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types
    $insert$;
  END IF;
END
$storage$;

COMMIT;
