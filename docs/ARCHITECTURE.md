# AGARZ Sistem Mimarisi

## 1. Amaç ve kapsam

AGARZ, tarayıcıda çalışan hücre tabanlı çok oyunculu bir oyunun bağımsız uygulamasıdır. Genel oyun etkileşimlerinden yararlanabilir; ancak kendi marka kimliğini, görsellerini, arayüz varlıklarını ve uygulama kodunu kullanır.

Temel mimari hedefler:

1. Oyun sonucunun sunucu tarafından belirlendiği gerçek zamanlı çok oyunculu altyapı.
2. Düşük gecikmeli giriş ve Canvas tabanlı istemci çizimi.
3. Web, hesap/yönetim özellikleri ve oyun simülasyonunun ayrıştırılması.
4. Test edilebilir oyun kuralları ve sürümlenmiş ağ protokolü.
5. İzlenebilirlik, kötüye kullanım önlemleri ve güvenli veri kalıcılığı.

## 2. Monorepo ve paket sınırları

### apps/web

Next.js uygulamasıdır. Ana sayfa, hesap ve oturum ekranları, oyun arayüzü, profiller, sıralamalar, topluluk sayfaları, API uçları ve yönetim panelini barındırır.

Tarayıcı oyun dünyasını çizer ve oyuncu niyetini sunucuya iletir. Oyuncunun konumu, çarpışma sonucu, skor veya Gold bakiyesi gibi otoriter kararlar tarayıcıda verilmez.

### apps/game-server

Uzun süre çalışan Node.js sürecidir ve WebSocket bağlantılarını yönetir. Oda yaşam döngüsü, bağlantı doğrulaması, oyun simülasyonu, çarpışmalar, oyuncu yaşam döngüsü ve durum yayınından sorumludur.

Bu servis, yalnızca kısa ömürlü istek işleyen sunucusuz bir API işlevi olarak tasarlanmamıştır.

### packages/game-core

Oyun alanına ait TypeScript kurallarını içerir: hücreler, hareket, kütle/yarıçap ilişkisi, yem, virüs, bölünme, kütle fırlatma, birleşme, çarpışma ve skor hesapları.

Mümkün olduğunca taşıma katmanından, veritabanından ve kullanıcı arayüzünden bağımsız tutulmalıdır.

### packages/protocol

İstemci ve sunucu arasındaki mesajları ve doğrulama şemalarını tanımlar. İstemci mesajları hareket hedefi, bölünme veya kütle fırlatma gibi niyetleri taşır. Sunucu mesajları snapshot, olay ve onayları içerir.

Bilinmeyen protokol sürümleri, bozuk yükler, aşırı büyük mesajlar ve izin verilen sıklığı aşan istemci girdileri reddedilmelidir.

### packages/database

PostgreSQL bağlantısı, ortak şema ve veri erişim işlevlerini barındırır. Web API'si ile oyun sunucusu hesap, profil, cüzdan, maç ve oyuncu kayıtları için aynı veri modelini kullanır; bu tabloların ayrı kopyaları oluşturulmamalıdır.

## 3. Temel çalışma akışı

1. Tarayıcı, web arka ucu üzerinden kimlik doğrulaması yapar ve kısa ömürlü oyun bileti alır.
2. Tarayıcı seçilen oyun sunucusuna WebSocket bağlantısı açar ve bileti gönderir.
3. Oyun sunucusu bileti, origin bilgisini, protokol sürümünü ve hesap kısıtlarını doğrular.
4. İstemci, sıra numarası taşıyan ve sınırlandırılmış hareket/oyun girdileri yollar.
5. Sunucu girdileri doğrular ve sabit zaman adımlı simülasyona uygular.
6. Sunucu yem tüketimi, oyuncu çarpışmaları, virüs, bölünme, kütle fırlatma ve ölüm işlemlerini hesaplar.
7. Sunucu snapshot ve olayları istemcilere iletir. İstemciler uzaktaki hücreleri yumuşatılmış biçimde çizer.
8. Hesap, ekonomi ve maç sonuçları sunucu tarafındaki kontrollü servislerle PostgreSQL'e kaydedilir.

## 4. Simülasyon ve ağ ilkeleri

Aşağıdaki değerler başlangıç mühendislik hedefleridir; canlı sistemde ölçülmüş performans iddiası değildir:

- Simülasyon: başlangıç hedefi 30 Hz sabit zaman adımı.
- Snapshot: başlangıç hedefi saniyede 15–20 yayın; ilgi alanına göre veri azaltımı uygulanabilir.
- İstemci çizimi: sunucu simülasyonundan bağımsız requestAnimationFrame döngüsü.
- Girdi: sıra numaralı ve hız sınırına tabi olmalı; istemci zaman damgası otorite kabul edilmemeli.
- Uzlaştırma: sunucu, işlenen son girdiyi onaylamalı; istemci tahmin kuyruğu sınırlandırılmalı.
- Uzamsal sorgular: daha karmaşık yapılara geçmeden önce uniform grid veya spatial hash kullanılmalı.
- Oda izolasyonu: her oda kendi varlıklarını ve simülasyon durumunu yönetmeli.
- Ağ kuyruğu: eski snapshot'lar birikerek sınırsız bellek tüketmemeli; gerektiğinde güncel snapshot önceliklendirilmelidir.

## 5. Oyun kuralları ve güven sınırı

- Kütle sunucu tarafından yönetilir; yarıçap ortak ve test edilmiş bir fonksiyonla kütleden türetilir.
- Oyuncu tüketimi için boyut/kütle uygunluğu ve çakışma sunucu tarafında hesaplanır.
- Bölünme ve kütle fırlatma; bekleme süresi, minimum kütle, hücre sayısı ve dünya sınırlarına tabidir.
- Virüsler ve fırlatılmış kütle sunucunun yönettiği varlıklardır.
- Hücre birleşme koşulları ve zamanlayıcısı sunucu tarafında belirlenir.
- Gold ve skor harcamaları atomik veritabanı işlemleriyle yürütülür; istemciden gelen bakiye kabul edilmez.
- Maç sonucu yalnızca bir kez kesinleştirilmelidir; tekrar gelen işlemler idempotent olmalıdır.

Denge değerleri ayarlanabilir olmalı ve kontrollü oynanış testleriyle belirlenmelidir. Kaynak oyunun iç işleyişi hakkında doğrulanmamış sayısal değerler varsayılmamalıdır.

## 6. Kalıcılık ve koordinasyon

PostgreSQL; hesaplar, profiller, cüzdan ve hareket defteri, skin kayıtları, Team/Clan verileri, moderasyon, maçlar, oyuncu kayıtları ve denetim verileri için kalıcı veri kaynağıdır.

Drizzle şeması ve SQL migration dosyaları packages/database altında tutulur. Gold bakiyesi değişiklikleri, karşılık gelen wallet_ledger kaydıyla aynı transaction içinde gerçekleştirilmelidir.

Redis; geçici varlık, hız sınırı, oda keşfi/sahipliği ve birden fazla süreç arasındaki koordinasyon için kullanılır. Bir odanın canlı fizik simülasyonu Redis üzerinde tutulmaz; odanın sahibi olan oyun sunucusu sürecinde kalır.

## 7. Yönetim ve güvenlik

- Yönetim arayüzü ile ayrıcalıklı sunucu API'leri birbirinden ayrılmalıdır.
- Rol ve izin denetimi yalnızca arayüzde değil, her ayrıcalıklı API isteğinde yapılmalıdır.
- Yönetici işlemleri aktör, hedef, işlem, gerekçe, zaman ve güvenli değişiklik özetiyle kaydedilmelidir.
- Ban, bakiye düzeltmesi ve yıkıcı işlemler için gerekçe ve uygun onay akışı bulunmalıdır.
- Parola özeti, oturum anahtarı, özel skin yükleme adresi veya gizli anahtarlar loglara yazılmamalıdır.
- Parametreli veritabanı sorguları, girdi şeması doğrulaması, CSRF koruması, güvenli çerezler, CSP ve origin kontrolleri kullanılmalıdır.
- Sohbet, skin yükleme ve kullanıcı etkileşimlerinde moderasyon, boyut sınırı ve kötüye kullanım hız sınırları uygulanmalıdır.

## 8. Ölçekleme

İlk dağıtımda oda kapasitesi ve sunucu kaynakları ölçülmelidir. CPU, bellek, simülasyon gecikmesi, snapshot bant genişliği ve WebSocket bağlantı sayısı izlenmelidir.

Yatay ölçekleme gerektiğinde odalar farklı oyun sunucusu örneklerine atanabilir. Redis veya ayrı bir koordinatör, oda keşfi ve yönlendirme için kullanılabilir. Ölçümler bunu gerektirmedikçe tek bir odanın simülasyonu birden fazla sürece bölünmemelidir.

## 9. Test stratejisi

- **Birim testleri:** Oyun çekirdeği kuralları ve sınır durumları.
- **Protokol testleri:** Şema doğrulaması, sürüm uyumluluğu ve bozuk mesajların reddi.
- **Entegrasyon testleri:** Aynı odada birden fazla WebSocket istemcisi; hareket, sohbet, bölünme, ölüm ve yeniden bağlantı.
- **Veri testleri:** Transaction, idempotent maç sonuçları ve cüzdan hareket defteri tutarlılığı.
- **Tarayıcı testleri:** Katılma, oynama, izleyici modu, Replay, duyarlı tasarım ve yönetici yetkilendirmesi.
- **Yük testleri:** Eşzamanlı oyuncular, oda simülasyon kararlılığı ve ağ geri basıncı.
- **Canlı ortam testleri:** Gerçek oyun sunucusu ve istemcilerle smoke test; sahte veya yerel simülasyon canlı ağ doğrulaması sayılmaz.

## 10. Dağıtım yaklaşımı

Web uygulaması uygun bir Next.js barındırma platformunda çalıştırılabilir. Kalıcı WebSocket oyun sunucusu ise uzun süre çalışan Node.js veya container altyapısına ihtiyaç duyar.

Web uygulaması ve oyun sunucusu ayrı dağıtılmalı; PostgreSQL ve Redis erişimi özel ağ ve güvenlik kurallarıyla sınırlandırılmalıdır. Sağlık ve hazır olma uçları dağıtım kontrolünde kullanılmalıdır.
