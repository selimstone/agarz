# FFA — Supabase ile Yerel Oynanış Testi

Bu rehber yalnızca FFA'yı kendi Windows bilgisayarında açıp test etmek içindir. Mevcut `C:\Projeler\agarz` klasörünü, başka geliştirme dallarını ve yerel değişikliklerini etkilememek için ayrı bir klasör kullanılır.

## 1. Ayrı test kopyasını indir

PowerShell:

```powershell
New-Item -ItemType Directory -Force -Path C:\Projeler | Out-Null
git clone --branch feat/ffa-authoritative-rebuild --single-branch https://github.com/selimstone/agarz.git C:\Projeler\agarz-ffa-test
cd C:\Projeler\agarz-ffa-test
```

Repository private olduğu için GitHub kimlik doğrulaması istenebilir. Bu işlem mevcut `C:\Projeler\agarz` klasöründe checkout veya branch değiştirme yapmaz.

## 2. Gerekli araçlar

- Node.js 22 veya üzeri
- pnpm 9.15.0

Sürümleri kontrol et:

```powershell
node --version
pnpm --version
```

pnpm sürümü farklıysa:

```powershell
npm install --global pnpm@9.15.0
```

## 3. Supabase bağlantısını yerel ortama tanımla

```powershell
Copy-Item .env.example .env
notepad .env
```

Supabase Dashboard'da doğru proje olan **agarz** projesini aç: Project Ref `tpjihpbygaflrpopuesd`. **Connect** bölümünden **Session Pooler** bağlantı bilgisini al. Transaction Pooler yerine Session Pooler seç ve bağlantı dizesini `.env` içindeki `DATABASE_URL` alanına koy. Bağlantı dizesinde `sslmode=require` bulunmalı.

Örnek biçim (gerçek parola ve host değerlerini Supabase'in verdiği değerlerle değiştir):

```dotenv
DATABASE_URL=postgresql://postgres.tpjihpbygaflrpopuesd:<DB_PASSWORD>@<SESSION_POOLER_HOST>:5432/postgres?sslmode=require
DATABASE_POOL_SIZE=5
DIRECT_URL=
```

Aşağıdaki yerel ayarları da kontrol et:

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_GAME_WS_URL=ws://localhost:4000
REDIS_URL=
GAME_TICKET_SECRET=<en az 32 byte rastgele gizli değer>
GAME_SERVER_PORT=4000
GAME_SERVER_REGION=local
GAME_SERVER_INSTANCE_ID=local-game-server-1
GAME_SERVER_ROOMS=ffa-1,ffa-2,ffa-3,ffa-4,ffa-5
GAME_SERVER_PUBLIC_URL=ws://localhost:4000
ALLOWED_WEB_ORIGINS=http://localhost:3000
```

`GAME_TICKET_SECRET` üretmek için PowerShell'de:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Üretilen değeri yalnızca kendi `.env` dosyana koy. `DATABASE_URL` ve `GAME_TICKET_SECRET` değerlerini GitHub'a veya sohbete gönderme.

**İlk tek-sunucu testinde `REDIS_URL` boş kalmalı.** Böylece web uygulaması ve game-server aynı yerel FFA odasına doğrudan bağlanır; Redis/Docker kurulumu gerekmez. Bu ayar çoklu sunucu/oda sahipliği testi için değildir.

**E-posta servisi gerekmez.** İlk oynanış testinde kayıt açmak yerine misafir oyuncu olarak katılabilirsin. Bu nedenle `RESEND_API_KEY` ve `AUTH_EMAIL_FROM` ilk FFA testi için gerekli değildir.

## 4. Bağımlılıkları kur ve kod kontrollerini çalıştır

```powershell
pnpm install --no-frozen-lockfile
pnpm --filter @agarz/database build
pnpm typecheck
pnpm test
pnpm build
```

Herhangi bir komut hata verirse hata çıktısını sakla ve sonraki adıma geçmeden bildir. Çıktı paylaşırken bağlantı dizesi veya gizli anahtarları paylaşma.

## 5. Web uygulamasını ve FFA sunucusunu başlat

Aynı klasörde:

```powershell
pnpm dev
```

Bu komut web uygulamasını ve WebSocket oyun sunucusunu birlikte başlatır. Terminal açık kalmalı.

Yeni bir PowerShell penceresinde sağlık kontrolü yap:

```powershell
Invoke-RestMethod http://localhost:4000/health | ConvertTo-Json
```

Oyun sunucusunun `status: ok` döndürmesini bekle. Ardından tarayıcıda aç:

- Oyun: http://localhost:3000/play
- Oyun sunucusu sağlık kontrolü: http://localhost:4000/health

## 6. İki oyunculu FFA testi

1. İlk tarayıcı penceresinde `/play` sayfasını aç ve bir oyuncu adıyla misafir olarak katıl.
2. İkinci bir tarayıcı profili veya gizli pencere aç.
3. Aynı `/play` sayfasına farklı bir oyuncu adıyla katıl.
4. İki oyuncunun aynı FFA odasında göründüğünü, hareketi, bölünmeyi, kütle fırlatmayı, virüs etkileşimini, skor tablosunu ve sohbeti kontrol et.
5. Pencerelerden birini kapatıp diğer oyuncunun bağlantısının ve oyunun devam ettiğini doğrula.

İki tarayıcı testi için web ve game-server çalışır durumda kalmalı.

Ayrıca ikinci PowerShell penceresinde otomatik çoklu oyuncu smoke testini çalıştırabilirsin:

```powershell
pnpm --filter @agarz/game-server smoke:multiplayer
```

Bu test iki misafir oyuncunun aynı odaya katılmasını, sohbet yayını, salt okunur izleyiciyi ve tek kullanımlık oyun biletinin tekrar kullanımının reddedilmesini kontrol eder.

## 7. Bu test sırasında yapılmaması gerekenler

- Supabase üzerinde migration çalıştırma. Mevcut projede `0001–0015` migration'ları uygulanmış durumda. `0014` yalnızca izole sentetik site içeriği ekledi; `0015` özel AGARZ tablolarını RLS ile koruyor.
- `scripts/apply-supabase-migrations.ps1` betiğini çalıştırma. Migration sürüm karşılaştırmasında `.sql` uzantısı uyumsuzluğu tespit edildi; betik düzeltilmeden kullanılmamalı.
- `docker compose down -v`, veritabanı sıfırlama veya tablo silme komutu çalıştırma.
- `C:\Projeler\agarz` klasöründe branch değiştirme veya dosya temizleme işlemi yapma.
- `.env` dosyasını paylaşma.

Test sırasında hata alırsan hangi adımda olduğunu ve terminaldeki hata metnini gönder. `.env`, parola, JWT, cookie veya bağlantı dizesi içeren satırları paylaşma.
