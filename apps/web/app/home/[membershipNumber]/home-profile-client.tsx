"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Win = {
  matchId: string;
  roomId: string;
  score: number;
  achievedAt: string;
  matchStartedAt: string;
};
type PublicProfile = {
  membershipNumber: number;
  publicName: string;
  bio: string | null;
  avatarUrl: string | null;
  isPublic: boolean;
  createdAt: string;
  stats: { wins: number; bestScore: number };
  wins: Win[];
};

export default function HomeProfileClient({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [gold, setGold] = useState<number | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  async function refresh() {
    const response = await fetch(
      "/api/profiles/" + encodeURIComponent(membershipNumber),
      { cache: "no-store" },
    );
    const data = await response.json().catch(() => null);
    if (response.status === 404) {
      setNotice("Bu profil bulunamadı.");
      return;
    }
    if (!response.ok) throw new Error(data?.error ?? "Profil yüklenemedi.");
    if (data.private) {
      window.location.replace("/");
      return;
    }
    setProfile(data.profile);
    setIsOwner(Boolean(data.isOwner));
    setName(data.profile.publicName);
    setBio(data.profile.bio ?? "");
    if (data.isOwner) {
      const wallet = await fetch("/api/wallet", { cache: "no-store" });
      const walletData = await wallet.json().catch(() => null);
      if (wallet.ok) setGold(walletData?.balance?.gold ?? 0);
    }
  }

  useEffect(() => {
    let active = true;
    refresh()
      .catch((error) => {
        if (active)
          setNotice(
            error instanceof Error ? error.message : "Profil alınamadı.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [membershipNumber]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicName: name, bio }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Profil kaydedilemedi.");
      setEditing(false);
      await refresh();
      setNotice("Profil bilgilerin kaydedildi.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Profil kaydedilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function uploadAvatar() {
    if (!avatarFile) return;
    setUploading(true);
    setNotice("");
    try {
      const form = new FormData();
      form.set("avatar", avatarFile);
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        body: form,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Fotoğraf yüklenemedi.");
      setProfile((current) =>
        current ? { ...current, avatarUrl: data.avatarUrl } : current,
      );
      setAvatarFile(null);
      setNotice("Profil fotoğrafın güncellendi.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Fotoğraf yüklenemedi.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function changePrivacy(makePublic: boolean) {
    if (!profile) return;
    const prompt = makePublic
      ? "Hesabını tekrar ziyaretçilere açmak istiyor musun?"
      : "Hesabını diğer ziyaretçilerden gizlemek istiyor musun?";
    if (!window.confirm(prompt)) return;
    setSaving(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic: makePublic }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Gizlilik ayarı kaydedilemedi.");
      await refresh();
      setNotice(
        makePublic
          ? "Hesabın artık ziyaretçilere açık."
          : "Hesabın diğer ziyaretçilere gizlendi. Bu sayfayı sen görmeye devam edebilirsin.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Gizlilik ayarı kaydedilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return (
      <main className="white-data-page">
        <p className="white-data-state">Profil yükleniyor...</p>
      </main>
    );
  if (!profile)
    return (
      <main className="white-data-page">
        <p className="white-data-state">{notice || "Profil bulunamadı."}</p>
        <Link href="/">Ana sayfaya dön</Link>
      </main>
    );

  return (
    <main className="white-data-page home-profile-page">
      <header className="white-data-header">
        <Link href="/" className="white-data-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/history">Son Rekorlar</Link>
          <Link href="/skins">Skin Galerisi</Link>
        </nav>
      </header>
      <section className="white-data-heading profile-page-heading">
        <span>OYUNCU PROFİLİ</span>
        <h1>{profile.publicName}</h1>
        <p>Üye #{profile.membershipNumber}</p>
      </section>
      {notice && <p className="white-data-state">{notice}</p>}

      <section className="home-clan-top">
        <div>
          <span>TOPLULUK</span>
          <h2>Klanlar</h2>
          <p>Klanını ve katılma taleplerini ayrı sayfadan yönet.</p>
        </div>
        {isOwner ? (
          <Link href={"/home/" + membershipNumber + "/clans"}>
            Klan sayfama git →
          </Link>
        ) : (
          <span className="profile-guest-note">
            Klan yönetimi yalnızca hesap sahibine açıktır.
          </span>
        )}
      </section>

      <section className="home-profile-card">
        <div className="home-profile-main">
          <div className="home-profile-avatar">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.publicName + " profil fotoğrafı"}
              />
            ) : (
              profile.publicName.slice(0, 1).toLocaleUpperCase("tr-TR")
            )}
          </div>
          <div className="home-profile-identity">
            <h2>{profile.publicName}</h2>
            <span>Üye #{profile.membershipNumber}</span>
            <p>{profile.bio || "Bu oyuncu henüz biyografi eklemedi."}</p>
          </div>
          {isOwner && (
            <div className="home-profile-actions">
              <button
                type="button"
                onClick={() => setEditing((value) => !value)}
              >
                {editing ? "Düzenlemeyi kapat" : "Profili düzenle"}
              </button>
              <Link href={"/home/" + membershipNumber + "/skins"}>
                Özel skinlerim
              </Link>
            </div>
          )}
        </div>

        {isOwner && editing && (
          <form className="home-profile-edit" onSubmit={saveProfile}>
            <label>
              Oyuncu adı
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={3}
                maxLength={24}
                required
              />
            </label>
            <label>
              Biyografi
              <textarea
                value={bio}
                onChange={(event) => setBio(event.target.value)}
                maxLength={500}
                rows={3}
              />
            </label>
            <div className="home-avatar-upload">
              <label>
                Profil fotoğrafı (JPG, PNG veya WebP · en fazla 5 MB)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) =>
                    setAvatarFile(event.target.files?.[0] ?? null)
                  }
                />
              </label>
              <button
                type="button"
                disabled={!avatarFile || uploading}
                onClick={() => void uploadAvatar()}
              >
                {uploading ? "Yükleniyor..." : "Fotoğrafı yükle"}
              </button>
            </div>
            <div className="home-profile-edit-actions">
              <button type="submit" disabled={saving}>
                {saving ? "Kaydediliyor..." : "Bilgileri kaydet"}
              </button>
              <button
                className="secondary"
                type="button"
                onClick={() => setEditing(false)}
              >
                Vazgeç
              </button>
            </div>
          </form>
        )}

        <div className="home-profile-stats">
          <article>
            <span>Galibiyet</span>
            <strong>{profile.stats.wins.toLocaleString("tr-TR")}</strong>
          </article>
          <article>
            <span>En yüksek galibiyet skoru</span>
            <strong>{profile.stats.bestScore.toLocaleString("tr-TR")}</strong>
          </article>
          <article>
            <span>Üyelik tarihi</span>
            <strong>
              {new Date(profile.createdAt).toLocaleDateString("tr-TR")}
            </strong>
          </article>
          {isOwner && (
            <article>
              <span>Gold bakiyesi</span>
              <strong>{(gold ?? 0).toLocaleString("tr-TR")}</strong>
            </article>
          )}
        </div>

        {isOwner && (
          <div className="home-gold-note">
            <strong>Gold yalnızca yönetici tarafından eklenir.</strong>
            <p>
              Galibiyet Sayısı: {profile.wins.length.toLocaleString("tr-TR")}
            </p>
          </div>
        )}

        <section className="home-wins-section">
          <div className="home-wins-heading">
            <h2>Galibiyet kayıtları</h2>
            <span>{profile.wins.length.toLocaleString("tr-TR")} kayıt</span>
          </div>
          {profile.wins.length ? (
            profile.wins.map((win) => (
              <article className="home-win-row" key={win.matchId + win.roomId}>
                <strong>{win.roomId.toUpperCase()}</strong>
                <span>{win.score.toLocaleString("tr-TR")} skor</span>
                <time>
                  {new Date(win.matchStartedAt).toLocaleString("tr-TR")}
                </time>
              </article>
            ))
          ) : (
            <p className="white-data-state">
              Henüz tamamlanmış bir galibiyet kaydı bulunmuyor.
            </p>
          )}
        </section>

        {isOwner && (
          <div className="home-privacy-row">
            <span>
              {profile.isPublic
                ? "Profilin ziyaretçilere açık."
                : "Profilin ziyaretçilere gizli."}
            </span>
            <button
              type="button"
              className={profile.isPublic ? "danger-soft" : ""}
              onClick={() => void changePrivacy(!profile.isPublic)}
              disabled={saving}
            >
              {profile.isPublic
                ? "Hesabını Gizle"
                : "Hesabını yeniden görünür yap"}
            </button>
          </div>
        )}
      </section>
      <footer className="white-data-footer">
        AGARZ · Üyelik #{profile.membershipNumber}
      </footer>
    </main>
  );
}
