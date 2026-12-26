# AGARZ — 38 Maddelik Geliştirme Yol Haritası

Bu belge, repository'deki mevcut kodu ve son PR değişikliklerini esas alır. **Kodun bulunması, canlı ortamda veya gerçek çok oyunculu yükte doğrulandığı anlamına gelmez.**

Durum anahtarı:

- **Kod mevcut:** İlgili ekran/API/veritabanı/oyun sunucusu kodu repository'de bulunuyor.
- **Geliştirildi:** Bu PR kapsamında yeni kod eklendi veya mevcut akış iyileştirildi.
- **Kısmi:** Temel akış var; kapsamın tamamı veya kalıcı entegrasyon henüz yok.
- **Doğrulama bekliyor:** Gerçek sağlayıcı, ayrı sunucu, canlı veri ya da kullanıcı cihazıyla test gerekiyor.

| # | Geliştirme | Durum | Kalan doğrulama / sınır |
|---:|---|---|---|
| 1 | Profil Fotoğrafı Yükleme Sisteminin Uçtan Uca Yeniden Yapılandırılması | Geliştirildi | Avatar API, private Storage, signed URL ve arayüz mevcut; farklı tarayıcı/format/bağlantı kesintisi testleri ayrıca yapılmalı. |
| 2 | Kullanıcı Profili ve Hesap Yönetiminin Geliştirilmesi | Geliştirildi | Profil, biyografi, gizlilik, isim, avatar, skin, Gold ve özel mesajları da içeren kimlik doğrulamalı veri dışa aktarma var; hesap silme/taşıma akışı ayrıca güvenli biçimde tasarlanmalı. |
| 3 | Gelişmiş Kimlik Doğrulama ve Oturum Güvenliği | Geliştirildi | E-posta doğrulama, parola sıfırlama, mevcut parolayı doğrulayarak parola değiştirme, tüm eski session/auth token'larını iptal etme, origin ve rate-limit kontrolleri var; e-posta sağlayıcısı abuse ve hesap kurtarma testleri gerekli. |
| 4 | Yeni Nesil Lobby ve Ana Sayfa Tasarımı | Kod mevcut | Lobby, oda seçimi, sunucu durumu ve hesap giriş akışı var; gerçek cihazlarda görsel kabul testi gerekli. |
| 5 | Oyun İçi HUD ve Kullanıcı Deneyimi Yenilemesi | Kod mevcut | Canvas HUD, leaderboard, minimap, sohbet ve oyun seçenekleri var; düşük donanım/mobil deneyimi ölçülmeli. |
| 6 | FFA Oyun Motoru ve Fizik Optimizasyonu | Kod mevcut | Server-authoritative simulation, spatial hash ve oyun mekaniği testleri var; deterministik tekrar ve uzun süreli performans testi gerekli. |
| 7 | Gerçek Zamanlı Multiplayer Altyapısının Güçlendirilmesi | Kod mevcut | Ticket tabanlı WebSocket, reconnect, Redis koordinasyonu ve smoke test var; farklı fiziksel cihazlarda uçtan uca test gerekli. |
| 8 | Akıllı Eşleştirme ve Oda Yönetimi | Geliştirildi | Otomatik seçim tüm sağlıklı sunuculardaki oda doluluklarını karşılaştırıyor; yoğunluk/yarış koşulu testi gerekli. |
| 9 | Çoklu Oyun Sunucusu ve Bölge Sistemi | Geliştirildi | Redis room lease, instance/region kimliği, fleet health ve lease tabanlı bilet yönlendirme var; CI iki ayrı instance/region ile bu yönlendirmeyi doğruluyor, gerçek farklı ağ/bölge testi ayrıca gerekli. |
| 10 | Maç Geçmişi ve Replay Sistemi | Kod mevcut | Match, replay frame, listeleme ve oynatma API/UI var; restart ve uzun maç replay testi gerekli. |
| 11 | Oyuncu İstatistikleri ve Gelişmiş Sıralamalar | Kod mevcut | Profil istatistikleri, rekorlar ve sıralamalar var; veri tutarlılığı ve yoğun sorgu testi gerekli. |
| 12 | Klan Sistemi ve Sosyal Topluluk Özellikleri | Kod mevcut | Klan oluşturma, üyelik, profil, medya ve davet akışları var; gerçek hesaplarla kabul/ret/izin testleri gerekli. |
| 13 | Takım ve Arkadaş Sistemi | Geliştirildi | Team altyapısına kalıcı arkadaş istekleri, kabul/ret, kaldırma, arkadaş listesi ve yalnızca arkadaşlara açık özel mesajlaşma eklendi; iki hesapla uçtan uca test gerekli. |
| 14 | Turnuva ve Rekabetçi Lig Sistemi | Kod mevcut | Turnuva, bracket, oyun odaları ve sonuç yazımı var; çok katılımcılı gerçek maç testi gerekli. |
| 15 | Gold Ekonomisi ve Gelişmiş Cüzdan Sistemi | Kod mevcut | Transactional wallet/ledger, Gold boost ve admin ayarlama var; ödeme/ödül istismarı testleri gerekli. |
| 16 | Skin Mağazası ve Kişiselleştirme Merkezi | Kod mevcut | Galeri, katalog, satın alma, kuşanma ve özel koleksiyon var; iki hesapla satış/kenar durum testleri gerekli. |
| 17 | Skin Yükleme ve Moderasyon Sistemi | Geliştirildi | Private upload, MIME/size doğrulama, pending moderation ve admin onay akışı var; gerçek Storage yetkileri ve moderasyon E2E testi gerekli. |
| 18 | Canlı Sohbet ve Mesajlaşma Sistemi | Geliştirildi | Global/team/clan WebSocket sohbetine ek olarak kalıcı özel arkadaş mesajları, okundu durumu, mesaj bildirimleri ve hız limiti eklendi; CI arkadaş izni, gönderim, okuma ve yetkisiz erişimi gerçek DB/HTTP ile doğruluyor; chat moderasyonu ve spam/rapor testleri sürüyor. |
| 19 | Bildirim ve Etkinlik Merkezi | Geliştirildi | Kalıcı bildirim tablosu/API/UI, okundu durumu, arkadaşlık, klan daveti ve özel mesaj olayları eklendi; migration 0029 hedef veritabanına uygulanmalı. |
| 20 | Oyuncu Raporlama ve Moderasyon Sistemi | Kod mevcut | Rapor API/queue, ban/unban ve moderation rolleri var; moderatör iş akışı gerçek hesaplarla doğrulanmalı. |
| 21 | Gelişmiş Anti-Cheat ve Hile Tespit Sistemi | Geliştirildi | Bilet tek kullanımlılığı, input sınırları/rate limit ve tekrar protokol ihlallerinde strike/disconnect eklendi; oyun davranışı temelli hile tespit modeli kapsam dışında. |
| 22 | Kapsamlı Yönetim Paneli Yenilemesi | Kod mevcut | Admin dashboard, kullanıcı, rapor, skin, sistem, FFA ve sunucu yönetimi var; görsel kabul testi ve rol bazlı uçtan uca test gerekli. |
| 23 | Rol ve Yetki Yönetiminin Geliştirilmesi | Kod mevcut | Owner, administrator, moderator, support, auditor erişimleri mevcut; tüm API'lerde negatif izin testi sürdürülmeli. |
| 24 | Yönetici İşlem Geçmişi ve Güvenlik Denetimi | Kod mevcut | Admin audit ve account activity log var; saklama/retention ve dışa aktarma politikası ayrıca belirlenmeli. |
| 25 | Kullanıcı Gizlilik ve Tercih Ayarları | Geliştirildi | Profil gizliliği, hesap bazlı kalıcı tercihler ve kişisel veri dışa aktarma eklendi; hesabı silme talebi/retention politikası ayrıca ele alınmalı. |
| 26 | Çoklu Tema ve Görünüm Sistemi | Geliştirildi | Dört tema (açık, koyu, gece mavisi, orman yeşili) tüm hostlarda kullanılabilir, oyuna uygulanır ve hesapta saklanır; görsel kabul testi gerekli. |
| 27 | Mobil ve Tablet Deneyiminin İyileştirilmesi | Kod mevcut | Responsive stiller ve dokunmatik oyun kontrolleri var; fiziksel iOS/Android/tablet matrisiyle test edilmeli. |
| 28 | Performans ve Bellek Optimizasyonu | Geliştirildi | Spatial hash ve RSS/tick/lag/WebSocket metrikleri var; gerçek load/soak sonuçları alınmalı. |
| 29 | Veritabanı ve Veri Tutarlılığı İyileştirmeleri | Geliştirildi | Migration envanteri, RLS sınırları, unique index'ler, arkadaş/bildirim/tercih/özel mesaj tabloları eklendi; 0029–0031 hedef veritabanına henüz uygulanmadı. |
| 30 | WebSocket ve Redis Altyapısının Güçlendirilmesi | Kod mevcut | Ticket replay protection, Redis room lease, pub/sub ve reconnect var; Redis kesinti/failover testi gerekli. |
| 31 | API Güvenliği ve İstek Sınırlandırma Sistemi | Kod mevcut | Zod schema, origin kontrolü, body/size limitleri ve API rate limitleri var; per-route abuse test matrisi gerekli. |
| 32 | Otomatik Test ve Hata Tespit Altyapısı | Kod mevcut | Workspace lint/typecheck/test/build ve PostgreSQL migration CI var; browser E2E testleri genişletilmeli. |
| 33 | Yük ve Dayanıklılık Testleri | Geliştirildi | CI'da 20 sanal istemcili yük/soak kontrolü ve iki sunuculu oda sahipliği/yönlendirme smoke testi geçiyor; bu CI yükü production kapasite testi yerine geçmez. |
| 34 | Sistem İzleme ve Operasyonel Durum Merkezi | Geliştirildi | Admin server listesi, fleet health, region, RSS/tick/security metrikleri ve Redis/RAM/tick eşik uyarıları eklendi; alarm geçmişi, dış bildirim ve yedek/geri yükleme operasyonu eksik. |
| 35 | SEO ve Platform Tanıtım Sayfalarının Geliştirilmesi | Geliştirildi | Türkçe metadata, Open Graph/Twitter görseli, public sayfa ve public profil sitemap'i, özel rotaları hariç tutan robots kuralları eklendi; canonical alan adı, Search Console ve gerçek index durumu production ortamında doğrulanmalı. |
| 36 | Gelişmiş CI/CD ve Sürüm Yönetimi | Geliştirildi | PR CI; lint/typecheck/test/migration/build ve canlı WS/load smoke testlerini çalıştırıyor. v* etiketleri için doğrulamalı GitHub Release + migration bundle var; gerçek host deployment/rollback host seçimine bağlı. |
| 37 | Teknik Dokümantasyon ve Geliştirici Deneyimi | Geliştirildi | README, mimari, yerel test, özel mesajlaşma, çoklu sunucu, load test, veri dışa aktarma ve Supabase migration belgeleri güncel tutuluyor. |
| 38 | AGARZ Tasarım Sistemi ve Bileşen Kütüphanesi | Geliştirildi | Button, Card, Badge, Field, TextareaField, Avatar, Alert, EmptyState ve Skeleton primitive'leri, tema tokenları ve erişilebilir durum stilleri eklendi; eski ekranların tamamının ortak bileşenlere taşınması sürüyor. |

## Bu PR'daki yeni teknik değişiklikler

- Kalıcı arkadaşlık ilişkileri ve gelen/giden istek API'si.
- Arkadaşlık isteği gönderme/kabul/ret/kaldırma akışı.
- Kalıcı bildirim kutusu ve okundu işaretleme API/UI.
- Klan davetleri gönderildiğinde ve kabul edildiğinde bildirim üretimi.
- Kabul edilmiş arkadaşlar arasında kalıcı özel mesajlaşma, konuşma ekranı, okundu durumu ve mesaj bildirimleri.
- Lobby'de otomatik, en az dolu FFA odası seçimi.
- Çoklu health URL'sinden sunucu/oda yükü birleştirme ve Redis lease ile doğru instance'a yönlendirme.
- Bölge bilgisi, WebSocket, RSS, tick lag ve güvenlik sayaçlarının sağlık ekranında gösterilmesi.
- Tekrarlanan geçersiz protokol mesajları için strike tabanlı bağlantı kesme.
- Ayarlanabilir WebSocket load-test aracı.

## Doğrulama kapısı

GitHub Actions'ın doğruladığı alanlar: format/lint, workspace TypeScript, birim testleri, migration sıra kontrolü, PostgreSQL 16'ya tüm SQL dosyalarının sırayla uygulanması ve workspace build. Bu sonuçlar; canlı Supabase migration uygulaması, gerçek Storage, ayrı bölgelerde iki fiziksel oyun sunucusu, tarayıcı/mobil E2E, load/soak ve production deployment testlerinin yerine geçmez.

Arkadaşlık/bildirim API'leri için 0029_friends_and_notifications.sql, hesap tercihleri için 0030_user_preferences.sql migration'ları hedef PostgreSQL veritabanında uygulanmalıdır. Production veritabanına otomatik migration çalıştırılmaz.
