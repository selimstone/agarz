# AGARZ REPLICA

AgarZ tarzı hücre tabanlı gerçek zamanlı çok oyunculu oyun deneyimini temel alan, özgün kod ve marka varlıklarıyla geliştirilen web oyunu.

> **Durum:** Proje aktif geliştirme ve CI doğrulamasındadır. Bu depo; WebSocket oyun sunucusu, hesaplar, admin/moderasyon, klanlar, sohbet, Gold/skin pazarı, maç kayıtları, replay ve turnuva sistemlerinin kodunu içerir. Gerçek yerel Docker/tarayıcı multiplayer testi ve production yük testi ayrıca yapılmalıdır. Tamamlanmamış entegrasyonlar aşağıda açıkça belirtilmiştir.

## Özellikler

- **Canlı arena:** Sunucu-otoriteli WebSocket odaları, hareket, yem, rakip tüketme, bölünme, kütle fırlatma, virüsler, respawn, minimap ve skor tablosu.
- **İzleyici ve replay:** Salt okunur izleyici bağlantısı, oyuncu takip kamerası, periyodik maç kareleri ve replay oynatıcı.
- **Hesap ve moderasyon:** Kayıt/giriş, oturumlar, oyun bileti doğrulaması, ban/suspension kontrolleri, oyuncu raporları ve denetim kayıtları.
- **Yetkili paneli:** Owner, Administrator, Moderator, Support ve Auditor rollerine göre kısıtlanan kullanıcı/rapor/skin yönetimi; Owner/Administrator için Gold bakiyesi ve oyun ayarları.
- **Team ve Clan:** Ayrı 12 saatlik Team kodu, 8 kişilik Team, Clan oluşturma/katılma/liderlik; Team oyuncuları sarı, Clan arkadaşları koyu mavi gösterilir. Everyone/Team/Clan sohbet kanalları bağımsızdır.
- **Gold ve skin pazarı:** Cüzdan defteri, admin kontrollü bakiye ayarlaması, moderasyon onaylı skin ilanı, atomik Gold transferi ve oyun hücresinde skin gösterimi.
- **Kalıcı maç verileri:** Zamanlı maçlar, oyuncuların maç içindeki en yüksek puanları, global sıralama ve kişisel maç geçmişi.
- **Turnuvalar:** Kayıt, her eşleşme için özel WebSocket odası, oyun sunucusundan otomatik sonuç ve tek eleme bracket ilerlemesi.
- **Sağlık ve ayarlar:** Yetkilendirilmiş sistem sağlık ekranı, PostgreSQL/oyun sunucusu/Redis durumu ve veritabanında saklanan canlı oyun ayarları.

## Teknoloji

- Next.js, React ve TypeScript
- Node.js, WebSocket ve paylaşılan TypeScript oyun çekirdeği
- PostgreSQL + Drizzle ORM
- Redis: tek kullanımlık oyun bileti, sohbet Pub/Sub ve oda başına lease tabanlı game-server sahipliği
- pnpm workspace ve Docker Compose

## Repository yapısı

```text
apps/
  web/              Next.js sitesi, oyun istemcisi, API'ler ve admin UI
  game-server/      Authoritative WebSocket oyun sunucusu
packages/
  game-core/        Oyun kuralları ve simülasyon
  protocol/         İstemci/sunucu mesaj şemaları
  database/         PostgreSQL şeması, migration ve cüzdan işlemleri
docs/
  ARCHITECTURE.md
  RESEARCH.md
  ROADMAP.md
  LOCAL_TESTING.md
```

## Gereksinimler

- Node.js 22+
- pnpm 9.15.0
- Docker Desktop ve Docker Compose

## Yerel kurulum (Windows / PowerShell)

1. Repository'yi klonla ve proje klasörüne gir:
   ```powershell
   git clone https://github.com/selimstone/agarz.git C:\Projeler\agarz
   cd C:\Projeler\agarz
   ```
2. Ortam dosyasını hazırla:
   ```powershell
   Copy-Item .env.example .env
   ```
   `.env` içindeki `GAME_TICKET_SECRET` değerini rastgele en az 32 byte'lık bir değerle değiştir. `POSTGRES_PASSWORD` değişirse `DATABASE_URL` içindeki parolayı da aynı değere güncelle.
3. Bağımlılıkları kur:
   ```powershell
   npm install --global pnpm@9.15.0
   pnpm install
   ```
4. PostgreSQL ve Redis'i başlat:
   ```powershell
   docker compose up -d postgres redis
   docker compose ps
   ```
5. Veritabanı migration'larını **sırasıyla** uygula. İlk kurulumda boş veritabanı için `0001_initial.sql` dosyasını; ardından `0002`–`0011` dosyalarını çalıştır. Mevcut veritabanında `0001_initial.sql` dosyasını tekrar çalıştırma. Tam PowerShell komutları ve migration notları için [Yerel test rehberini](docs/LOCAL_TESTING.md) kullan.
6. Owner hesabını kaydet ve rolü ata:
   ```powershell
   pnpm admin:bootstrap
   ```
   Önce `/account` sayfasından `.env` içindeki `ADMIN_OWNER_EMAIL` ile eşleşen hesabı oluştur. Owner rolü yalnızca bootstrap komutu ile ilk defa atanır.
7. Web ve oyun sunucusunu başlat:
   ```powershell
   pnpm dev
   ```

## Yerel adresler

| Bölüm                 | URL                                |
| --------------------- | ---------------------------------- |
| Ana sayfa             | http://localhost:3000              |
| Hesap                 | http://localhost:3000/account      |
| Oyun / İzleyici       | http://localhost:3000/play         |
| Klanlar               | http://localhost:3000/clans        |
| Teams                 | http://localhost:3000/teams        |
| Profil                | http://localhost:3000/profile      |
| Gold yükleme          | http://localhost:3000/wallet/topup |
| Skin Market           | http://localhost:3000/market       |
| Global leaderboard    | http://localhost:3000/leaderboard  |
| Maç geçmişi           | http://localhost:3000/history      |
| Replay                | http://localhost:3000/replays      |
| Turnuvalar            | http://localhost:3000/tournaments  |
| Yönetim paneli        | http://localhost:3000/admin        |
| Sağlık ekranı (admin) | http://localhost:3000/health       |
| Oyun sunucusu health  | http://localhost:4000/health       |

## Kontroller

Repository kökünde:

```powershell
pnpm typecheck
pnpm test
pnpm build
```

İki ayrı guest WebSocket istemcisiyle temel multiplayer smoke testi:

```powershell
pnpm --filter @agarz/game-server smoke:multiplayer
```

Bu smoke testi iki oyuncunun aynı FFA odasına bağlanmasını, genel sohbet dağıtımını, salt okunur izleyiciyi ve tek kullanımlık bilet tekrar kullanımının reddedilmesini doğrular. İki gerçek tarayıcı profili, Docker servisleri, moderasyon rolleri, replay ve turnuva akışları için [Windows yerel test rehberini](docs/LOCAL_TESTING.md) takip et.

## Açık entegrasyon sınırları

- Gerçek Gold yükleme iyzico Checkout Form üzerinden hazırdır; `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, HTTPS callback ve `GOLD_PACKAGES_JSON` yapılandırılmadan gerçek ödeme başlatılmaz.
- E-posta doğrulaması ve tek kullanımlık parola kurtarma Resend üzerinden çalışır; `RESEND_API_KEY` ve `AUTH_EMAIL_FROM` gerekir.
- Turnuva maçları özel WebSocket odalarına yönlendirilir; süre tamamlandığında oyun sunucusu sonucu kaydeder ve sonraki turu üretir.
- Takım ve klan üyelikleri ayrıdır; oyuncu Team ve Clan ilişkisini ayrı hücre/minimap/sohbet kapsamıyla görür.
- Redis, ticket tekilleştirme, chat yayını ve tekil oda lease sahipliği için entegredir. Production failover/soak testleri ayrıca çalıştırılmalıdır.
- Replay, beş saniyede bir alınan sınırlı durum karelerini oynatır; tam video kaydı değildir.

## Güvenlik ve veri koruma

- Gerçek sırlar `.env` içinde tutulur ve repository'ye gönderilmez.
- İstemci kaynaklı skor, Gold, oyun durumu veya admin yetkisi güvenilir kabul edilmez.
- Moderasyon, rol, Gold ve yönetim işlemleri sunucu tarafında doğrulanır ve denetim kaydına yazılır.
- Docker veritabanı ve Redis portları varsayılan olarak yalnızca `127.0.0.1` adresine açılır.
- Migration'lar eklemeli olacak şekilde tasarlanır; yerel veritabanı volume'unu silmek kurulum adımı değildir.
