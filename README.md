# AGARZ

AGARZ; özgün kod ve marka varlıklarıyla geliştirilen, gerçek zamanlı ve sunucu-otoriteli hücre tabanlı çok oyunculu bir web oyunudur. Proje; Lobby, FFA oyun sunucusu, oyuncu hesapları, profiller, Skin Galerisi, sıralama ve rol tabanlı yönetim panelini tek bir uygulamada birleştirir.

> **Proje durumu:** GitHub Actions CI kontrolleri başarılıdır. Yerel tarayıcı, iki oyunculu gerçek oyun akışı, e-posta teslimatı ve production yük testleri ayrıca doğrulanmalıdır. CI başarısı bu manuel testlerin yerine geçmez.

## İçindekiler

- [Öne çıkan özellikler](#öne-çıkan-özellikler)
- [Teknoloji altyapısı](#teknoloji-altyapısı)
- [Depo yapısı](#depo-yapısı)
- [Gereksinimler](#gereksinimler)
- [Windows üzerinde yerel kurulum](#windows-üzerinde-yerel-kurulum)
- [Ortam değişkenleri](#ortam-değişkenleri)
- [Uygulamayı çalıştırma](#uygulamayı-çalıştırma)
- [Yönetim paneli](#yönetim-paneli)
- [Test ve doğrulama](#test-ve-doğrulama)
- [Manuel test kontrol listesi](#manuel-test-kontrol-listesi)
- [Bilinen sınırlar](#bilinen-sınırlar)
- [Güvenlik ve veri](#güvenlik-ve-veri)

## Öne çıkan özellikler

### Lobby ve oyun akışı

- Ana sayfada yenilenen, duyarlı Lobby arayüzü.
- **Oyna** ve **İzle** işlemleri sayfa değiştirmeden seçili FFA odasında oyun istemcisini açar.
- Lobby; oyun sunucusunun sağlık, FFA erişimi ve oda durumunu gerçek sağlık yanıtından alır.
- Oyun bağlantısı öncesinde sunucu durumu, FFA anahtarı ve oda uygunluğu doğrulanır.
- İzleyici bağlantısı, oyuncu bulunan aktif bir oda gerektirir.
- Oyun görünümü seçenekleri: skinleri gösterme, oyuncu isimleri, skor tablosu ve sohbet görünümü; koyu tema ve tam ekran tercihleri.
- Skin Galerisi, oyuncunun kendi skinlerini görüntülemesine ve uygun durumdaki skinleri kuşanıp çıkarmasına imkân verir.

### FFA oyun sunucusu

- WebSocket üzerinden gerçek zamanlı, sunucu-otoriteli oyun odaları.
- Hareket, hücre bölünmesi, kütle fırlatma, yem, virüs, rakip tüketme ve yeniden doğma akışları.
- Oda ve sunucu durumunun sağlık uç noktası üzerinden raporlanması.
- Yeni oyuncu ve izleyici bağlantılarının sunucu tarafında doğrulanması.
- Redis ile geçici durum ve oda sahipliği koordinasyonu.
- Birden fazla sunucu örneği için ayrı örnek kimliği ve oda listesi tanımlayabilen yapı.

### Hesaplar, profiller ve sıralama

- Ana Lobby üzerinde açılan giriş, kayıt ve parola kurtarma pencereleri.
- Oyuncu profillerinde benzersiz üyelik numarası; herkese açık profil adresi /profile/üyelik-numarası biçimindedir.
- Profil gizlilik tercihleri API tarafında uygulanır.
- Klan görünümü ve üyelik yönetimi oyuncunun kendi hesabına bağlıdır; klan işlemleri oturum açmış kullanıcı gerektirir.
- En İyi Oyuncular sıralaması gerçek tamamlanmış maç kayıtlarından hesaplanan galibiyetlere dayanır; demo oyuncu veya test verisi eklenmez.
- Skin Galerisi oyuncunun sahip olduğu skinleri ve kuşanma durumunu gösterir.

### Yönetim paneli

- /admin adresinde rol kontrollü yönetim paneli.
- Genel Bakış ekranı korunmuştur.
- Gerçek oyun sunucusu sağlık bilgileri, oda sayıları ve FFA durumu görüntülenir.
- FFA anahtarı yeni oyuncu/izleyici bağlantılarını açıp kapatır.
- SEO başlığı, açıklaması ve indekslenebilirlik ayarları yönetilebilir; ayarlar mevcut app_settings tablosunda saklanır.
- Yönetici API'leri sunucu tarafında rol kontrolü uygular; yönetim işlemleri denetim kayıtlarına yazılır.
- Yönetim paneli normal oyuncu gezinme menüsünde gösterilmez.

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

## Gereksinimler

- Windows 10/11 veya uyumlu geliştirme ortamı.
- Node.js 22 veya üzeri. CI doğrulaması Node.js 22 üzerinde yapılır; geliştirme için Node.js 22 LTS önerilir.
- pnpm 9.15.0.
- Git.
- Redis. Yerel geliştirmede Docker Compose ile çalıştırılabilir.
- PostgreSQL: Supabase PostgreSQL veya yerel Docker PostgreSQL.
- İsteğe bağlı: Docker Desktop, Visual Studio Code ve GitHub Desktop.

## Windows üzerinde yerel kurulum

Aşağıdaki komutlar Windows PowerShell içindir. Komutları depo kökünde, C:\Projeler\agarz klasöründe çalıştır.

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

## Yönetim paneli

Yönetim paneli /admin adresindedir ve yalnızca yetkili hesaplar tarafından kullanılabilir. Genel oyuncu menüsünde yönetim bağlantısı bulunmaz.

- **Genel Bakış:** Yönetim özetini gösterir.
- **Sunucular / FFA:** Oyun sunucusu sağlık durumunu, odaları ve FFA erişimini gösterir. FFA anahtarı kapatıldığında yeni oyuncu ve izleyici bağlantıları reddedilir; çalışan sunucu süreci durdurulmaz ve mevcut oturumlar zorla sonlandırılmaz.
- **SEO:** Desteklenen sayfaların başlık, açıklama ve indekslenebilirlik ayarlarını mevcut app_settings tablosuna kaydeder.
- **Oyuncu ve rol yönetimi:** Mevcut Owner/Administrator/Moderator/Support/Auditor yetkileri API tarafında kontrol edilir. Alt rollerin görebileceği ve değiştirebileceği alanlar rolüne göre sınırlıdır.
- **Denetim:** Yönetim işlemleri denetim kayıtlarıyla izlenir.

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

### 1. Lobby ve sayfa akışı

- [ ] Ana sayfa hatasız açılıyor; dar ekranlarda ve masaüstünde düzen bozulmuyor.
- [ ] Lobby'deki FFA sunucu ve oda bilgileri /health verisiyle tutarlı.
- [ ] **Oyna** seçilen odayı aynı sayfada başlatıyor; adres çubuğu başka oyun sayfasına gitmiyor.
- [ ] Oyundan çıkış Lobby'ye dönüyor ve sayfa yenilemesi gerekmiyor.
- [ ] **İzle**, oyuncu bulunan aktif oda varken kullanılabiliyor.
- [ ] Boş veya çevrimdışı odada İzle bağlantısı engelleniyor.
- [ ] Eski /account, /register ve parola kurtarma bağlantıları Lobby üzerindeki ilgili pencereye yönleniyor.
- [ ] Kaldırılmış /play, /market, /teams, /clans ve /leaderboard sayfaları artık eski sayfa içeriğini göstermiyor.

### 2. İki oyunculu FFA testi

- [ ] İki farklı tarayıcı profiliyle aynı FFA odasına bağlanılabiliyor.
- [ ] İki oyuncu birbirini doğru konum ve kütleyle görebiliyor.
- [ ] Hareket, bölünme, kütle fırlatma, yem ve virüs etkileşimleri beklenen şekilde çalışıyor.
- [ ] Oyuncu yeniden doğduğunda skor tablosu ve minimap güncelleniyor.
- [ ] Sohbet mesajları diğer istemciye ulaşıyor; panelde son mesajlar görüntüleniyor.
- [ ] İzleyici üçüncü pencereden bağlanıp aktif oyuncuları takip edebiliyor.
- [ ] Oyuncu kalmayan oda izleyici bağlantısı için uygun görünmüyor.
- [ ] Bağlantı kesilip tekrar bağlanma ve oyundan çıkma akışları kontrol ediliyor.

### 3. Lobby seçenekleri ve Skin Galerisi

- [ ] Skinleri gösterme, isimler, skor tablosu ve sohbet seçenekleri oyun istemcisinde etkili.
- [ ] Koyu tema ve tam ekran seçenekleri çalışıyor.
- [ ] Tercihler sayfa/oyun yeniden açıldığında beklenen şekilde korunuyor.
- [ ] Skin Galerisi oyuncunun kendi skinlerini doğru listeliyor.
- [ ] Uygun bir skin kuşanıldığında oyun görünümüne yansıyor; çıkarıldığında varsayılan görünüme dönüyor.

### 4. Hesap ve profil

- [ ] Kayıt formu gerekli alanları doğruluyor; Resend üzerinden doğrulama e-postası ulaşıyor.
- [ ] Doğrulama bağlantısı hesabı etkinleştiriyor ve Lobby'ye geri getiriyor.
- [ ] Yanlış parola ve doğrulanmamış hesap durumları uygun uyarı gösteriyor.
- [ ] Giriş/çıkış aynı sayfada çalışıyor.
- [ ] Parola kurtarma e-postası geliyor ve tek kullanımlık bağlantıyla yeni parola belirlenebiliyor.
- [ ] Profil bağlantısı /profile/üyelik-numarası biçiminde açılıyor.
- [ ] Gizlilik ayarları kapalı bilginin herkese açık profilde görünmesini engelliyor.
- [ ] Klan görünümü yalnızca giriş yapan oyuncunun kendi hesabıyla ilişkili verileri gösteriyor.
- [ ] Oturumsuz kullanıcı klan oluşturma/katılma gibi korumalı işlemleri gerçekleştiremiyor.

### 5. En İyi Oyuncular

- [ ] Liste gerçek oyuncu ve tamamlanmış maç kayıtlarından geliyor.
- [ ] Galibiyet sayısına göre sıralama doğru.
- [ ] Test/demo kayıtları oyuncu sıralamasına karışmıyor.
- [ ] Yeni tamamlanmış maçtan sonra ilgili oyuncunun istatistiği beklenen biçimde güncelleniyor.

### 6. Admin ve FFA yönetimi

- [ ] Owner hesabı /admin sayfasına erişebiliyor.
- [ ] Normal oyuncu ve oturumsuz kullanıcı yönetim API'lerine erişemiyor.
- [ ] Moderator, Support ve Auditor rolleri izinleri dışındaki işlemleri yapamıyor.
- [ ] Yönetim panelindeki sunucu durumu gerçek /health yanıtıyla uyuşuyor.
- [ ] FFA kapatıldığında yeni oyuncu ve izleyici bağlantısı reddediliyor.
- [ ] FFA yeniden açıldığında yeni bağlantı kabul ediliyor.
- [ ] FFA anahtarının mevcut oyun sürecini kapatmadığı ve mevcut oturumları zorla düşürmediği doğrulanıyor.
- [ ] SEO başlığı, açıklaması ve indekslenebilirlik ayarı kaydedildikten ve sayfa yenilendikten sonra korunuyor.
- [ ] Yönetim işlemleri denetim kayıtlarına yansıyor.

### 7. Duyarlı tasarım ve tarayıcı kontrolü

- [ ] Masaüstü ve mobil genişliklerde Lobby, oyun alanı, Skin Galerisi ve admin düzeni kullanılabilir.
- [ ] Modal pencereler ekran dışına taşmıyor; klavye ve fare etkileşimleri çalışıyor.
- [ ] Tarayıcı konsolunda tekrarlayan kritik hata veya bağlantı hatası bulunmuyor.
- [ ] Sayfa yenileme ve oturum süresi dolma durumlarında kullanıcıya anlaşılır geri bildirim veriliyor.

Test sırasında hata görürsen sayfa adı, yaptığın işlem, beklenen sonuç, gerçekleşen sonuç ve hata metnini not et. Gizli anahtar, parola, veritabanı bağlantı adresi veya doğrulama tokenı paylaşma.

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

## Güncel sayfa adresleri

| Sayfa                      | Adres                                                                                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Ana Lobby                  | \`/\`                                                                                                                             |
| En İyi Oyuncular           | \`/bestplayers\`                                                                                                                  |
| Son Rekorlar (FFA-1–FFA-5) | \`/history\`                                                                                                                      |
| En İyi Klanlar             | \`/bestclans\`                                                                                                                    |
| Nasıl Oynanır              | \`/howtoplay\`                                                                                                                    |
| Genel Skin Galerisi        | \`/skins\`                                                                                                                        |
| Oyuncu profili             | \`/home/{üyelik-numarası}\`                                                                                                       |
| Kullanıcının özel skinleri | \`/home/{üyelik-numarası}/skins\`                                                                                                 |
| Kullanıcının klan yönetimi | \`/home/{üyelik-numarası}/clans\`                                                                                                 |
| Admin genel bakış          | \`/admin#overview\`                                                                                                               |
| Admin sayfaları            | \`/admin/servers\`, \`/admin/users\`, \`/admin/reports\`, \`/admin/skins\`, \`/admin/seo\`, \`/admin/settings\`, \`/admin/audit\` |

Eski \`/profile/{numara}\` adresleri yeni \`/home/{numara}\` adresine yönlendirilir. \`/profile\` oturum açmış kullanıcının üyelik numarasını bulup kendi yeni profil adresine yönlendirir.

## Ek veritabanı ve Storage kurulumu

Bu güncelleme \`0014_clan_join_requests_and_profile_avatars.sql\` migration dosyasını ekler. Klan katılma talepleri tablosunu ve yeni sayısal klan etiketi kuralını oluşturur. Supabase Storage üzerinde özel \`player-avatars\` bucket'ı varsa onu 5 MB sınırı ve JPG/PNG/WebP MIME türleriyle yapılandırır.

Migration, CI içindeki izole PostgreSQL 16 veritabanında doğrulanır; bu işlem bağlı Supabase projesine otomatik uygulanmaz. Yerel/production Supabase veritabanına uygulamadan önce yedek ve migration sırasını kontrol et.

Profil fotoğrafı yüklemesi için sunucu ortamında aşağıdaki değişkenler gerekir:

```dotenv
SUPABASE_URL=https://<PROJECT_REF>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=
```

Service Role anahtarını yalnızca sunucu ortamında tut; hiçbir zaman \`NEXT_PUBLIC_\` değişkeni yapma veya istemciye gönderme. Fotoğraf nesneleri özel bucket'ta tutulur ve görüntüleme kısa süreli imzalı URL ile sağlanır.

## Yeni akışlar için ek manuel test

- Klan oluştururken 1–3 hane dışındaki etiketler reddedilmelidir.
- Oyuncunun klana katılma isteği, lider/yetkili onayı olmadan üyelik oluşturmamalıdır.
- Klan yetkilisi talebi kabul veya reddedebilmeli; talebi gönderen oyuncu bekleyen talebini iptal edebilmelidir.
- Lider üyeyi yetkili yapabilmeli veya yetkili rolünü kaldırabilmeli; lider ve yetkililer izinleri dışında rol değiştirememelidir.
- Profil fotoğrafı yalnızca oturum açmış hesabın kendi profilinde yüklenebilmeli; 5 MB üstü veya desteklenmeyen dosya türü reddedilmelidir.
- Özel profil gizlendiğinde başka hesapların profil API'si biyografi, fotoğraf veya galibiyet verisi döndürmemelidir.
- FFA-1–FFA-5 kayıt ekranı 15 saniyede bir yeniden sorgulanır; her sunucunun en yüksek skoru bağımsız hesaplanır.
