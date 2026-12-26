"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Entry = {
  rank: number;
  userId: string | null;
  playerName: string;
  totalScore: number;
  bestScore: number;
  matchesPlayed: number;
};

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
          throw new Error(data?.error ?? "Skor tablosu yüklenemedi.");
        if (active) setRows(data.leaderboard ?? []);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Skor tablosu yüklenemedi.",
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
    <main className="records-shell">
      <header className="records-topbar">
        <Link href="/" className="market-brand">
          <span>A</span> AGARZ <small>LEADERBOARD</small>
        </Link>
        <nav>
          <Link href="/play">Arena</Link>
          <Link href="/clans">Klanlar</Link>
          <Link href="/teams">Teams</Link>
          <Link href="/market">Market</Link>
          <Link href="/account">Hesap</Link>
        </nav>
      </header>
      <section className="records-hero">
        <p className="market-kicker">GLOBAL RANKINGS</p>
        <h1>En iyi oyuncular</h1>
        <p>Kaydedilmiş maç performansına göre genel sıralama.</p>
      </section>
      <section className="records-panel">
        <div className="records-table-head">
          <span>Sıra</span>
          <span>Oyuncu</span>
          <span>Toplam skor</span>
          <span>En iyi skor</span>
          <span>Maç</span>
        </div>
        {rows.map((row) => (
          <div className="records-table-row" key={row.userId ?? row.rank}>
            <b className={row.rank <= 3 ? "top-rank" : ""}>#{row.rank}</b>
            <strong>{row.playerName}</strong>
            <span>{row.totalScore.toLocaleString("tr-TR")}</span>
            <span>{row.bestScore.toLocaleString("tr-TR")}</span>
            <small>{row.matchesPlayed}</small>
          </div>
        ))}
        {loading && <p className="records-empty">Skor tablosu yükleniyor...</p>}
        {!loading && error && <p className="records-empty">{error}</p>}
        {!loading && !error && !rows.length && (
          <p className="records-empty">
            Henüz tamamlanmış maç kaydı bulunmuyor.
          </p>
        )}
      </section>
      <footer className="market-footer">
        AGARZ REPLICA · Global leaderboard · Skorlar tamamlanan maçlardan
        kaydedilir.
      </footer>
    </main>
  );
}
