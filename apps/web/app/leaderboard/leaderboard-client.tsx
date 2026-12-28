"use client";
import { useEffect, useState } from "react";
import Link from "@/lib/localized-link";
type Entry = {
  rank: number;
  userId: string;
  membershipNumber: number;
  playerName: string;
  avatarUrl: string | null;
  wins: number;
};
function Avatar({ entry, large = false }: { entry: Entry; large?: boolean }) {
  return (
    <span
      className={large ? "agarz-record-avatar large" : "agarz-record-avatar"}
    >
      {entry.avatarUrl ? (
        <img
          src={entry.avatarUrl}
          alt={entry.playerName + " profil fotoğrafı"}
        />
      ) : (
        entry.playerName.slice(0, 1).toLocaleUpperCase("tr-TR")
      )}
    </span>
  );
}
export default function LeaderboardClient() {
  const [rows, setRows] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/leaderboard", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok) throw new Error(d?.error ?? "Oyuncu sıralaması alınamadı.");
        if (active) setRows(d.leaderboard ?? []);
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof Error ? e.message : "Oyuncu sıralaması alınamadı.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="agarz-white-page agarz-shared-redesign agarz-best-players-redesign">
      <header className="agarz-white-header">
        <Link href="/" className="agarz-white-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/">Ana Sayfa</Link>
          <Link href="/lastrecords">Son Rekorlar</Link>
          <Link href="/howtoplay">Nasıl Oynanır</Link>
        </nav>
      </header>
      <section className="agarz-white-content">
        <div className="agarz-white-heading">
          <p>GERÇEK OYUNCU İSTATİSTİKLERİ</p>
          <h1>En İyi Oyuncular</h1>
          <span>
            Oyuncular tamamlanmış maçlardaki galibiyet sayılarına göre
            sıralanır.
          </span>
        </div>
        {loading && (
          <p className="agarz-white-state">Oyuncu kayıtları yükleniyor...</p>
        )}
        {error && <p className="agarz-white-state error">{error}</p>}
        {!loading && !error && !rows.length && (
          <p className="agarz-white-state">Henüz galibiyet kaydı bulunmuyor.</p>
        )}
        {rows.length > 0 && (
          <>
            <div className="agarz-winners-podium">
              {rows.slice(0, 3).map((e) => (
                <div
                  key={e.userId}
                  className={"agarz-podium-card rank-" + e.rank}
                >
                  <span className="agarz-podium-rank">{e.rank}. sıra</span>
                  <Avatar entry={e} large />
                  <strong>
                    <Link href={"/home/" + e.membershipNumber}>
                      {e.playerName}
                    </Link>
                  </strong>
                  <small>Üye #{e.membershipNumber}</small>
                  <b>{e.wins.toLocaleString("tr-TR")} galibiyet</b>
                </div>
              ))}
            </div>
            <div className="agarz-wins-list">
              {rows.slice(3).map((e) => (
                <div key={e.userId} className="agarz-wins-row">
                  <b className="agarz-wins-rank">{e.rank}</b>
                  <Avatar entry={e} />
                  <span className="agarz-wins-player">
                    <strong>
                      <Link href={"/home/" + e.membershipNumber}>
                        {e.playerName}
                      </Link>
                    </strong>
                    <small>Üye #{e.membershipNumber}</small>
                  </span>
                  <b className="agarz-wins-total">
                    {e.wins.toLocaleString("tr-TR")} galibiyet
                  </b>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
      <footer className="agarz-white-footer">
        <span>© 2026 AGARZ</span>
        <span>Galibiyetler gerçek maç kayıtlarından hesaplanır.</span>
      </footer>
    </main>
  );
}
