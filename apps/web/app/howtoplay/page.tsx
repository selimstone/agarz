import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/howtoplay", {
    title: "Nasıl Oynanır | AGARZ",
    description: "AGARZ oyun kontrolleri.",
    indexable: true,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

const controls = [
  {
    key: "FARE",
    title: "Hareket",
    description: "Farenizi hareket ettirerek hücrenizi yönlendirin.",
  },
  {
    key: "SPACE",
    title: "Bölün",
    description: "Space tuşuna basarak hücrenizi parçalara ayırın.",
  },
  {
    key: "W · E · R",
    title: "Yem Atın",
    description:
      "W tek seferlik yem atar. E basılı tutulduğu sürece düzenli yem gönderir. R'ye basınca hızlı sürekli atım açılır; tekrar basınca kapanır.",
  },
  {
    key: "A · S",
    title: "Gold Kullanın",
    description:
      "Oyun içi Gold bakiyenizle A küçük, S büyük skor takviyesi kullanır.",
  },
  {
    key: "1 · 2 · Q",
    title: "İzleme Modu",
    description:
      "1 birinci sıradaki oyuncuya, 2 ikinci sıradaki oyuncuya, Q ise sıralamadaki son oyuncuya odaklanır.",
  },
];

export default function HowToPlayPage() {
  return (
    <main className="white-data-page guide-page">
      <header className="white-data-header">
        <Link href="/" className="white-data-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/history">Son Rekorlar</Link>
          <Link href="/skins">Skin Galerisi</Link>
        </nav>
      </header>
      <section className="white-data-heading">
        <span>OYUN REHBERİ</span>
        <h1>Nasıl Oynanır?</h1>
      </section>
      <section className="guide-list">
        {controls.map((item) => (
          <article key={item.key}>
            <kbd>{item.key}</kbd>
            <div>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
            </div>
          </article>
        ))}
      </section>
      <footer className="white-data-footer">AGARZ · İyi oyunlar.</footer>
    </main>
  );
}
