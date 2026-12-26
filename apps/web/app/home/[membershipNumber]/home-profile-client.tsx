"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Win = {
  id: string;
  roomId: string;
  score: number;
  playerName: string;
  createdAt: string;
};
type Profile = {
  membershipNumber: number;
  profileCode: string;
  publicName: string;
  recordDisplayName: string;
  clan: { id: string; clanNumber: number; name: string; tag: string } | null;
  recordOwnerships: Array<{
    id: string;
    roomId: string;
    score: number;
    recordTitle: string;
    createdAt: string;
  }>;
  registeredNames: string[];
  bio: string | null;
  avatarUrl: string | null;
  skinUrl: string | null;
  isPublic: boolean;
  createdAt: string;
  stats: { records: number; wins: number; bestScore: number };
  wins: Win[];
};
type Wallet = { balance?: { gold?: number } };

export default function HomeProfileClient({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [gold, setGold] = useState(0);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState("");
  const [recordTitles, setRecordTitles] = useState<Record<string, string>>({});
  const [recordSavingId, setRecordSavingId] = useState<string | null>(null);
  const [bio, setBio] = useState("");
  const [buyName, setBuyName] = useState("");
  const [namePurchasePrice, setNamePurchasePrice] = useState(1000);
  const [buyingName, setBuyingName] = useState(false);
  const [notice, setNotice] = useState("");
  const [passwordChanging, setPasswordChanging] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch(
        "/api/profiles/" + encodeURIComponent(membershipNumber),
        { cache: "no-store" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Profil bulunamadı.");
      if (data.private) {
        setProfile(null);
        setIsOwner(false);
        setNotice("Bu kullanıcı hesabını gizlemiş.");
        return;
      }
      setProfile(data.profile);
      setIsOwner(Boolean(data.isOwner));
      setName(data.profile.publicName);
      setRecordTitles(
        Object.fromEntries(
          data.profile.recordOwnerships.map(
            (record: { id: string; recordTitle: string }) => [
              record.id,
              record.recordTitle,
            ],
          ),
        ),
      );
      setBio(data.profile.bio ?? "");
      setBuyName("");
      setNotice("");
      if (data.isOwner) {
        const [walletResponse, priceResponse] = await Promise.all([
          fetch("/api/wallet", { cache: "no-store" }),
          fetch("/api/profile/names/purchase", { cache: "no-store" }),
        ]);
        const [walletData, priceData] = await Promise.all([
          walletResponse.json().catch(() => null),
          priceResponse.json().catch(() => null),
        ]);
        setGold(walletData?.balance?.gold ?? 0);
        setNamePurchasePrice(priceData?.priceGold ?? 1000);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Profil yüklenemedi.");
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [membershipNumber]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicName: name,
          bio,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Profil kaydedilemedi.");
      setEditing(false);
      await refresh();
      setNotice("Profil bilgileri kaydedildi.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Profil kaydedilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setNotice("Yeni parola ve parola tekrarı eşleşmiyor.");
      return;
    }
    if (newPassword.length < 10 || newPassword.length > 128) {
      setNotice("Yeni parola 10–128 karakter arasında olmalı.");
      return;
    }

    setPasswordChanging(true);
    setNotice("");
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Parola değiştirilemedi.");

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      window.location.assign("/?auth=login&passwordChanged=1");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Parola değiştirilemedi.",
      );
    } finally {
      setPasswordChanging(false);
    }
  }

  async function purchaseName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBuyingName(true);
    setNotice("");
    try {
      const response = await fetch("/api/profile/names/purchase", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-agarz-profile-number": String(profile?.membershipNumber ?? ""),
        },
        body: JSON.stringify({ name: buyName }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Oyuncu adı satın alınamadı.");
      await refresh();
      setNotice(
        result.activated
          ? `"${result.publicName}" daha önce hesabına alınmıştı; ücret ödemeden etkinleştirildi.`
          : `"${result.publicName}" oyuncu adı ${result.priceGold.toLocaleString("tr-TR")} Gold karşılığında satın alındı.`,
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Oyuncu adı satın alınamadı.",
      );
    } finally {
      setBuyingName(false);
    }
  }

  async function saveRecordTitle(recordId: string) {
    const record = profile?.recordOwnerships.find(
      (item) => item.id === recordId,
    );
    if (!record) return;
    const recordTitle = (recordTitles[recordId] ?? record.recordTitle).trim();
    if (recordTitle.length < 2 || recordTitle.length > 48) {
      setNotice("Rekor adı 2–48 karakter olmalı.");
      return;
    }
    setRecordSavingId(recordId);
    setNotice("");
    try {
      const response = await fetch("/api/profile/records/" + recordId, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recordTitle }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Rekor adı güncellenemedi.");
      setProfile((current) =>
        current
          ? {
              ...current,
              recordOwnerships: current.recordOwnerships.map((item) =>
                item.id === recordId ? { ...item, recordTitle } : item,
              ),
            }
          : current,
      );
      setNotice(record.roomId.toUpperCase() + " rekorunun adı güncellendi.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Rekor adı kaydedilemedi.",
      );
    } finally {
      setRecordSavingId(null);
    }
  }

  async function togglePrivacy() {
    if (!profile) return;
    setSaving(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic: !profile.isPublic }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Gizlilik ayarı kaydedilemedi.");
      await refresh();
      setNotice(
        profile.isPublic
          ? "Hesabın artık gizli."
          : "Hesabın yeniden herkese açık.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Gizlilik ayarı değiştirilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function uploadAvatar(file?: File) {
    if (!file) return;
    setUploading(true);
    setNotice("");
    try {
      const form = new FormData();
      form.set("avatar", file);
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        body: form,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Fotoğraf yüklenemedi.");
      if (typeof data?.avatarUrl !== "string" || !data.avatarUrl)
        throw new Error(
          "Fotoğraf kaydedildi ancak görüntüleme bağlantısı alınamadı.",
        );
      setProfile((current) =>
        current ? { ...current, avatarUrl: data.avatarUrl } : current,
      );
      setNotice("Profil fotoğrafın güncellendi.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Fotoğraf yüklenemedi.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function removeAvatar() {
    setUploading(true);
    try {
      const response = await fetch("/api/profile/avatar", { method: "DELETE" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Fotoğraf kaldırılamadı.");
      setProfile((current) =>
        current ? { ...current, avatarUrl: null } : current,
      );
      setNotice("Profil fotoğrafı kaldırıldı.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Fotoğraf kaldırılamadı.",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <main className="agarz-white-page">
      <header className="agarz-white-header">
        <Link href="/" className="agarz-white-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/lastrecords">Son Rekorlar</Link>
          <Link href="/skins">Genel Skin Galerisi</Link>
        </nav>
      </header>
      <section className="agarz-white-content">
        {!loading && !profile && (
          <div className="agarz-white-heading">
            <p>OYUNCU PROFİLİ</p>
            <h1>Profil görüntülenemiyor</h1>
            <span>
              {notice ||
                "Bu üyelik numarasıyla eşleşen herkese açık bir profil bulunamadı."}
            </span>
            <Link href="/">Ana sayfaya dön</Link>
          </div>
        )}
        {profile && (
          <>
            <div className="agarz-profile-clan-top">
              <div>
                <span>OYUNCU KLANI</span>
                <strong>
                  {profile.clan ? (
                    <Link href={"/tr/clans/" + profile.clan.clanNumber}>
                      [{profile.clan.tag}] {profile.clan.name}
                    </Link>
                  ) : (
                    "Henüz bir klana katılmamış"
                  )}
                </strong>
              </div>
              {isOwner && (
                <Link href={"/home/" + profile.membershipNumber + "/clans"}>
                  Klanımı Yönet →
                </Link>
              )}
            </div>
            {profile.recordOwnerships.length > 0 && (
              <section className="pq6-record-owner-card">
                <h2>Rekor Sahipliği</h2>
                {profile.recordOwnerships.map((record) => (
                  <div className="pq6-record-owner-row" key={record.id}>
                    <strong>{record.roomId.toUpperCase()}</strong>
                    <span>{record.score.toLocaleString("tr-TR")} skor</span>
                    <time>
                      {new Date(record.createdAt).toLocaleString("tr-TR")}
                    </time>
                    {isOwner ? (
                      <div className="pq6-record-title-editor">
                        <input
                          aria-label={
                            record.roomId.toUpperCase() + " rekor ismi"
                          }
                          value={recordTitles[record.id] ?? record.recordTitle}
                          minLength={2}
                          maxLength={48}
                          onChange={(event) =>
                            setRecordTitles((current) => ({
                              ...current,
                              [record.id]: event.target.value,
                            }))
                          }
                        />
                        <button
                          type="button"
                          disabled={
                            recordSavingId === record.id ||
                            (
                              recordTitles[record.id] ?? record.recordTitle
                            ).trim().length < 2
                          }
                          onClick={() => void saveRecordTitle(record.id)}
                        >
                          {recordSavingId === record.id
                            ? "Kaydediliyor..."
                            : "Rekor adını kaydet"}
                        </button>
                      </div>
                    ) : (
                      <strong>{record.recordTitle}</strong>
                    )}
                  </div>
                ))}
              </section>
            )}
            <section className="agarz-profile-card">
              <div className="agarz-profile-hero">
                <div className="agarz-profile-avatar">
                  {profile.avatarUrl || profile.skinUrl ? (
                    <img
                      src={profile.avatarUrl ?? profile.skinUrl ?? ""}
                      alt={profile.publicName + " profil fotoğrafı"}
                    />
                  ) : (
                    profile.publicName.slice(0, 1)
                  )}
                </div>
                <div className="agarz-profile-identity">
                  <span>ÜYE #{profile.membershipNumber}</span>
                  <h1>{profile.publicName}</h1>
                  <p>{profile.bio || "Bu oyuncu henüz biyografi eklemedi."}</p>
                </div>
                <div className="agarz-profile-actions">
                  {isOwner && (
                    <Link href={"/home/" + profile.membershipNumber + "/skins"}>
                      Özel skinler
                    </Link>
                  )}
                  {isOwner && (
                    <button type="button" onClick={() => setEditing((v) => !v)}>
                      {editing ? "Düzenlemeyi kapat" : "Profili düzenle"}
                    </button>
                  )}
                </div>
              </div>
              <div className="agarz-profile-stats">
                <article>
                  <small>GALİBİYET</small>
                  <strong>{profile.stats.wins.toLocaleString("tr-TR")}</strong>
                </article>
                <article>
                  <small>EN YÜKSEK SKOR</small>
                  <strong>
                    {Number(profile.stats.bestScore).toLocaleString("tr-TR")}
                  </strong>
                </article>
                {isOwner && (
                  <article>
                    <small>GOLD BAKİYESİ</small>
                    <strong>{gold.toLocaleString("tr-TR")}</strong>
                  </article>
                )}
              </div>
              {isOwner && (
                <div className="agarz-profile-owner-tools">
                  <p>
                    <strong>Gold yalnızca yönetici tarafından eklenir.</strong>
                  </p>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void togglePrivacy()}
                  >
                    {profile.isPublic
                      ? "Hesabını Gizle"
                      : "Hesabını Görünür Yap"}
                  </button>
                  <small>
                    {profile.isPublic
                      ? "Profilin herkese açık."
                      : "Profilin diğer ziyaretçilere gizli."}
                  </small>
                  <a className="ui-button ui-button--secondary" href="/api/account/export">
                    Hesap verilerimi indir
                  </a>
                </div>
              )}
              {isOwner && (
                <form className="agarz-profile-edit agarz-account-security-form" onSubmit={changePassword}>
                  <h2>Hesap güvenliği</h2>
                  <p>Mevcut parolanı doğrula. Değişiklikten sonra tüm açık oturumların kapatılır.</p>
                  <label>
                    Mevcut parola
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                      maxLength={128}
                      required
                    />
                  </label>
                  <label>
                    Yeni parola
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      minLength={10}
                      maxLength={128}
                      required
                    />
                  </label>
                  <label>
                    Yeni parola tekrarı
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      minLength={10}
                      maxLength={128}
                      required
                    />
                  </label>
                  <button type="submit" disabled={passwordChanging || !currentPassword || !newPassword || !confirmPassword}>
                    {passwordChanging ? "Parola güncelleniyor..." : "Parolamı değiştir"}
                  </button>
                </form>
              )}
              {isOwner && editing && (
                <form className="agarz-profile-edit" onSubmit={save}>
                  <label>
                    Oyuncu adı
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      minLength={3}
                      maxLength={24}
                      required
                    />
                  </label>
                  <label>
                    Biyografi
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      maxLength={500}
                      rows={3}
                    />
                  </label>
                  <label>
                    Profil fotoğrafı
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = "";
                        void uploadAvatar(file);
                      }}
                    />
                  </label>
                  <div>
                    <button type="submit" disabled={saving}>
                      {saving ? "Kaydediliyor..." : "Kaydet"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeAvatar()}
                      disabled={uploading || !profile.avatarUrl}
                    >
                      Fotoğrafı kaldır
                    </button>
                  </div>
                </form>
              )}
            </section>
            <section className="pq6-registered-names">
              <h2>Kayıtlı İsimler</h2>
              {profile.registeredNames.length ? (
                <div>
                  {profile.registeredNames.map((registeredName) => (
                    <span key={registeredName}>{registeredName}</span>
                  ))}
                </div>
              ) : (
                <p>Bu hesapta kayıtlı isim bulunmuyor.</p>
              )}
              {isOwner && (
                <form className="agarz-profile-edit" onSubmit={purchaseName}>
                  <label>
                    Yeni oyuncu adı satın al
                    <input
                      value={buyName}
                      onChange={(event) => setBuyName(event.target.value)}
                      minLength={3}
                      maxLength={24}
                      pattern="[\\p{L}\\p{N}_-]+"
                      required
                    />
                  </label>
                  <p>
                    Satın alma bedeli:{" "}
                    <strong>
                      {namePurchasePrice.toLocaleString("tr-TR")} Gold
                    </strong>
                    {" · "}Mevcut bakiye: {gold.toLocaleString("tr-TR")} Gold
                  </p>
                  <button
                    type="submit"
                    disabled={buyingName || !buyName.trim()}
                  >
                    {buyingName ? "Satın alınıyor..." : "İsmi satın al"}
                  </button>
                  <small>
                    Satın alınan isim hesabına kalıcı olarak eklenir ve aktif
                    oyuncu adın olur.
                  </small>
                </form>
              )}
            </section>
            <section className="agarz-profile-wins">
              <div className="agarz-profile-section-heading">
                <h2>Galibiyet Kayıtları</h2>
                <span>
                  {profile.stats.wins.toLocaleString("tr-TR")} galibiyet
                </span>
              </div>
              {profile.wins.length ? (
                profile.wins.map((win) => (
                  <article key={win.id}>
                    <strong>{win.roomId.toUpperCase()}</strong>
                    <span>
                      {win.score.toLocaleString("tr-TR")} skor ·{" "}
                      {win.playerName}
                    </span>
                    <time>
                      {new Date(win.createdAt).toLocaleString("tr-TR")}
                    </time>
                  </article>
                ))
              ) : (
                <p>Henüz galibiyet kaydı bulunmuyor.</p>
              )}
              {profile.wins.length >= 250 && (
                <small>Son 250 galibiyet gösteriliyor.</small>
              )}
            </section>
          </>
        )}
        {notice && profile && (
          <p className="agarz-white-state" role="status">
            {notice}
          </p>
        )}
      </section>
      <footer className="agarz-white-footer">
        <span>© 2026 AGARZ</span>
        <span>Oyuncu profili</span>
      </footer>
    </main>
  );
}
