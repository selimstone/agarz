"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Entry = {
  rank: number;
  membershipNumber: number;
  playerName: string;
  avatarUrl: string | null;
  wins: number;
  bestScore: number;
};

function Avatar({ row, large = false }: { row: Entry; large?: boolean }) {
  return (
    <span className={"wins-avatar" + (large ? " large" : "")}>
      {row.avatarUrl ? (
        // Avatar URLs are short-lived private Supabase Storage signed URLs.
        <img src={row.avatarUrl} alt={row.playerName + " profil fotoğrafı"} />
      ) : (
        row.playerName.slice(0, 1).toLocaleUpperCase("tr-TR")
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
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Oyuncu sıralaması alınamadı.");
        if (active) setRows(data.leaderboard ?? []);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error ? reason.message : "Sıralama alınamadı.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const podium = rows.slice(0, 3);
  const remaining = rows.slice(3);

  return (
    <main className="white-data-page">
      <header className="white-data-header">
        <Link href="/" className="white-data-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/history">Son Rekorlar</Link>
          <Link href="/howtoplay">Nasıl Oynanır</Link>
          <Link href="/skins">Skin Galerisi</Link>
        </nav>
      </header>
      <section className="white-data-heading">
        <span>ARENA SIRALAMASI</span>
        <h1>En İyi Oyuncular</h1>
        <p>Gerçek maç kayıtlarında en çok galibiyet alan 100 oyuncu.</p>
      </section>

      {loading && (
        <p className="white-data-state">Oyuncu kayıtları yükleniyor...</p>
      )}
      {!loading && error && <p className="white-data-state error">{error}</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="white-data-state">
          Henüz tamamlanmış maç galibiyeti bulunmuyor.
        </p>
      )}

      {!loading && !error && podium.length > 0 && (
        <section className="wins-podium" aria-label="İlk üç oyuncu">
          {podium.map((row) => (
            <article
              className={"wins-podium-card rank-" + row.rank}
              key={row.membershipNumber}
            >
              <span className="wins-rank">#{row.rank}</span>
              <Avatar row={row} large />
              <Link
                href={"/home/" + row.membershipNumber}
                className="wins-player-name"
              >
                {row.playerName}
              </Link>
              <small>Üye #{row.membershipNumber}</small>
              <strong>{row.wins.toLocaleString("tr-TR")} galibiyet</strong>
            </article>
          ))}
        </section>
      )}

      {!loading && !error && remaining.length > 0 && (
        <section className="wins-table" aria-label="Diğer oyuncular">
          <div className="wins-table-head">
            <span>Sıra</span>
            <span>Oyuncu</span>
            <span>Üyelik</span>
            <span>Galibiyet</span>
          </div>
          {remaining.map((row) => (
            <article className="wins-table-row" key={row.membershipNumber}>
              <b>#{row.rank}</b>
              <div className="wins-player-cell">
                <Avatar row={row} />
                <Link href={"/home/" + row.membershipNumber}>
                  {row.playerName}
                </Link>
              </div>
              <span>#{row.membershipNumber}</span>
              <strong>{row.wins.toLocaleString("tr-TR")}</strong>
            </article>
          ))}
        </section>
      )}
      <footer className="white-data-footer">
        AGARZ · Galibiyet sayıları tamamlanmış gerçek maçlardan hesaplanır.
      </footer>
    </main>
  );
}
