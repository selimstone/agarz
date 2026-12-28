"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";

type Profile = {
  userId: string;
  email: string;
  publicName: string;
  membershipNumber: number;
  profileCode: string;
  isPublic: boolean;
  bio: string | null;
  avatarUrl: string | null;
  equippedSkinId: string | null;
  createdAt: string;
  updatedAt: string;
  emailVerifiedAt: string | null;
};
type Match = {
  matchId: string;
  roomId: string;
  score: number;
  rank: number;
  matchStartedAt: string;
};
type Skin = {
  id: string;
  name: string;
  imageUrl: string;
  moderationStatus: string;
  priceGold: number;
};

export default function ProfileClient() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [skins, setSkins] = useState<Skin[]>([]);
  const [gold, setGold] = useState(0);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("Profil yükleniyor...");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [profileResponse, walletResponse, skinResponse, matchResponse] =
        await Promise.all([
          fetch("/api/profile", { cache: "no-store" }),
          fetch("/api/wallet", { cache: "no-store" }),
          fetch("/api/skins", { cache: "no-store" }),
          fetch("/api/matches", { cache: "no-store" }),
        ]);
      const [profileData, walletData, skinData, matchData] = await Promise.all([
        profileResponse.json().catch(() => null),
        walletResponse.json().catch(() => null),
        skinResponse.json().catch(() => null),
        matchResponse.json().catch(() => null),
      ]);
      if (profileResponse.status === 401) {
        setMessage("Profil için hesabına giriş yapmalısın.");
        return;
      }
      if (!profileResponse.ok)
        throw new Error(profileData?.error ?? "Profil yüklenemedi.");
      const current = profileData.profile as Profile;
      setProfile(current);
      setName(current.publicName);
      setBio(current.bio ?? "");
      setAvatarUrl(current.avatarUrl ?? "");
      setIsPublic(current.isPublic);
      setGold(walletData?.balance?.gold ?? 0);
      setSkins(skinData?.skins ?? []);
      setMatches(matchData?.matches ?? []);
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Profil bilgileri alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicName: name, bio, avatarUrl, isPublic }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Profil kaydedilemedi.");
      setProfile((current) =>
        current ? { ...current, ...data.profile } : current,
      );
      setEditing(false);
      setMessage("Profilin kaydedildi.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Profil kaydedilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  const verified = Boolean(profile?.emailVerifiedAt);
  const equipped = skins.find((skin) => skin.id === profile?.equippedSkinId);

  return (
    <main className="agarz-profile">
      <header className="account-nav">
        <Link href="/" className="agarz-logo">
          <span>A</span>
          <strong>AGARZ</strong>
          <small>PLAYER PROFILE</small>
        </Link>
        <nav>
          <Link href="/">Arena</Link>
          <Link href="/skins">Market</Link>
          <Link href="/profile#clan-management">Clans</Link>
          <Link href="/profile#clan-management">Teams</Link>
          <Link href="/bestplayers">Hall of Fame</Link>
        </nav>
      </header>
      {message && (
        <p className="profile-message" role="status">
          {message}
          {message.includes("giriş") && (
            <Link href="/?auth=login">Giriş yap</Link>
          )}
        </p>
      )}
      {profile && (
        <section className="profile-layout">
          <article className="profile-card-main">
            <div className="profile-hero">
              <div className="profile-avatar">
                {profile.avatarUrl ? (
                  <img src={profile.avatarUrl} alt={profile.publicName} />
                ) : (
                  profile.publicName.slice(0, 1).toUpperCase()
                )}
              </div>
              <div>
                <small>PLAYER PROFILE</small>
                <h1>{profile.publicName}</h1>
                <p>{profile.email}</p>\n{" "}
                <small>
                  Üye #{profile.membershipNumber} ·{" "}
                  <Link href={"/profile/" + profile.membershipNumber}>
                    Açık profil bağlantısı ↗
                  </Link>
                </small>
                <span
                  className={
                    verified ? "profile-verified" : "profile-unverified"
                  }
                >
                  {verified ? "EMAIL VERIFIED" : "EMAIL NOT VERIFIED"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditing((value) => !value)}
              >
                {editing ? "Close" : "Edit profile"}
              </button>
            </div>
            {editing ? (
              <form className="profile-form" onSubmit={save}>
                <label>
                  Player name
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    minLength={3}
                    maxLength={24}
                    required
                  />
                </label>
                <label>
                  Avatar HTTPS URL
                  <input
                    type="url"
                    value={avatarUrl}
                    onChange={(event) => setAvatarUrl(event.target.value)}
                    placeholder="https://..."
                  />
                </label>
                <label>
                  Biography
                  <textarea
                    value={bio}
                    onChange={(event) => setBio(event.target.value)}
                    maxLength={500}
                    rows={4}
                  />
                </label>
                <div>
                  <button type="button" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save profile"}
                  </button>
                </div>
              </form>
            ) : (
              <p className="profile-bio">
                {profile.bio || "Bu oyuncu henüz biyografi eklemedi."}
              </p>
            )}
            <div className="profile-stats">
              <div>
                <small>GOLD BALANCE</small>
                <strong>{gold.toLocaleString("tr-TR")}</strong>
              </div>
              <div>
                <small>MATCHES</small>
                <strong>{matches.length}</strong>
              </div>
              <div>
                <small>SKINS</small>
                <strong>{skins.length}</strong>
              </div>
              <div>
                <small>MEMBER SINCE</small>
                <strong>
                  {new Date(profile.createdAt).toLocaleDateString("tr-TR")}
                </strong>
              </div>
            </div>
            <div className="profile-shortcuts">
              <span>Gold yalnızca yönetici tarafından eklenir</span>
              <Link href="/skins">Skin galerisi</Link>
              <a href="#clan-management">Klanım</a>
              <Link href="/history">Maç geçmişi</Link>
            </div>
          </article>
          <aside className="profile-side">
            <section className="profile-side-card">
              <h2>Equipped skin</h2>
              {equipped ? (
                <>
                  <img src={equipped.imageUrl} alt={equipped.name} />
                  <strong>{equipped.name}</strong>
                </>
              ) : (
                <p>Default cell appearance</p>
              )}
              <Link href="/skins">Manage skins ↗</Link>
            </section>
            <section className="profile-side-card">
              <h2>Recent matches</h2>
              {matches.slice(0, 6).map((match) => (
                <div
                  className="profile-match"
                  key={match.matchId + match.roomId}
                >
                  <span>
                    {match.roomId.toUpperCase()} · #{match.rank}
                  </span>
                  <b>{match.score.toLocaleString("tr-TR")}</b>
                </div>
              ))}
              {!matches.length && <p>No saved matches yet.</p>}
              <Link href="/history">View all records ↗</Link>
            </section>
          </aside>
        </section>
      )}
      <footer className="market-footer">
        AGARZ REPLICA · Player account and game identity
      </footer>
    </main>
  );
}
