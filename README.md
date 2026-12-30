# AGARZ

AGARZ, sunucu otoriteli oyun mantığına sahip, gerçek zamanlı çok oyunculu bir
hücre oyunudur. Web uygulaması, oyun sunucusu ve ortak paketler tek bir
monorepo içinde geliştirilir.

## Özellikler

- Gerçek zamanlı FFA odaları ve WebSocket tabanlı oyun sunucusu.
- Hareket, bölünme, kütle fırlatma, yem, virüs ve yeniden doğma mekanikleri.
- Oyuncu hesapları, profiller, skin galerisi, klanlar ve sıralamalar.
- Maç kayıtları, tekrar izleme ve rol tabanlı yönetim paneli.

## Teknoloji

- **Web:** Next.js, React ve TypeScript
- **Oyun sunucusu:** Node.js, TypeScript ve WebSocket
- **Veri:** PostgreSQL, Drizzle ORM ve Redis
- **Geliştirme:** pnpm workspaces ve Docker Compose

## Yerel Kurulum

Gereksinimler: Node.js 22 veya üzeri, pnpm 9.15.0 ve yerel veritabanı
servisleri için Docker Desktop.

```powershell
git clone https://github.com/selimstone/agarz.git C:\Projeler\agarz
cd C:\Projeler\agarz

npm install --global pnpm@9.15.0
pnpm install --no-frozen-lockfile

Copy-Item .env.example .env
```

.env dosyasındaki gerekli bağlantı ve gizli anahtarları kendi ortamına göre
düzenle. Yerel PostgreSQL ve Redis kullanacaksan:

```powershell
docker compose up -d postgres redis
pnpm dev
```

Web uygulaması: http://localhost:3000  
Yönetici girişi: http://localhost:3000/tr/admin/giris

## Kontroller

Depo kökünde çalıştır:

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Belgeler

Ayrıntılı kurulum ve mimari bilgileri docs klasöründedir.
Özellikle docs/LOCAL_TESTING.md dosyasına göz at.

## Güvenlik

Gerçek parolaları, API anahtarlarını ve bağlantı dizelerini .env içinde tut.
.env dosyasını veya başka gizli bilgileri Git'e ekleme.
