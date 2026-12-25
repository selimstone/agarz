# AGARZ REPLICA — Windows Yerel Kurulum ve Test Rehberi

Bu rehber Windows 11 ve PowerShell içindir. Komutları sırayla uygula. İlk kez kurulum yaparken herhangi bir adımı atlama.

> **Durum notu:** Rehber mevcut kod ve GitHub Actions doğrulama akışını esas alır. Henüz harici ödeme, kullanıcıya açık parola kurtarma, otomatik turnuva-oyun odası bağlantısı ve çoklu sunucu oda sahipliği tamamlanmış kabul edilmez. Yerel Docker ve gerçek tarayıcı profili kontrolleri bu rehberle yapılır.

## 1. Gerekli programlar

Kurulması gerekenler:

1. **Git for Windows:** Repository'yi bilgisayara indirmek için.
2. **Node.js 22 LTS:** CI ortamı Node 22 kullanır; Node.js 22.24.0 ile kontrol edilmiştir.
3. **pnpm 9.15.0:** Projenin sabit paket yöneticisi.
4. **Docker Desktop:** Yerel PostgreSQL ve Redis servislerini çalıştırmak için.
5. **GitHub Desktop (önerilir):** Private repository'yi oturum açarak kolayca klonlamak için.
6. **Visual Studio Code (önerilir):** Kod ve yapılandırma dosyalarını görüntülemek için.

İndirme sayfaları:
- Node.js: https://nodejs.org/en/download/
- Git for Windows: https://git-scm.com/download/win
- Docker Desktop: https://docs.docker.com/desktop/setup/install/windows-install/
- GitHub Desktop: https://desktop.github.com/
- Visual Studio Code: https://code.visualstudio.com/

Kurulum sırasında Docker Desktop WSL 2 özelliğini etkinleştirmeyi isteyebilir. İstenirse Windows'u yeniden başlat ve Docker Desktop'ın tamamen açılmasını bekle.

## 2. GitHub repository'sini bilgisayara indirme

Repository private olduğundan erişim izni olan GitHub hesabınla oturum açmalısın.

### Önerilen yöntem: GitHub Desktop

1. GitHub Desktop'ı aç.
2. GitHub hesabınla oturum aç.
3. **File → Clone Repository** menüsünü aç.
4. **URL** sekmesine geç.
5. Repository adresini yaz: `https://github.com/selimstone/agarz.git`
6. Local Path alanına `C:\Projeler\agarz` yaz.
7. **Clone** seçeneğine bas.

### Alternatif yöntem: PowerShell

PowerShell aç ve aşağıdaki komutları sırayla çalıştır:

```powershell
New-Item -ItemType Directory -Force -Path C:\Projeler | Out-Null
git clone https://github.com/selimstone/agarz.git C:\Projeler\agarz
cd C:\Projeler\agarz
```

GitHub kimlik doğrulaması istenirse tarayıcı üzerinden GitHub hesabınla giriş yap. Private repository'ye erişim yetkin yoksa klonlama tamamlanmaz.

Bundan sonraki bütün terminal komutlarını repository kök klasöründe, yani `C:\Projeler\agarz` içinde çalıştır.

## 3. Kurulumları doğrulama

Yeni bir PowerShell penceresi aç:

```powershell
node --version
npm --version
git --version
docker --version
docker compose version
```

Node çıktısı `v22.x.x` olmalı. Ardından sabit pnpm sürümünü kur:

```powershell
npm install --global pnpm@9.15.0
pnpm --version
```

Son komut `9.15.0` göstermeli. Göstermezse devam etme; sürüm sorununu bildir.

## 4. Ortam dosyasını hazırlama

Repository kökünde:

```powershell
cd C:\Projeler\agarz
Copy-Item .env.example .env
notepad .env
```

Açılan dosyada aşağıdaki değerlerin bulunduğunu kontrol et:

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_GAME_WS_URL=ws://localhost:4000

DATABASE_URL=postgresql://agarz:agarz_dev@localhost:5432/agarz
REDIS_URL=redis://localhost:6379

GAME_TICKET_SECRET=BURAYA_KENDI_URETTIGIN_GIZLI_DEGERI_YAPISTIR
ADMIN_OWNER_EMAIL=agarz-owner-test@example.com

GAME_SERVER_PORT=4000
GAME_SERVER_REGION=local
GAME_SERVER_PUBLIC_URL=ws://localhost:4000
ALLOWED_WEB_ORIGINS=http://localhost:3000
```

`GAME_TICKET_SECRET` için yeni, rastgele bir gizli değer üretmek üzere PowerShell'de şu komutu çalıştır:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Komutun ürettiği değeri sadece kendi bilgisayarındaki `.env` dosyasına yapıştır. Bu değeri GitHub'a, ekran görüntüsüne veya sohbete gönderme.

`ADMIN_OWNER_EMAIL` değerini ilk ana yönetici hesabı için kullanacağın e-postayla aynı yap. Örnek e-posta adresi: `agarz-owner-test@example.com`. Sistem henüz e-posta doğrulaması göndermiyor; gerçek posta kutusu gerekmez, fakat bu değeri daha sonra kayıt ekranında aynen kullanmalısın.

Dosyayı kaydet ve kapat.

> `.env` dosyası Git tarafından yok sayılır. Gizli anahtarları paylaşma veya repository'ye ekleme.

## 5. Bağımlılıkları kurma

Aynı PowerShell penceresinde, `C:\Projeler\agarz` klasöründeyken:

```powershell
pnpm install
```

Bu işlem gerekli JavaScript paketlerini indirir. Repository kökündeki `pnpm-lock.yaml` dosyası sürümlenmiştir. `pnpm install` lockfile ile eşleşen bağımlılıkları kurmalıdır; beklenmeyen lockfile değişikliği görürsen dosyayı incelemeden commit etme.

### Servisleri başlatmadan önce kod kontrolü

Aynı klasörde aşağıdaki komutları sırayla çalıştır:

```powershell
pnpm typecheck
pnpm test
pnpm build
```

Üç komutun da hatasız tamamlanması gerekir. Herhangi biri hata verirse burada dur, hata metnini kaydet ve bildir. Bu kontroller başarılı olmadan veritabanı veya oyun testi aşamasına geçme.

## 6. PostgreSQL ve Redis servislerini başlatma

Docker Desktop'ın açık olduğunu doğrula. Repository kökünde:

```powershell
docker compose up -d postgres redis
docker compose ps
```

PostgreSQL ve Redis servislerinin `running` veya `healthy` durumda olması gerekir.

Servislerin hazır olduğunu ayrıca kontrol et:

```powershell
docker compose exec postgres pg_isready -U agarz -d agarz
docker compose exec redis redis-cli ping
```

Beklenen yanıtlar sırasıyla `accepting connections` ve `PONG`.

PostgreSQL ve Redis portları yalnızca kendi bilgisayarına (`127.0.0.1`) bağlanacak şekilde ayarlanmıştır; LAN testinde bu servisleri diğer cihazlara açma.

### Veritabanı tablolarını oluşturma

Aşağıdaki migration komutunu ilk kurulumda bir kez çalıştır:

```powershell
Get-Content -Raw .\packages\database\migrations\0001_initial.sql | docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Komut tamamlandığında SQL işleminin `COMMIT` ile bittiğini görmelisin. Bu SQL dosyası kullanıcı, profil, oturum, Gold cüzdanı, skin, klan, maç, rapor, ban, yönetici rolü, denetim kaydı ve API hız sınırı tablolarını oluşturur.

**Migration sırası önemlidir:**
- `0001_initial.sql` yalnızca boş veritabanında ilk kurulum için bir kez çalıştırılır.
- `0002_reconcile_admin_roles_timestamp.sql`, eski `created_at` şemasını veri kaybetmeden `granted_at` ile uzlaştırır ve tekrar çalıştırılabilir.
- `0003_skin_marketplace.sql`, skin fiyatı ve satın alma geçmişi tablosunu ekler.
- `0004_app_settings.sql`, başlangıç oyun ayarlarını ekler; var olan ayar satırlarını değiştirmez.
- `0005_match_replays.sql`, maç replay karelerini saklayan tabloyu ekler.
- `0006_tournaments.sql`, turnuva, katılımcı ve tek eleme bracket tablolarını ekler.
- `0007_player_equipped_skin.sql`, oyuncu profilindeki kuşanılmış skin referansını ekler.
- `0008_teams.sql`, süreli Team kodları ve bağımsız Team üyeliklerini ekler.
- `0009_email_verification_and_password_reset.sql`, yeni e-posta doğrulama tokenlarını ekler ve mevcut hesapları erişimi koruyacak şekilde doğrulanmış olarak işaretler.
- `0010_gold_payments.sql`, iyzico Gold ödeme siparişlerini ve idempotent ödeme kimliklerini saklar.
- `0011_tournament_game_rooms.sql`, her turnuva maçına özel oda ve maç referansını ekler.

İlk kurulumda 0001 tamamlandıktan sonra 0002, 0003, 0004, 0005, 0006, 0007, 0008, 0009, 0010 ve 0011 dosyalarını sırayla çalıştır. Mevcut veritabanında 0001'i yeniden çalıştırma; yalnızca henüz uygulanmamış sonraki migration dosyalarını sırayla uygula:

```powershell
Get-Content -Raw .\packages\database\migrations\0002_reconcile_admin_roles_timestamp.sql | docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
Get-Content -Raw .\packages\database\migrations\0003_skin_marketplace.sql | docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
Get-Content -Raw .\packages\database\migrations\0004_app_settings.sql | docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
Get-Content -Raw .\packages\database\migrations\0005_match_replays.sql | docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
Get-Content -Raw .\packages\database\migrations\0006_tournaments.sql | docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
Get-Content -Raw .\packages\database\migrations\0007_player_equipped_skin.sql | docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Tabloları kontrol etmek için:

```powershell
docker compose exec postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\\dt"'
```


### E-posta doğrulama, parola kurtarma ve Gold ödemeleri

- Yeni hesap kaydı için Resend yapılandırılmalıdır: `RESEND_API_KEY`, `AUTH_EMAIL_FROM` ve doğrulama linklerinin kök adresi olan `NEXT_PUBLIC_APP_URL`.
- Gerçek Gold yüklemesi iyzico Checkout Form ile çalışır. `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL` ve HTTPS `IYZICO_CALLBACK_URL` gerekir. Sandbox için `IYZICO_BASE_URL=https://sandbox-api.iyzipay.com` kullanılabilir.
- Gold paketleri `GOLD_PACKAGES_JSON` ile yalnızca sunucuda tanımlanır. Örnek biçim: `[{"id":"small","name":"Small pack","gold":1000,"amountKurus":4990}]`. Bu sadece biçim örneğidir; gerçek fiyat ve Gold miktarlarını kendi ticari kararınla belirle.
- Ödeme callback'i iyzico detail API'sinden başarı, TRY para birimi, tam tutar, conversation id, payment id ve `fraudStatus=1` doğrulaması olmadan Gold kredisi vermez. `fraudStatus=0` beklemede kalır. Gerçek ödeme yalnızca iyzico hesabının merchant anahtarları/HTTPS callback adresi tanımlandığında denenebilir.
- Kimlik ve fatura bilgileri ödeme başlatılırken doğrudan iyzico'ya gönderilir; AGARZ ödeme tablosunda saklanmaz. Kart bilgileri hosted Checkout Form üzerinde girilir.

## 7. Web sitesini ve oyun sunucusunu başlatma

Repository kökünde:

```powershell
pnpm dev
```

Bu komut aynı anda Next.js web uygulamasını ve WebSocket oyun sunucusunu başlatır. Terminal penceresini açık bırak.

Yerel adresler:

| Bölüm | Adres |
|---|---|
| Ana sayfa | http://localhost:3000 |
| Hesap ekranı | http://localhost:3000/account |
| Oyun | http://localhost:3000/play |
| Turnuvalar | http://localhost:3000/tournaments |
| Replay | http://localhost:3000/replays |
| Global leaderboard | http://localhost:3000/leaderboard |
| Maç geçmişim | http://localhost:3000/history |
| Sağlık ekranı (admin) | http://localhost:3000/health |
| Admin paneli | http://localhost:3000/admin |
| Oyun sunucusu sağlık kontrolü | http://localhost:4000/health |

Yeni bir PowerShell penceresi açarak sağlık kontrolünü yap:

```powershell
Invoke-RestMethod http://localhost:4000/health | ConvertTo-Json
```

Beklenen yanıtta `status: ok` görülmeli. İlk açılışta oda ve oyuncu sayıları sıfır olabilir.

## 8. İlk ana yönetici hesabını oluşturma

1. Tarayıcıda http://localhost:3000/account adresini aç.
2. **Kayıt ol** sekmesine geç.
3. Oyuncu adı olarak `OwnerTest` yaz.
4. E-posta alanına `.env` dosyasındaki `ADMIN_OWNER_EMAIL` değerini aynen yaz.
5. En az 10 karakterli, kendine ait bir test parolası belirle.
6. **Hesap oluştur** seçeneğine bas.

Kayıt tamamlandıktan sonra ayrı bir PowerShell penceresi aç. Repository köküne geç ve ana yönetici rolünü tanımla:

```powershell
cd C:\Projeler\agarz
pnpm admin:bootstrap
```

Beklenen çıktı, owner rolünün e-posta hesabına verildiğini söylemelidir. Bu işlem yalnızca henüz owner yoksa ilk owner rolünü verir.

Şimdi tarayıcıda http://localhost:3000/admin adresini aç veya yenile. Yönetim paneline erişebilmelisin.

### Owner parolası unutulursa (yerel geliştirme)

Web arayüzünde henüz parola sıfırlama/e-posta akışı yoktur. Yerel geliştirme ortamında mevcut Owner hesabının parolasını güvenli biçimde yenilemek için repository kökünde şu komutu çalıştır:

```powershell
pnpm admin:reset-password
```

Komut yalnızca `.env` içindeki `ADMIN_OWNER_EMAIL` ile eşleşen ve veritabanında zaten `owner` rolüne sahip hesabın parolasını değiştirir. Yeni parola terminalde maskeli olarak iki kez istenir; parola komut satırı argümanına veya dosyaya yazılmaz. İşlem sonunda Owner hesabının mevcut oturumları iptal edilir. Bu komut Owner rolünü değiştirmez ve diğer hesaplara dokunmaz.

## 9. Alt yönetici hesapları ve rol testleri

Sistemde hazır test hesapları veya ortak parolalar yoktur. Her test hesabını kendin oluştur ve parolalarını yalnızca kendi bilgisayarında sakla.

Kayıt endpoint'i IP başına saatte en fazla 5 kayıt isteğine izin verir. Bu yüzden aşağıdaki dört test hesabını planlı şekilde oluştur; aynı saat içinde sürekli yeni hesap denemeleri yapma.

Önerilen yerel test hesapları:

| Amaç | Oyuncu adı | E-posta örneği |
|---|---|---|
| Ana yönetici | `OwnerTest` | `agarz-owner-test@example.com` |
| Moderator | `ModeratorTest` | `agarz-moderator-test@example.com` |
| Auditor | `AuditorTest` | `agarz-auditor-test@example.com` |
| Normal oyuncu | `PlayerTest` | `agarz-player-test@example.com` |

Owner hesabından çıkış yapmadan önce diğer hesapları ayrı bir tarayıcı profili veya gizli pencere kullanarak oluştur. Böylece owner oturumu kaybolmaz.

### Moderator rolü

1. Owner hesabıyla `/admin` sayfasına dön.
2. Oyuncu yönetimi aramasında `ModeratorTest` ara.
3. Oyuncunun satırındaki rol listesinden **Moderator** seç.
4. **Rol ver** düğmesine bas.
5. Sayfayı yenile ve Moderator rolünün oyuncu satırında göründüğünü kontrol et.
6. Ayrı tarayıcı profilinde owner oturumundan bağımsız olarak Moderator hesabıyla `/account` üzerinden giriş yap.
7. `/admin` sayfasını aç.

Beklenen: Moderator yönetim özetini ve kullanıcı aramasını görebilmeli; normal oyuncular üzerinde ban/yasağı kaldırma işlemi yapabilmeli. Rol atama/kaldırma kontrolleri Moderator hesabında görünmemeli.

### Auditor rolü

1. Owner oturumuna dön.
2. `AuditorTest` hesabını kullanıcı aramasında bul.
3. Bu hesaba **Auditor** rolünü ver.
4. Auditor hesabıyla başka bir tarayıcı profilinde giriş yap ve `/admin` sayfasını aç.

Beklenen: Auditor yönetim özetini, kullanıcı listesini ve kayıtları okuyabilmeli; ban, unban veya rol atama kontrollerini kullanamamalı.

### Administrator ve Support rolleri

Aynı yöntemle **Administrator** ve **Support** rollerini de deneyebilirsin. Administrator moderasyon yapabilir ve yönetim verilerini görebilir. Support yalnızca görüntüleme yetkisine sahiptir. Alt yönetici rollerini yalnızca Owner verir veya kaldırır.

### Normal kullanıcı ve oturumsuz erişim

1. Normal `PlayerTest` hesabıyla `/admin` adresini aç. Yönetici yetkisi olmadığı için erişim reddedilmelidir.
2. Oturumu kapatıp aynı adresi yeniden aç. Giriş yapman istenmelidir.

## 10. Kullanıcı ban ve unban testi

Bu işlemi gerçek hesabın yerine oluşturduğun `PlayerTest` hesabında dene.

1. Moderator veya Owner hesabıyla `/admin` sayfasını aç.
2. `PlayerTest` kullanıcısını ara.
3. **24 saat yasakla** seçeneğine bas.
4. Açılan pencerede en az 5 karakterli test gerekçesi yaz.
5. Yasaklama işleminin tamamlandığını ve kullanıcı satırında `YASAKLI` durumunun göründüğünü kontrol et.
6. `PlayerTest` hesabıyla tekrar giriş yapmayı dene. Aktif ban süresince giriş engellenmelidir.
7. Admin paneline dön, aynı kullanıcıdaki **Yasağı kaldır** seçeneğine bas.
8. Oyuncu satırında ban işaretinin kalktığını kontrol et.
9. PlayerTest hesabıyla yeniden giriş yap.

Beklenen: Ban ve unban işlemleri başarılı olmalı ve yönetici işlem geçmişinde kayıt görünmelidir. Oyuncu raporları, admin panelindeki rapor kuyruğunda ayrıca görüntülenebilir; Support/Auditor salt okunur, Owner/Administrator/Moderator durum güncelleme yetkilidir.

## 11. Tek oyunculu oyun kontrolü

1. http://localhost:3000/play adresini aç.
2. Misafir olarak test etmek istiyorsan oturumunu kapat; kayıtlı hesapla oynamak istiyorsan giriş yap.
3. Oyuncu adı gir ve FFA-1 odasını seç.
4. **Oyuna katıl** düğmesine bas.
5. Canvas üzerinde hücreni, yemleri ve virüsleri görmelisin.

Kontroller:

| Kontrol | İşlev |
|---|---|
| Mouse hareketi | Hücreyi hedefe yönlendirir |
| Mouse tekerleği | Kamerayı yakınlaştırır/uzaklaştırır |
| Space | Hücreyi böler |
| W | Bir kez kütle fırlatır |
| E tuşunu basılı tutma | Sürekli kütle fırlatır |
| Mobil ekrandaki Bölün | Hücreyi böler |
| Mobil ekrandaki Yem at | Kütle fırlatır |

Oyun kurallarındaki başlangıç eşikleri:
- Başlangıç kütlesi: 30.
- Split için hücre kütlesi en az 70 olmalı.
- Eject için hücre kütlesi en az 35 olmalı; her eject 15 kütle harcar.
- Hücreler yaklaşık 15 saniye sonra birleşebilir.
- Virüsün hücreyi parçalaması için hücre kütlesi virüs kütlesinin en az 1,5 katına ulaşmalıdır.
- Hücre tamamen yenirse oyun sunucusu yaklaşık 2,5 saniye sonra yeniden doğurur.

İlk dakikada hücren küçük olduğu için Space veya W tuşuna bastığında görünür bir sonuç alamayabilirsin. Önce yem toplayıp kütleni artır.

## 12. Multiplayer testi — aynı bilgisayarda

1. Chrome'da http://localhost:3000/play sayfasını aç ve FFA-1'e katıl.
2. Edge veya Chrome gizli pencerede aynı adresi aç.
3. Farklı bir oyuncu adıyla yine FFA-1'e katıl.
4. İki pencerede de oyuncu sayısının en az 2 olduğunu kontrol et.
5. İkinci penceredeki hücrenin ilk pencerede de görünüp görünmediğine bak.
6. Her iki pencerede ayrı ayrı hareket et.
7. Bir pencereyi kapatıp diğerinde oyuncu sayısının azalmasını kontrol et.

Aynı oda yerine FFA-2 seçersen oyuncular ayrı odalarda bulunur; birbirlerini görmemeleri beklenen davranıştır.

### Otomatik iki oyuncu smoke testi

Web ve oyun sunucusu `pnpm dev` ile çalışırken ikinci PowerShell penceresinde:

```powershell
cd C:\Projeler\agarz
pnpm --filter @agarz/game-server smoke:multiplayer
```

Beklenen çıktı:

```
PASS: two independently ticketed WebSocket players share an FFA room.
```

Bu test iki bağımsız istemcinin bilet alıp aynı odada görünmesini doğrular; tüm oyun mekaniklerini veya internet ölçeğini doğrulamaz.

## 13. Telefon veya başka bilgisayarda multiplayer testi

Bu test için cihazların aynı güvenilir ev Wi-Fi ağına bağlı olması gerekir. PostgreSQL ve Redis portlarını başka cihaza açma.

1. Oyun sunucusu ve web uygulamasını durdurmak için `pnpm dev` terminalinde `Ctrl+C` tuşlarına bas.
2. PowerShell'de bilgisayarının yerel IPv4 adresini bul:

```powershell
ipconfig
```

Aktif Wi-Fi adaptörünün **IPv4 Address** değerini bul. Örneğin `192.168.1.42`. Kendi adresini kullan; örneği aynen yazma.

3. `.env` dosyasını aç ve şu üç satırı kendi IP adresinle değiştir:

```dotenv
NEXT_PUBLIC_APP_URL=http://192.168.1.42:3000
NEXT_PUBLIC_GAME_WS_URL=ws://192.168.1.42:4000
ALLOWED_WEB_ORIGINS=http://localhost:3000,http://192.168.1.42:3000
```

4. Dosyayı kaydet ve `pnpm dev` komutunu yeniden çalıştır.
5. Windows Güvenlik Duvarı erişim sorarsa Node.js için yalnızca **Private networks / Özel ağlar** erişimine izin ver.
6. Telefonda aynı Wi-Fi ağı üzerinden `http://192.168.1.42:3000/play` adresini aç.
7. Bilgisayarda da aynı IP adresiyle oyuna gir. İki cihazda FFA-1'i seçip farklı oyuncu adları kullan.
8. İki cihazın aynı oyuncuları ve hareketleri görüp görmediğini kontrol et.

Bağlantı kurulmazsa telefonun misafir Wi-Fi ağına bağlı olmadığını, bilgisayar ve telefonun aynı ağda olduğunu, Windows Güvenlik Duvarı'nın 3000 ve 4000 portlarına izin verdiğini kontrol et.

Test bittikten sonra yalnızca yerel kullanım için `.env` dosyandaki adresleri tekrar `localhost` değerlerine döndürebilirsin.

## 14. Kod, test ve build kontrolleri

Oyun sunucusu çalışırken ayrı PowerShell penceresinde, repository kökünde aşağıdaki komutları tek tek çalıştır:

```powershell
pnpm typecheck
pnpm test
pnpm build
```

Her komutun bitmesini beklemeden diğerini başlatma. Bir komut hata verirse hata mesajının tamamını kaydet ve bildir; hata kaynağı anlaşılmadan devam etmek doğru olmayabilir.

## 15. PostgreSQL / Redis / Supabase / Vercel açıklaması

- **PostgreSQL:** Hesaplar, oturumlar, admin rolleri, banlar, raporlar, Gold ledger ve test verileri için gereklidir. Docker Compose üzerinden yerel çalışır.
- **Redis:** Oyun sunucusu Redis'e bağlanır; tek kullanımlık game ticket tüketimi ve oda sohbetinin sunucular arası yayını için kullanır. Redis erişilemiyorsa tek sunuculu yerel testte bellek tabanlı ticket korumasına düşer; çoklu sunucu koordinasyonu için Redis'in sağlıklı olması gerekir.
- **Supabase:** Bu repository'nin mevcut yerel hesap/veritabanı akışında kullanılmıyor. Supabase projesi, anahtarı veya hesabı oluşturman gerekmiyor.
- **Vercel:** Yerel test için kullanılmıyor. `pnpm dev` ile çalışmak Vercel deployment kotası tüketmez. `vercel`, `vercel dev` veya deployment komutu çalıştırma.

## 16. Durdurma ve verileri koruma

Uygulamaları durdurmak için `pnpm dev` terminalinde `Ctrl+C` kullan. Yerel servisleri durdurmak için:

```powershell
docker compose stop
```

Veritabanı ve test hesaplarını silmeden container'ları kapatmak için:

```powershell
docker compose down
```

**`docker compose down -v` komutunu kullanma.** Bu komut yerel PostgreSQL ve Redis veri hacimlerini silerek test hesaplarını ve kayıtlarını kalıcı olarak kaldırır.

## 17. Repository'deki tüm dosyalara erişim

Git clone işlemi repository'nin tamamını ve git geçmişini bilgisayarına indirir. VS Code ile `C:\Projeler\agarz` klasörünü aç. `apps`, `packages`, `docs`, `docker-compose.yml` ve diğer dosyaları görebilirsin.

Güncel GitHub değişikliklerini almak için:

```powershell
cd C:\Projeler\agarz
git pull origin main
pnpm install
```

Yerel `.env` dosyan Git tarafından yok sayılır ve güncelleme sırasında gönderilmez.

## 18. Yeni özellik kontrolleri

- `/clans`: iki ayrı hesapla klan kur, etiketle katıl, üyelik ve liderlik devrini dene. Lider doğrudan ayrılamaz; liderliği devretmeli veya klanı dağıtmalıdır.
- `/market`: cüzdanı ve ledger geçmişini görüntüle. Skin ilanı aç; pending ilan markette görünmemeli. Admin onayından sonra markette görünür. Satın alma için test hesaplarına Owner tarafından güvenli şekilde Gold kredisi verilmiş olmalıdır.
- `/play`: skor tablosundaki oyuncuya tıklayarak rapor gönder. Admin panelinde raporu incelemeye al, çöz veya reddet. Support/Auditor yalnızca okuyabilmelidir.
- Oyun içi sohbet: Herkes kanalını genel odada test et; Takım/Klan kanalları aynı klan etiketindeki oyunculara gitmeli. Sohbet 200 karakterle sınırlıdır ve hızlı mesajları sınırlar.
- /play: giriş ekranında İzle modunu seç; FFA odasına bağlan; skor tablosundan farklı oyuncuları seçerek kamera takibini doğrula. İzleyicinin hareket, bölünme, rapor ve mesaj gönderme kontrolleri olmamalıdır.
- /leaderboard ve /history: tamamlanan maç sonrasında global toplam skorları ve hesap maç geçmişini doğrula. Maçlar varsayılan 10 dakika; test ayarı ile süre 5 dakikaya düşürülebilir.
- /health: Owner/Administrator/Moderator/Support/Auditor ile açılabildiğini, anonim kullanıcının 401/403 aldığını ve PostgreSQL/Game server/Redis durumlarını kontrol et.
- Admin paneli: Oyun ayarlarında bakım modu, sohbet, oda oyuncu limiti ve maç süresini düzenle. Owner/Administrator yazabilir; diğer roller salt okunur görmelidir.
- /market: Owner/Administrator admin kullanıcı bölümünden test hesabına Gold kredisi tanımladıktan sonra market satın alımını iki hesapla dene; satın alma alıcının bakiyesini azaltmalı, satıcıya aktarmalı ve iki ledger kaydı oluşturmalıdır.

## 19. Henüz tamamlanmamış veya harici gereksinimli özellikler

Aşağıdaki özellikler henüz tamamlanmış bir kullanıcı arayüzü veya iş akışı olarak mevcut değildir; bu nedenle şu an test adımı yoktur:

- E-posta doğrulaması ve kullanıcıya açık parola sıfırlama (owner parolası yerel CLI üzerinden yenilenebilir).
- Gerçek oyun odasına otomatik turnuva eşlemesi ve maç sonucunun oyun sunucusundan otomatik alınması (bracket yönetimi ve yetkili sonuç kaydı hazırdır).
- Takım sohbetinin klan sohbetinden ayrı, geçici takım/party üyeliğiyle çalışması. Şu an Takım ve Klan kanalları üyelik/klan etiketi bazında aynı kapsama sahiptir.
- Çoklu sunucu oda sahipliği Redis lease ile tekilleştirilir; ancak production ölçeğinde yük testi, ağ bölünmesi/failover ve çoklu instance soak testi yerel/production altyapıda ayrıca yapılmalıdır.

Bu işlevler tamamlandığında rehber güncellenecektir.

## 20. Test sonuçlarını iletme

Hata oluşursa şunları gönder:

- Hangi adımdaydın?
- Hangi komutu çalıştırdın?
- Terminalde görünen hata metni.
- Hangi sayfada ne yaptın ve ekranda ne oldu?

Ekran görüntüsünde veya metinde `.env`, parola, oyun bileti, session cookie, gizli anahtar veya veritabanı bağlantı dizesi bulunmamalı. Bu bilgileri asla paylaşma.
