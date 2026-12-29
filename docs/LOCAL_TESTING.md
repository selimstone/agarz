# Windows Yerel Kurulum ve Test Rehberi

Bu belge, AGARZ'ı Windows 11 ve PowerShell üzerinde yerel olarak kurmak, çalıştırmak ve temel özelliklerini denemek için hazırlanmıştır.

## 1. Gereksinimler

| Araç | Gereksinim | Kullanım |
| --- | --- | --- |
| Git for Windows | Güncel sürüm | Depoyu klonlama |
| Node.js | 22 veya üzeri | Web ve oyun sunucusu |
| pnpm | 9.15.0 | Monorepo paket yönetimi |
| Docker Desktop | Güncel sürüm | Yerel PostgreSQL ve Redis |
| Visual Studio Code | İsteğe bağlı | Kod ve yapılandırma dosyaları |

İndirme adresleri:

- Node.js: https://nodejs.org/en/download/
- Git: https://git-scm.com/download/win
- Docker Desktop: https://docs.docker.com/desktop/setup/install/windows-install/
- GitHub Desktop: https://desktop.github.com/
- Visual Studio Code: https://code.visualstudio.com/

Docker Desktop, Windows ortamına göre WSL 2 kurulumu isteyebilir.

## 2. Depoyu klonla

Bu depo özeldir. GitHub hesabının depoya erişim izni olduğundan emin ol.

~~~powershell
New-Item -ItemType Directory -Force -Path C:\Projeler | Out-Null
git clone https://github.com/selimstone/agarz.git C:\Projeler\agarz
cd C:\Projeler\agarz
~~~

GitHub Desktop kullanıyorsan File → Clone Repository → URL yolunu izleyip aynı depo adresini ve yerel klasörü seçebilirsin.

## 3. Araç sürümlerini doğrula

PowerShell'de:

~~~powershell
node --version
npm --version
git --version
docker --version
docker compose version
~~~

Node.js sürümü 22 veya üzeri olmalıdır. pnpm sürümünü 9.15.0 olarak sabitle:

~~~powershell
npm install --global pnpm@9.15.0
pnpm --version
~~~

## 4. Ortam dosyasını oluştur

Depo kök dizininde:

~~~powershell
Copy-Item .env.example .env
notepad .env
~~~

Yerel Docker PostgreSQL kullanacaksan DATABASE_URL ve DIRECT_URL değerlerini yerel veritabanına ayarla. Örnek yapılandırma:

~~~dotenv
DATABASE_URL=postgresql://agarz:agarz_dev@localhost:5432/agarz
DIRECT_URL=postgresql://agarz:agarz_dev@localhost:5432/agarz
DATABASE_POOL_SIZE=3
REDIS_URL=redis://localhost:6379
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_GAME_WS_URL=ws://localhost:4000
GAME_TICKET_SECRET=BURAYA_RASTGELE_GIZLI_DEGER
ADMIN_OWNER_EMAIL=agarz-owner-test@example.com
GAME_SERVER_PORT=4000
GAME_SERVER_REGION=local
GAME_SERVER_INSTANCE_ID=local-game-server-1
GAME_SERVER_PUBLIC_URL=ws://localhost:4000
GAME_SERVER_HEALTH_URL=http://localhost:4000/health
ALLOWED_WEB_ORIGINS=http://localhost:3000
~~~

Oyun bileti için güvenli ve rastgele bir değer üret:

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
~~~

Üretilen değeri sadece kendi .env dosyana yapıştır. Gerçek parolaları, erişim anahtarlarını ve bağlantı dizelerini kimseyle paylaşma.

Supabase Storage ile ilişkili avatar/skin özelliklerini test edeceksen .env.example içindeki Supabase URL ve sunucu anahtarı alanlarını da doğru proje bilgileriyle yapılandır. Bu anahtarları NEXT_PUBLIC_ önekiyle tanımlama.

## 5. Bağımlılıkları kur

Depo kökünde:

~~~powershell
pnpm install --no-frozen-lockfile
~~~

Depoda pnpm-lock.yaml dosyası bulunur. Bu komut, CI iş akışındaki kurulum biçimiyle uyumludur.

## 6. Yerel PostgreSQL ve Redis'i başlat

Docker Desktop'ın çalıştığını doğrula. Ardından:

~~~powershell
docker compose up -d postgres redis
docker compose ps
~~~

Servislerin hazır olduğunu kontrol et:

~~~powershell
docker compose exec postgres pg_isready -U agarz -d agarz
docker compose exec redis redis-cli ping
~~~

PostgreSQL için bağlantı kabul edildiğini, Redis için PONG yanıtını görmelisin. Docker Compose, veritabanı ve Redis portlarını 127.0.0.1 üzerinde dinleyecek şekilde sınırlar; bu portları yerel ağ veya internete açma.

## 7. Yerel veritabanını oluştur ve migration'ları uygula

Bu adım yalnızca yeni ve boş yerel veritabanı içindir. Ortak veya canlı Supabase veritabanında bu işlemi kullanma.

Migration dosyalarını dosya adına göre sıralayarak uygulamak için depo kökünde PowerShell'de:

~~~powershell
Get-ChildItem .\packages\database\migrations\*.sql |
  Sort-Object Name |
  ForEach-Object {
    Write-Host "Uygulanıyor: $($_.Name)"
    Get-Content -Raw $_.FullName |
      docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
    if ($LASTEXITCODE -ne 0) {
      throw "Migration başarısız oldu: $($_.Name)"
    }
  }
~~~

Bu sıralama, GitHub Actions CI iş akışının SQL dosyalarını uygulama sırasıyla uyumludur. Migration adlarında aynı sayısal öneke sahip birden fazla dosya bulunduğundan yalnızca sayısal öneke göre elle sıralama yapma.

Bir migration hata verirse devam etme. Hata metnini kaydet; veritabanını silerek veya migration'ı tekrar tekrar çalıştırarak sorunu gizlemeye çalışma. Mevcut veritabanında 0001_initial.sql dosyasını tekrar uygulama.

## 8. Kod kontrollerini çalıştır

Depo kökünde:

~~~powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
~~~

Komutları sırayla çalıştır. Hata oluşursa tam hata çıktısını kaydet; paylaşmadan önce gizli değerleri temizle.

## 9. Web uygulamasını ve oyun sunucusunu başlat

Tüm servisleri birlikte başlatmak için depo kökünde:

~~~powershell
pnpm dev
~~~

Bu komut önce database workspace paketini derler ve ardından web uygulamasıyla oyun sunucusunu birlikte çalıştırır. Terminal penceresini açık tut.

Başka bir PowerShell penceresinde oyun sunucusunu kontrol et:

~~~powershell
Invoke-RestMethod http://localhost:4000/health | ConvertTo-Json -Depth 6
~~~

Yerel adresler:

| Bölüm | Adres |
| --- | --- |
| Ana sayfa | http://localhost:3000 |
| Hesap | http://localhost:3000/account |
| Oyun | http://localhost:3000/play |
| Turnuvalar | http://localhost:3000/tournaments |
| Replay | http://localhost:3000/replays |
| Liderlik tablosu | http://localhost:3000/leaderboard |
| Maç geçmişi | http://localhost:3000/history |
| Web sağlık ekranı | http://localhost:3000/health |
| Yönetim paneli | http://localhost:3000/admin |
| Oyun sunucusu sağlık kontrolü | http://localhost:4000/health |

### Yalnızca web uygulaması

~~~powershell
cd C:\Projeler\agarz\apps\web
pnpm dev
~~~

### Yalnızca oyun sunucusu

~~~powershell
cd C:\Projeler\agarz\apps\game-server
pnpm dev
~~~

Her iki uygulama da depo kökündeki .env dosyasını kullanır.

## 10. İlk Owner hesabı

Yönetim panelini test etmek için ilk Owner hesabını oluşturabilirsin:

1. .env içindeki ADMIN_OWNER_EMAIL değerini kullanacağın test e-posta adresiyle eşleştir.
2. Yeni hesap kaydı ve doğrulama e-postası için Resend anahtarını ve doğrulanmış gönderen adresini yapılandır.
3. http://localhost:3000/account adresinden bu e-posta adresiyle kayıt ol ve e-posta doğrulamasını tamamla.
4. Depo kökünde komutu çalıştır:

~~~powershell
pnpm admin:bootstrap
~~~

Bu komut yalnızca sistemde henüz Owner rolü bulunmuyorsa ilk Owner rolünü atar. Var olan Owner rolünü başka hesaba taşımaz.

Owner parolasını yerel geliştirme ortamında güvenli şekilde yenilemek için:

~~~powershell
pnpm admin:reset-password
~~~

Komut yalnızca ADMIN_OWNER_EMAIL ile eşleşen ve zaten Owner rolüne sahip hesabı hedefler. Yeni parola terminalde gizlenerek istenir.

## 11. Temel FFA testi

1. http://localhost:3000/play sayfasını aç.
2. Misafir veya test hesabıyla oyuna katıl.
3. İkinci bir tarayıcı profili ya da gizli pencere aç.
4. Aynı odaya farklı bir oyuncu adıyla katıl.
5. Her iki istemcinin de aynı oyuncuları ve hareketleri gördüğünü doğrula.
6. Bir oyuncudan sohbet mesajı gönder ve diğer istemciye ulaştığını kontrol et.
7. İzleyici modunu ve salt okunur davranışı dene.

### Otomatik çok oyunculu testi

Web uygulaması ve oyun sunucusu çalışırken ayrı bir PowerShell penceresinde:

~~~powershell
pnpm --filter @agarz/game-server smoke:multiplayer
~~~

Bu test iki bağımsız oyuncunun aynı odaya katılmasını, sohbet iletimini, izleyicinin salt okunur olmasını ve oyun bileti tekrar kullanımının reddedilmesini kontrol eder. Tüm oyun mekaniklerini veya production yükünü doğrulamaz.

## 12. Rol ve moderasyon kontrolleri

Test için gerçek hesabın yerine ayrı test hesapları oluştur. Örneğin OwnerTest, ModeratorTest, AuditorTest ve PlayerTest adlarını kullanabilirsin.

| Rol | Test edilmesi gereken temel yetki |
| --- | --- |
| Owner | Tüm yönetim alanları ve rol yönetimi |
| Administrator | İzin verilen yönetim ve moderasyon işlemleri |
| Moderator | Moderasyon ve rapor inceleme izinleri |
| Support | Tanımlı salt okunur destek ekranları |
| Auditor | Denetim ve kayıtları salt okunur inceleme |
| Normal kullanıcı | Yönetim paneline ayrıcalıksız erişimin reddedilmesi |

Rol izinlerini hem arayüzde hem API yanıtlarında doğrula. Özellikle izin verilmeyen işlemlerin sunucu tarafından reddedildiğini kontrol et.

## 13. İsteğe bağlı: başka cihazdan yerel ağ testi

Bu testi yalnızca güvendiğin özel Wi-Fi ağında yap. PostgreSQL ve Redis portlarını başka cihazlara açma.

1. Windows'ta ipconfig komutunu çalıştır ve etkin ağ bağdaştırıcısının IPv4 adresini bul.
2. .env içindeki NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_GAME_WS_URL ve ALLOWED_WEB_ORIGINS değerlerini bu IP'ye göre güncelle.
3. Uygulamaları yeniden başlat.
4. Telefon veya ikinci bilgisayarda aynı Wi-Fi üzerinden http://BILGISAYAR_IP:3000/play adresini aç.
5. İki cihazdan aynı odaya katılıp oyuncu hareketlerinin aktarıldığını doğrula.

Test bitince .env adreslerini tekrar localhost değerlerine döndür.

## 14. E-posta ve ödeme testleri

- **Resend:** Kayıt doğrulama ve parola kurtarma e-postaları için API anahtarı ile doğrulanmış gönderen adres gerekir.
- **iyzico:** Gerçek ödeme akışını test etmek için merchant anahtarları, uygun base URL ve HTTPS callback gerekir. Önce sandbox ortamı kullanılmalıdır.
- Sağlayıcı erişimi yoksa başarılı e-posta veya ödeme sonucu uydurma; testi yapılandırma eksikliği olarak kaydet.
- Kart bilgileri AGARZ veritabanına yazılmamalıdır; ödeme sağlayıcısının barındırılan Checkout Form akışı kullanılmalıdır.

## 15. Durdurma ve verileri koruma

Uygulamaları çalıştıran terminalde Ctrl+C tuşlarına bas.

Yerel servisleri durdurmak için:

~~~powershell
docker compose stop
~~~

Veri hacimlerini koruyarak container'ları kaldırmak için:

~~~powershell
docker compose down
~~~

**docker compose down -v komutunu kullanma.** Bu seçenek yerel PostgreSQL ve Redis veri hacimlerini siler.
