-- Isolated, explicitly synthetic site content for local development and UI QA.
-- Production player, clan, and match tables are never populated by this migration.
CREATE TABLE IF NOT EXISTS public.site_demo_content (
  id varchar(80) PRIMARY KEY,
  page_key varchar(24) NOT NULL CHECK (page_key IN ('hall', 'players', 'clans', 'records', 'updates')),
  sort_order integer NOT NULL CHECK (sort_order > 0),
  payload jsonb NOT NULL,
  is_test_data boolean NOT NULL DEFAULT true CHECK (is_test_data = true),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_demo_content_page_order_uidx UNIQUE (page_key, sort_order)
);

CREATE INDEX IF NOT EXISTS site_demo_content_page_idx
  ON public.site_demo_content(page_key, is_test_data);

DO LANGUAGE plpgsql 'BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ''anon'') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ''authenticated'') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END';
ALTER TABLE public.site_demo_content ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_demo_content FROM anon, authenticated;
GRANT SELECT ON TABLE public.site_demo_content TO anon, authenticated;
DROP POLICY IF EXISTS "Public can read isolated demo website content" ON public.site_demo_content;
CREATE POLICY "Public can read isolated demo website content"
  ON public.site_demo_content
  FOR SELECT
  TO anon, authenticated
  USING (is_test_data = true);

INSERT INTO public.site_demo_content (id, page_key, sort_order, payload, is_test_data)
VALUES
  ('demo-hall-ffa-1','hall',1,'{"server":"FFA-1","lastWinner":"TestOyuncu_01","recordHolder":"TestRekor_01","remainingSeconds":2140,"status":"TEST MAÇI"}'::jsonb,true),
  ('demo-hall-ffa-2','hall',2,'{"server":"FFA-2","lastWinner":"TestOyuncu_02","recordHolder":"TestRekor_02","remainingSeconds":1680,"status":"TEST MAÇI"}'::jsonb,true),
  ('demo-hall-ffa-3','hall',3,'{"server":"FFA-3","lastWinner":"TestOyuncu_03","recordHolder":"TestRekor_03","remainingSeconds":1325,"status":"TEST MAÇI"}'::jsonb,true),
  ('demo-hall-ffa-4','hall',4,'{"server":"FFA-4","lastWinner":"TestOyuncu_04","recordHolder":"TestRekor_04","remainingSeconds":905,"status":"TEST MAÇI"}'::jsonb,true),
  ('demo-hall-ffa-5','hall',5,'{"server":"FFA-5","lastWinner":"TestOyuncu_05","recordHolder":"TestRekor_05","remainingSeconds":420,"status":"TEST MAÇI"}'::jsonb,true),

  ('demo-player-01','players',1,'{"name":"TestOyuncu_01","wins":248,"bestScore":18240,"winRate":31.4,"profile":90001}'::jsonb,true),
  ('demo-player-02','players',2,'{"name":"TestOyuncu_02","wins":221,"bestScore":17420,"winRate":29.8,"profile":90002}'::jsonb,true),
  ('demo-player-03','players',3,'{"name":"TestOyuncu_03","wins":197,"bestScore":16980,"winRate":28.1,"profile":90003}'::jsonb,true),
  ('demo-player-04','players',4,'{"name":"TestOyuncu_04","wins":183,"bestScore":15860,"winRate":26.7,"profile":90004}'::jsonb,true),
  ('demo-player-05','players',5,'{"name":"TestOyuncu_05","wins":166,"bestScore":15220,"winRate":25.2,"profile":90005}'::jsonb,true),
  ('demo-player-06','players',6,'{"name":"TestOyuncu_06","wins":149,"bestScore":14710,"winRate":23.9,"profile":90006}'::jsonb,true),
  ('demo-player-07','players',7,'{"name":"TestOyuncu_07","wins":132,"bestScore":13980,"winRate":22.6,"profile":90007}'::jsonb,true),
  ('demo-player-08','players',8,'{"name":"TestOyuncu_08","wins":119,"bestScore":13250,"winRate":21.3,"profile":90008}'::jsonb,true),
  ('demo-player-09','players',9,'{"name":"TestOyuncu_09","wins":104,"bestScore":12880,"winRate":20.1,"profile":90009}'::jsonb,true),
  ('demo-player-10','players',10,'{"name":"TestOyuncu_10","wins":91,"bestScore":11940,"winRate":18.7,"profile":90010}'::jsonb,true),

  ('demo-clan-01','clans',1,'{"name":"TEST PHOENIX","tag":"TPX","wins":1284,"members":24,"winRate":36.2}'::jsonb,true),
  ('demo-clan-02','clans',2,'{"name":"TEST TITANS","tag":"TTN","wins":1168,"members":21,"winRate":34.8}'::jsonb,true),
  ('demo-clan-03','clans',3,'{"name":"TEST NOVA","tag":"NVA","wins":1042,"members":19,"winRate":33.1}'::jsonb,true),
  ('demo-clan-04','clans',4,'{"name":"TEST VORTEX","tag":"VTX","wins":936,"members":17,"winRate":31.4}'::jsonb,true),
  ('demo-clan-05','clans',5,'{"name":"TEST LEGENDS","tag":"LGD","wins":842,"members":16,"winRate":29.8}'::jsonb,true),
  ('demo-clan-06','clans',6,'{"name":"TEST SHADOW","tag":"SHD","wins":754,"members":14,"winRate":28.5}'::jsonb,true),
  ('demo-clan-07','clans',7,'{"name":"TEST COMETS","tag":"CMT","wins":668,"members":12,"winRate":26.7}'::jsonb,true),
  ('demo-clan-08','clans',8,'{"name":"TEST ORBIT","tag":"ORB","wins":591,"members":11,"winRate":25.1}'::jsonb,true),

  ('demo-record-01','records',1,'{"server":"FFA-3","player":"TestRekor_01","score":98420,"occurredAt":"2026-12-20T16:30:00Z"}'::jsonb,true),
  ('demo-record-02','records',2,'{"server":"FFA-1","player":"TestRekor_02","score":91280,"occurredAt":"2026-12-19T12:10:00Z"}'::jsonb,true),
  ('demo-record-03','records',3,'{"server":"FFA-4","player":"TestRekor_03","score":88740,"occurredAt":"2026-12-18T20:45:00Z"}'::jsonb,true),
  ('demo-record-04','records',4,'{"server":"FFA-2","player":"TestRekor_04","score":84310,"occurredAt":"2026-12-17T09:15:00Z"}'::jsonb,true),
  ('demo-record-05','records',5,'{"server":"FFA-5","player":"TestRekor_05","score":80650,"occurredAt":"2026-12-16T18:20:00Z"}'::jsonb,true),
  ('demo-record-06','records',6,'{"server":"FFA-3","player":"TestRekor_06","score":77920,"occurredAt":"2026-12-15T14:55:00Z"}'::jsonb,true),
  ('demo-record-07','records',7,'{"server":"FFA-1","player":"TestRekor_07","score":74280,"occurredAt":"2026-12-14T07:40:00Z"}'::jsonb,true),
  ('demo-record-08','records',8,'{"server":"FFA-4","player":"TestRekor_08","score":71890,"occurredAt":"2026-12-13T22:05:00Z"}'::jsonb,true),
  ('demo-record-09','records',9,'{"server":"FFA-2","player":"TestRekor_09","score":69420,"occurredAt":"2026-12-12T11:35:00Z"}'::jsonb,true),
  ('demo-record-10','records',10,'{"server":"FFA-5","player":"TestRekor_10","score":67110,"occurredAt":"2026-12-11T19:25:00Z"}'::jsonb,true),

  ('demo-update-01','updates',1,'{"version":"0.2.0","date":"2026-12-26","title":"Arayüz yenilemesi","description":"Ana lobi ve genel gezinme alanları yenilendi. Bu kayıt test içeriğidir.","category":"Arayüz"}'::jsonb,true),
  ('demo-update-02','updates',2,'{"version":"0.1.9","date":"2026-12-22","title":"Profil gizlilik ayarı","description":"Oyuncular profil görünürlüğünü hesap ekranından yönetebilir. Bu kayıt test içeriğidir.","category":"Hesap"}'::jsonb,true),
  ('demo-update-03','updates',3,'{"version":"0.1.8","date":"2026-12-19","title":"Admin paneli navigasyonu","description":"Yönetim alanına sabit yan menü ve yönetim bölümleri eklendi. Bu kayıt test içeriğidir.","category":"Yönetim"}'::jsonb,true),
  ('demo-update-04','updates',4,'{"version":"0.1.7","date":"2026-12-15","title":"Klan yönetimi","description":"Klan listeleme ve yönetici işlemleri için arayüz hazırlandı. Bu kayıt test içeriğidir.","category":"Topluluk"}'::jsonb,true),
  ('demo-update-05','updates',5,'{"version":"0.1.6","date":"2026-12-10","title":"Skin galerisi","description":"Yönetici kataloğu ve Gold ile içerik edinme akışı eklendi. Bu kayıt test içeriğidir.","category":"Market"}'::jsonb,true),
  ('demo-update-06','updates',6,'{"version":"0.1.5","date":"2026-12-05","title":"Hesap güvenliği","description":"E-posta doğrulama ve parola yenileme akışı geliştirildi. Bu kayıt test içeriğidir.","category":"Güvenlik"}'::jsonb,true)
ON CONFLICT (id) DO UPDATE
SET page_key = EXCLUDED.page_key,
    sort_order = EXCLUDED.sort_order,
    payload = EXCLUDED.payload,
    is_test_data = true,
    updated_at = now();
