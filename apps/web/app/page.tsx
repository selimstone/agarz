import { Activity, CircleHelp, Crown, Gamepad2, Shield, Users } from "lucide-react";
import Link from "next/link";

const features = [
  { icon: Users, label: "Gerçek Multiplayer", detail: "Aynı arenada diğer oyuncularla karşılaş." },
  { icon: Activity, label: "Canlı Arena", detail: "Sunucu tarafından doğrulanan oyun simülasyonu." },
  { icon: Shield, label: "Adil Oyun", detail: "Skor ve kütle kararları sunucu tarafında verilir." },
];

export default function HomePage() {
  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="AGARZ REPLICA ana sayfa"><span className="brand-mark">A</span> AGARZ <span className="brand-muted">REPLICA</span></a>
        <nav><a href="#features">Özellikler</a><a href="#how-to-play">Nasıl oynanır?</a><a href="/admin">Yönetim</a></nav>
        <button className="ghost-button" type="button" disabled title="Hesap sistemi henüz geliştirilmedi">Giriş yap</button>
      </header>

      <section className="hero">
        <div className="eyebrow"><span className="pulse" /> MULTIPLAYER CELL ARENA</div>
        <h1>Küçük başla.<br /><span>Büyümek için savaş.</span></h1>
        <p className="hero-copy">Arkadaşlarınla aynı arenaya katıl, yemleri topla ve stratejik hamlelerle büyü. AGARZ REPLICA bağımsız bir multiplayer oyun projesidir.</p>
        <div className="play-panel">
          <label htmlFor="player-name">OYUNCU ADI</label>
          <input id="player-name" maxLength={24} placeholder="Oyuncu adını yaz..." disabled />
          <div className="play-actions">
            <Link className="primary-button" href="/play"><Gamepad2 size={18} /> Test arenasına katıl</Link>
            <span className="status-note">Yerel / yapılandırılmış WebSocket sunucusu gerektirir.</span>
          </div>
        </div>
        <div className="hero-orbs" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      </section>

      <section className="features" id="features">
        {features.map(({ icon: Icon, label, detail }) => <article className="feature-card" key={label}><Icon size={21} /><h2>{label}</h2><p>{detail}</p></article>)}
      </section>

      <section className="how" id="how-to-play">
        <div><div className="eyebrow">OYUN KONTROLLERİ</div><h2>Arenaya hazır ol.</h2><p>Kontroller, temel hücre tabanlı arena oyunları için planlanmıştır. Tam davranışlar oynanabilir sürümle birlikte test edilecektir.</p></div>
        <div className="key-list"><span><kbd>Mouse</kbd> Hareket</span><span><kbd>SPACE</kbd> Bölün</span><span><kbd>W</kbd> Kütle fırlat</span><span><kbd>E</kbd> Sürekli fırlat</span></div>
      </section>

      <footer><span>© 2026 AGARZ REPLICA</span><span>Bağımsız geliştirme projesi · Resmî AgarZ ürünü değildir.</span><a href="#how-to-play"><CircleHelp size={15} /> Yardım</a><span><Crown size={15} /> Arena yakında</span></footer>
    </main>
  );
}
