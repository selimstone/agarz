"use client";

import { useEffect, useState } from "react";
import Link from "@/lib/localized-link";

type ClanEntry = {
  id: string;
  clanNumber: string;
  name: string;
  tag: string;
  members: number;
  wins: number;
  rank: number;
  imageUrl: string | null;
};

export default function BestClansClient() {
  const [rows, setRows] = useState<ClanEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/bestclans", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error ?? "En iyi klanlar alınamadı.");
        }
        if (active) setRows(data.clans ?? []);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "En iyi klanlar alınamadı.",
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
    <main className="agarz-ref-page agarz-ref-page--clans">
      <div className="agarz-ref-container">
        <h1 className="agarz-ref-title">En İyi Klanlar</h1>

        {loading && (
          <p className="agarz-ref-state" role="status">
            Klan kayıtları yükleniyor...
          </p>
        )}
        {error && (
          <p className="agarz-ref-state is-error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && rows.length === 0 && (
          <p className="agarz-ref-state">
            Henüz sıralanabilecek bir klan bulunmuyor.
          </p>
        )}

        {featured && (
          <>
            <section
              className="agarz-ref-featured"
              aria-label="Birinci sıradaki klan"
            >
              <p className="agarz-ref-wins-label">Galibiyet sayısı</p>
              <p className="agarz-ref-wins-value">
                {featured.wins.toLocaleString("tr-TR")}
              </p>
              <Link
                className="agarz-ref-featured-link"
                href={"/tr/clans/" + featured.clanNumber}
              >
                <h2 className="agarz-ref-featured-name">{featured.name}</h2>
              </Link>
              {featured.imageUrl ? (
                <img
                  className="agarz-ref-featured-image"
                  src={featured.imageUrl}
                  alt={featured.name + " klan görseli"}
                />
              ) : (
                <div
                  className="agarz-ref-featured-image"
                  role="img"
                  aria-label={featured.name + " klan görseli"}
                >
                  {featured.tag}
                </div>
              )}
            </section>

            {rows.length > 1 && (
              <section
                className="agarz-ref-ranking"
                aria-labelledby="agarz-clan-ranking-title"
              >
                <div className="agarz-ref-ranking-heading">
                  <h2 id="agarz-clan-ranking-title">Klan sıralaması</h2>
                </div>
                {rows.slice(1).map((clan) => (
                  <article className="agarz-ref-clan-row" key={clan.id}>
                    <div className="agarz-ref-rank">{clan.rank}.</div>
                    <h3 className="agarz-ref-clan-name">
                      <Link href={"/tr/clans/" + clan.clanNumber}>
                        {clan.name}
                      </Link>
                    </h3>
                    <div className="agarz-ref-clan-wins">
                      <span>Galibiyet</span>
                      <strong>{clan.wins.toLocaleString("tr-TR")}</strong>
                    </div>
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
