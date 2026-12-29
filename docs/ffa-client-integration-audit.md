# FFA İstemci Mekanikleri Denetimi ve Safe Zone Entegrasyonu

## 1. Kapsam

Referans olarak incelenen main.js, tarayıcı istemci paketidir. İstemcinin çizim biçimini, girdi işleme yaklaşımını ve mesaj şekillerini anlamaya yardımcı olur; ancak özgün ve otoriter oyun sunucusunun kodu değildir. Sunucu tarafında gerçekleşen oyun kurallarını tek başına kanıtlamaz.

AGARZ, uyumlu davranışları bağımsız biçimde uygular ve oyun sonucunun otoritesini oyun sunucusunda tutar.

## 2. Korunan AGARZ sistemleri

- FFA oda yaşam döngüsü ve maç döngüsü
- Oyuncu hücreleri, kütle, bölünme/kütle fırlatma, yem, virüs, ölüm ve yeniden doğma
- Kamera yumuşatma, snapshot ara değerleme, Canvas çizimi ve HUD
- Minimap, oyuncu koordinatları, liderlik tablosu ve maç kayıtları
- Sohbet, Team, Clan, skin, Gold artırımları ve kazanan ödülleri
- İzleyici modu, takip edilen oyuncu kamerası ve Replay kaydı
- Duyurular, oda yönetimi ve sunucu sahipliği

## 3. Safe Zone akışı

Safe Zone ayarları yalnızca app_settings tablosundaki game_system anahtarı ve value.rooms.<roomId> alanı üzerinden saklanır. Ayarlar, Owner yetkisi doğrulanan /admin/system API'si aracılığıyla yönetilir. Yeni bir ayar tablosu oluşturulmaz.

Mevcut oda davranışını değiştirmemek için özellik varsayılan olarak kapalıdır ve başlangıç hasarı sıfırdır.

Oyun sunucusu maç takvimine göre bir ila dört deterministik arena bölgesi oluşturur. Her bölgenin küçülme aşamalarını hesaplar; güncel ve hedef geometriyi canlı snapshot'lara ve Replay karelerine ekler. Hücre, aktif bölgelerin tümünün dışında kaldığında kütle azaltımı sunucu tarafında uygulanır. Tarayıcı yalnızca sunucunun gönderdiği geometriyi görüntüler.

## 4. Çalışma zamanı ayarları

| Ayar | Açıklama |
| --- | --- |
| safeZoneEnabled | Safe Zone özelliğini açar veya kapatır. |
| safeZoneCount | Bir ile dört arasında deterministik bölge sayısını seçer. |
| safeZoneStartDelaySeconds | Maç başladıktan sonra Safe Zone'un başlamasına kadar beklenecek süre. |
| safeZoneShrinkIntervalSeconds | Her küçülme aşamasının süresi. |
| safeZoneShrinkFactor | Her aşamada yarıçapa uygulanacak çarpan. |
| safeZoneMinimumRadius | Bölgenin inebileceği en küçük yarıçap. |
| safeZoneDamagePerSecond | Bölge dışında kalan hücreye saniyede uygulanacak sunucu taraflı kütle azaltımı. Sıfır olması yalnızca görsel mod anlamına gelir. |

## 5. Referansın sınırları

Çözümlenmiş tarayıcı istemcisi özgün oyun sunucusu değildir. Özgün rastgele yerleşimi, kesin hasar formüllerini veya çoklu bölge oluşturma kurallarını kanıtlayamaz. Tarayıcı referansı, ilk Safe Zone yerleştirme algoritmasını da açıklamaz.

Bu nedenle AGARZ uygulaması, mevcut oda ayarları üzerinden yapılandırılabilen bir ila dört deterministik bölge kullanır. Bu yaklaşım özgün sunucunun yerleşim algoritmasını bire bir yeniden ürettiği iddiasında bulunmaz.
