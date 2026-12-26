BEGIN;

CREATE TABLE IF NOT EXISTS public.site_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(160) NOT NULL,
  content varchar(8000) NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  is_published boolean NOT NULL DEFAULT true,
  created_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS site_updates_published_idx
  ON public.site_updates (is_published, published_at DESC);

ALTER TABLE public.site_updates ENABLE ROW LEVEL SECURITY;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.site_updates FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.site_updates FROM authenticated';
  END IF;
END
$roles$;

INSERT INTO public.site_updates (title, content, published_at, is_published)
SELECT
  'Profil, klan ve isim sahipliği sistemleri',
  'Üyelik numarasıyla profil sayfaları, kayıtlı isim sahipliği, klan üyelikleri ve profil görseli yönetimi eklendi.',
  now(),
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.site_updates
  WHERE title = 'Profil, klan ve isim sahipliği sistemleri'
);

INSERT INTO public.site_updates (title, content, published_at, is_published)
SELECT
  'Gerçek galibiyet ve FFA rekor kayıtları',
  'En iyi oyuncular, en iyi klanlar ve FFA oda rekorları tamamlanmış maçlardan alınan gerçek galibiyet ve skor kayıtlarıyla çalışacak şekilde geliştirildi.',
  now(),
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.site_updates
  WHERE title = 'Gerçek galibiyet ve FFA rekor kayıtları'
);

INSERT INTO public.site_updates (title, content, published_at, is_published)
SELECT
  'Oyun sunucusu ve hesap güvenliği iyileştirmeleri',
  'Oyun bağlantısı yeniden kurma desteği, isim sahipliği doğrulaması, onaylı skin erişimi ve yönetim API rol kontrolleri güçlendirildi.',
  now(),
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.site_updates
  WHERE title = 'Oyun sunucusu ve hesap güvenliği iyileştirmeleri'
);

COMMIT;
