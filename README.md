# AGARZ

AGARZ; özgün kod ve marka varlıklarıyla geliştirilen, gerçek zamanlı ve sunucu-otoriteli hücre tabanlı çok oyunculu bir web oyunudur. Proje; Lobby, FFA oyun sunucusu, oyuncu hesapları, profiller, Skin Galerisi, sıralama ve rol tabanlı yönetim panelini tek bir uygulamada birleştirir.

> **Proje durumu:** GitHub Actions CI kontrolleri başarılıdır. 

### FFA oyun sunucusu

- WebSocket üzerinden gerçek zamanlı, sunucu-otoriteli oyun odaları.
- Hareket, hücre bölünmesi, kütle fırlatma, yem, virüs, rakip tüketme ve yeniden doğma akışları.
- Oda ve sunucu durumunun sağlık uç noktası üzerinden raporlanması.
- Yeni oyuncu ve izleyici bağlantılarının sunucu tarafında doğrulanması.
- Redis ile geçici durum ve oda sahipliği koordinasyonu.
- Birden fazla sunucu örneği için ayrı örnek kimliği ve oda listesi tanımlayabilen yapı.


## Teknoloji altyapısı

| Katman                 | Teknoloji                       |
| ---------------------- | ------------------------------- |
| Web uygulaması         | Next.js, React, TypeScript      |
| Oyun sunucusu          | Node.js, TypeScript, WebSocket  |
| Oyun çekirdeği         | Paylaşılan TypeScript paketleri |
| Veritabanı             | PostgreSQL, Drizzle ORM         |
| Oturum ve koordinasyon | Redis                           |
| Kimlik doğrulama       | AGARZ hesap/oturum API'leri     |
| E-posta                | Resend entegrasyonu             |
| Paket yönetimi         | pnpm workspaces                 |
| Yerel servisler        | Docker Compose                  |

## Depo yapısı

```text
apps/
  web/              Next.js web uygulaması, Lobby, oyun istemcisi, API ve admin arayüzü
  game-server/      Sunucu-otoriteli WebSocket oyun sunucusu

packages/
  game-core/        Oyun kuralları ve simülasyon
  protocol/         İstemci/sunucu mesaj ve protokol tanımları
  database/         PostgreSQL şeması, sorgular ve yönetim komutları

docs/
  ARCHITECTURE.md   Mimari kararlar
  RESEARCH.md       Araştırma ve kaynak notları
  ROADMAP.md        Proje yol haritası
  LOCAL_TESTING.md  Windows yerel test rehberi
```



### 1. Depoyu klonla

```powershell
New-Item -ItemType Directory -Force -Path C:\Projeler | Out-Null
git clone https://github.com/selimstone/agarz.git C:\Projeler\agarz
cd C:\Projeler\agarz
```

### 2. pnpm sürümünü hazırla

```powershell
npm install --global pnpm@9.15.0
pnpm --version
```

Çıktının 9.15.0 olduğunu doğrula.

### 3. Ortam dosyasını oluştur

```powershell
Copy-Item .env.example .env
notepad .env
```

.env dosyasını kendi altyapına göre düzenle. Supabase kullanıyorsan Supabase Session Pooler bağlantı bilgisini DATABASE_URL alanına yaz. DIRECT_URL, migration/Drizzle işlemleri için kullanılır; IPv4-only bir ağdaysan Supabase Session Pooler adresiyle de tanımlanabilir. Yerel PostgreSQL kullanacaksan örnek dosyadaki yorumda belirtilen yerel bağlantıya geç.

GAME_TICKET_SECRET için en az 32 byte uzunluğunda rastgele bir değer üret:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Üretilen değeri yalnızca .env dosyasına koy. Gizli anahtarları GitHub'a veya herkese açık mesajlara gönderme.

### 4. Bağımlılıkları kur

```powershell
pnpm install --no-frozen-lockfile
pnpm --filter @agarz/database build
```

### 5. Redis ve veritabanı bağlantısını hazırla

Supabase PostgreSQL kullanıyorsan ve yalnızca Redis'i yerelde çalıştırmak istiyorsan:

```powershell
docker compose up -d redis
docker compose ps
```

Yerel PostgreSQL de kullanacaksan .env içindeki DATABASE_URL değerini yerel Docker veritabanına göre yapılandır ve iki servisi başlat:

```powershell
docker compose up -d postgres redis
docker compose ps
```

İlk kez oluşturulan yerel PostgreSQL veritabanında migration dosyalarının sırası önemlidir. 0001_initial.sql boş veritabanına yalnızca bir kez uygulanır; sonraki migration dosyaları artan sırayla çalıştırılır. Mevcut veya production veritabanında 0001_initial.sql dosyasını tekrar çalıştırma. Migration adımları ve yerel veritabanı ayrıntıları için docs/LOCAL_TESTING.md dosyasını incele.

Bu son Lobby/admin değişiklikleri için yeni Supabase migration'ı eklenmemiştir. SEO ve oyun FFA ayarları mevcut app_settings kayıtlarında saklanır. Production veritabanına bu README adımlarını izleyerek otomatik migration uygulama.

## Ortam değişkenleri

.env.example dosyasındaki temel alanlar:

| Değişken                | Açıklama                                                              |
| ----------------------- | --------------------------------------------------------------------- |
| NEXT_PUBLIC_APP_URL     | Web uygulamasının kök adresi; yerelde http://localhost:3000           |
| NEXT_PUBLIC_GAME_WS_URL | Tarayıcının bağlanacağı WebSocket adresi; yerelde ws://localhost:4000 |
| DATABASE_URL            | Uygulamanın PostgreSQL bağlantısı; sunucu tarafında kalmalıdır        |
| DIRECT_URL              | Şema/migration işlemleri için doğrudan veya uygun pooler bağlantısı   |
| DATABASE_POOL_SIZE      | Veritabanı bağlantı havuzu boyutu                                     |
| REDIS_URL               | Redis bağlantısı; yerelde redis://localhost:6379                      |
| GAME_TICKET_SECRET      | Oyun bağlantı biletlerini imzalayan gizli anahtar                     |
| ADMIN_OWNER_EMAIL       | İlk Owner rolü için kullanılacak hesap e-postası                      |
| GAME_SERVER_PORT        | Oyun sunucusunun portu; yerelde 4000                                  |
| GAME_SERVER_INSTANCE_ID | Oyun sunucusu örneğinin benzersiz kimliği                             |
| GAME_SERVER_ROOMS       | Bu örneğin yöneteceği FFA oda kimlikleri                              |
| GAME_SERVER_PUBLIC_URL  | İstemci bağlantısı için oyun sunucusunun erişilebilir adresi          |
| GAME_SERVER_HEALTH_URL  | Yönetim ve Lobby durum kontrolünün kullanacağı sağlık adresi          |
| ALLOWED_WEB_ORIGINS     | WebSocket bağlantısına izin verilen web kökenleri                     |
| RESEND_API_KEY          | Kayıt doğrulaması ve parola kurtarma e-postaları için Resend anahtarı |
| AUTH_EMAIL_FROM         | Resend üzerinde doğrulanmış gönderen adresi                           |

Yeni hesap e-posta doğrulaması için Resend anahtarı ve doğrulanmış gönderen adresi gerekir. E-posta ayarları yapılmazsa kayıt/doğrulama ve parola kurtarma e-posta akışları tamamlanamaz. Doğrulamayı devre dışı bırakmak yerine Resend'i doğru yapılandır.

## Uygulamayı çalıştırma

Önce Redis ve PostgreSQL bağlantılarının hazır olduğunu doğrula. Sonra depo kökünde:

```powershell
pnpm dev
```

Bu komut database workspace derlemesini yapar ve web uygulamasıyla oyun sunucusunu paralel başlatır. Terminal penceresini açık tut.

| Servis                        | Adres                        |
| ----------------------------- | ---------------------------- |
| AGARZ Lobby                   | http://localhost:3000        |
| Yönetim paneli                | http://localhost:3000/admin  |
| Oyun sunucusu sağlık kontrolü | http://localhost:4000/health |

Oyun sunucusunu kontrol etmek için ikinci bir PowerShell penceresinde:

```powershell
Invoke-RestMethod http://localhost:4000/health | ConvertTo-Json -Depth 6
```

Yanıtta sunucu durumu, FFA erişimi ve oda bilgileri görünmelidir. Oyuncu ve izleyici sayıları boş bir sunucuda sıfır olabilir.

### İlk Owner hesabı

1. .env içindeki ADMIN_OWNER_EMAIL alanına kendi test Owner e-posta adresini yaz.
2. Resend ayarlarını tamamla ve gönderen adresi doğrula.
3. Lobby üzerinden bu e-posta adresiyle hesap oluştur; e-posta doğrulamasını tamamla.
4. Depo kökünde şu komutu çalıştır:

```powershell
pnpm admin:bootstrap
```

5. Başarılı işlemden sonra /admin adresini aç ve Owner yetkisini doğrula.

Bootstrap komutu yalnızca sistemde henüz Owner rolü bulunmuyorsa ilk Owner rolünü atar. Var olan Owner rolünü başka hesaba taşımaz.

## Test ve doğrulama

Komutlar depo kökünde çalıştırılır:

```powershell
pnpm --filter @agarz/database build
pnpm typecheck
pnpm test
pnpm build
```

Oyun sunucusunu ve gerekli servisleri çalıştırdıktan sonra iki istemcili WebSocket smoke testi:

```powershell
pnpm --filter @agarz/game-server smoke:multiplayer
```

Bu smoke testi otomatik bir temel bağlantı kontrolüdür; iki gerçek tarayıcı penceresinde oynanışı, görsel davranışı veya production ağ koşullarını tek başına doğrulamaz.

GitHub Actions CI akışı biçim kontrolü/lint, typecheck, birim testleri, PostgreSQL 16 üzerinde migration doğrulaması ve workspace build aşamalarını çalıştırır.

## Manuel test kontrol listesi

Aşağıdaki kontrolleri gerçek tarayıcıda yap. Oyna/İzle gibi çok oyunculu akışlarda iki ayrı tarayıcı profili veya bir normal pencere ve bir gizli pencere kullan.


## Bilinen sınırlar

- E-posta doğrulama ve parola kurtarma için Resend hesabının yapılandırılması gerekir. RESEND_API_KEY ve AUTH_EMAIL_FROM olmadan gerçek e-posta teslimatı doğrulanamaz.
- FFA yönetim anahtarı yeni bağlantı girişlerini kontrol eder; oyun sunucusu sürecini kapatmaz ve açık oturumları zorla sonlandırmaz.
- Lobby seçenekleri oyun görünümü ve kullanıcı arayüzü tercihlerini yönetir. Yem kütlesi, bölünme eşiği ve virüs besleme eşiği gibi temel fizik sabitleri bu sürümde yönetim panelinden düzenlenemez.
- Gerçek tarayıcılar arası oyun testi, uzun süreli yük testi, ağ kesintisi/failover ve production güvenlik testi CI kapsamının dışındadır.
- Bu sürümde yeni bir Supabase migration'ı gerektiren Lobby/SEO/FFA ayarı şeması değişikliği yoktur. Üretim veritabanına doğrudan şema değişikliği uygulama.

## Güvenlik ve veri

- Gerçek sırlar .env dosyasında tutulur; .env repository'ye commit edilmemelidir.
- Veritabanı parolası, oyun bileti imzalama anahtarı ve e-posta sağlayıcı anahtarı istemci tarafına aktarılmamalıdır.
- Skor, oyun durumu, Gold ve yönetici rolü gibi kritik bilgiler için istemci güvenilir kaynak kabul edilmez.
- Yönetim yetkileri API tarafında doğrulanır.
- Veritabanı ve Redis bağlantı noktalarını production ortamında internete doğrudan açma.
- Production dağıtımı öncesinde ortam değişkenlerini, TLS/WebSocket adreslerini, CORS/origin izinlerini, Redis erişimini ve veritabanı yedeklerini ayrıca doğrula.
