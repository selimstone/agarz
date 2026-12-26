"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Win = {
  id: string;
  roomId: string;
  score: number;
  playerName: string;
  createdAt: string;
  membershipNumber: number | null;
  profileName: string;
};
type ClanData = {
  clan: {
    id: string;
    clanNumber: string;
    name: string;
    tag: string;
    memberCount: number;
    wins: number;
    imageUrl: string | null;
  };
  members: Array<{ publicName: string; membershipNumber: number | null }>;
  wins: Win[];
};

export default function ClanProfileClient({ clanId }: { clanId: string }) {
  const router = useRouter();
  const [data, setData] = useState<ClanData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/clans/public/" + encodeURIComponent(clanId), {
      cache: "no-store",
    })
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.error ?? "Klan bulunamadı.");
        if (active) {
          setData(result);
          if (String(result.clan.clanNumber) !== clanId)
            router.replace("/clan/" + result.clan.clanNumber);
        }
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error ? reason.message : "Klan yüklenemedi.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [clanId, router]);

  return (
    <main className="agarz-white-page">
      <section className="agarz-white-content pq6-clan-profile">
        {loading && <p>Klan bilgileri yükleniyor...</p>}
        {error && <p role="alert">{error}</p>}
        {data && (
          <>
            <div className="pq6-clan-hero">
              {data.clan.imageUrl ? (
                <img src={data.clan.imageUrl} alt="" />
              ) : (
                <span>[{data.clan.tag}]</span>
              )}
              <div>
                <p>
                  KLÂN PROFİLİ · #{data.clan.clanNumber} · [{data.clan.tag}]
                </p>
                <h1>{data.clan.name}</h1>
                <div className="pq6-clan-stats">
                  <strong>
                    {data.clan.wins.toLocaleString("tr-TR")} galibiyet
                  </strong>
                  <strong>
                    {data.clan.memberCount.toLocaleString("tr-TR")} üye
                  </strong>
                </div>
              </div>
            </div>
            <section className="pq6-clan-section">
              <h2>Son Galibiyetler</h2>
              {data.wins.length ? (
                data.wins.map((win) => (
                  <article key={win.id}>
                    <strong>{win.roomId.toUpperCase()}</strong>
                    <span>{win.score.toLocaleString("tr-TR")} skor</span>
                    <span>{win.playerName}</span>
                    {win.membershipNumber ? (
                      <Link href={"/home/" + win.membershipNumber}>
                        {win.profileName}
                      </Link>
                    ) : (
                      <span>Gizli oyuncu</span>
                    )}
                    <time>
                      {new Date(win.createdAt).toLocaleString("tr-TR")}
                    </time>
                  </article>
                ))
              ) : (
                <p>Henüz galibiyet kaydı bulunmuyor.</p>
              )}
            </section>
            <section className="pq6-clan-section">
              <h2>Üyeler</h2>
              <div className="pq6-clan-members">
                {data.members.map((member, index) => (
                  <div key={index}>
                    {member.membershipNumber ? (
                      <Link href={"/home/" + member.membershipNumber}>
                        {member.publicName}
                      </Link>
                    ) : (
                      <span>{member.publicName}</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
        <Link href="/tr/bestclans">En iyi klanlara dön</Link>
      </section>
    </main>
  );
}
