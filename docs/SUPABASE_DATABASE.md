# AGARZ PostgreSQL ve Supabase Veritabanı Rehberi

## 1. Paylaşılan veritabanı modeli

AGARZ web API'si ve oyun sunucusu, @agarz/database workspace paketi üzerinden aynı PostgreSQL şemasını kullanır.

Hesap, profil, cüzdan, maç ve oyuncu rekoru tablolarının oyun sunucusu için ayrı kopyaları oluşturulmamalıdır. Ortak şema ve veri erişim kuralları tek yerde tutulmalıdır.

## 2. Bağlantı değişkenleri

### DATABASE_URL

- Web sunucusu ve uzun süre çalışan oyun sunucusunun kullandığı sunucu tarafı PostgreSQL bağlantı dizesidir.
- Tarayıcıya gönderilmemeli ve NEXT_PUBLIC_ önekiyle tanımlanmamalıdır.
- IPv4 erişimi gereken ortamlarda Supabase Session Pooler bağlantısı (5432 portu) kullanılabilir.
- Çalışma ortamı IPv6 destekliyorsa doğrudan veritabanı bağlantısı da uygundur.
- Bağlantı dizesinde sslmode=require bulunmalıdır.

### DIRECT_URL

- Drizzle Kit migration ve şema işlemleri için tercih edilen bağlantıdır.
- Mümkünse doğrudan veritabanı adresini kullan.
- Doğrudan bağlantı kullanılamıyorsa Session Pooler bağlantısı tercih edilebilir.
- packages/database/drizzle.config.ts önce DIRECT_URL, yoksa DATABASE_URL değerini kullanır.

### Diğer bağlantı ayarları

- DATABASE_POOL_SIZE, her süreç için PostgreSQL bağlantı havuzunu sınırlar. Değeri veritabanının bağlantı bütçesine göre ayarla.
- Oyun sunucusu postgres sürücüsü ve Drizzle kullanır; hazırlanmış sorgu davranışı bağlantı katmanında yapılandırılır.
- Gerçek bağlantı bilgilerini .env dosyasında veya güvenli dağıtım ortamı değişkenlerinde tut.

Örnek yerel bağlantı:

~~~dotenv
DATABASE_URL=postgresql://agarz:agarz_dev@localhost:5432/agarz
DIRECT_URL=postgresql://agarz:agarz_dev@localhost:5432/agarz
DATABASE_POOL_SIZE=3
~~~

## 3. Migration düzeni

SQL migration dosyaları packages/database/migrations/ altında tutulur. main dalındaki migration dosyaları 0001–0013 ve 0016–0038 aralığındadır; 0014 ve 0015 dosyaları mevcut main dalındaki bu klasörde bulunmaz.

Migration dosyalarının adlarında 0026 ve 0034 gibi sayısal önekler tekrar edebilir. Bu nedenle yalnızca öneke bakarak dosya sırası veya benzersiz migration kimliği varsayma.

GitHub Actions CI, packages/database/migrations klasöründeki SQL dosyalarını dosya adına göre sıralı biçimde PostgreSQL 16 üzerinde uygular. Temiz yerel veritabanı testinde aynı dosya sırasını kullan.

### 0014 ve 0015 hakkında geçmiş not

Önceki geliştirme kaydında 0014_site_demo_content.sql ve 0015_supabase_rls_hardening.sql dosyalarının 26 Aralık 2026 tarihinde paylaşılan Supabase projesine uygulandığı belirtilmiştir. Bu iki dosya güncel main dalındaki migration klasöründe bulunmadığından, mevcut veritabanı geçmişi ile main dalındaki dosyalar bire bir aynı olmayabilir.

Bu migration'lar izole site demo içeriği ve RLS/gizlilik sertleştirmesiyle ilişkilendirilmiştir. Önceki notta demo akışında 39 sentetik kayıt ve o tarihte 25 özel AGARZ tablosu bulunduğu yazılmıştır. Şema sonradan değişmiş olabileceğinden bu sayılar güncel tablo envanteri olarak kabul edilmemelidir.

Ortak veya canlı veritabanında migration çalıştırmadan önce mevcut şema, migration geçmişi, RLS politikaları ve izinleri Supabase panelinden/SQL araçlarından doğrula. Bu belgede anlatılan yerel kurulum komutlarını canlı veritabanında kullanma.

## 4. Supabase güvenlik sınırı

- Web API'si ve oyun sunucusu güvenilir sunucu tarafı DATABASE_URL bağlantısını kullanmalıdır.
- Veritabanı bağlantı dizesi, Supabase sunucu anahtarı ve diğer ayrıcalıklı anahtarlar tarayıcıya aktarılmamalıdır.
- NEXT_PUBLIC_ değişkenlerine yalnızca tarayıcıda bulunması güvenli olan değerler konulmalıdır.
- Supabase PostgreSQL tarafında kullanılan postgres rolü RLS'yi aşma yetkisine sahip olabilir. Bu nedenle uygulama kodunda API yetkilendirmesi ve sunucu tarafı doğrulama zorunludur.
- RLS ve tablo izinlerinin mevcut durumu her ortamda ayrı doğrulanmalıdır; eski bir migration notu güncel güvenlik durumunun garantisi değildir.
- Veritabanı ve Redis portlarını herkese açık internete açma.

## 5. Uygulama veri sözleşmesi

- public.users, AGARZ uygulamasının hesap tablosudur; Supabase auth.users tablosuyla aynı şey değildir.
- player_profiles.user_id, wallet_balances.user_id ve wallet_ledger.user_id alanları AGARZ public.users kayıtlarına bağlanır.
- matches, player_records ve match_frames kayıtları için üst kayıttır.
- Gold bakiyesi değişikliği transaction içinde yapılmalı ve aynı işlemde karşılık gelen wallet_ledger kaydı oluşturulmalıdır.
- Web uygulaması ve oyun sunucusu aynı veri sözleşmesini kullanmalı; bakiye veya skor gibi kritik değerlerde istemci girdisi güvenilir kabul edilmemelidir.

## 6. Yerel geliştirme ve canlı ortam ayrımı

- Yerel geliştirmede Docker Compose ile ayrı PostgreSQL ve Redis servisleri kullanılabilir.
- Supabase Session Pooler, yerel web/oyun süreçlerini paylaşılan Supabase PostgreSQL veritabanına bağlamak için kullanılabilir; bu seçenek test verilerini ortak ortama yazabilir.
- Migration testleri ve sıfırlama işlemleri yalnızca izole, yedeklenmiş ve doğru hedef olduğu kesin olan veritabanında yapılmalıdır.
- Canlıya çıkmadan önce yedekleme, geri yükleme, RLS, rol/izinler ve bağlantı havuzu sınırlarını ayrıca doğrula.
