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

function PlayerImage({
  entry,
  featured = false,
}: {
  entry: Entry;
  featured?: boolean;
}) {
  const className = featured
    ? "agarz-ref-featured-image"
    : "agarz-ref-row-avatar";

  if (!entry.avatarUrl) {
    return (
      <span
        className={featured ? className : "agarz-ref-default-skin"}
        role="img"
        aria-label="Varsayılan oyuncu görseli"
      >
        {entry.playerName.slice(0, 1).toLocaleUpperCase("tr-TR")}
      </span>
    );
  }

  return (
    <img
      className={className}
      src={entry.avatarUrl}
      alt={entry.playerName + " oyuncu görseli"}
      loading={featured ? "eager" : "lazy"}
    />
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
        if (!response.ok) {
          throw new Error(data?.error ?? "Oyuncu sıralaması alınamadı.");
        }
        if (active) setRows(data.leaderboard ?? []);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Oyuncu sıralaması alınamadı.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const featured = rows[0];

  return (
    <main className="agarz-ref-page agarz-ref-page--players">
      <div className="agarz-ref-container">
        <h1 className="agarz-ref-title">En İyi Oyuncular</h1>

        {loading && (
          <p className="agarz-ref-state" role="status">
            Oyuncu kayıtları yükleniyor...
          </p>
        )}
        {error && (
          <p className="agarz-ref-state is-error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && rows.length === 0 && (
          <p className="agarz-ref-state">Henüz galibiyet kaydı bulunmuyor.</p>
        )}

        {featured && (
          <>
            <section
              className="agarz-ref-featured"
              aria-label="Birinci sıradaki oyuncu"
            >
              <p className="agarz-ref-wins-label">Galibiyet sayısı</p>
              <p className="agarz-ref-wins-value">
                {featured.wins.toLocaleString("tr-TR")}
              </p>
              <Link
                className="agarz-ref-featured-link"
                href={"/home/" + featured.membershipNumber}
              >
                <h2 className="agarz-ref-featured-name">
                  {featured.playerName}
                </h2>
              </Link>
              <PlayerImage entry={featured} featured />
            </section>

            {rows.length > 1 && (
              <section
                className="agarz-ref-ranking"
                aria-labelledby="agarz-player-ranking-title"
              >
                <div className="agarz-ref-ranking-heading">
                  <h2 id="agarz-player-ranking-title">Oyuncu sıralaması</h2>
                </div>
                {rows.slice(1).map((entry) => (
                  <article className="agarz-ref-player-row" key={entry.userId}>
                    <div
                      className="agarz-ref-rank"
                      aria-label={entry.rank + ". sıra"}
                    >
                      {entry.rank}.
                    </div>
                    <div className="agarz-ref-player-info">
                      <h3>
                        <Link href={"/home/" + entry.membershipNumber}>
                          {entry.playerName}
                        </Link>
                      </h3>
                      <div className="agarz-ref-player-wins">
                        <span>Galibiyet sayısı</span>
                        <strong>{entry.wins.toLocaleString("tr-TR")}</strong>
                      </div>
                    </div>
                    <PlayerImage entry={entry} />
                  </article>
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
