"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

type PageKind =
  "hall" | "players" | "clans" | "records" | "how" | "updates" | "names";

const navigation = [
  ["/", "Ana Sayfa"],
  ["/halloffame", "Onur Tablosu"],
  ["/bestplayers", "En İyi Oyuncular"],
  ["/bestclans", "En İyi Klanlar"],
  ["/lastrecords", "Son Rekorlar"],
  ["/howtoplay", "Nasıl Oynanır"],
  ["/lastupdates", "Son Güncellemeler"],
  ["/isimara", "İsim Ara"],
] as const;

const copy: Record<
  PageKind,
  { title: string; subtitle: string; label: string }
> = {
  hall: {
    title: "Onur Tablosu",
    subtitle:
      "FFA sunucularındaki son kazananlar, rekor sahipleri ve maç süreleri.",
    label: "SUNUCU DURUMU",
  },
  players: {
    title: "En İyi Oyuncular",
    subtitle: "Galibiyet sayılarına göre sıralanan oyuncular.",
    label: "OYUNCU SIRALAMASI",
  },
  clans: {
    title: "En İyi Klanlar",
    subtitle: "Toplam galibiyetleriyle öne çıkan klanlar.",
    label: "KLAN SIRALAMASI",
  },
  records: {
    title: "Son Rekorlar",
    subtitle: "FFA odalarında kaydedilen en yüksek skorlar.",
    label: "KAYITLI REKORLAR",
  },
  how: {
    title: "Nasıl Oynanır?",
    subtitle: "Kontrolleri öğren, doğru zamanda bölün ve arenada hayatta kal.",
    label: "OYUN REHBERİ",
  },
  updates: {
    title: "Son Güncellemeler",
    subtitle: "Oyun ve topluluk platformundaki yenilikler.",
    label: "GÜNCELLEME GEÇMİŞİ",
  },
  names: {
    title: "İsim Ara",
    subtitle: "Bir oyuncu adının kayıtlı olup olmadığını kontrol et.",
    label: "İSİM SORGULAMA",
  },
};

export default function SitePage({ kind }: { kind: PageKind }) {
  const page = copy[kind];
  const [term, setTerm] = useState("");
  const [message, setMessage] = useState("");
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (term.trim().length < 3) {
      setMessage("Arama için en az 3 karakter gir.");
      return;
    }
    setMessage(
      "Arama arayüzü hazır. Hesap adı sahipliği ve satış bilgileri, hesap verisi API bağlantısı tamamlandığında gösterilecek.",
    );
  }
  return (
    <main className="site-page">
      <header className="site-header">
        <Link href="/" className="site-brand">
          AGARZ
        </Link>
        <nav>
          {navigation.slice(1, 6).map(([href, label]) => (
            <Link href={href} key={href}>
              {label}
            </Link>
          ))}
        </nav>
        <Link className="site-account-link" href="/account">
          Hesap
        </Link>
      </header>
      <div className="site-page-inner">
        <div className="site-breadcrumb">
          <Link href="/">Ana Sayfa</Link>
          <span>/</span>
          {page.title}
        </div>
        <section className="site-page-heading">
          <span>{page.label}</span>
          <h1>{page.title}</h1>
          <p>{page.subtitle}</p>
        </section>
        {kind === "how" ? (
          <section className="site-guide-grid">
            {[
              [
                "01",
                "Hareket",
                "Farenizi hareket ettirerek hücrenizi yönlendirin.",
              ],
              [
                "SPACE",
                "Bölün",
                "Space tuşuna basarak hücrenizi parçalara ayırın.",
              ],
              [
                "W / E / R",
                "Yem atın",
                "W, E ve R tuşlarıyla oyun içi yem atma hareketlerini kullanın.",
              ],
              [
                "A / S",
                "Gold kullanın",
                "Oyun içi Gold bakiyenizle A ve S tuşlarından skor takviyesi kullanın.",
              ],
              [
                "STRATEJİ",
                "Hayatta kalın",
                "Küçük hücreleri yiyin, büyük hücrelerden kaçın ve dikenleri dikkatli kullanın.",
              ],
              [
                "1 / Q / 2",
                "İzleme modu",
                "İzleme sırasında farklı oyuncu ve kamera görünümleri arasında geçiş yapın.",
              ],
              ["Z / X", "Makro", "Makro kontrollerini açıp kapatın."],
              [
                "T",
                "Otomatik hareket",
                "Otomatik hareket özelliğini etkinleştirin veya durdurun.",
              ],
            ].map(([key, title, description]) => (
              <article key={key}>
                <kbd>{key}</kbd>
                <h2>{title}</h2>
                <p>{description}</p>
              </article>
            ))}
            <div className="site-info-note">
              Bu rehber, AgarZ.com'da yayımlanan temel kontrol açıklamalarını
              temel alır. Projedeki oyun içi kontrollerin son eşlemesi oyun
              testi sırasında doğrulanacaktır.
            </div>
          </section>
        ) : kind === "names" ? (
          <section className="site-content-card">
            <form className="site-search-form" onSubmit={search}>
              <label htmlFor="name-search">Oyuncu adı</label>
              <div>
                <input
                  id="name-search"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  maxLength={24}
                  placeholder="Kontrol etmek istediğin ismi yaz"
                />
                <button type="submit">İsim Ara</button>
              </div>
            </form>
            {message && (
              <p className="site-info-note" role="status">
                {message}
              </p>
            )}
            <p className="site-muted">
              Arama sonucu, hesap sahipliği ve varsa satış bilgisi gerçek hesap
              kayıtlarından gelecektir. Şu an canlı hesap sorgusu etkin
              değildir.
            </p>
          </section>
        ) : kind === "updates" ? (
          <section className="site-content-card">
            <article className="site-update">
              <time>İçerik alanı</time>
              <h2>Güncelleme geçmişi</h2>
              <p>
                Güncelleme başlıkları, tarihleri, yeni özellikler ve hata
                düzeltmeleri bu alanda kronolojik olarak listelenecek.
              </p>
            </article>
            <div className="site-info-note">
              Güncelleme kayıtları için henüz projeye aktarılmış bir içerik
              kaynağı yok. Bu nedenle örnek tarih veya sürüm uydurulmadı.
            </div>
          </section>
        ) : (
          <section className="site-content-card">
            <div className="site-table-head">
              {(kind === "hall"
                ? [
                    "Sunucu",
                    "Son kazanan",
                    "Rekor sahibi",
                    "Kalan süre",
                    "Durum",
                  ]
                : kind === "players"
                  ? ["Sıra", "Oyuncu", "Galibiyet", "Profil"]
                  : kind === "clans"
                    ? ["Sıra", "Klan", "Galibiyet", "Üye"]
                    : ["FFA", "Oyuncu", "Skor", "Tarih"]
              ).map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
            {kind === "hall" ? (
              <div className="site-server-rows">
                {["FFA-1", "FFA-2", "FFA-3", "FFA-4", "FFA-5"].map((server) => (
                  <div className="site-server-row" key={server}>
                    <strong>{server}</strong>
                    <span>—</span>
                    <span>—</span>
                    <span>—</span>
                    <small>Canlı veri bekleniyor</small>
                  </div>
                ))}
                <p className="site-info-note">
                  Sunucu adları yapılandırılmış oda listesini temsil eder. Son
                  kazanan, rekor sahibi ve kalan süre bilgileri henüz canlı maç
                  verisine bağlı değildir.
                </p>
              </div>
            ) : (
              <div className="site-empty-state">
                <strong>Veri bağlantısı bekleniyor</strong>
                <p>
                  Bu sayfanın arayüzü hazır. Canlı sıralama, galibiyet, skor ve
                  tarih bilgileri veritabanı entegrasyonu aşamasında bağlanacak.
                </p>
              </div>
            )}
          </section>
        )}
        <div className="site-page-links">
          {navigation.map(([href, label]) => (
            <Link href={href} key={href}>
              {label} ↗
            </Link>
          ))}
        </div>
      </div>
      <footer className="site-footer">
        <span>© 2026 AGARZ</span>
        <span>Oyun ve topluluk platformu</span>
        <Link href="/account">Giriş / Kayıt</Link>
      </footer>
    </main>
  );
}
