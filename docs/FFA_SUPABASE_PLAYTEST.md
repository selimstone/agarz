# Supabase ile Yerel FFA Oynanış Testi

Bu rehber, AGARZ web uygulaması ve FFA oyun sunucusunu kendi Windows bilgisayarında çalıştırırken Supabase PostgreSQL veritabanına bağlanmak içindir. Test için ayrı bir klasör kullanılır; böylece mevcut çalışma klasörün ve yerel değişikliklerin etkilenmez.

> **Önemli:** Bu rehber canlı veya ortak veritabanında migration çalıştırmayı kapsamaz. Test sırasında Supabase şemasını değiştirme.

## 1. Güncel ana dalı ayrı klasöre klonla

PowerShell:

~~~powershell
New-Item -ItemType Directory -Force -Path C:\Projeler | Out-Null
git clone --branch main --single-branch https://github.com/selimstone/agarz.git C:\Projeler\agarz-ffa-test
cd C:\Projeler\agarz-ffa-test
~~~

Depo özel olduğu için GitHub hesabının erişim izni bulunmalıdır. Bu işlem mevcut C:\Projeler\agarz klasöründe dal değiştirmez.

## 2. Gerekli araçları kontrol et

- Node.js 22 veya üzeri
- pnpm 9.15.0
- Docker Desktop (bu rehberde Redis'i yerel çalıştırmak için)

~~~powershell
node --version
pnpm --version
~~~

pnpm sürümünü kurmak veya sabitlemek için:

~~~powershell
npm install --global pnpm@9.15.0
~~~

## 3. Ortam dosyasını hazırla

~~~powershell
Copy-Item .env.example .env
notepad .env
~~~

Supabase panelinde doğru veritabanı projesini seç ve Connect bölümünden Session Pooler bağlantısını al. IPv4 ağı üzerinden bağlantı için Session Pooler kullan; bağlantı dizesinde sslmode=require bulunmalıdır.

.env dosyasındaki aşağıdaki alanları kendi proje bilgilerinle doldur:

~~~dotenv
DATABASE_URL=postgresql://postgres.<PROJECT_REF>:<DB_PASSWORD>@<SESSION_POOLER_HOST>:5432/postgres?sslmode=require
DATABASE_POOL_SIZE=3
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_GAME_WS_URL=ws://localhost:4000
REDIS_URL=redis://localhost:6379
GAME_TICKET_SECRET=BURAYA_RASTGELE_GIZLI_DEGER
GAME_SERVER_PORT=4000
GAME_SERVER_REGION=local
GAME_SERVER_INSTANCE_ID=local-game-server-1
GAME_SERVER_PUBLIC_URL=ws://localhost:4000
GAME_SERVER_HEALTH_URL=http://localhost:4000/health
ALLOWED_WEB_ORIGINS=http://localhost:3000
~~~

DIRECT_URL alanı yalnızca migration/şema işlemleri için gereklidir. Bu oynanış testinde veritabanı migration'ı çalıştırmayacağın için doldurmak zorunda değilsin.

Oyun bileti anahtarı üretmek için:

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
~~~

Üretilen değeri yalnızca kendi .env dosyana koy. DATABASE_URL, oyun bileti anahtarı, Supabase sunucu anahtarı ve diğer sırları GitHub'a veya sohbete gönderme.

## 4. Yerel Redis'i başlat

Bu testte Supabase PostgreSQL uzakta, Redis ise yerel bilgisayarında çalışır:

~~~powershell
docker compose up -d redis
docker compose ps
docker compose exec redis redis-cli ping
~~~

Son komutun PONG yanıtı vermesi gerekir. Birden fazla oyun sunucusu/oda sahipliği koordinasyonu test edilirken tüm sunucu örnekleri aynı Redis servisine bağlanmalıdır.

## 5. Bağımlılıkları kur ve kod kontrollerini çalıştır

Depo kökünde:

~~~powershell
pnpm install --no-frozen-lockfile
pnpm --filter @agarz/database build
pnpm typecheck
pnpm test
pnpm build
~~~

Bir komut hata verirse hata çıktısını kaydet. Çıktıyı paylaşmadan önce bağlantı dizelerini, anahtarları, tokenları ve parolaları temizle.

## 6. Web uygulamasını ve oyun sunucusunu başlat

~~~powershell
pnpm dev
~~~

Bu komut web uygulamasını ve WebSocket oyun sunucusunu birlikte başlatır. Terminal penceresini açık tut.

Başka bir PowerShell penceresinde sağlık kontrolü yap:

~~~powershell
Invoke-RestMethod http://localhost:4000/health | ConvertTo-Json -Depth 6
~~~

Ardından tarayıcıda şu sayfaları aç:

- Oyun: http://localhost:3000/play
- Web sağlık kontrolü: http://localhost:3000/health
- Oyun sunucusu sağlık kontrolü: http://localhost:4000/health

## 7. İki oyunculu FFA testi

1. İlk tarayıcı penceresinde /play sayfasını aç ve bir oyuncu adıyla misafir olarak katıl.
2. İkinci bir tarayıcı profili veya gizli pencere aç.
3. Aynı FFA odasına farklı bir oyuncu adıyla katıl.
4. İki oyuncunun da aynı odada göründüğünü ve hareketlerin iki istemciye aktarıldığını kontrol et.
5. Sohbet mesajının diğer oyuncuya ulaştığını doğrula.
6. İstemcilerden birini kapat ve diğer istemcinin bağlantısının devam ettiğini kontrol et.

### Otomatik çok oyunculu smoke testi

Web uygulaması ve oyun sunucusu çalışırken ikinci PowerShell penceresinde:

~~~powershell
pnpm --filter @agarz/game-server smoke:multiplayer
~~~

Test; iki bağımsız oyuncunun aynı odaya katılmasını, oda sohbetinin diğer oyuncuya iletilmesini, izleyicinin salt okunur olmasını ve oyun biletinin tekrar kullanımının reddedilmesini denetler.

Bu smoke testi tüm oyun mekaniklerini, gerçek internet koşullarını veya production yükünü doğrulamaz.

## 8. Bu testte yapılmaması gerekenler

- Supabase veritabanında migration çalıştırma, tablo silme veya veritabanını sıfırlama.
- Yerel test için gerekli olmayan canlı ödeme işlemi başlatma.
- docker compose down -v komutunu çalıştırma; bu komut yerel veri hacimlerini silebilir.
- Mevcut C:\Projeler\agarz çalışma klasöründe dal değiştirme veya dosya temizleme işlemi yapma.
- .env dosyasını veya gizli değerleri paylaşma.

Test bitince uygulamayı Ctrl+C ile durdurabilir, yerel Redis servisini veriyi silmeden kapatabilirsin:

~~~powershell
docker compose stop redis
~~~

Bir hata bildirirken hangi adımda olduğunu ve gizli bilgileri çıkarılmış hata metnini paylaş.
