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

Teknik kararların gerekçeleri ve servis sınırları [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) içinde tutulur. Agarz.com üzerinde doğrulanan gözlemler ve belirsiz kalan noktalar [docs/RESEARCH.md](docs/RESEARCH.md) içindedir.

## Repository yapısı

```
apps/
  web/              # Web sitesi, oyun istemcisi ve admin UI
  game-server/      # Authoritative real-time game server
packages/
  game-core/        # Deterministic game rules and simulation
  protocol/         # Versioned client/server messages
  database/         # Schema and persistence adapters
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

Bu repository'nin ilk altyapı commit'inde uygulama paketleri henüz oluşturulmamıştır. Çalıştırılabilir geliştirme komutları, web ve game-server paketleri eklendikten sonra bu bölüme eklenecektir.

```bash
corepack enable
pnpm install
cp .env.example .env
docker compose up -d
```

## Güvenlik

- Gerçek sırlar commit edilmez; yalnızca `.env.example` örnek değişkenleri içerir.
- İstemci hiçbir zaman skor, kütle, Gold veya admin yetkisi için güvenilir kaynak değildir.
- Admin işlemleri sunucu tarafında yetkilendirilir ve audit log'a yazılır.
- Kullanıcı girdileri doğrulanır, rate limit ve mesaj boyutu sınırları uygulanır.

## Geliştirme ilkesi

Her özellik için uygulama, test ve doğrulama kanıtı aranır. Mock veya yerel botlarla yapılan testler gerçek internet multiplayer testi olarak raporlanmaz. Production deploy ve ölçek testleri ayrıca doğrulanır.
