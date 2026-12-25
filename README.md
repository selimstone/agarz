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

```bash
corepack enable
pnpm install
cp .env.example .env
docker compose up -d
pnpm dev
```

- Web uygulaması: http://localhost:3000
- Oyun sunucusu: ws://localhost:4000
- Veritabanı: PostgreSQL (Docker Compose)
- Sağlık kontrolü: http://localhost:4000/health

Web istemcisinin gerçek oyuna bağlanması için oyun sunucusu çalışıyor olmalıdır. Bu erken sürüm misafir bağlantısı kullanır; kalıcı hesap ve kimlik doğrulama henüz eklenmemiştir. PostgreSQL şeması ve atomik Gold ledger servislerinin ilk taslağı eklendi; migration henüz üretilip uygulanmadı.

## Doğrulama

```bash
pnpm typecheck
pnpm test
pnpm build
```

İki bağımsız WebSocket istemcisinin aynı FFA odasında göründüğünü kontrol eden smoke test: `pnpm --filter @agarz/game-server smoke:multiplayer` (önce `pnpm dev` çalışıyor olmalıdır). CI workflow bu komutları GitHub Actions üzerinde çalıştırmak üzere tanımlanmıştır. Workflow sonuçları alınmadan testlerin başarılı olduğu iddia edilmez.

Dockerfile'lar repository kökünden build context verilerek kullanılmalıdır:
```bash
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
