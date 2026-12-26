"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type PublicProfile = {
  membershipNumber: number;
  profileCode: string;
  publicName: string;
  bio: string | null;
  avatarUrl: string | null;
  isPublic: boolean;
  createdAt: string;
  stats: { records: number; wins: number; bestScore: number };
};
export default function PublicProfileClient({
  code,
  lookup = "code",
}: {
  code: string;
  lookup?: "code" | "membership";
}) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [privateProfile, setPrivateProfile] = useState(false);
  const [missing, setMissing] = useState(false);
  const [message, setMessage] = useState("Profil yükleniyor...");
  useEffect(() => {
    let active = true;
    fetch(
      "/api/profiles/" +
        encodeURIComponent(code) +
        (lookup === "membership" ? "?by=membership" : ""),
      { cache: "no-store" },
    )
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok) {
          if (r.status === 404) {
            if (active) setMissing(true);
            return;
          }
          throw new Error(d?.error ?? "Profil alınamadı.");
        }
        if (active) {
          if (d.private) setPrivateProfile(true);
          else setProfile(d.profile);
          setMessage("");
        }
      })
      .catch((e) => {
        if (active)
          setMessage(e instanceof Error ? e.message : "Profil alınamadı.");
      });
    return () => {
      active = false;
    };
  }, [code, lookup]);
  return (
    <main className="site-page">
      <header className="site-header">
        <Link href="/" className="site-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/bestclans">En İyi Klanlar</Link>
          <Link href="/account">Hesap</Link>
        </nav>
        <Link className="site-account-link" href="/">
          Ana Sayfa
        </Link>
      </header>
      <section className="public-profile-wrap">
        {missing ? (
          <div className="public-profile-card">
            <span>404</span>
            <h1>Kullanıcı bulunamadı</h1>
            <p>Bu profil koduyla eşleşen bir hesap bulunmuyor.</p>
            <Link href="/">Ana sayfaya dön</Link>
          </div>
        ) : privateProfile ? (
          <div className="public-profile-card">
            <span>GİZLİ PROFİL</span>
            <h1>Bu profil görüntülenemiyor</h1>
            <p>
              Kullanıcı profilini diğer ziyaretçilere kapatmış. Profil bilgileri
              ve istatistikleri gizli.
            </p>
            <Link href="/">Ana sayfaya dön</Link>
          </div>
        ) : profile ? (
          <div className="public-profile-card">
            <span>OYUNCU PROFİLİ · #{profile.membershipNumber}</span>
            <h1>{profile.publicName}</h1>
            <p>{profile.bio || "Henüz bir profil açıklaması eklenmemiş."}</p>
            <div className="public-profile-stats">
              <article>
                <b>{profile.stats.wins.toLocaleString("tr-TR")}</b>
                <small>Galibiyet</small>
              </article>
              <article>
                <b>{profile.stats.records.toLocaleString("tr-TR")}</b>
                <small>Kayıtlı maç</small>
              </article>
              <article>
                <b>{Number(profile.stats.bestScore).toLocaleString("tr-TR")}</b>
                <small>En iyi skor</small>
              </article>
            </div>
            <p className="public-profile-code">
              Profil kodu: {profile.profileCode}
            </p>
            <Link href="/">Ana sayfaya dön</Link>
          </div>
        ) : (
          <div className="public-profile-card">
            <p>{message}</p>
          </div>
        )}
      </section>
    </main>
  );
}
