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
  wins: Win[];
};

export default function ClanProfileClient({ clanId }: { clanId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<ClanData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [imageUploading, setImageUploading] = useState(false);

  useEffect(() => {
    let active = true;
    const loadClan = async () => {
      setLoading(true);
      try {
        const response = await fetch(
          "/api/clans/public/" + encodeURIComponent(clanId),
          {
            cache: "no-store",
          },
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

  async function uploadClanImage(file?: File) {
    if (!file) return;
    setImageUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("image", file);
      const response = await fetch("/api/clans/image", {
        method: "POST",
        body: form,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Klan görseli yüklenemedi.");
      setData((previous) =>
        previous
          ? {
              ...previous,
              clan: { ...previous.clan, imageUrl: result.imageUrl },
            }
          : previous,
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Klan görseli yüklenemedi.",
      );
    } finally {
      setImageUploading(false);
    }
  }

  return (
    <main className="agarz-white-page agarz-shared-redesign agarz-clan-redesign">
      <header className="agarz-redesign-header">
        <Link href="/" className="agarz-white-brand">
          AGARZ
        </Link>
        <nav aria-label="Klan gezinme">
          <Link href="/tr/bestclans">En İyi Klanlar</Link>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/lastrecords">Son Rekorlar</Link>
        </nav>
      </header>

      <section className="agarz-redesign-content">
        {loading && (
          <p className="agarz-redesign-state">Klan bilgileri yükleniyor...</p>
        )}
        {error && (
          <p className="agarz-redesign-notice" role="alert">
            {error}
          </p>
        )}

        {data && (
          <>
            <section className="agarz-clan-hero-redesign agarz-redesign-card">
              <div className="agarz-clan-hero-identity">
                <div className="agarz-clan-emblem">
                  {data.clan.imageUrl ? (
                    <img
                      src={data.clan.imageUrl}
                      alt={data.clan.name + " klan görseli"}
                    />
                  ) : (
                    <span>[{data.clan.tag}]</span>
                  )}
                </div>
                <div>
                  <span className="agarz-redesign-eyebrow">
                    KLAN PROFİLİ · # {data.clan.clanNumber}
                  </span>
                  <h1>{data.clan.name}</h1>
                  <p className="agarz-clan-tagline">
                    [{data.clan.tag}] · AGARZ topluluğu
                  </p>
                  {data.clan.isLeader && (
                    <label className="agarz-clan-public-upload agarz-redesign-button is-secondary">
                      {imageUploading
                        ? "Görsel yükleniyor..."
                        : "Klan görselini değiştir"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={imageUploading}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          void uploadClanImage(file);
                          event.target.value = "";
                        }}
                      />
                    </label>
                  )}
                  <small className="agarz-clan-upload-hint">
                    JPG, PNG veya WebP · En fazla 5 MB
                  </small>
                </div>
              </div>
              <div className="agarz-clan-stat-grid">
                <article>
                  <span>ÜYE</span>
                  <strong>
                    {data.clan.memberCount.toLocaleString("tr-TR")}
                  </strong>
                </article>
                <article>
                  <span>GALİBİYET</span>
                  <strong>{data.clan.wins.toLocaleString("tr-TR")}</strong>
                </article>
              </div>
            </section>

            <section className="agarz-redesign-card agarz-clan-wins-section">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">SONUÇLAR</span>
                  <h2>Son Galibiyetler</h2>
                </div>
                <span className="agarz-redesign-count">
                  {data.wins.length} kayıt
                </span>
              </div>
              {data.wins.length ? (
                <div className="agarz-clan-win-list">
                  {data.wins.map((win) => (
                    <article key={win.id}>
                      <div>
                        <strong>{win.roomId.toUpperCase()}</strong>
                        <span>{win.score.toLocaleString("tr-TR")} skor</span>
                      </div>
                      <div className="agarz-clan-win-player">
                        <span>{win.playerName}</span>
                        {win.membershipNumber ? (
                          <Link href={"/home/" + win.membershipNumber}>
                            {win.profileName}
                          </Link>
                        ) : (
                          <small>Gizli oyuncu</small>
                        )}
                      </div>
                      <time>
                        {new Date(win.createdAt).toLocaleString("tr-TR")}
                      </time>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="agarz-redesign-muted">
                  Henüz galibiyet kaydı bulunmuyor.
                </p>
              )}
            </section>

            <section className="agarz-redesign-card agarz-clan-members-section">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">TOPLULUK</span>
                  <h2>Klan Üyeleri</h2>
                </div>
                <span className="agarz-redesign-count">
                  {data.members.length} üye
                </span>
              </div>
              <div className="agarz-clan-member-grid">
                {data.members.map((member, index) => (
                  <article
                    key={member.membershipNumber ?? member.publicName + index}
                  >
                    {member.membershipNumber ? (
                      <Link href={"/home/" + member.membershipNumber}>
                        {member.publicName}
                      </Link>
                    ) : (
                      <span>{member.publicName}</span>
                    )}
                    {member.membershipNumber && (
                      <small>Üye #{member.membershipNumber}</small>
                    )}
                  </article>
                ))}
              </div>
            </section>

            {data.clan.viewerRole && data.clan.viewerMembershipNumber && (
              <section className="agarz-redesign-card agarz-clan-inline-management">
                <div className="agarz-redesign-section-heading">
                  <div>
                    <span className="agarz-redesign-eyebrow">KLANA ÖZEL</span>
                    <h2>Klan İşlemleri</h2>
                  </div>
                </div>
                <ClansManagementClient
                  membershipNumber={String(data.clan.viewerMembershipNumber)}
                  embedded
                />
              </section>
            )}
          </>
        )}

        <Link className="agarz-clan-back-link" href="/tr/bestclans">
          En iyi klanlara dön
        </Link>
      </section>

      <footer className="agarz-white-footer agarz-redesign-footer">
        <span>© 2026 AGARZ</span>
        <span>Klan topluluğu</span>
      </footer>
    </main>
  );
}
