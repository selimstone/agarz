"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "@/lib/localized-link";
import ClansManagementClient from "@/app/home/[membershipNumber]/clans/clans-management-client";

type Win = {
  id: string;
  roomId: string;
  score: number;
  playerName: string;
  createdAt: string;
  membershipNumber: number | null;
  profileName: string;
};

type ClanRecord = {
  id: string;
  roomId: string;
  score: number;
  recordTitle: string;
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
    isLeader: boolean;
    viewerRole: "leader" | "officer" | "member" | null;
    viewerMembershipNumber: number | null;
  };
  members: Array<{ publicName: string; membershipNumber: number | null }>;
  records: ClanRecord[];
  wins: Win[];
};

export default function ClanProfileClient({ clanId }: { clanId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<ClanData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadClan = async () => {
      setLoading(true);
      try {
        const response = await fetch(
          "/api/clans/public/" + encodeURIComponent(clanId),
          { cache: "no-store" },
        );
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.error ?? "Klan bulunamadı.");
        if (!active) return;

        setData(result);
        setError("");

        const canonicalPath = "/tr/clans/" + result.clan.clanNumber;
        if (pathname !== canonicalPath) router.replace(canonicalPath);
      } catch (reason) {
        if (active) {
          setData(null);
          setError(
            reason instanceof Error ? reason.message : "Klan yüklenemedi.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    const handleClanUpdate = () => void loadClan();
    void loadClan();
    window.addEventListener("agarz:clans-updated", handleClanUpdate);

    return () => {
      active = false;
      window.removeEventListener("agarz:clans-updated", handleClanUpdate);
    };
  }, [clanId, pathname, router]);

  return (
    <main className="agarz-clan-public-page">
      <section className="agarz-clan-public-content">
        {loading && !data && (
          <p className="agarz-clan-public-state">
            Klan bilgileri yükleniyor...
          </p>
        )}

        {error && (
          <p className="agarz-clan-public-notice" role="alert">
            {error}
          </p>
        )}

        {data && (
          <>
            <header className="agarz-clan-public-identity">
              <div className="agarz-clan-public-emblem">
                {data.clan.imageUrl ? (
                  <img
                    src={data.clan.imageUrl}
                    alt={data.clan.name + " klan simgesi"}
                  />
                ) : (
                  <span>{data.clan.tag.slice(0, 3)}</span>
                )}
              </div>
              <div className="agarz-clan-public-title">
                <span>KLAN #{data.clan.clanNumber}</span>
                <h1>{data.clan.name}</h1>
                <p>[{data.clan.tag}]</p>
              </div>
            </header>

            {data.records.length > 0 && (
              <section className="agarz-clan-public-section">
                <div className="agarz-clan-public-section-heading">
                  <div>
                    <span>BAŞARILAR</span>
                    <h2>Klan Rekorları</h2>
                  </div>
                  <small>{data.records.length} rekor</small>
                </div>
                <div className="agarz-clan-public-record-list">
                  {data.records.map((record) => (
                    <article
                      className="agarz-clan-public-record"
                      key={record.id}
                    >
                      <div className="agarz-clan-public-record-mode">
                        <strong>{record.roomId.toUpperCase()}</strong>
                        <span>{record.score.toLocaleString("tr-TR")} skor</span>
                      </div>
                      <div className="agarz-clan-public-record-holder">
                        <strong>{record.recordTitle}</strong>
                        {record.membershipNumber ? (
                          <Link href={"/home/" + record.membershipNumber}>
                            {record.profileName}
                          </Link>
                        ) : (
                          <span>Gizli oyuncu</span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {data.clan.viewerRole && data.clan.viewerMembershipNumber ? (
              <section className="agarz-clan-public-management">
                <ClansManagementClient
                  membershipNumber={String(data.clan.viewerMembershipNumber)}
                  embedded
                  hideClanIdentity
                />
              </section>
            ) : (
              <section className="agarz-clan-public-section">
                <div className="agarz-clan-public-section-heading">
                  <div>
                    <span>TOPLULUK</span>
                    <h2>Klan Üyeleri</h2>
                  </div>
                  <small>{data.members.length} / 50 üye</small>
                </div>
                {data.members.length ? (
                  <div className="agarz-clan-public-member-list">
                    {data.members.map((member, index) => (
                      <article
                        key={
                          member.membershipNumber ??
                          member.publicName + String(index)
                        }
                      >
                        {member.membershipNumber ? (
                          <Link href={"/home/" + member.membershipNumber}>
                            {member.publicName}
                          </Link>
                        ) : (
                          <span>{member.publicName}</span>
                        )}
                        {member.membershipNumber && (
                          <small>Oyuncu #{member.membershipNumber}</small>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="agarz-clan-public-muted">
                    Henüz klan üyesi bulunmuyor.
                  </p>
                )}
              </section>
            )}

            <section className="agarz-clan-public-section">
              <div className="agarz-clan-public-section-heading">
                <div>
                  <span>SONUÇLAR</span>
                  <h2>Klan Galibiyetleri</h2>
                </div>
                <small>Son {data.wins.length} / 15</small>
              </div>
              {data.wins.length ? (
                <div className="agarz-clan-public-win-list">
                  {data.wins.map((win) => (
                    <article key={win.id}>
                      <div className="agarz-clan-public-win-mode">
                        <strong>{win.roomId.toUpperCase()}</strong>
                        <span>{win.score.toLocaleString("tr-TR")} skor</span>
                      </div>
                      <div className="agarz-clan-public-win-player">
                        {win.membershipNumber ? (
                          <>
                            <Link href={"/home/" + win.membershipNumber}>
                              {win.profileName}
                            </Link>
                            <span>{win.playerName}</span>
                          </>
                        ) : (
                          <span>Gizli oyuncu</span>
                        )}
                      </div>
                      <time>
                        {new Date(win.createdAt).toLocaleString("tr-TR")}
                      </time>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="agarz-clan-public-muted">
                  Henüz klan galibiyeti bulunmuyor.
                </p>
              )}
            </section>
          </>
        )}

        <Link className="agarz-clan-public-back" href="/tr/bestclans">
          ← En iyi klanlara dön
        </Link>
      </section>

      <footer className="agarz-clan-public-footer">
        <span>© 2026 AGARZ</span>
        <span>Klan topluluğu</span>
      </footer>
    </main>
  );
}
