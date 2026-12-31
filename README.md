
# AGARZ

AGARZ; gerçek zamanlı çok oyunculu hücre oyunu, oyuncu hesapları, topluluk özellikleri ve kapsamlı bir yönetim paneli sunmak üzere geliştirilen bir web projesidir.

> **Proje durumu**
>
> - **Geliştirme aşamasında:** Game-server içindeki **FFA**, **Safe Zone** ve aynı oyun altyapısını kullanan **Turnuva oyun modu** henüz tamamlanmış değildir. Bu modları tamamlanmış veya üretim ortamında sorunsuz çalışacağı garanti edilmiş özellikler olarak değerlendirmeyin.
> - **Çalışır durumda:** Bu üç oyun modunun dışında kalan mevcut web sitesi, hesap ve e-posta doğrulama akışları, profil/topluluk alanları, sohbet, skin ve Gold işlemleri, oyuncu şikâyetleri ve yönetim panelinin mevcut özellikleri çalışır durumdadır. Harici servis isteyen özellikler için ilgili servislerin doğru yapılandırılması gerekir.

---

## İçindekiler

- [1. Teknoloji ve mimari](#1-teknoloji-ve-mimari)
- [2. Projeyi bilgisayara indirme](#2-projeyi-bilgisayara-indirme)
- [3. Gerekli dış servisler](#3-gerekli-dış-servisler)
- [4. Ortam değişkenleri](#4-ortam-değişkenleri)
- [5. Veritabanını ve SQL tablolarını kurma](#5-veritabanını-ve-sql-tablolarını-kurma)
- [6. Yerel çalıştırma](#6-projeyi-yerel-bilgisayarda-çalıştırma)
- [7. İlk yönetici hesabını oluşturma](#7-ilk-yönetici-hesabını-oluşturma)
- [8. Yönetim paneli ve yetkiler](#8-yönetim-paneli-ve-yetkiler)
- [9. Web sitesini yayınlama](#9-web-sitesini-internette-yayınlama)
- [10. Game-server'ı yayınlama](#10-game-serverı-yayınlama)
- [11. Kontroller ve testler](#11-kontroller-ve-test-komutları)
- [12. Sorun giderme](#12-sorun-giderme)
- [13. Güvenlik notları](#13-güvenlik-ve-önemli-notlar)

---

## 1. Teknoloji ve mimari

Proje pnpm monorepo yapısındadır. Web uygulaması ve gerçek zamanlı oyun sunucusu ayrı süreçler olarak çalışır; ortak paketler oyun kurallarını, protokolü ve veritabanı erişimini paylaşır.

| Bileşen | Kullanım |
|---|---|
| Next.js 16 | Web uygulaması ve sunucu tarafı API uçları |
| React 19 | Web arayüzü |
| TypeScript | Uygulama ve oyun sunucusu kodu |
| WebSocket (ws) | Gerçek zamanlı oyun bağlantısı ve olaylar |
| PostgreSQL | Hesaplar, profiller, roller, oturumlar, şikâyetler, oyun ve yönetim verileri |
| Drizzle ORM | PostgreSQL veri erişimi |
| Redis | Oda sahipliği, çoklu sunucu koordinasyonu ve dağıtık sohbet olayları |
| Supabase | PostgreSQL projesi ve Storage API |
| Resend | Kayıt doğrulama ve parola kurtarma e-postaları |
| Docker | Yerel servisler ve dağıtım konteynerleri |

### Mimari ve veri akışı

Aşağıdaki şema, AGARZ'ın web istemcisi, oyun sunucusu ve paylaşılan servisleri arasındaki bağlantıları gösterir. GitHub bu Mermaid diyagramını görsel olarak oluşturur.

```mermaid
flowchart LR
    Player["Oyuncu / Tarayıcı"]

    subgraph Application["AGARZ uygulama katmanı"]
        Web["Next.js Web Uygulaması\nSayfalar · API · Yönetim Paneli"]
        Game["Game-server\nWebSocket · Oyun Oturumları"]
    end

    subgraph Shared["Paylaşılan pnpm paketleri"]
        Core["game-core\nOyun kuralları"]
        Protocol["protocol\nİstemci / sunucu mesajları"]
        Database["database\nDrizzle · Şema · Sorgular"]
    end

    subgraph Services["Harici servisler"]
        Postgres[("Supabase PostgreSQL")]
        Redis[("Redis")]
        Storage[("Supabase Storage")]
        Mail["Resend E-posta API"]
    end

    Player -->|"HTTPS · hesap · topluluk · yönetim"| Web
    Player <-->|"WSS · gerçek zamanlı oyun"| Game

    Web -->|"İmzalı oyun bileti"| Game
    Web -->|"Drizzle ORM"| Postgres
    Game -->|"Drizzle ORM"| Postgres

    Web <-->|"Oda koordinasyonu · sohbet olayları"| Redis
    Game <-->|"Oda sahipliği · sunucular arası koordinasyon"| Redis

    Web -->|"Dosya / medya işlemleri"| Storage
    Game -->|"Gerekli medya işlemleri"| Storage
    Web -->|"Doğrulama · parola kurtarma"| Mail

    Web -.->|"kullanır"| Protocol
    Web -.->|"kullanır"| Database
    Game -.->|"kullanır"| Core
    Game -.->|"kullanır"| Protocol
    Game -.->|"kullanır"| Database
```

**Veri akışı:** Tarayıcı hesap, profil, topluluk ve yönetim işlemlerini HTTPS üzerinden web uygulamasına gönderir. Oyun oturumu için web uygulaması imzalı bir bilet üretir; tarayıcı bu biletle game-server'a WSS üzerinden bağlanır. Web uygulaması ve game-server kalıcı verileri PostgreSQL'de tutar, Redis üzerinden oda sahipliği/koordinasyon ve dağıtık sohbet olaylarını paylaşır. E-posta doğrulama ve parola kurtarma mesajları Resend üzerinden gönderilir; medya dosyaları Supabase Storage'da saklanır.

**Önemli:** Web uygulaması ile game-server ayrı süreçlerdir ve ayrı ayrı dağıtılmalıdır. `packages/game-core`, `packages/protocol` ve `packages/database` ortak kodu sağlar; bu paketler bağımsız servis olarak yayınlanmaz.

---

## 2. Projeyi bilgisayara indirme

### Gerekli programlar

Bilgisayarınıza şu araçları kurun:

1. **Node.js 22 veya üzeri** – JavaScript çalışma ortamı.
2. **pnpm 9.15.0** – Paket yöneticisi.
3. **Git** – Kaynak kodunu indirmek ve güncellemek için.
4. **Docker Desktop** – Yerel Redis servisini çalıştırmak için.
5. **PostgreSQL psql istemcisi** – SQL migration dosyalarını veritabanına uygulamak için.

Kurulum bağlantıları:

- [Node.js](https://nodejs.org/)
- [pnpm](https://pnpm.io/installation)
- [Git](https://git-scm.com/downloads)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [PostgreSQL / psql](https://www.postgresql.org/download/)

### GitHub'dan indirme

Depo herkese açık olduğunda PowerShell veya terminal açın:

~~~powershell
git clone https://github.com/selimstone/agarz.git
cd agarz
~~~

Git kullanmak istemiyorsanız GitHub deposundaki **Code → Download ZIP** seçeneğiyle de indirebilirsiniz. ZIP arşivini çıkardıktan sonra terminali ana klasörde, yani kök package.json dosyasının bulunduğu dizinde açın.

### Paketleri kurma

~~~powershell
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install
Copy-Item .env.example .env
~~~

Son komut ana klasörde yerel yapılandırma dosyasını oluşturur. Bir sonraki bölümde içindeki değerleri kendi servis bilgilerinizle doldurun.

---

## 3. Gerekli dış servisler

### 3.1. Supabase — PostgreSQL ve Storage

[Supabase](https://supabase.com/dashboard) üzerinden yeni bir proje oluşturun. Proje şu verileri tutar:

- Kullanıcılar, profiller, roller ve oturumlar.
- Şikâyetler, sohbet kanıtları, Gold hareketleri ve yönetim kayıtları.
- Oyun ve maç verileri.
- Profil görselleri, klan medyası ve özel skin dosyaları için Storage API.

**PostgreSQL bağlantı adresleri**

Supabase panelindeki **Connect** bölümünü açın:

- **DATABASE_URL:** Uygulamanın çalışma zamanında kullanacağı bağlantı. Örnek yapılandırmada Session Pooler / 5432 kullanılır.
- **DIRECT_URL:** SQL migration işlemlerinde kullanılacak bağlantı. Ağınız destekliyorsa Direct Connection kullanılabilir; IPv4-only ağlarda Session Pooler kullanın.

Host, port ve kullanıcı adını tahmin ederek yazmayın; Supabase panelinden verilen tam bağlantı adresini kopyalayın. Paroladaki özel karakterleri URL-encode etmeniz gerekebilir. Ayrıntı: [Supabase PostgreSQL bağlantı rehberi](https://supabase.com/docs/guides/database/connecting-to-postgres).

**Supabase API bilgileri**

Supabase proje ayarlarından şu bilgileri alın:

- Project URL → **SUPABASE_URL**
- Secret key → **SUPABASE_SECRET_KEY**

Yeni Supabase gizli anahtar biçimi **sb_secret_...** şeklindedir. Eski projelerde JWT biçimindeki **service_role** anahtarı, **SUPABASE_SERVICE_ROLE_KEY** değişkeniyle geriye dönük olarak desteklenir.

Bu anahtarlar yalnızca sunucu tarafında kullanılmalıdır. NEXT_PUBLIC_ adıyla yayınlamayın, istemci koduna koymayın ve GitHub'a göndermeyin.

### 3.2. Redis

Yerel geliştirme için Redis'i Docker üzerinden çalıştırabilirsiniz:

~~~powershell
docker compose up -d redis
~~~

Yerel adres:

~~~text
redis://localhost:6379
~~~

Bu adresi **REDIS_URL** değişkenine yazın.

Üretimde web uygulamasının ve game-server'ın erişebildiği bir Redis servisi kullanın. Sağlayıcının TLS bağlantı adresini REDIS_URL olarak girin. Redis; oda sahipliği, birden fazla game-server örneğinin koordinasyonu ve sunucular arası sohbet olayları için kullanılır.

### 3.3. Resend — e-posta gönderimi

Yeni hesap kaydı ve parola kurtarma işlemleri e-posta gönderimine ihtiyaç duyar.

1. [Resend](https://resend.com/) hesabı oluşturun.
2. Gönderici olarak kullanacağınız alan adını doğrulayın.
3. API anahtarı oluşturup **RESEND_API_KEY** değişkenine yazın.
4. Doğrulanmış gönderici adresini **AUTH_EMAIL_FROM** değişkenine yazın. Örnek: AGARZ &lt;noreply@alanadiniz.com&gt;.

**NEXT_PUBLIC_APP_URL** da doğru olmalıdır; doğrulama bağlantıları bu adres üzerinden oluşturulur. Resend bilgileri girilmeden yeni hesap oluşturma ve parola kurtarma e-postaları çalışmaz.

---

## 4. Ortam değişkenleri

.env.example dosyasını kök dizindeki .env dosyasına kopyalayın. **Aynı kök .env dosyası yerel geliştirmede hem web uygulaması hem de game-server tarafından kullanılır.**

### 4.1. Web adresleri

| Değişken | Örnek | Açıklama |
|---|---|---|
| NEXT_PUBLIC_APP_URL | http://localhost:3000 | Web sitesinin ana adresi. Üretimde gerçek HTTPS alan adı olmalıdır. Doğrulama e-postası bağlantıları bu adresi kullanır. |
| NEXT_PUBLIC_GAME_WS_URL | ws://localhost:4000 | Tarayıcının bağlanacağı WebSocket adresi. Üretimde wss://... kullanın. |

NEXT_PUBLIC_ ile başlayan değişkenler tarayıcıya açık kabul edilmelidir; parola veya gizli anahtar koymayın.

### 4.2. Veritabanı ve Redis

| Değişken | Örnek / varsayılan | Açıklama |
|---|---|---|
| DATABASE_URL | Supabase Session Pooler URL | Web ve game-server'ın kullandığı PostgreSQL bağlantısı. |
| DIRECT_URL | Supabase Direct veya Session Pooler URL | SQL migration dosyalarını uygulamak için kullanılır. |
| DATABASE_POOL_SIZE | 3 | Her süreç için PostgreSQL bağlantı havuzu. |
| REDIS_URL | redis://localhost:6379 | Redis bağlantı adresi. Üretimde güvenli servis adresini kullanın. |
| POSTGRES_PASSWORD | agarz_dev | Yalnızca Docker Compose içindeki yerel PostgreSQL konteynerinin parolasıdır; üretim veritabanının parolası değildir. |

**Veritabanı bağlantısı hakkında önemli not:** Mevcut PostgreSQL bağlantı kodu SSL bağlantısını zorunlu tutar. Docker Compose dosyasındaki varsayılan PostgreSQL konteyneri ayrıca TLS yapılandırılmadan gelir. Bu nedenle standart yerel geliştirme yolu **Supabase PostgreSQL + yerel Docker Redis** şeklindedir. Yalnızca docker compose up -d postgres çalıştırıp DATABASE_URL değerini localhost:5432 yapmak yeterli değildir. Tamamen yerel PostgreSQL kullanmak istiyorsanız PostgreSQL için TLS'yi yapılandırmanız veya veritabanı bağlantı katmanını buna uygun düzenlemeniz gerekir.

### 4.3. Supabase Storage

| Değişken | Açıklama |
|---|---|
| SUPABASE_URL | Supabase Project URL. Web ve Storage kullanan game-server tarafında sunucu değişkenidir. |
| SUPABASE_SECRET_KEY | Yeni biçimdeki sunucu gizli anahtarı (sb_secret_...). Tercih edilen değişkendir. |
| SUPABASE_SERVICE_ROLE_KEY | Eski Supabase projeleri için geriye dönük alternatif. |

Storage anahtarını sunucuda tutun. Profil, klan ve özel skin görselleri gibi özellikler için doğru Supabase URL ve sunucu anahtarı gerekir.

### 4.4. Yönetici hesabı ve güvenlik

| Değişken | Açıklama |
|---|---|
| ADMIN_OWNER_EMAIL | İlk kurucu yetkisini alacak, önceden kayıt olmuş ve e-postası doğrulanmış hesabın e-posta adresi. |
| ADMIN_TRUSTED_PROXY | Yönetici girişindeki IP doğrulaması için güvenilen proxy türü. Vercel otomatik algılanır; kendi sunucunuzda gerektiğinde cloudflare veya reverse-proxy kullanın. |
| ADMIN_DEV_CLIENT_IP | Yalnızca yerel geliştirme ortamında IP engelleme davranışını test etmek için sahte IP. Production'da dikkate alınmaz. |

Kendi sunucunuzda yönetici IP korumasını kullanacaksanız uygulama yalnızca belirttiğiniz güvenilir proxy arkasından erişilebilir olmalıdır. Reverse proxy, X-Real-IP başlığını gerçek bağlantı adresiyle kendisi yazmalıdır. Production ortamında güvenilir istemci IP'si çözümlenemiyorsa yönetici girişi güvenlik amacıyla reddedilir.

### 4.5. Game-server

| Değişken | Nerede? | Açıklama |
|---|---|---|
| GAME_SERVER_PORT | Game-server | Dinlenecek port. Yerel varsayılan 4000; dağıtım platformunda açılan portla aynı olmalıdır. |
| GAME_SERVER_INSTANCE_ID | Game-server | Her oyun sunucusu örneğine özel benzersiz kimlik. |
| GAME_SERVER_PUBLIC_URL | Web ve game-server | Oyuncuların bağlanacağı WebSocket adresi. Yerelde ws://localhost:4000, üretimde wss://... |
| GAME_SERVER_HEALTH_URL | Web | Sağlık kontrolü adresi. Yerelde http://localhost:4000/health, üretimde HTTPS health adresi. |
| GAME_SERVER_ADMIN_URLS | Web | İsteğe bağlı, virgülle ayrılmış game-server HTTP temel adresleri. Çoklu sunucu izleme/yönetim bağlantısı için kullanılır. |
| GAME_SERVER_ADMIN_TOKEN | Web ve game-server | Game-server yönetim uçlarına erişim token'ı. Her iki tarafta aynı ve en az 32 karakter olmalıdır. |
| GAME_SERVER_ROOMS | Game-server | İsteğe bağlı, bu örneğe atanacak yerleşik FFA/Safe Zone oda kimlikleri. Virgülle ayrılır. Dinamik turnuva odaları otomatik atanır. |
| GAME_SERVER_REGION | Game-server | Örnek yapılandırmada bulunan isteğe bağlı bölge etiketi; zorunlu bağlantı ayarı değildir. |
| ALLOWED_WEB_ORIGINS | Web ve game-server | İzin verilen web origin adresleri. Virgülle ayrılır; protokol ve alan adı yazılır, sayfa yolu eklenmez. |

Üretim origin örneği:

~~~text
https://alanadiniz.com,https://www.alanadiniz.com
~~~

Yerel origin:

~~~text
http://localhost:3000
~~~

**Web ile game-server arasında aynı olması gereken iki gizli değer:**

- **GAME_TICKET_SECRET:** Oyun bileti imzalama/doğrulama anahtarı. Web ve game-server'da aynı olmalıdır.
- **GAME_SERVER_ADMIN_TOKEN:** Yönetim API'si erişim token'ı. Web ve game-server'da aynı olmalıdır.

Bu iki anahtar birbirinden farklı, rastgele ve güçlü değerler olmalıdır. Birini diğerinin yerine kullanmayın.

PowerShell'de güçlü anahtar üretmek için aşağıdaki komutu çalıştırın. İki anahtar için komutu ayrı ayrı çalıştırın:

~~~powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
~~~

İlk değeri GAME_TICKET_SECRET, ikinci değeri GAME_SERVER_ADMIN_TOKEN olarak kullanın. İki değeri de web ve game-server ortamlarına aynı şekilde girin.

### 4.6. E-posta ve ekonomi

| Değişken | Açıklama |
|---|---|
| RESEND_API_KEY | Resend API anahtarı. |
| AUTH_EMAIL_FROM | Doğrulanmış gönderici adresi. |
| NAME_PURCHASE_PRICE_GOLD | Kalıcı ek oyuncu adı satın alma Gold bedeli. Varsayılan 1000. |

Projede Gold bakiyesi ve yönetici tarafından verilen Gold hareketleri bulunur. .env.example içinde belirtildiği üzere gerçek para ile ödeme/checkout entegrasyonu yapılandırılmış değildir.

### 4.7. Yerel .env örneği

Aşağıdaki örnek temel değişkenlerin yerini gösterir. Köşeli parantez içindeki değerleri kendi Supabase, Resend ve gizli anahtar bilgilerinizle değiştirin.

~~~dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_GAME_WS_URL=ws://localhost:4000

DATABASE_URL=postgresql://postgres.<PROJECT_REF>:<DB_PASSWORD>@<POOLER_HOST>:5432/postgres?sslmode=require
DIRECT_URL=postgresql://postgres:<DB_PASSWORD>@db.<PROJECT_REF>.supabase.co:5432/postgres?sslmode=require
DATABASE_POOL_SIZE=3

REDIS_URL=redis://localhost:6379

SUPABASE_URL=https://<PROJECT_REF>.supabase.co
SUPABASE_SECRET_KEY=sb_secret_<YOUR_SECRET_KEY>

GAME_TICKET_SECRET=<GENERATED_RANDOM_SECRET>
ADMIN_OWNER_EMAIL=kurucu@alanadiniz.com

GAME_SERVER_PORT=4000
GAME_SERVER_INSTANCE_ID=local-game-server-1
GAME_SERVER_PUBLIC_URL=ws://localhost:4000
GAME_SERVER_HEALTH_URL=http://localhost:4000/health
GAME_SERVER_ADMIN_TOKEN=<GENERATED_DIFFERENT_RANDOM_SECRET>

ALLOWED_WEB_ORIGINS=http://localhost:3000

RESEND_API_KEY=<RESEND_API_KEY>
AUTH_EMAIL_FROM=AGARZ <noreply@alanadiniz.com>
~~~

Bu temel listenin yanında depodaki .env.example dosyasında bulunan diğer isteğe bağlı ayarları da ihtiyacınıza göre koruyun veya düzenleyin. .env dosyasını GitHub'a yüklemeyin.

---

## 5. Veritabanını ve SQL tablolarını kurma

AGARZ veritabanı şeması packages/database/migrations/ klasöründeki SQL dosyalarında tutulur. Temiz bir veritabanı ilk kez hazırlanırken migration dosyaları **dosya adına göre artan sırayla** uygulanmalıdır.

Örnek dosya adları:

~~~text
0001_initial.sql
0002_reconcile_admin_roles_timestamp.sql
0003_skin_marketplace.sql
...
0040_player_reports_chat_evidence_gold_notifications.sql
0041_admin_login_ip_controls.sql
0042_revoke_public_trigger_function_execution.sql
~~~

Klasörde bazı numaraların atlanması veya aynı numarayla başlayan birden fazla dosya bulunması normaldir. Dosyaları yeniden adlandırmayın ve yalnızca numaraya bakarak dosya silmeyin. Hepsini alfabetik dosya adına göre, birer kez ve sırayla çalıştırın.

### Yöntem A — Supabase SQL Editor

1. Supabase Dashboard'da doğru projeyi açın.
2. **SQL Editor** bölümüne girin.
3. İlk migration dosyasını (0001_initial.sql) bilgisayarınızdan açın.
4. Dosyanın tamamını kopyalayıp yeni SQL sorgusuna yapıştırın ve çalıştırın.
5. Sonraki dosyaya geçin; tüm packages/database/migrations/*.sql dosyaları bitene kadar aynı sırayla devam edin.
6. Bir dosyada hata oluşursa sonraki dosyaya geçmeyin. Hata mesajını inceleyip veritabanının durumunu kontrol edin.

### Yöntem B — Windows PowerShell ve psql

PostgreSQL psql istemcisini kurduktan sonra depo ana klasöründe PowerShell açın.

Önce .env dosyasındaki DIRECT_URL değerini PowerShell oturumuna aktarın:

~~~powershell
$directUrlLine = Get-Content .env | Where-Object { $_ -match '^DIRECT_URL=' } | Select-Object -First 1
if (-not $directUrlLine) { throw "DIRECT_URL .env dosyasında bulunamadı." }
$env:DIRECT_URL = $directUrlLine.Substring('DIRECT_URL='.Length).Trim().Trim('"').Trim("'")
if (-not $env:DIRECT_URL) { throw "DIRECT_URL boş." }
~~~

Ardından tüm SQL dosyalarını sırasıyla uygulayın:

~~~powershell
$migrations = Get-ChildItem .packagesdatabasemigrations -Filter *.sql | Sort-Object Name
foreach ($migration in $migrations) {
  Write-Host "Uygulanıyor: $($migration.Name)"
  psql $env:DIRECT_URL -v ON_ERROR_STOP=1 -f $migration.FullName
  if ($LASTEXITCODE -ne 0) {
    throw "Migration başarısız oldu: $($migration.Name). Sonraki dosyalara geçilmedi."
  }
}
~~~

Komut her SQL dosyasını ayrı ayrı uygular ve hata kodu dönerse işlemi durdurur. Bir migration başarısız olduğunda kalan dosyaları gelişigüzel çalıştırmayın; önce ilgili veritabanını ve hata nedenini inceleyin.

### Migration sonrası

- Tabloların Supabase **Table Editor** bölümünde oluştuğunu kontrol edin.
- Storage özellikleri için Supabase URL ve gizli anahtarını doğru girdiğinizden emin olun.
- Uygulamayı çalıştırmadan önce migration işlemlerinin tamamlandığını doğrulayın.

**Not:** Bu depo migration SQL dosyalarını packages/database/migrations/ altında tutar. Dosyaları sırayla uygulamak için yukarıdaki Supabase SQL Editor veya psql yöntemini kullanın.

---

## 6. Projeyi yerel bilgisayarda çalıştırma

### Adım 1 — Servis bilgilerini hazırla

- Supabase projeniz hazır ve SQL migration dosyaları uygulanmış olmalı.
- .env dosyasındaki PostgreSQL bağlantı bilgileri doğru olmalı.
- Redis çalışıyor olmalı.
- Tam hesap kaydı ve e-posta doğrulama testi yapacaksanız Resend bilgileri girilmiş olmalı.
- GAME_TICKET_SECRET web ve game-server tarafında aynı olmalı.
- GAME_SERVER_ADMIN_TOKEN web ve game-server tarafında aynı olmalı.

### Adım 2 — Yerel Redis'i başlat

~~~powershell
docker compose up -d redis
docker compose ps
~~~

### Adım 3 — Web ve game-server'ı başlat

Proje ana klasöründe:

~~~powershell
pnpm dev
~~~

Bu komut önce database workspace paketini derler; ardından web uygulamasını ve game-server'ı paralel olarak başlatır.

Varsayılan yerel adresler:

| Servis | Adres |
|---|---|
| Web sitesi | [http://localhost:3000](http://localhost:3000) |
| WebSocket game-server | ws://localhost:4000 |
| Game-server sağlık kontrolü | [http://localhost:4000/health](http://localhost:4000/health) |
| Yönetici girişi | [http://localhost:3000/tr/admin/giris](http://localhost:3000/tr/admin/giris) |
| Yeni hesap kaydı | [http://localhost:3000/tr/register](http://localhost:3000/tr/register) |

Web ve game-server loglarını terminalde ayrı süreçler olarak görürsünüz. Bir servis başlamazsa terminaldeki ilk hata mesajını inceleyin; diğer servisin çalışıyor olması ikisinin de hazır olduğu anlamına gelmez.

### Yerel PostgreSQL hakkında önemli not

docker-compose.yml içinde PostgreSQL servisi de vardır. Ancak uygulamanın mevcut PostgreSQL bağlantı kodu SSL zorunluluğu kullanır; Compose dosyasındaki varsayılan PostgreSQL konteyneri ayrıca TLS yapılandırılmadan gelir. Bu nedenle standart yerel çalışma yolu **Supabase PostgreSQL + yerel Docker Redis** şeklindedir. Yalnızca docker compose up -d postgres çalıştırıp DATABASE_URL değerini localhost:5432 yapmak yeterli değildir. Tamamen yerel PostgreSQL kullanmak istiyorsanız PostgreSQL için TLS'yi yapılandırmanız veya veritabanı bağlantı katmanını buna uygun düzenlemeniz gerekir.

---

## 7. İlk yönetici hesabını oluşturma

Yönetim panelinde herkesin kullanabileceği varsayılan bir yönetici hesabı veya sabit parola bulunmaz. İlk kurucu hesabı, normal kayıt ve e-posta doğrulama sürecinden geçtikten sonra oluşturulur.

### Adım 1 — E-posta adresini .env içine yaz

~~~dotenv
ADMIN_OWNER_EMAIL=kurucu@alanadiniz.com
~~~

Bu adres, yönetici olacak hesabın kayıt olurken kullanacağı e-posta adresiyle **birebir aynı** olmalıdır.

### Adım 2 — Normal kullanıcı hesabını oluştur

Web uygulamasını çalıştırdıktan sonra [http://localhost:3000/tr/register](http://localhost:3000/tr/register) adresini açın.

E-posta adresinizi ve en az 10 karakterli parolanızı girerek hesap oluşturun. Resend üzerinden gelen doğrulama e-postasındaki bağlantıya tıklayın.

**E-posta doğrulaması tamamlanmadan yönetici hesabına giriş yapılamaz.**

### Adım 3 — Kurucu rolünü ver

Kayıt ve e-posta doğrulaması tamamlandıktan sonra depo ana klasöründeki terminalde çalıştırın:

~~~powershell
pnpm admin:bootstrap
~~~

Komut, ADMIN_OWNER_EMAIL değerine karşılık gelen mevcut hesabı bulur ve ilk kurucu (owner) rolünü verir. Bu komut kullanıcı hesabı oluşturmaz; önce normal kayıt yapılmalıdır. Veritabanında başka bir kurucu varsa ikinci bir kurucu oluşturmaz.

### Adım 4 — Yönetici paneline gir

[http://localhost:3000/tr/admin/giris](http://localhost:3000/tr/admin/giris)

Kayıt olurken kullandığınız e-posta ve parolayla giriş yapın. Kurucu rolü tanımlandıysa yönetim paneline erişebilirsiniz.

### Kurucu parolasını sıfırlama

Mevcut kurucu hesabının parolasını terminalden sıfırlamak için:

~~~powershell
pnpm admin:reset-password
~~~

Komut yeni parolayı gizli olarak ister, iki kez doğrular ve eski yönetici oturumlarını iptal eder. ADMIN_OWNER_EMAIL doğru kurucu hesabını göstermelidir.

---

## 8. Yönetim paneli ve yetkiler

Yönetici girişi:

~~~text
/tr/admin/giris
~~~

Giriş yaptıktan sonra hesabınızın rolüne göre sol menüde ilgili yönetim alanları gösterilir. API uçları da işlemleri sunucu tarafında rol kontrolünden geçirir; yalnızca arayüzde bir bağlantıyı gizlemek erişim kontrolü olarak kullanılmaz.

### Yönetim alanları

| Alan | Ne işe yarar? |
|---|---|
| **Genel Bakış** | Toplam hesap, son 5 dakikada aktif kullanıcı, açık şikâyet, aktif ban ve sunucu durumunu gösterir. |
| **Kullanıcılar** | Oyuncu/hesap arama, hesap ve profil bilgileri, roller, geçici hesaplar, ban işlemleri, Gold bakiyesi ve geçmişi gibi işlemleri yönetir. |
| **Rapor Merkezi** | Oyuncu şikâyetlerini ve kanıtlarını inceler; şikâyet durumunu, atamayı, önceliği ve kapatma gerekçesini yönetir. |
| **Skin Moderasyonu** | Oyuncuların gönderdiği skinleri inceler; yetkiye göre onaylama veya reddetme işlemlerini yapar. |
| **Yüklenmiş Skinler** | Yönetici skin kataloğunu görüntüleme ve yönetme alanıdır. |
| **FFA Kontrol Merkezi** | Oyun sistemi, oda ayarları ve canlı oyun yönetimi için kontroller sunar. Oyun modlarının geliştirme durumu için proje durumu notunu okuyun. |
| **Turnuva Odaları** | Turnuva ve maç odası organizasyonunu yönetir. Turnuva oyun modu henüz geliştirme aşamasındadır. |
| **Oyun Analitiği** | Oyuncu hareketleri, maç verileri, oturumlar, büyüme ve Gold hareketleri gibi metrikleri gösterir. |
| **Sunucu Sağlığı** | Game-server ve veritabanı bağlantısını, gecikme ve çalışma/performans metriklerini takip eder. |
| **Duyurular** | Oyunculara gösterilecek duyuruları oluşturur, düzenler ve siler. |
| **Güncellemeler** | Yayın notlarını/oyun güncellemelerini oluşturur ve yönetir. |
| **SEO Yönetimi** | Arama motoru ve sayfa metadata ayarlarını yönetir. |
| **Rekor İnceleme** | Oyuncu rekorlarını, maç kayıtlarını ve rekor inceleme durumlarını yönetir. |
| **Onur Tablosu Yönetimi** | Onur tablosundaki rekor/görünen ad kayıtlarını yönetir. |
| **Sistem Uyarıları** | Sunucu, veritabanı, Redis, performans ve şikâyet sistemi kaynaklı uyarıları takip eder. |
| **Yönetici Güvenliği** | Yönetici hesapları, aktif oturumlar ve kimlik doğrulama olaylarını inceler; yetkiye bağlı oturum işlemleri sunar. |
| **IP Engelleri** | Yönetici giriş denemeleri nedeniyle kilitlenen veya engellenen IP kayıtlarını inceler ve yönetir. |
| **İşlem Kayıtları** | Hesap ve yönetici işlemlerinin denetim kayıtlarını inceler. |

Şikâyet kayıtları yalnızca bir metin listesi değildir. Uygulamada şikâyet için kanıt anlık görüntüsü, varsa sohbet kanıtı, geçmiş kayıtlar, atama ve işlem geçmişi tutulur. Yetkiye bağlı olarak Gold cezası ve ceza iadesi işlemleri de yönetim panelinden yapılabilir. Bu işlemlerin kayıtları veritabanındaki ilgili hareket/denetim kayıtlarıyla ilişkilendirilir.

### Yönetici rolleri

Projede dört temel yönetici rolü bulunur:

| Rol | Genel kapsam |
|---|---|
| owner | Kurucu. Tüm yönetim alanlarına erişebilen en üst roldür. |
| administrator | Kullanıcı, rapor, oyun yönetimi, içerik ve izin verilen denetim alanlarını yönetir. Kurucuya ayrılmış bazı alanlara erişemez. |
| moderator | Kullanıcı, şikâyet ve moderasyon/revizyon odaklı alanlarda yetkilidir. Finansal ve kritik sistem işlemleri daha üst rollere ayrılmıştır. |
| support | Destek ve şikâyet iş akışına odaklı, sınırlı erişimli roldür. Yönetici/kurucu işlemlerinin tamamını yapamaz. |

Gerçek erişim, sayfaya ve API işlemine göre ayrıca kontrol edilir. Örneğin sunucu sağlığı ve IP engelleri gibi kritik alanlar kurucuya ayrılmıştır; Gold cezası gibi hassas işlemler de daha yüksek yetki ister.

---

## 9. Web sitesini internette yayınlama

Web sitesi ile game-server ayrı dağıtılmalıdır. Next.js web uygulamasını Vercel gibi bir Next.js barındırma platformunda; WebSocket game-server'ı ise sürekli çalışan konteyner/uygulama hizmetinde çalıştırabilirsiniz.

Önce şu servisleri production için hazırlayın:

1. Supabase PostgreSQL veritabanı ve migration'lar.
2. Web ve game-server'ın erişebildiği Redis.
3. Doğrulanmış gönderici adresi olan Resend hesabı.
4. HTTPS/WSS alan adları ve iki ayrı dağıtım servisi.

### 9.1. Web uygulamasını Vercel'e dağıtma

1. [Vercel](https://vercel.com/) hesabınıza giriş yapın.
2. **Add New → Project** adımından selimstone/agarz GitHub deposunu içe aktarın.
3. Monorepo yapılandırmasını şu şekilde ayarlayın:

| Vercel ayarı | Değer |
|---|---|
| Framework Preset | Next.js |
| Root Directory | apps/web |
| Include files outside the root directory | Açık |
| Install Command | cd ../.. && pnpm install --frozen-lockfile |
| Build Command | cd ../.. && pnpm --filter @agarz/database build && pnpm --filter @agarz/web build |
| Output Directory | Varsayılan Next.js .next |

Proje pnpm workspace kullandığı için web uygulamasının kökteki ortak paketlere erişmesi gerekir. Root Directory yalnızca apps/web seçilse bile build sırasında repo köküne dönülmesi ve dış klasörlerin dahil edilmesi önemlidir. Ayrıntı: [Vercel Monorepos](https://vercel.com/docs/monorepos) ve [Vercel Build Configuration](https://vercel.com/docs/builds/configure-a-build).

4. Vercel projesinin **Settings → Environment Variables** alanına web ortam değişkenlerini ekleyin:

| Değişken | Production değeri |
|---|---|
| NEXT_PUBLIC_APP_URL | https://alanadiniz.com |
| NEXT_PUBLIC_GAME_WS_URL | wss://oyun.alanadiniz.com |
| DATABASE_URL | Supabase Session Pooler bağlantısı |
| DIRECT_URL | Migration bağlantısı |
| DATABASE_POOL_SIZE | 3 veya sunucu kapasitenize uygun değer |
| REDIS_URL | Production Redis bağlantısı |
| SUPABASE_URL | Supabase Project URL |
| SUPABASE_SECRET_KEY | Supabase server-side Secret key |
| GAME_TICKET_SECRET | Game-server ile aynı gizli değer |
| GAME_SERVER_ADMIN_TOKEN | Game-server ile aynı yönetim token'ı |
| GAME_SERVER_PUBLIC_URL | wss://oyun.alanadiniz.com |
| GAME_SERVER_HEALTH_URL | https://oyun.alanadiniz.com/health |
| GAME_SERVER_ADMIN_URLS | İsteğe bağlı game-server HTTP temel adresleri |
| ALLOWED_WEB_ORIGINS | https://alanadiniz.com,https://www.alanadiniz.com |
| ADMIN_OWNER_EMAIL | Kurucu hesabının doğrulanmış e-posta adresi |
| ADMIN_TRUSTED_PROXY | Vercel için vercel |
| RESEND_API_KEY | Resend API anahtarı |
| AUTH_EMAIL_FROM | Doğrulanmış gönderici adresi |
| NAME_PURCHASE_PRICE_GOLD | İstediğiniz Gold değeri |

Gizli değerleri Vercel **Environment Variables** bölümünden girin; Git deposuna veya NEXT_PUBLIC_ değişkenlerine gizli anahtar koymayın.

5. Domain'i Vercel projesine bağlayın.
6. NEXT_PUBLIC_APP_URL ve izin verilen origin değerlerini gerçek alan adınızla eşleştirin.
7. Deploy işlemini başlatın ve Build Logs bölümünde build'in tamamlandığını doğrulayın.

**Not:** NEXT_PUBLIC_... değişkenleri istemci bundle'ına build sırasında dahil edilir. Bu değerleri değiştirdiğinizde yeni deployment gerekir.

### 9.2. Web uygulamasını Docker ile yayınlama

Projede web için Dockerfile bulunur. Repo kökünde:

~~~powershell
docker build -f apps/web/Dockerfile -t agarz-web .
~~~

Konteyneri çalıştırırken production ortam değişkenlerini güvenli bir environment/secret mekanizması üzerinden sağlayın. Örnek yerel test:

~~~powershell
docker run --env-file .env -p 3000:3000 agarz-web
~~~

Gerçek üretim ortamında .env dosyasını image içine kopyalamayın; platformun secret/environment variable özelliğini kullanın.

---

## 10. Game-server'ı yayınlama

Game-server WebSocket bağlantılarını sürdürdüğü için sürekli çalışan ve WebSocket/TCP trafiğini destekleyen bir servis üzerinde yayınlanmalıdır. Web uygulamasını Vercel'e dağıtmak tek başına game-server sürecini çalıştırmaz.

Game-server Dockerfile yolu:

~~~text
apps/game-server/Dockerfile
~~~

Build context depo kökü olmalıdır; Dockerfile pnpm workspace içindeki ortak paketlere ihtiyaç duyar.

### 10.1. Docker image oluşturma

Repo kökünde:

~~~powershell
docker build -f apps/game-server/Dockerfile -t agarz-game-server .
~~~

Yerel Docker testi:

~~~powershell
docker run --env-file .env -p 4000:4000 agarz-game-server
~~~

### 10.2. Bir konteyner platformunda ayarlama

Fly.io, Railway, Render veya benzeri sürekli çalışan konteyner hizmeti kullanabilirsiniz. Platformda:

- Build/Docker context: depo kökü.
- Dockerfile: apps/game-server/Dockerfile.
- Container port: 4000 (veya GAME_SERVER_PORT ile ayarladığınız port).
- HTTP health check path: /health.
- WebSocket bağlantılarını destekleyen public domain: örneğin oyun.alanadiniz.com.
- TLS etkin olmalı; tarayıcıdan güvenli bağlantı için wss:// kullanılmalıdır.

Game-server ortamına şu değerleri girin:

| Değişken | Açıklama |
|---|---|
| GAME_SERVER_PORT | Platformda açılan uygulama portu. |
| GAME_SERVER_INSTANCE_ID | Bu örneğe özel benzersiz kimlik. |
| GAME_SERVER_PUBLIC_URL | Oyuncuların kullanacağı wss://... adresi. |
| DATABASE_URL | Aynı Supabase PostgreSQL projesine bağlantı. |
| REDIS_URL | Web uygulamasıyla aynı Redis altyapısı. |
| GAME_TICKET_SECRET | Web uygulamasındakiyle aynı değer. |
| GAME_SERVER_ADMIN_TOKEN | Web uygulamasındakiyle aynı değer. |
| SUPABASE_URL | Supabase Project URL. |
| SUPABASE_SECRET_KEY | Storage için sunucu tarafı gizli anahtar. |
| ALLOWED_WEB_ORIGINS | Gerçek web sitesi origin adres(ler)i. |
| GAME_SERVER_ROOMS | İsteğe bağlı oda tahsisi. |

GAME_SERVER_ADMIN_TOKEN ve GAME_TICKET_SECRET değerlerini web ve game-server servislerine aynı şekilde girin. Bir karakterin bile farklı olması bilet doğrulamasını veya sunucu yönetim bağlantısını bozabilir.

### 10.3. Web uygulamasını game-server'a bağlama

Web uygulamasının production ortamında:

- NEXT_PUBLIC_GAME_WS_URL → oyuncuların tarayıcıdan bağlanacağı wss://... adresi.
- GAME_SERVER_PUBLIC_URL → game-server'ın public WebSocket adresi.
- GAME_SERVER_HEALTH_URL → https://.../health adresi.
- GAME_SERVER_ADMIN_URLS → gerekliyse game-server yönetim uçlarının HTTP temel adresleri.
- GAME_SERVER_ADMIN_TOKEN → game-server'dakiyle aynı token.
- GAME_TICKET_SECRET → game-server'dakiyle aynı imzalama anahtarı.

Health endpoint'i tarayıcı WebSocket adresiyle karıştırmayın: WebSocket adresi wss://..., health adresi ise HTTPS üzerinden https://.../health olmalıdır.

### 10.4. Yayına alma sırası

1. Supabase projesini oluşturun ve SQL migration'larını uygulayın.
2. Redis servisini kurup bağlantısını test edin.
3. Game-server'ı yayınlayın; /health yanıtının sağlıklı olduğunu doğrulayın.
4. Web uygulamasını yayınlayın ve game-server URL/token değerlerini girin.
5. Web sitesinin kayıt, oturum ve yönetici girişini kontrol edin.
6. Oyun modlarının geliştirme aşamasında olduğunu göz önünde bulundurarak diğer web ve yönetim özelliklerini test edin.

---

## 11. Kontroller ve test komutları

Repo kökünde aşağıdaki komutlar kullanılabilir:

| Komut | Görev |
|---|---|
| pnpm typecheck | Workspace TypeScript kontrolleri |
| pnpm test | Workspace testleri |
| pnpm build | Workspace paketlerinin production build işlemi |
| pnpm lint | Prettier biçim kontrolü |
| pnpm format | Kaynak dosyaları Prettier ile biçimlendirme |
| pnpm admin:bootstrap | İlk kurucu rolünü tanımlama |
| pnpm admin:reset-password | Mevcut kurucu parolasını sıfırlama |

Game-server için:

~~~powershell
pnpm --filter @agarz/game-server typecheck
pnpm --filter @agarz/game-server test
pnpm --filter @agarz/game-server build
~~~

Web için:

~~~powershell
pnpm --filter @agarz/web typecheck
pnpm --filter @agarz/web build
~~~

Depoda çok oyunculu WebSocket smoke test komutu da bulunur:

~~~powershell
$env:WEB_APP_URL = "http://localhost:3000"
$env:GAME_SERVER_WS_URL = "ws://localhost:4000"
pnpm --filter @agarz/game-server smoke:multiplayer
~~~

Bu test oyuncu bileti, iki istemcinin ortak oda görüntüsü, sohbet olayı, observer salt okunur davranışı ve bilet tekrar kullanımını kontrol eder. FFA/Safe Zone/Turnuva oyun modları hâlâ geliştirme aşamasında olduğu için bu komut tek başına bu modların tamamlandığını veya üretim için hazır olduğunu göstermez.

---

## 12. Sorun giderme

### Web sitesi açılıyor ancak oyun sunucusuna bağlanamıyor

- Game-server sürecinin gerçekten çalıştığını kontrol edin.
- Yerelde http://localhost:4000/health adresini açın.
- NEXT_PUBLIC_GAME_WS_URL değerinin doğru olduğundan emin olun.
- Production'da WebSocket için wss:// kullanın.
- ALLOWED_WEB_ORIGINS içine web sitenizin origin adresini ekleyin.
- GAME_TICKET_SECRET değerinin web ve game-server tarafında aynı olduğunu doğrulayın.

### Yönetim panelinde oyun sunucusu çevrimdışı görünüyor

- GAME_SERVER_HEALTH_URL adresini kontrol edin.
- Health URL'nin sonunda /health bulunduğundan emin olun.
- Game-server'ın dışarıdan erişilebilir HTTP/HTTPS portunu kontrol edin.
- Redis kullanıyorsanız Redis bağlantısının sağlıklı olduğunu doğrulayın.

### Sunucu izleme veya FFA yönetimi game-server'a erişemiyor

- GAME_SERVER_ADMIN_TOKEN web ve game-server'da aynı olmalı.
- Token en az 32 karakter olmalı.
- GAME_SERVER_ADMIN_URLS tanımlandıysa doğru HTTP temel adreslerini içermeli; URL'ye /health eklemeyin.
- Birden fazla sunucu varsa her sunucunun URL ve token yapılandırmasını kontrol edin.

### Yönetici girişi 503 hatası veriyor

Production'da yönetici IP koruması güvenilir proxy'den gerçek istemci IP'si bekler. Vercel otomatik algılanır. Kendi sunucunuzda ADMIN_TRUSTED_PROXY değerini kullandığınız proxy türüne göre ayarlayın ve proxy'nin IP başlıklarını güvenli şekilde yazdığından emin olun. İstemciden doğrudan gelen sahte X-Forwarded-For başlıklarına güvenmeyin.

### Kayıt veya e-posta doğrulama çalışmıyor

- RESEND_API_KEY doğru mu?
- AUTH_EMAIL_FROM Resend üzerinde doğrulanmış bir gönderici mi?
- NEXT_PUBLIC_APP_URL doğru domain mi?
- E-posta spam klasörüne düşmüş olabilir mi?
- E-postası doğrulanmamış hesapla giriş yapılmaya çalışılıyor olabilir mi?

### Veritabanına bağlanılamıyor

- Supabase panelinden bağlantı adresini yeniden kopyalayın.
- IPv4-only ağlarda Session Pooler kullanın.
- Parolanın özel karakterlerini URL-encode edin.
- DATABASE_URL ve DIRECT_URL değerlerini karıştırmayın.
- Yerel Docker PostgreSQL kullanıyorsanız SSL gereksiniminin karşılandığını doğrulayın.

### Redis bağlantısı veya oda sahipliği sorunu

- Yerelde docker compose ps ile Redis'in çalıştığını kontrol edin.
- REDIS_URL adresini kontrol edin.
- Üretimde hem web uygulamasının hem game-server'ın aynı Redis servisine erişebildiğinden emin olun.

---

## 13. Güvenlik ve önemli notlar

- .env, API anahtarları, veritabanı parolaları ve yönetim token'ları GitHub'a gönderilmemelidir.
- SUPABASE_SECRET_KEY, eski SUPABASE_SERVICE_ROLE_KEY, GAME_TICKET_SECRET ve GAME_SERVER_ADMIN_TOKEN yalnızca sunucu tarafında saklanmalıdır.
- NEXT_PUBLIC_ değişkenleri herkese açık kabul edilir.
- Production web sitesi HTTPS; WebSocket bağlantısı WSS kullanmalıdır.
- PostgreSQL bağlantısında TLS kullanın. Supabase bağlantı adreslerini panelden alın; özel karakterleri URL-encode edin.
- Redis'i internete herkese açık, kimlik doğrulamasız bir portla açmayın.
- Yönetici giriş korumasını atlatacak sahte proxy/IP başlığı yapılandırmayın.
- İlk kurucu rolü için ortak veya varsayılan parola yoktur. Kendi doğrulanmış hesabınızı kullanın.
- Şikâyet ve yönetici işlem kayıtları sistemin moderasyon/denetim akışının bir parçasıdır; ilgili SQL kayıtlarını elle silmek veya değiştirmek yönetim geçmişini bozabilir.
- Safe Zone, FFA ve aynı oyun altyapısındaki Turnuva modu geliştirme aşamasındadır. Bu modlar tamamlanana kadar bunları üretim özelliği olarak tanıtmayın.

---

## Lisans

AGARZ, **MIT Lisansı** ile yayımlanır. Bu lisans; kaynak kodunun kişisel veya ticari projelerde kullanılmasına, kopyalanmasına, değiştirilmesine ve dağıtılmasına izin verir. Lisans metnindeki telif ve izin bildiriminin dağıtımlarda korunması gerekir.

Lisansın tam koşulları için [LICENSE](./LICENSE) dosyasına bakın.
