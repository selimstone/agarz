import Link from "next/link";
export default function TermsPage() {
  return (
    <main className="site-page">
      <header className="site-header">
        <Link href="/" className="site-brand">
          AGARZ
        </Link>
        <Link href="/?auth=register" className="site-account-link">
          Kayıt ol
        </Link>
      </header>
      <article
        className="site-content-card"
        style={{ maxWidth: 860, margin: "48px auto", padding: 28 }}
      >
        <h1>Kullanıcı Sözleşmesi</h1>
        <p>
          Bu metin proje geliştirme aşamasındaki kullanıcı sözleşmesi
          taslağıdır; yayına alınmadan önce hukuki incelemeden geçirilmelidir.
        </p>
        <h2>Hesap güvenliği</h2>
        <p>
          Kullanıcı hesap bilgilerini gizli tutmalı ve başkasının hesabına
          erişmeye çalışmamalıdır. Yönetici personel kullanıcıdan parola veya
          Gold talep etmez.
        </p>
        <h2>Topluluk kuralları</h2>
        <p>
          Hakaret, ayrımcılık, tehdit, uygunsuz içerik, hile ve hizmeti
          aksatmaya yönelik davranışlar yasaktır. İhlaller moderasyon
          işlemlerine ve hesap kısıtlamalarına neden olabilir.
        </p>
        <h2>Oyun içi Gold</h2>
        <p>
          Gold, yalnızca yönetici tarafından hesaba eklenen oyun içi bakiyedir.
          Gerçek para ile Gold satın alma veya kullanıcılar arası gerçek para
          karşılığı satış bulunmaz.
        </p>
        <h2>Gizlilik</h2>
        <p>
          Kullanıcı profilinin herkese açık veya gizli olmasını profil
          ayarlarından seçebilir. Hesap güvenliği ve hizmetin işletilmesi için
          gerekli teknik kayıtlar işlenebilir.
        </p>
        <Link href="/?auth=register">Kayıt ekranına dön</Link>
      </article>
    </main>
  );
}
