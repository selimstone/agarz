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
        if (!response.ok)
          throw new Error(data?.error ?? "En iyi klanlar alınamadı.");
        if (active) setRows(data.clans ?? []);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "En iyi klanlar alınamadı.",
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
      <section className="agarz-white-content">
        <div className="agarz-white-heading">
          <p>TOPLULUK SIRALAMASI</p>
          <h1>En İyi Klanlar</h1>
          <span>
            Klanlar, üyelerinin tamamlanmış maç galibiyetlerine göre sıralanır.
          </span>
        </div>
        {loading && (
          <p className="agarz-white-state">Klan kayıtları yükleniyor...</p>
        )}
        {error && <p className="agarz-white-state error">{error}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="agarz-white-state">
            Henüz sıralanabilecek bir klan bulunmuyor.
          </p>
        )}
        {rows.length > 0 && (
          <>
            <div className="agarz-winners-podium">
              {rows.slice(0, 3).map((clan) => (
                <article
                  key={clan.id}
                  className={"agarz-podium-card rank-" + clan.rank}
                >
                  <span className="agarz-podium-rank">{clan.rank}. sıra</span>
                  <span className={"agarz-clan-emblem rank-" + clan.rank}>
                    {clan.imageUrl ? (
                      <img src={clan.imageUrl} alt="" />
                    ) : (
                      "[" + clan.tag + "]"
                    )}
                  </span>
                  <strong>
                    <Link href={"/tr/clans/" + clan.clanNumber}>
                      {clan.name}
                    </Link>
                  </strong>
                  <small>{clan.members.toLocaleString("tr-TR")} üye</small>
                  <b>{clan.wins.toLocaleString("tr-TR")} galibiyet</b>
                </article>
              ))}
            </div>
            <div className="agarz-wins-list">
              {rows.slice(3).map((clan) => (
                <article key={clan.id} className="agarz-wins-row">
                  <b className="agarz-wins-rank">{clan.rank}</b>
                  <span className="agarz-clan-tag">[{clan.tag}]</span>
                  <span className="agarz-wins-player">
                    <strong>
                      <Link href={"/tr/clans/" + clan.clanNumber}>
                        {clan.name}
                      </Link>
                    </strong>
                    <small>{clan.members.toLocaleString("tr-TR")} üye</small>
                  </span>
                  <b className="agarz-wins-total">
                    {clan.wins.toLocaleString("tr-TR")} galibiyet
                  </b>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
      <footer className="agarz-white-footer">
        <span>© 2026 AGARZ</span>
        <span>Klan galibiyetleri üye maç kayıtlarından hesaplanır.</span>
      </footer>
    </main>
  );
}
