# AGARZ

Gerçek zamanlı, çok oyunculu hücre oyunu.

## Gereksinimler

- Node.js 22+
- pnpm 9.15+
- Docker Desktop

## Kurulum

```powershell
git clone https://github.com/selimstone/agarz.git
cd agarz
pnpm install
Copy-Item .env.example .env
```

`.env` içindeki veritabanı, Redis ve uygulama ayarlarını doldur.

## Çalıştırma

```powershell
docker compose up -d postgres redis
pnpm dev
```

Web: http://localhost:3000  
Yönetici: http://localhost:3000/tr/admin/giris

## Kontroller

```powershell
pnpm typecheck
pnpm test
pnpm build
```

## Teknoloji

Next.js · TypeScript · WebSocket · PostgreSQL · Drizzle · Redis

## Güvenlik

Gizli anahtarları ve parolaları `.env` içinde tut. Bu dosyayı Git'e ekleme.
