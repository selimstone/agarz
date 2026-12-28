import Link from "@/lib/localized-link";
const controls = [
  ["Hareket", "Farenizi hareket ettirerek hücrenizi yönlendirin.", "FARE"],
  ["Bölün", "Space tuşuna basarak hücrenizi parçalara ayırın.", "SPACE"],
  [
    "Yem Atın",
    "W bir kez, E basılı tutulduğu sürece, R ise açıp kapattığınız sürece sürekli yem atar.",
    "W · E · R",
  ],
  [
    "Gold Kullanın",
    "Oyun içi Gold bakiyenizle A ve S tuşlarından skor takviyesi kullanın.",
    "A · S",
  ],
  [
    "İzleme Modu",
    "1 birinci sıradaki oyuncuyu, 2 ikinci sıradaki oyuncuyu, Q ise sıralamadaki son oyuncuyu izler.",
    "1 · 2 · Q",
  ],
  [
    "Makro ve Otomatik Hareket",
    "Z makro modunu açar, X kapatır. T ile imlecin gösterdiği yönde otomatik hareketi açıp kapatabilirsiniz.",
    "Z · X · T",
  ],
];
export default function HowToPlayClient() {
  return (
    <main className="agarz-white-page">
      <header className="agarz-white-header">
        <Link href="/" className="agarz-white-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/">Ana Sayfa</Link>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/lastrecords">Son Rekorlar</Link>
        </nav>
      </header>
      <section className="agarz-white-content howto-content">
        <div className="agarz-white-heading">
          <p>OYUN KONTROLLERİ</p>
          <h1>Nasıl Oynanır?</h1>
        </div>
        <div className="agarz-howto-list">
          {controls.map(([title, description, key]) => (
            <article key={title}>
              <div>
                <h2>{title}</h2>
                <p>{description}</p>
              </div>
              <kbd>{key}</kbd>
            </article>
          ))}
        </div>
      </section>
      <footer className="agarz-white-footer">
        <span>© 2026 AGARZ</span>
        <span>Kolay öğren, dikkatli oyna.</span>
      </footer>
    </main>
  );
}
