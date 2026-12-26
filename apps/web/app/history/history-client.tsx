"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Match = {
  recordId: string;
  matchId: string;
  roomId: string;
  score: number;
  rank: number;
  playerName: string;
  matchStartedAt: string;
  matchEndedAt: string | null;
  createdAt: string;
};

export default function MatchHistoryClient() {
  const [rows, setRows] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/matches", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Maç geçmişi alınamadı.");
        if (active) setRows(data.matches ?? []);
      })
      .catch((error: unknown) => {
        if (active)
          setMessage(
            error instanceof Error ? error.message : "Maç geçmişi alınamadı.",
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
          <span>A</span> AGARZ <small>MATCH HISTORY</small>
        </Link>
        <nav>
          <Link href="/play">Arena</Link>
          <Link href="/leaderboard">Leaderboard</Link>
          <Link href="/teams">Teams</Link>
          <Link href="/account">Hesap</Link>
        </nav>
      </header>
      <section className="records-hero">
        <p className="market-kicker">YOUR PERFORMANCE</p>
        <h1>Maç geçmişi</h1>
        <p>Hesabınla tamamladığın son maçlar ve sıralamalar.</p>
      </section>
      <section className="records-panel">
        {rows.map((match) => (
          <article className="history-row" key={match.recordId}>
            <div>
              <strong>{match.roomId.toUpperCase()}</strong>
              <small>
                {new Date(match.matchStartedAt).toLocaleString("tr-TR")}
              </small>
            </div>
            <b>#{match.rank}</b>
            <span>{match.score.toLocaleString("tr-TR")} skor</span>
          </article>
        ))}
        {loading && <p className="records-empty">Maç geçmişi yükleniyor...</p>}
        {!loading && message && (
          <p className="records-empty">
            {message} <Link href="/account">Giriş yap</Link>
          </p>
        )}
        {!loading && !message && !rows.length && (
          <p className="records-empty">Henüz tamamlanmış maçın bulunmuyor.</p>
        )}
      </section>
      <footer className="market-footer">
        AGARZ REPLICA · Kişisel maç geçmişi
      </footer>
    </main>
  );
}
