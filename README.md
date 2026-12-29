# AGARZ



<p align="center">
  <a href="https://github.com/sponsors/selimstone">
    <img src="https://img.shields.io/badge/Sponsor-Selim%20on%20GitHub-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor on GitHub" />
  </a>
</p>
AGARZ, özgün kod ve marka varlıklarıyla geliştirilen, gerçek zamanlı ve sunucu otoriteli hücre tabanlı çok oyunculu bir web oyunudur. Web uygulaması, Lobby, FFA oyun sunucusu, oyuncu hesapları, profiller, Skin Galerisi, sıralamalar ve rol tabanlı yönetim araçları aynı monorepo içinde geliştirilir.

> **Geliştirme notu:** CI; biçim denetimi, tür kontrolü, testler, PostgreSQL migration doğrulaması ve workspace derlemelerini kapsar. CI başarısı tek başına canlı ortamın veya gerçek çok oyunculu ağ koşullarının doğrulandığı anlamına gelmez.

## Öne çıkan sistemler

- **FFA oyun sunucusu:** WebSocket tabanlı, sunucu otoriteli oda ve maç simülasyonu.
- **Oyun mekaniği:** Hücre hareketi, bölünme, kütle fırlatma, yem, virüs, rakip tüketme ve yeniden doğma.
- **Web ve hesap sistemi:** Lobby, hesap/oturum akışları, oyuncu profilleri ve oyuncu sayfaları.
- **Topluluk özellikleri:** Team, Clan, sohbet, sıralamalar, maç kayıtları ve Replay.
- **Yönetim:** Rol tabanlı yönetim paneli, moderasyon, duyurular, oyun/oda ayarları ve denetim kayıtları.
- **Veri altyapısı:** Paylaşılan PostgreSQL şeması, Drizzle ORM ve isteğe bağlı Redis tabanlı oda koordinasyonu.

## Teknoloji altyapısı

| Katman | Teknolojiler |
| --- | --- |
| Web uygulaması | Next.js 16, React 19, TypeScript |
| Oyun sunucusu | Node.js, TypeScript, WebSocket |
| Oyun çekirdeği | Paylaşılan TypeScript workspace paketleri |
| İstemci | Canvas tabanlı oyun görünümü |
| Veritabanı | PostgreSQL, Drizzle ORM |
| Oda koordinasyonu | Redis |
| Kimlik ve oturum | AGARZ hesap/oturum API'leri |
| E-posta | Resend |
| Ödeme | İsteğe bağlı iyzico Checkout Form entegrasyonu |
| Paket yönetimi | pnpm workspaces |
| Yerel servisler | Docker Compose |

## Depo yapısı

~~~text
apps/
  web/                 Next.js web uygulaması, sayfalar, API ve yönetim paneli
  game-server/         WebSocket tabanlı oyun sunucusu

packages/
  game-core/           Oyun kuralları ve simülasyon mantığı
  protocol/            İstemci/sunucu mesaj şemaları
  database/            PostgreSQL şeması, bağlantı ve veri erişim katmanı

docs/
  ARCHITECTURE.md              Sistem mimarisi
  FFA_ENGINE_RESEARCH.md       FFA araştırma notları
  FFA_SUPABASE_PLAYTEST.md     Supabase ile FFA test rehberi
  LOCAL_TESTING.md             Windows yerel kurulum ve test rehberi
  RESEARCH.md                  AGARZ web sitesi araştırma notları
  ROADMAP.md                   Yol haritası ve doğrulama ölçütleri
  SUPABASE_DATABASE.md         Veritabanı ve güvenlik notları
  ffa-client-integration-audit.md  FFA istemci entegrasyonu ve Safe Zone denetimi
~~~

## Hızlı başlangıç

### Gereksinimler

- Node.js 22 veya üzeri
- pnpm 9.15.0
- Docker Desktop (yerel PostgreSQL ve Redis kullanacaksan)
- Git ve GitHub erişimi

### 1. Depoyu klonla

Bu depo özeldir; klonlama yapabilmek için GitHub hesabının depoya erişim yetkisi olmalıdır.

~~~powershell
New-Item -ItemType Directory -Force -Path C:\Projeler | Out-Null
git clone https://github.com/selimstone/agarz.git C:\Projeler\agarz
cd C:\Projeler\agarz
~~~

### 2. pnpm sürümünü hazırla

~~~powershell
npm install --global pnpm@9.15.0
pnpm --version
~~~

Komut çıktısının 9.15.0 olduğunu doğrula.

### 3. Ortam dosyasını oluştur

~~~powershell
Copy-Item .env.example .env
notepad .env
~~~

.env dosyasında en azından veritabanı bağlantısını, oyun bileti imzalama anahtarını ve yerel servis adreslerini kendi ortamına göre yapılandır. Yerel Docker PostgreSQL kullanacaksan örnek değerler:

~~~dotenv
DATABASE_URL=postgresql://agarz:agarz_dev@localhost:5432/agarz
DIRECT_URL=postgresql://agarz:agarz_dev@localhost:5432/agarz
REDIS_URL=redis://localhost:6379
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_GAME_WS_URL=ws://localhost:4000
GAME_TICKET_SECRET=BURAYA_RASTGELE_GIZLI_DEGER
~~~

Gizli değer üretmek için:

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
~~~

Gerçek anahtarları, parolaları ve bağlantı dizelerini Git'e ekleme veya başkalarıyla paylaşma.

### 4. Yerel servisleri başlat

Yerel PostgreSQL ve Redis kullanacaksan:

~~~powershell
docker compose up -d postgres redis
docker compose ps
~~~

İlk kurulumda veritabanı migration'larını uygulaman gerekir. Sıra, mevcut ortam ve migration geçmişi önemlidir. Uygulamadan önce [veritabanı rehberini](docs/SUPABASE_DATABASE.md) ve [yerel test rehberini](docs/LOCAL_TESTING.md) oku. Canlı veya ortak Supabase veritabanında bu yerel kurulum adımlarını deneme.

### 5. Bağımlılıkları kur ve uygulamayı başlat

~~~powershell
pnpm install --no-frozen-lockfile
pnpm dev
~~~

Kök dizindeki dev komutu önce veritabanı workspace paketini derler; ardından web uygulamasıyla oyun sunucusunu birlikte başlatır.

| Servis | Yerel adres |
| --- | --- |
| AGARZ web uygulaması | http://localhost:3000 |
| Oyun | http://localhost:3000/play |
| Hesap | http://localhost:3000/account |
| Yönetim paneli | http://localhost:3000/admin |
| Oyun sunucusu sağlık kontrolü | http://localhost:4000/health |

Oyun sunucusunun durumunu kontrol etmek için ayrı bir PowerShell penceresinde:

~~~powershell
Invoke-RestMethod http://localhost:4000/health | ConvertTo-Json -Depth 6
~~~

### Yalnızca tek bir servisi başlatma

Web uygulaması:

~~~powershell
cd C:\Projeler\agarz\apps\web
pnpm dev
~~~

Oyun sunucusu:

~~~powershell
cd C:\Projeler\agarz\apps\game-server
pnpm dev
~~~

Her iki uygulama da depo kökündeki .env dosyasını kullanır.

## Kod kontrolleri

Komutları depo kökünde çalıştır:

~~~powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
~~~

GitHub Actions CI da bu kontrolleri çalıştırır; ayrıca SQL migration dosyalarını PostgreSQL üzerinde doğrular.

## İlk Owner hesabı

İlk yönetici hesabını oluşturmak için:

1. .env içindeki ADMIN_OWNER_EMAIL değerini kendi test e-posta adresinle ayarla.
2. Yeni hesap kaydı için Resend anahtarını ve doğrulanmış gönderen adresini yapılandır.
3. Web uygulamasında bu e-posta adresiyle hesap oluştur ve e-posta doğrulamasını tamamla.
4. Depo kökünde aşağıdaki komutu çalıştır:

~~~powershell
pnpm admin:bootstrap
~~~

Komut, sistemde henüz Owner rolü yoksa belirtilen hesaba ilk Owner rolünü verir. Var olan Owner rolünü başka hesaba taşımaz.

## Güvenlik

- Gerçek sırları yalnızca yerel .env dosyasında veya güvenli dağıtım ortamı değişkenlerinde sakla.
- DATABASE_URL, Supabase sunucu anahtarları, GAME_TICKET_SECRET, GAME_SERVER_ADMIN_TOKEN ve Resend/iyzico anahtarlarını tarayıcıya aktarma.
- .env dosyasını, oturum çerezlerini, JWT'leri veya veritabanı bağlantı dizelerini GitHub'a yükleme.
- Skor, oyun durumu, Gold bakiyesi ve yönetici rolü gibi kritik verilerde istemciyi güvenilir kaynak kabul etme.
- PostgreSQL ve Redis portlarını production ortamında internete doğrudan açma.
- Canlıya çıkmadan önce HTTPS/WSS, origin/CORS izinleri, veritabanı yedekleri, Redis erişimi ve sağlayıcı callback adreslerini doğrula.

## Ayrıntılı belgeler

- [Mimari](docs/ARCHITECTURE.md)
- [Windows yerel kurulum ve test](docs/LOCAL_TESTING.md)
- [Supabase veritabanı ve güvenlik](docs/SUPABASE_DATABASE.md)
- [Supabase ile FFA oynanış testi](docs/FFA_SUPABASE_PLAYTEST.md)
- [Proje yol haritası](docs/ROADMAP.md)
- [AGARZ web araştırması](docs/RESEARCH.md)
- [FFA motor araştırması](docs/FFA_ENGINE_RESEARCH.md)
- [FFA istemci entegrasyonu ve Safe Zone](docs/ffa-client-integration-audit.md)