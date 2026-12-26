"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Clan = {
  id: string;
  name: string;
  tag: string;
  ownerName: string;
  ownerMembershipNumber: number;
  memberCount: number;
};

export default function BestClansClient() {
  const [clans, setClans] = useState<Clan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/bestclans", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Klan sıralaması alınamadı.");
        if (active) setClans(data.clans ?? []);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Klan sıralaması alınamadı.",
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
    <main className="white-data-page">
      <header className="white-data-header">
        <Link href="/" className="white-data-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/history">Son Rekorlar</Link>
          <Link href="/howtoplay">Nasıl Oynanır</Link>
        </nav>
      </header>
      <section className="white-data-heading">
        <span>TOPLULUK SIRALAMASI</span>
        <h1>En İyi Klanlar</h1>
        <p>Gerçek üye kayıtlarına göre en kalabalık klanlar.</p>
      </section>
      {loading && <p className="white-data-state">Klanlar yükleniyor...</p>}
      {!loading && error && <p className="white-data-state error">{error}</p>}
      {!loading && !error && clans.length === 0 && (
        <p className="white-data-state">Henüz sıralanacak klan bulunmuyor.</p>
      )}
      <section className="wins-table">
        <div className="wins-table-head">
          <span>Sıra</span>
          <span>Klan</span>
          <span>Lider</span>
          <span>Üye</span>
        </div>
        {clans.map((clan, index) => (
          <article className="wins-table-row" key={clan.id}>
            <b>#{index + 1}</b>
            <div className="wins-player-cell">
              <strong>
                {clan.name} <small>[{clan.tag}]</small>
              </strong>
            </div>
            <Link href={"/home/" + clan.ownerMembershipNumber}>
              {clan.ownerName}
            </Link>
            <strong>{clan.memberCount}</strong>
          </article>
        ))}
      </section>
      <footer className="white-data-footer">
        AGARZ · Sıralama kayıtlı klan üyelerinden hesaplanır.
      </footer>
    </main>
  );
}
