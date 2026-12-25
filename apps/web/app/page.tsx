import { Activity, CircleHelp, Coins, Gamepad2, MessageCircle, Shield, Trophy, Users } from "lucide-react";
import Link from "next/link";

const features = [
  { icon: Users, label: "Gerçek Multiplayer", detail: "Aynı arenada diğer oyuncularla karşılaş." },
  { icon: Activity, label: "Canlı Arena", detail: "Sunucu tarafından doğrulanan oyun simülasyonu." },
  { icon: Shield, label: "Adil Oyun", detail: "Skor ve kütle kararları sunucu tarafında verilir." },
  { icon: MessageCircle, label: "Klan ve Sohbet", detail: "Klanını kur, etiketini arenaya taşı ve toplulukla iletişim kur." },
  { icon: Coins, label: "Gold ve Skin Market", detail: "Onaylı tasarımları keşfet, Gold ile al veya kendi skinini listele." },
  { icon: Trophy, label: "Turnuva ve Replay", detail: "Tek eleme turnuvalarına katıl, tamamlanan maçları tekrar izle." },
];

export default function HomePage() {
  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="AGARZ REPLICA ana sayfa"><span className="brand-mark">A</span> AGARZ <span className="brand-muted">REPLICA</span></a>
        <nav><a href="/market">Skin Market</a><a href="/clans">Klanlar</a><a href="/leaderboard">Sıralama</a><a href="/history">Maçlarım</a><a href="/tournaments">Turnuvalar</a><a href="/replays">Replay</a><a href="#features">Özellikler</a><a href="#how-to-play">Nasıl oynanır?</a></nav>
        <Link className="ghost-button" href="/account">Giriş yap</Link>
      </header>

      <section className="hero">
        <div className="eyebrow"><span className="pulse" /> MULTIPLAYER CELL ARENA</div>
        <h1>Küçük başla.<br /><span>Büyümek için savaş.</span></h1>
        <p className="hero-copy">Arkadaşlarınla aynı arenaya katıl, yemleri topla ve stratejik hamlelerle büyü. AGARZ REPLICA bağımsız bir multiplayer oyun projesidir.</p>
        <div className="play-panel">
          <div className="play-actions">
            <Link className="primary-button" href="/play"><Gamepad2 size={18} /> Oyna veya izle</Link>
            <span className="status-note">Sonraki ekranda oyuncu ya da salt okunur izleyici modunu seç.</span>
          </div>
          <div className="hero-shortcuts">
            <Link href="/leaderboard">Global sıralama</Link>
            <Link href="/clans">Klanlar</Link>
            <Link href="/market">Skin Market</Link>
            <Link href="/tournaments">Turnuvalar</Link>
            <Link href="/replays">Maç tekrarları</Link>
          </div>
        </div>
        <div className="hero-orbs" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      </section>

      <section className="features" id="features">
        {features.map(({ icon: Icon, label, detail }) => <article className="feature-card" key={label}><Icon size={21} /><h2>{label}</h2><p>{detail}</p></article>)}
      </section>

      <section className="how" id="how-to-play">
        <div><div className="eyebrow">OYUN KONTROLLERİ</div><h2>Arenaya hazır ol.</h2><p>Arenada fareyle yön ver; büyüdükçe bölünme ve kütle fırlatma hamlelerini kullan. İzleyici modunda skor tablosundan bir oyuncu seçerek onu takip edebilirsin.</p></div>
        <div className="key-list"><span><kbd>Mouse</kbd> Hareket</span><span><kbd>SPACE</kbd> Bölün</span><span><kbd>W</kbd> Kütle fırlat</span><span><kbd>E</kbd> Sürekli fırlat</span></div>
      </section>

      <footer><span>© 2026 AGARZ REPLICA</span><span>Bağımsız geliştirme projesi · Resmî AgarZ ürünü değildir.</span><a href="#how-to-play"><CircleHelp size={15} /> Yardım</a><Link href="/account"><Crown size={15} /> Oyuncu hesabı</Link></footer>
    </main>
  );
}
