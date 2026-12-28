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

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Üretilen değeri yalnızca .env dosyasına koy. Gizli anahtarları GitHub'a veya herkese açık mesajlara gönderme.

### 3. Bağımlılıkları kur

```powershell
pnpm install --no-frozen-lockfile
pnpm --filter @agarz/database build
```

### 4. Redis ve veritabanı bağlantısını hazırla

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

## Uygulamayı çalıştırma

PostgreSQL bağlantısı web ve oyun sunucusunun veritabanı işlemleri için gereklidir. Redis, oyun sunucusu ve gerçek zamanlı oyun akışları için gereklidir; yalnızca web sayfalarını, sıralamaları, klanları, profilleri veya admin panelini görüntülemek için oyun sunucusunu başlatman gerekmez.

### Yalnızca Web uygulaması

Kök dizindeki `.env` dosyasını kullanarak yalnızca Next.js uygulamasını başlatır. Oyun sunucusunu başlatmaz:

```powershell
cd C:\Projeler\agarz\apps\web
pnpm dev
```

Web sayfaları ve veritabanına bağlı içerikler PostgreSQL'den yüklenmeye devam eder. Oyun sunucusu kapalıysa admin üst çubuğunda **Server aktif değil. FFA'lar çalışmıyor.** durumu gösterilir. Oyun bileti/maç başlatma akışları için Game Server ve Redis gerekir.

### Yalnızca Game Server

Kök dizindeki `.env` dosyasını yükler, database workspace paketini derler ve yalnızca WebSocket oyun sunucusunu başlatır:

```powershell
cd C:\Projeler\agarz\apps\game-server
pnpm dev
```

Sağlık uç noktası: http://localhost:4000/health

### Web ve Game Server birlikte

İki uygulamayı da başlatmak için depo köküne dön:

```powershell
cd C:\Projeler\agarz
pnpm dev
```

Bu komut database workspace paketini bir kez derler ve Web ile Game Server uygulamalarını paralel başlatır. Her iki uygulama da aynı kök `.env` dosyasını kullanır. Terminal penceresini açık tut.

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

## Bilinen sınırlar

- E-posta doğrulama ve parola kurtarma için Resend hesabının yapılandırılması gerekir. RESEND_API_KEY ve AUTH_EMAIL_FROM olmadan gerçek e-posta teslimatı doğrulanamaz.
- FFA yönetim anahtarı yeni bağlantı girişlerini kontrol eder; oyun sunucusu sürecini kapatmaz ve açık oturumları zorla sonlandırmaz.
- Lobby seçenekleri oyun görünümü ve kullanıcı arayüzü tercihlerini yönetir.

## Güvenlik ve veri

- Gerçek sırlar .env dosyasında tutulur; .env repository'ye commit edilmemelidir.
- Veritabanı parolası, oyun bileti imzalama anahtarı ve e-posta sağlayıcı anahtarı istemci tarafına aktarılmamalıdır.
- Skor, oyun durumu, Gold ve yönetici rolü gibi kritik bilgiler için istemci güvenilir kaynak kabul edilmez.
- Yönetim yetkileri API tarafında doğrulanır.
- Veritabanı ve Redis bağlantı noktalarını production ortamında internete doğrudan açma.
- Production dağıtımı öncesinde ortam değişkenlerini, TLS/WebSocket adreslerini, CORS/origin izinlerini, Redis erişimini ve veritabanı yedeklerini ayrıca doğrula.
