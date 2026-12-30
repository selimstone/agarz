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
  playerName: string;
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
    canViewMembers: boolean;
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
  <section>


    <div className="agarz-clan-record-rows">
      {data.records.map((record) => (
        <article
          className="agarz-clan-record-row"
          key={record.id}
        >
          <div className="agarz-clan-record-crown">
            <span aria-hidden="true">♛</span>
          </div>

          <div className="agarz-clan-record-player-info">
            {record.membershipNumber ? (
              <Link
                className="agarz-clan-record-player-name"
                href={"/home/" + record.membershipNumber}
              >
                {record.playerName}
              </Link>
            ) : (
              <strong className="agarz-clan-record-player-name">
                Gizli oyuncu
              </strong>
            )}

            <span className="agarz-clan-record-room">
              {record.roomId.toUpperCase()}
            </span>
          </div>

          <div className="agarz-clan-record-row-score">
            <strong>
              {record.score.toLocaleString("tr-TR")}
            </strong>
            <span>SKOR</span>
          </div>
        </article>
      ))}
    </div>
  </section>
)}

            {data.clan.canViewMembers ? (
              data.clan.viewerRole && data.clan.viewerMembershipNumber ? (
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
                    <h2>Klan Üyeleri</h2>
                  </div>
                  <small>{data.clan.memberCount} / 50 üye</small>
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
              )
            ) : (
              <section className="agarz-clan-public-section">
                <div className="agarz-clan-public-section-heading">
                  <div>
                    <h2>Klan Üyeleri</h2>
                  </div>
                  <small>{data.clan.memberCount} / 50 üye</small>
                </div>
                <p className="agarz-clan-public-muted">
                  Üye listesini yalnızca bu klanın üyeleri görebilir.
                </p>
              </section>
            )}

            <section className="agarz-clan-public-section">
              <div className="agarz-clan-public-section-heading">
                <div>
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

      </section>

    </main>
  );
}
