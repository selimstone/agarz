# AGARZ REPLICA

AgarZ'den ilham alan, özgün marka varlıkları kullanan, gerçek zamanlı ve sunucu-otoriteli hücre tabanlı multiplayer oyun projesi.

> **Durum:** Erken geliştirme aşaması. Bu repository henüz çalışan bir oyun veya production servisi içermez. Özellikler doğrulanıp test edilmeden tamamlandı olarak işaretlenmeyecektir.

## Hedefler

- Gerçek WebSocket multiplayer ve sunucu-otoriteli simülasyon
- Canvas tabanlı, masaüstü ve mobil uyumlu oyun istemcisi
- Hücre hareketi, yem, rakip tüketme, split, eject ve virüs mekaniği
- Oda/region yönetimi, leaderboard ve gözlemci modu
- Hesaplar, oyuncu profilleri, skinler, Gold ekonomisi ve sohbet
- Yetki kontrollü, denetlenebilir admin paneli
- Otomatik testler, güvenli yapılandırma ve Docker tabanlı yerel geliştirme

## Teknoloji yaklaşımı

- Web: Next.js + React + TypeScript
- Game server: Node.js + TypeScript + WebSocket
- Shared domain/protocol: TypeScript workspace packages
- Persistence: PostgreSQL
- Ephemeral state / coordination: Redis
- Local infrastructure: Docker Compose
- Package manager: pnpm workspaces

Teknik kararların gerekçeleri ve servis sınırları [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) içinde tutulur. Agarz.com üzerinde doğrulanan gözlemler ve belirsiz kalan noktalar [docs/RESEARCH.md](docs/RESEARCH.md) içindedir. Windows üzerinde kurulum, admin hesabı oluşturma ve yerel multiplayer testleri için [docs/LOCAL_TESTING.md](docs/LOCAL_TESTING.md) rehberini kullan.

## Repository yapısı

```
apps/
  web/              # Web sitesi, oyun istemcisi ve admin UI
  game-server/      # Authoritative real-time game server
packages/
  game-core/        # Deterministic game rules and simulation
  protocol/         # Versioned client/server messages
  database/         # PostgreSQL schema, wallet ledger and persistence
docs/
  ARCHITECTURE.md
  RESEARCH.md
  ROADMAP.md
```

## Gereksinimler

- Node.js 22+
- pnpm 9+
- Docker ve Docker Compose

## Yerel kurulum

1. Node.js 22+, pnpm 9+ ve Docker Desktop kur.
2. Ortam dosyasını oluştur:
   ```powershell
   Copy-Item .env.example .env
   ```
3. `.env` içindeki `GAME_TICKET_SECRET` değerini rastgele ve en az 32 byte uzunluğunda bir değerle değiştir. Örnek üretim komutu:
   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```
   `ADMIN_OWNER_EMAIL` alanına ilk ana yönetici olacak hesabın e-posta adresini yaz.
4. Servisleri başlat ve veritabanı şemasını uygula:
   ```powershell
   corepack enable
   pnpm install
   docker compose up -d
   psql "postgresql://agarz:agarz_dev@localhost:5432/agarz" -f packages/database/migrations/0001_initial.sql
   ```
   `psql` kurulu değilse migration SQL dosyasını PostgreSQL Docker container'ına aktar:
   ```powershell
   Get-Content .\packages\database\migrations\0001_initial.sql | docker compose exec -T postgres psql -U agarz -d agarz
   ```
5. Uygulamaları başlat:
   ```powershell
   pnpm dev
   ```

- Web: http://localhost:3000
- Oyun istemcisi: http://localhost:3000/play
- Hesap ekranı: http://localhost:3000/account
- Admin paneli: http://localhost:3000/admin
- Oyun sunucusu: ws://localhost:4000
- Sağlık kontrolü: http://localhost:4000/health

### İlk yönetici hesabı

1. `/account` sayfasından `.env` içindeki `ADMIN_OWNER_EMAIL` ile eşleşen hesabı kaydet.
2. Ayrı bir PowerShell penceresinde repository kökünde çalıştır:
   ```powershell
   pnpm admin:bootstrap
   ```
3. `/admin` sayfasından yönetim panelini aç.

Bootstrap komutu yalnızca henüz bir `owner` rolü yoksa ilk yönetici rolünü verir. Mevcut owner rolünü başka hesaba devretmez.

### Yerel doğrulama

```powershell
pnpm typecheck
pnpm test
pnpm build
```

İki bağımsız WebSocket istemcisinin aynı FFA odasına bağlandığını kontrol etmek için önce `pnpm dev` açıkken ikinci terminalde:
```powershell
pnpm --filter @agarz/game-server smoke:multiplayer
```

CI workflow bu komutları GitHub Actions üzerinde çalıştırmak üzere tanımlanmıştır. Sonuç alınmadan testlerin başarılı olduğu iddia edilmez.

Dockerfile'lar repository kökünden build context verilerek kullanılmalıdır:
```powershell
docker build -f apps/game-server/Dockerfile -t agarz-game-server .
docker build -f apps/web/Dockerfile -t agarz-web .
```

## Güvenlik

- Gerçek sırlar commit edilmez; yalnızca `.env.example` örnek değişkenleri içerir.
- İstemci hiçbir zaman skor, kütle, Gold veya admin yetkisi için güvenilir kaynak değildir.
- Admin işlemleri sunucu tarafında yetkilendirilir ve audit log'a yazılır.
- Kullanıcı girdileri doğrulanır, rate limit ve mesaj boyutu sınırları uygulanır.

## Geliştirme ilkesi

Her özellik için uygulama, test ve doğrulama kanıtı aranır. Mock veya yerel botlarla yapılan testler gerçek internet multiplayer testi olarak raporlanmaz. Production deploy ve ölçek testleri ayrıca doğrulanır.
