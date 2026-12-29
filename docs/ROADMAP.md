# AGARZ Yol Haritası ve Kabul Ölçütleri

Bu belge, kodda mevcut olan özelliklerle gerçek ortamda doğrulanmış özellikleri birbirinden ayırır. Bir madde ancak ilgili kabul testi çalıştırılıp sonucu kaydedildiğinde doğrulanmış sayılır.

## 1. Mevcut kod tabanı

Aşağıdaki alanların uygulama kodu depoda bulunmaktadır:

- Web, oyun sunucusu, oyun çekirdeği, protokol ve veritabanı paketlerinden oluşan pnpm monorepo.
- Oda yaşam döngüsü ve oda başına sunucu otoriteli simülasyon.
- WebSocket üzerinden oyuncu ve izleyici bağlantısı; oyun bileti doğrulaması ve istemci girdileri için hız/sınır denetimleri.
- Yem, oyuncu tüketimi, bölünme, kütle fırlatma, virüs, hücre birleşmesi, ölüm ve yeniden doğma akışları.
- Canvas tabanlı oyun istemcisi, hareket kontrolleri, liderlik tablosu, minimap ve oda seçimi.
- Hesap ve oturum API'leri; e-posta doğrulama ve parola kurtarma akışları.
- Oyuncu profilleri, skin işlemleri, Team ve Clan özellikleri, sohbet, sıralamalar, maç kayıtları ve Replay.
- Yönetim paneli, rol kontrolleri, rapor/moderasyon uçları, duyurular ve oyun ayarları.
- PostgreSQL şeması ve SQL migration dosyaları; Gold cüzdanı ve hareket defteri işlemleri.
- İsteğe bağlı Resend e-posta ve iyzico ödeme bağlantıları.
- GitHub Actions CI iş akışı ve çok oyunculu smoke test betiği.

Bu liste, özelliklerin kodda bulunduğunu belirtir. Tek başına tüm akışların canlıda çalıştığı, sağlayıcılarla uçtan uca doğrulandığı veya production yükünü kaldırdığı anlamına gelmez.

## 2. Sürekli entegrasyon (CI)

.github/workflows/ci.yml iş akışı ana dala gönderimlerde, pull request'lerde ve elle başlatıldığında çalışır.

CI aşağıdaki kontrolleri yürütür:

- Prettier biçim kontrolü ve lint.
- Tüm workspace paketleri için TypeScript tür kontrolü.
- Paketlerin birim testleri.
- SQL migration dosyalarının PostgreSQL 16 üzerinde sırayla uygulanması.
- Tüm workspace paketlerinin derlenmesi.

Başarılı CI; bu otomatik kontrollerin ilgili commit üzerinde geçtiğini gösterir. Gerçek e-posta teslimatı, ödeme, birden fazla fiziksel cihaz, production dağıtımı veya yük testi yerine geçmez.

## 3. Kalan doğrulama işleri

### Oynanış ve ağ

- [ ] İki veya daha fazla gerçek tarayıcı/cihazla FFA oynanışını doğrula.
- [ ] Hareket, bölünme, kütle fırlatma, virüs, tüketim ve yeniden doğma davranışlarını elle test et.
- [ ] Oyuncu ve izleyici yetkilerini gerçek WebSocket bağlantılarıyla doğrula.
- [ ] Bağlantı kopması, yeniden bağlanma ve oda sahibi değişimi senaryolarını dene.
- [ ] Birden fazla oyun sunucusu örneğiyle Redis oda sahipliği ve mesaj dağıtımını doğrula.

### Hesap, topluluk ve yönetim

- [ ] Resend üzerinden gerçek kayıt doğrulama ve parola kurtarma e-postalarını dene.
- [ ] Owner, Administrator, Moderator, Support ve Auditor rollerinin arayüz ve API izinlerini doğrula.
- [ ] Ban, unban, rapor inceleme ve denetim kayıtlarını uçtan uca test et.
- [ ] Team, Clan, sohbet ve davet/katılım akışlarını birden fazla hesapla dene.
- [ ] Skin yükleme, satın alma, kuşanma ve depolama izinlerini doğrula.
- [ ] Gold hareketlerinin cüzdan ve hareket defterinde tutarlı kaldığını doğrula.

### Turnuva, Replay ve ödeme

- [ ] Birden fazla katılımcıyla turnuva akışını, maç geçişlerini ve final sonucunu doğrula.
- [ ] Tamamlanan maçların Replay kayıtlarını; yarıda kalan maçların davranışını kontrol et.
- [ ] iyzico sandbox ödeme akışını doğrula; callback tekrarında ikinci kez Gold verilmediğini test et.
- [ ] Ödeme tutarı, para birimi ve sağlayıcı durumunun sunucu tarafında doğrulandığını kontrol et.

### Operasyon ve yayın

- [ ] Temiz bir Windows/Docker kurulumunu baştan sona doğrula.
- [ ] Yük ve uzun süreli çalışma (soak) testlerini gerçekleştir.
- [ ] Güvenlik ve yetki denetimini tamamla.
- [ ] Veritabanı yedekleme ve geri yükleme prosedürünü test et.
- [ ] Web uygulamasını ve kalıcı WebSocket oyun sunucusunu ayrı ayrı production ortamına dağıt.
- [ ] Gerçek production adreslerinde çok oyunculu smoke test yap.

## 4. Kabul ve raporlama kuralı

- Bir özellik kodda mevcut olsa bile kabul testi yapılmadan doğrulanmış olarak işaretlenmemelidir.
- Yerel bot veya simülasyon, gerçek kullanıcılarla ağ üzerinden çok oyunculu testin yerine geçmez.
- Web uygulamasının başarılı derlenmesi, oyun sunucusunun production ortamında çalıştığını kanıtlamaz.
- Harici sağlayıcı anahtarları veya HTTPS callback adresleri yoksa ödeme/e-posta testleri başarılı sayılmaz; yapılandırma bekliyor olarak kaydedilir.
- Hata raporunda çalıştırılan komut, test adımı ve gizli bilgilerden arındırılmış hata çıktısı bulunmalıdır.
