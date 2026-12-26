# AGARZ REPLICA — Windows Yerel Kurulum ve Test Rehberi

Bu rehber Windows 11 ve PowerShell içindir. Komutları sırayla uygula. İlk kez kurulum yaparken herhangi bir adımı atlama.

> **Durum notu:** Rehber mevcut geliştirme dalındaki kodu ve CI kontrollerini esas alır. E-posta/iyzico gibi dış servislerin gerçek teslimat/ödeme testleri ilgili sağlayıcı hesap anahtarları olmadan yapılamaz. Oda sahipliği Redis lease ile uygulanmıştır; production ağ bölünmesi ve yük/failover testleri ayrıca gereklidir.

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
pnpm install --no-frozen-lockfile
```

Bu işlem gerekli JavaScript paketlerini indirir. CI ile aynı kurulum biçimini kullan: `pnpm install --no-frozen-lockfile`. Bu repository'de lockfile bulunmadığından pnpm paket sürümlerini `package.json` aralıklarından çözer.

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
- `0012_expand_match_room_ids.sql`, kalıcı maç tablolarındaki oda kimliği alanlarını turnuva odaları için 80 karaktere genişletir.
- `0013_member_numbers_and_profile_codes.sql`, üyelik numarası ve profil kodu alanlarını ekler.
- `0016_clan_join_requests.sql` ve `0018_secure_clan_join_requests.sql`, klan katılım taleplerini ve erişim sınırlarını oluşturur.
- `0017_profile_avatars_storage.sql`, private `profile-avatars` Storage bucket'ını 5 MB ve JPG/PNG/WebP sınırlarıyla tanımlar.
- `0019_name_ownership_private_skins.sql`, isim sahipliği ve private skin depolama yapısını ekler.
- `0020_site_updates.sql` ve `0021_record_display_name.sql`, duyuruları ve oyuncuların rekor gösterim adlarını ekler.
- `0022_clan_media_activity_and_temporary_users.sql`–`0025_harden_activity_functions_and_indexes.sql`, klan medyası, işlem geçmişi, geçici hesaplar ve güvenli audit trigger'larını ekler.
- `0026_ffa_system_management.sql`, FFA yönetim ayarları ve skor düzeltme kayıtlarını ekler.
- `0027_clan_invitations_and_ffa_defaults.sql`, klan davetlerini ve varsayılan FFA ayarlarını ekler.
- `0028_record_titles_and_skin_sources.sql`, rekor başlıklarını ve skin kaynak türlerini ekler.

**Yeni, boş yerel veritabanında** önce `0001_initial.sql` dosyasını yalnızca bir kez uygula. Ardından depoda bulunan kalan SQL migration dosyalarını dosya adına göre artan sırayla çalıştır:

```powershell
Get-ChildItem .\packages\database\migrations -Filter *.sql |
  Where-Object { $_.Name -ne "0001_initial.sql" } |
  Sort-Object Name |
  ForEach-Object {
    Write-Host "Applying $($_.Name)" -ForegroundColor Cyan
    Get-Content -Raw $_.FullName |
      docker compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
    if ($LASTEXITCODE -ne 0) {
      throw "Migration failed: $($_.Name)"
    }
  }
```

Mevcut veya production veritabanında `0001_initial.sql` dosyasını yeniden çalıştırma. Mevcut veritabanına yalnızca henüz uygulanmamış migration'ları uygula; migration geçmişinden emin değilsen önce veritabanı şemasını kontrol et. Bu komut yerel Docker PostgreSQL içindir, Supabase production veritabanına otomatik migration uygulamaz.

`0014` ve `0015` numaralı SQL dosyaları depoda bulunmuyor; Supabase'e daha önce manuel uygulanmış bu değişiklikler `docs/SUPABASE_DATABASE.md` içinde belgelenmiştir. Sıfırdan bir Supabase projesi oluştururken bu iki migration'ın içeriği ayrıca geri kazanılmadan kurulumun eksiksiz olduğu varsayılmamalıdır.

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

### E-posta, ödeme ve çoklu sunucu yapılandırması

- Resend: RESEND_API_KEY, AUTH_EMAIL_FROM, NEXT_PUBLIC_APP_URL. Gönderen adresin Resend hesabında doğrulanmış olmalı.
- iyzico: IYZICO_API_KEY, IYZICO_SECRET_KEY, IYZICO_BASE_URL, HTTPS IYZICO_CALLBACK_URL, sunucuya özel GOLD_PACKAGES_JSON. Sandbox testinde https://sandbox-api.iyzipay.com; canlı ortamda iyzico tarafından verilen production anahtar ve base URL gerekir. Kart bilgileri AGARZ'ta tutulmaz.
- Gold paketleri için örnek JSON biçimi: [{"id":"small","name":"Small","gold":1000,"amountKurus":4990}]. Fiyatları istemci değil, yalnızca sunucu ortamı belirler.
- Birden çok game-server instance çalıştırılacaksa her instance için farklı GAME_SERVER_INSTANCE_ID, birbirinden ayrılmış GAME_SERVER_ROOMS ve o instance'a erişilebilir GAME_SERVER_PUBLIC_URL=wss://... ayarla. Bütün instance'lar aynı Redis'i kullanmalıdır. Yerel tek instance için örnek env dosyasındaki ayarlar yeterlidir.

## 7. Web sitesini ve oyun sunucusunu başlatma

Repository kökünde:

```powershell
pnpm dev
```

Bu komut aynı anda Next.js web uygulamasını ve WebSocket oyun sunucusunu başlatır. Terminal penceresini açık bırak.

Yerel adresler:

| Bölüm                         | Adres                             |
| ----------------------------- | --------------------------------- |
| Ana sayfa                     | http://localhost:3000             |
| Hesap ekranı                  | http://localhost:3000/account     |
| Oyun                          | http://localhost:3000/play        |
| Turnuvalar                    | http://localhost:3000/tournaments |
| Replay                        | http://localhost:3000/replays     |
| Global leaderboard            | http://localhost:3000/leaderboard |
| Maç geçmişim                  | http://localhost:3000/history     |
| Sağlık ekranı (admin)         | http://localhost:3000/health      |
| Admin paneli                  | http://localhost:3000/admin       |
| Oyun sunucusu sağlık kontrolü | http://localhost:4000/health      |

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

Beklenen çıktı, owner rolünün e-posta hesabına verildiğini söylemelidir. Yeni kayıtlar Resend doğrulaması gerektirir; ilk Owner hesabını oluşturmadan önce .env içine geçerli RESEND_API_KEY, doğrulanmış AUTH_EMAIL_FROM ve NEXT_PUBLIC_APP_URL gir. Yerel doğrulama için localhost URL'si kullanılabilir. Bu işlem yalnızca henüz owner yoksa ilk owner rolünü verir.

Şimdi tarayıcıda http://localhost:3000/admin adresini aç veya yenile. Yönetim paneline erişebilmelisin.

### Owner parolası unutulursa (yerel geliştirme)

E-posta doğrulaması yapılmış hesaplar /account ekranındaki Parolamı unuttum bağlantısıyla tek kullanımlık sıfırlama e-postası isteyebilir. Yerel geliştirme ortamında Resend yapılandırılmamışsa Owner parolasını CLI üzerinden de güvenli biçimde yenileyebilirsin:

```powershell
pnpm admin:reset-password
```

Komut yalnızca `.env` içindeki `ADMIN_OWNER_EMAIL` ile eşleşen ve veritabanında zaten `owner` rolüne sahip hesabın parolasını değiştirir. Yeni parola terminalde maskeli olarak iki kez istenir; parola komut satırı argümanına veya dosyaya yazılmaz. İşlem sonunda Owner hesabının mevcut oturumları iptal edilir. Bu komut Owner rolünü değiştirmez ve diğer hesaplara dokunmaz.

## 9. Alt yönetici hesapları ve rol testleri

Sistemde hazır test hesapları veya ortak parolalar yoktur. Her test hesabını kendin oluştur ve parolalarını yalnızca kendi bilgisayarında sakla.

Kayıt endpoint'i IP başına saatte en fazla 5 kayıt isteğine izin verir. Bu yüzden aşağıdaki dört test hesabını planlı şekilde oluştur; aynı saat içinde sürekli yeni hesap denemeleri yapma.

Önerilen yerel test hesapları:

| Amaç          | Oyuncu adı      | E-posta örneği                     |
| ------------- | --------------- | ---------------------------------- |
| Ana yönetici  | `OwnerTest`     | `agarz-owner-test@example.com`     |
| Moderator     | `ModeratorTest` | `agarz-moderator-test@example.com` |
| Auditor       | `AuditorTest`   | `agarz-auditor-test@example.com`   |
| Normal oyuncu | `PlayerTest`    | `agarz-player-test@example.com`    |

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

| Kontrol                | İşlev                               |
| ---------------------- | ----------------------------------- |
| Mouse hareketi         | Hücreyi hedefe yönlendirir          |
| Mouse tekerleği        | Kamerayı yakınlaştırır/uzaklaştırır |
| Space                  | Hücreyi böler                       |
| W                      | Bir kez kütle fırlatır              |
| E tuşunu basılı tutma  | Sürekli kütle fırlatır              |
| Mobil ekrandaki Bölün  | Hücreyi böler                       |
| Mobil ekrandaki Yem at | Kütle fırlatır                      |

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

Git clone işlemi repository'nin tamamını ve geçmişini indirir. VS Code ile yerel proje klasörünü aç. `apps`, `packages`, `docs`, `docker-compose.yml` ve diğer dosyaları görebilirsin.

Bu geliştirme çalışmasının güncel dalını almak için:

```powershell
cd C:\Projeler\agarz-chatgpt
git status --short
git fetch origin
git switch chatgpt-agarz
git pull --ff-only origin chatgpt-agarz
git log -1 --oneline
```

Beklenen dal `chatgpt-agarz` olmalıdır. Yerel `.env` dosyan Git tarafından yok sayılır ve güncelleme sırasında gönderilmez. PR #6 ve `main` dalı bu geliştirme sırasında değiştirilmez veya birleştirilmez. Yerel çalışma alanında commit edilmemiş değişiklik varsa pull işleminden önce dur ve değişiklikleri güvenli şekilde incele.

## 18. Özellik uçtan uca kontrolleri

- **Oyun motoru:** İki oyuncu ile mouse takip/hassasiyet, kamera easing, Space ile 1→2→4→8→16 hücre bölünmesi, W tek yem, E tutunca seri yem, R hızlı yem, 10.000×10.000 sınır, yem/virus yoğunluğu ve yeşil virüs görünümünü doğrula. White/Black tema arasında geçiş yap.
- **Team:** İki ayrı tarayıcı profili ve iki doğrulanmış hesap kullan. Birinci profilde Team oluştur ve 6 karakterli kodu paylaş; ikinci profilde kodla katıl. İki oyuncu aynı odaya girdiğinde hücre kenarları sarı, minimap’te yalnızca kendisi ve Team üyeleri isimleriyle görünmeli. Normal rakip minimap’te görünmemeli.
- **Clan:** Farklı hesaplarla clan oluştur/katıl; clan arkadaşları koyu mavi görünmeli. Team ve Clan aynı anda varsa renk önceliği Team olarak uygulanır.
- **Sohbet:** Everyone, Team ve Clan kanallarının birbirinden bağımsız kapsamını doğrula. Team mesajını Clan üyesi ama başka Team’de olan hesap almamalı.
- **Rapor ve moderasyon:** Oyuncu skor tablosundan rapor aç. Moderator/Administrator raporu inceleyebilmeli ve ban verebilmeli; Support/Auditor yalnızca görebilmeli. AuditorTest hesabına auditor rolü Owner tarafından atanmalı ve ban/rol/Gold/ayar API çağrıları 403 dönmeli. Ban nedeni, süre, aktif/süresi dolmuş/kaldırılmış durum ve işlemi yapan kişi ban geçmişinde görünmeli.
- **Gold/skin:** İki hesapla admin Gold ayarlaması, ilan onayı, satın alım, alıcı/satıcı ledger, kuşanma ve satış sonrası eski sahibin skinini otomatik çıkarma akışını doğrula.
- **Ödeme:** iyzico sandbox merchant credentials ve HTTPS callback gerekir. Sandbox checkout tamamla; SUCCESS + fraudStatus=1 sonrası Gold'un bir kez eklendiğini, callback tekrarında ikinci kredi verilmediğini ve tutar/currency uyuşmazlığında verilmediğini kontrol et.
- **E-posta:** Resend test hesabı ve doğrulanmış sender gerekir. Yeni kayıt doğrulama olmadan oturum açamamalı; link tek kullanımlı olmalı; parola reset sonrası eski oturumlar kapatılmalı.
- **Turnuva:** Owner/Administrator 4/8/16/... katılımcılı turnuva oluştursun. İki katılımcı özel maç odasına bağlansın; iki oyuncu gelmeden süre başlamasın. Maç tamamlanınca skor/winner otomatik kaydedilsin, bracket sonraki turu açsın; finalde turnuva tamamlanmalı.
- **Observer/Replay:** İzleyici hareket gönderememeli; 1/Q/2 hedef geçişi çalışmalı. Replay tamamlanmış maçları listelemeli, abandoned/yarıda kesilmiş maçları göstermemeli.
- **Çoklu sunucu:** İki game-server instance farklı GAME_SERVER_ROOMS ve benzersiz instance ID ile aynı Redis'e bağlanmalı. Room owner lease ve API ticket routing doğru instance'a gitmeli. Redis kesilince odaya yeni girişler engellenmeli ve mevcut maç abandoned olarak işaretlenmeli.

## 19. Dış erişim ve production doğrulaması

Kod tarafında Resend/iyzico bağlantıları, e-posta doğrulama/parola sıfırlama, Team sistemi, turnuva özel odaları ve Redis oda lease sahipliği vardır. Bunların gerçek sağlayıcı/çoklu instance uçtan uca testi için ilgili merchant anahtarları, doğrulanmış e-posta domain'i, HTTPS callback ve ikinci game-server instance gerekir. Bu bilgiler yoksa sahte başarı/ödeme üretme; ilgili testleri harici erişim eksik olarak işaretle.

Yerel iki tarayıcı profili, gerçek Docker/PostgreSQL/Redis, AuditorTest izinleri ve oyun mekaniği elle doğrulanmalıdır; GitHub CI bu testlerin yerine geçmez.

## 20. Test sonuçlarını iletme

Hata oluşursa şunları gönder:

- Hangi adımdaydın?
- Hangi komutu çalıştırdın?
- Terminalde görünen hata metni.
- Hangi sayfada ne yaptın ve ekranda ne oldu?

Ekran görüntüsünde veya metinde `.env`, parola, oyun bileti, session cookie, gizli anahtar veya veritabanı bağlantı dizesi bulunmamalı. Bu bilgileri asla paylaşma.


## 21. Arkadaşlık ve bildirim merkezi

Bu dalda arkadaşlık ve bildirim altyapısı eklendi:

- `/friends`: üyelik numarasıyla istek gönderme; gelen/giden istekleri görme; kabul/ret ve arkadaş kaldırma.
- `/notifications`: arkadaşlık ve klan davetleri dahil bildirimleri görme; tekil veya toplu okundu işaretleme.
- Klan daveti gönderme ve kabul etme olayları bildirim oluşturur.

Bu iki ekranın API'leri için `packages/database/migrations/0029_friends_and_notifications.sql` migration'ı hedef PostgreSQL veritabanına uygulanmış olmalıdır. Migration'ın uygulanıp uygulanmadığını veritabanının migration geçmişinden doğrula. Production veritabanına mevcut geçmişi kontrol etmeden tüm SQL dosyalarını topluca yeniden çalıştırma.

## 22. Otomatik oda eşleştirme ve çoklu sunucu

Lobby'de FFA sunucusu alanından **OTOMATİK EŞLEŞTİR** seçildiğinde bilet API'si yapılandırılmış sağlık adreslerini kontrol eder. Sağlıklı sunucuların sahip olduğu odalar arasında en düşük doluluk oranına sahip olanı seçer. Redis oda lease kaydı seçilen odayı gerçek instance'a yönlendirir.

Birden fazla instance testi için:

1. Her instance'a farklı `GAME_SERVER_INSTANCE_ID`, benzersiz `GAME_SERVER_ROOMS` grubu, doğru `GAME_SERVER_REGION` ve kendi WebSocket adresini tanımla.
2. Tüm instance'ları aynı Redis'e bağla.
3. Web uygulamasındaki `GAME_SERVER_HEALTH_URLS` değerine her instance'ın HTTP health adresini virgülle ayrılmış şekilde ekle.
4. `GAME_SERVER_ADMIN_URLS` değerinde gerekiyorsa her instance'ın admin HTTP adresini tanımla.
5. Admin sunucu ekranında instance, bölge, oda sahipliği ve health durumunu kontrol et.
6. Lobby'de otomatik eşleştirme yap; oyun sunucusunun health yanıtındaki `instanceId` ve `region` değerleriyle yönlendirmeyi karşılaştır.

İkinci instance ve gerçek farklı ağ/bölge olmadan bu test production çoklu bölge doğrulaması sayılmaz.

## 23. WebSocket yük ve dayanıklılık testi

Oyun sunucusu ve Redis çalışırken repository kökünde:

```powershell
pnpm load:test
```

Varsayılan test 20 sanal istemciyi 10 bağlantı/saniye rampasıyla FFA-1 odasına bağlar, hareket girdisi ve ping gönderir, snapshot alımını ve health durumunu kontrol eder. Sonuçta bağlantı başarısı, p95 bağlantı süresi, snapshot kapsaması, RSS, tick süresi ve güvenlik sayaçları raporlanır.

Test kapsamı değişkenleri:

- `LOAD_TEST_ROOM=ffa-1` — ffa-1 ile ffa-5 arasında.
- `LOAD_TEST_CLIENTS=20` — 1–100 istemci; seçili odanın gerçek oyuncu kapasitesini aşma.
- `LOAD_TEST_RAMP_PER_SECOND=10` — 1–50 bağlantı/saniye.
- `LOAD_TEST_DURATION_MS=15000` — 3.000–120.000 ms.

İlk testi yerel ortamda düşük varsayılan değerlerle çalıştır. Aynı gerçek oyuncuların kullandığı production odasında yük testi yapma. Script'in eklenmiş olması testin çalıştırıldığı anlamına gelmez; rapor çıktısını sakla.


## 24. Hesap tercihleri ve tema senkronizasyonu

Giriş yapan kullanıcının oyun seçenekleri ve tema tercihi hesap bazında saklanır. Aynı hesap farklı cihazda açıldığında kayıtlı ayarlar /api/preferences üzerinden alınır. Misafir kullanıcı ayarları yalnızca o tarayıcının localStorage alanında tutulur.

Bu özellik için packages/database/migrations/0030_user_preferences.sql migration'ı hedef PostgreSQL veritabanına uygulanmış olmalıdır. Açık/koyu tema ana sayfa ve oyunun ortak tema değişkenini kullanır; kalan tüm sayfalarda görsel kontrastı ayrıca gözden geçir.


## 25. Kişisel veri dışa aktarma

Profil sayfasında **Hesap verilerimi indir** bağlantısını kullan. Oturum açmış hesabına ait profil, isimler, cüzdan hareketleri, skinler/alışverişler, rekorlar, takım/klan üyelikleri, arkadaşlık istekleri, özel mesajlar, bildirimler, tercihler ve hesap etkinliklerini JSON dosyası olarak indirir. Turnuva katılım geçmişi ve ham oyun sohbet kayıtları mevcut sürümde dışa aktarma kapsamına dahil değildir.

Güvenlik için parola hash'i, oturum çerezleri/belirteçleri, doğrulama token'ları ve sunucu gizli anahtarları dışa aktarılmaz. Her koleksiyondan en fazla 500 kayıt alınır; olası kesilme dosyanın `exportNotes` alanında gösterilir. Endpoint hesap başına saatte en fazla üç istek kabul eder.


## 26. Sürümleme ve GitHub Release

`main` veya PR branch'ine her push otomatik bir production deployment başlatmaz. Sürüm yayınlamak için testleri geçen bir commit üzerinde semver etiketi oluşturup GitHub'a gönder:

```powershell
git tag v0.2.0
git push origin v0.2.0
```

`.github/workflows/release.yml` bu etikette lint, TypeScript, testler, PostgreSQL 16 migration doğrulaması ve workspace build adımlarını yeniden çalıştırır. Başarılı olursa GitHub Release yayınlar; manifest, örnek ortam dosyası, yerel test rehberi, migration paketi ve SHA-256 checksum dosyalarını ekler.

Etiket numarasını yayınlanmış bir sürümle çakıştırma. Bu workflow deployment veya rollback yapmaz; seçilecek gerçek sunucu/host için ayrı ve açıkça yapılandırılmış yayın prosedürü gerekir.


## 27. Özel arkadaş mesajları

`/messages` sayfasında kabul edilmiş arkadaşlarınla özel mesajlaşabilirsin. Mesajlar metin olarak saklanır; her konuşma en son 100 mesajı görüntüler. Yeni mesajlar üç saniyede bir yenilenir. Özel mesaj API'si yalnızca onaylanmış arkadaşlık ilişkisine izin verir ve kullanıcı başına dakikada 30 mesajla sınırlandırılmıştır. Alıcıya okunmamış bildirim eklenir; konuşma açıldığında mesaj ve ilgili mesaj bildirimleri okunmuş işaretlenir.

Bu akış için `packages/database/migrations/0031_direct_messages.sql` hedef PostgreSQL veritabanına uygulanmış olmalıdır. 0029 ve 0030 migration'ları da arkadaşlık, bildirim ve kalıcı hesap tercihleri için gereklidir. Bu dosyaları production'a otomatik uygulama; önce migration geçmişini doğrula, yedekle ve yalnızca eksik olan migration'ları planlı şekilde uygula.


## 28. Özel mesaj uçtan uca smoke testi

CI, PostgreSQL ve çalışan Next.js sunucusuna bağlı olarak üç geçici doğrulanmış hesap oluşturur. İki hesap arasında kabul edilmiş arkadaşlık kurar ve şunları gerçek HTTP/API çağrılarıyla doğrular:

- Arkadaş olan iki hesabın özel mesaj gönderebilmesi ve alabilmesi.
- Konuşma açılınca mesajın ve özel mesaj bildiriminin okundu işaretlenmesi.
- Arkadaş olmayan üçüncü hesabın özel mesaj gönderememesi (403).
- Hesap temasının ve oyun tercihlerinin veritabanına yazılıp geri okunması.
- JSON veri dışa aktarmanın özel mesaj içeriğini içermesi; parola hash'ini dışarı vermemesi.
- Hatalı mevcut parola denemesinin reddi; doğru parola değişikliğinde eski session iptali ve yeni parolayla tekrar giriş.

Test sonunda yalnızca kendi oluşturduğu üç geçici hesabı siler. Yerel ortamda çalıştırmak için önce iki uygulama sunucusunu, PostgreSQL ve Redis'i başlat:

```powershell
pnpm --filter @agarz/game-server smoke:direct-messages
```

Bu testin kullanacağı veritabanı yalnızca yerel test veritabanı olmalıdır; production veritabanında çalıştırma çünkü test hesapları ve ilişkileri oluşturur/siler.


## 29. Hesap parolası değiştirme

Oyuncu profilinde **Hesap güvenliği** bölümünü aç. Mevcut parolanı ve en az 10 karakterli yeni parolanı iki kez gir. Mevcut parola doğrulanmadan hiçbir değişiklik yapılmaz.

Başarılı değişiklikte yeni parola scrypt ile hash'lenir; kullanıcının tüm açık oturumları ve aktif auth token'ları iptal edilir; işlem account activity log'a yazılır ve tarayıcı giriş ekranına yönlendirilir. Yeni parolanla tekrar giriş yap.

CI smoke testi yanlış mevcut parola ile değişikliğin reddedildiğini, eski session'ın iptalini ve yeni parolayla başarılı girişi doğrular.


## 30. SEO ve arama motoru kontrolleri

- `/robots.txt` public sayfalara izin verir; admin, API, hesap, arkadaş, mesaj, bildirim, health ve özel home rotalarını tarama dışı bırakır.
- `/sitemap.xml` public sayfaları ve `is_public=true` oyuncu profillerini listeler. Veritabanı erişimi geçici olarak yoksa statik public sayfa listesine döner.
- Paylaşım kartı `/opengraph-image` olarak sunulur; title/description, Open Graph ve Twitter metadata layout seviyesinde tanımlıdır.

Production yayını öncesinde `.env` içindeki `NEXT_PUBLIC_APP_URL` değerini gerçek public domain olarak ayarla. Ardından `https://DOMAIN/robots.txt`, `https://DOMAIN/sitemap.xml` ve `https://DOMAIN/opengraph-image` adreslerini tarayıcıda kontrol et; Search Console doğrulaması ve index kapsamı ayrı bir dış sağlayıcı testidir.


## 31. Oyun sunucusu anlık izleme eşikleri

Admin > Sistem ekranında her instance için health, Redis, bölge, oda sahipliği, aktif WebSocket, RSS, tick ve güvenlik sayaçları gösterilir.

Anlık uyarı eşiği:
- Redis durumu `ok` değilse.
- Process RSS 512 MB üstündeyse.
- Son tick işleme süresi 30 ms üstündeyse.
- Son tick gecikmesi 100 ms üstündeyse.

Bu kartlar anlık durumdur; alarm geçmişi/retention veya e-posta/SMS alarm servisi değildir. Production yüküne göre eşikleri operasyon sorumlusu ayarlamalıdır.
