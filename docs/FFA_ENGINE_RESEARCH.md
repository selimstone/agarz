# AGARZ FFA Motoru — Araştırma Notları

Bu belge, AGARZ FFA simülasyonu geliştirilirken incelenen dış kaynakları ve bunların hangi amaçla kullanıldığını kaydeder. Kaynaklar mimari ve oynanış araştırması içindir. AGARZ uygulaması kendi TypeScript oyun çekirdeği, WebSocket protokolü, oda modeli, veritabanı ve hesap sistemi üzerinde geliştirilir.

## 1. AGARZ oynanış kaynakları

- Bu çalışma için paylaşılan video: https://www.youtube.com/watch?v=ll43cmdhkyY
- Araştırma ortamında video sayfasına erişilemedi ve içerik bağımsız olarak incelenemedi. Bu nedenle videodaki herhangi bir özellik, bu belgeye dayanarak doğrulanmış kabul edilmemelidir. Animasyon, HUD yerleşimi ve zamanlama ayrıntıları için videonun ayrıca görsel olarak incelenmesi gerekir.
- Resmî nasıl oynanır sayfaları: https://agarz.com/tr/howtoplay ve https://agarz.com/en/howtoplay
- Resmî oyun giriş sayfası: https://ws.agarz.com/en
- Resmî güncellemeler: https://agarz.com/en/lastupdates

Erişilebilen resmî yazılı yönergelerde şu davranışlar belirtilmiştir:

- Fare ile hareket, Space ile bölünme, W ile tek seferlik kütle fırlatma; E basılı tutulduğunda sürekli fırlatma. Oyun giriş sayfasında R tuşu da bir fırlatma kontrolü olarak listelenir.
- Yeşil virüs ve besleme etkileşimleri oynanışın parçasıdır.
- A ve S tuşları Gold harcayarak skor artırımı sağlar.
- Süreli turun kazananı, süre bittiğinde en yüksek skora sahip oyuncudur. Kazanan tüm odalara duyurulur ve sonraki turun liderlik tablosunun üzerinde gösterilir.
- Giriş yapmış oyuncular Gold biriktirebilir.
- Team sohbeti için -t, Clan sohbeti için -c öneki kullanılır.
- Rekor oda bazındadır; son kazanan duyurusu odalar arasında ortaktır.

Bu maddeler erişilebilir resmî yönergelerde yazılı olarak bulunan bilgilerdir. Video incelenmeden animasyon ve görsel eşleşme tamamlandı kabul edilmemelidir.

## 2. AGARZ odaklı GitHub araştırması

### richirm/agarz

- Depo: https://github.com/richirm/agarz
- Lisans: MIT. Kod kopyalanır veya önemli bölümleri dağıtılırsa 2016 tarihli telif ve lisans bildirimi korunmalıdır.
- Depo tanımı: agarz.com için tarayıcı taraflı özellik eklemeleri.
- İncelenen alanlar: src/app/agarz.main.js, agarz.decode.js, agarz.user.js, paket bilgileri ve değişiklik günlüğü.
- Bu proje eski bir tarayıcı/userscript eklentisidir; FFA oyun sunucusu uygulaması değildir. Test paketi bulunmaz ve kaynak kodunun son değişiklikleri 2016 dönemindendir.
- Yalnızca tarihsel istemci bağlamı için incelenmiştir. Kod kopyalanmamıştır ve güncel AGARZ sunucusunun yetkili açıklaması olarak kabul edilmez.

Araştırma sırasında güncel ve doğrulanabilir, AGARZ'a ait açık bir FFA sunucu deposu bulunamamıştır. Aşağıdaki genel Agar.io sunucu projeleri yalnızca mimari ve oyun mekaniği karşılaştırması için incelenmiştir.

## 3. Genel açık kaynak referansları

### h4ks-com/h4kmally-server

- Depo: https://github.com/h4ks-com/h4kmally-server
- Lisans: MIT. Kod kopyalanır veya önemli bölümleri dağıtılırsa depo lisansındaki telif bildirimi korunmalıdır.
- İncelenen alanlar: oyun motoru, hücre hareketi, çarpışma çözümü, uzamsal grid, fırlatılan kütlenin hareketi, virüs besleme ve virüs bölünmesi.
- Yararlı tasarım başlıkları: sunucu otoriteli simülasyon, hız sönümlenmesi, kütleye dayalı tüketim, fırlatılan kütlenin sahipliği, virüs besleme sayaçları ve mermi yaşam döngüsü.
- Go uygulama kodu AGARZ'a kopyalanmamış veya taşınmamıştır. FFA değişiklikleri AGARZ'ın TypeScript modeli ve protokolü için yazılır.

### kcfdaniel/open-agar.io

- Depo: https://github.com/kcfdaniel/open-agar.io
- Lisans: MIT.
- Yararlı tasarım başlıkları: oyun mantığının sunucuda tutulması, istemcinin Canvas durumunu çizmesi, kütleye bağlı hareket hızı ve çok oyunculu sohbet.
- Kaynak dosyaları kopyalanmamıştır.

### OgarProject/Ogar

- Depo: https://github.com/OgarProject/Ogar
- Lisans: Apache License 2.0.
- Durum: Depo sahibi tarafından Kasım 2020'de arşivlenmiştir.
- Yararlı tasarım başlıkları: eski Node.js Agar.io sunucu yapısı, FFA modu ve sunucu taraflı varlık/oyun modu ayrımı.
- Kaynak dosyaları kopyalanmamıştır.

## 4. Entegrasyon ve atıf ilkeleri

- Üçüncü taraf kodu AGARZ'a eklemeden önce lisansı ayrı olarak incele; gerekli telif ve lisans bildirimlerini koru.
- Gelecekteki geliştirmeleri etkileyen dış referansların adını, adresini ve lisansını bu belgede tut.
- AGARZ'ın mevcut WebSocket bilet doğrulaması, oda sahipliği, Redis koordinasyonu, Drizzle şeması, hesap kimlikleri, cüzdan hareket defteri ve moderasyon kontrolleri korunmalıdır.
- Agarz.com ile oynanış benzerliği, doğrudan tarayıcı testiyle doğrulanmalıdır. Genel Agar.io klonları AGARZ'a özgü davranışların kanıtı değildir.
