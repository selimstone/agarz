"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";
import ClansManagementClient from "./clans/clans-management-client";
import ProfileStatusPage from "../../profile-status-page";

type Win = {
  id: string;
  roomId: string;
  score: number;
  playerName: string;
  createdAt: string;
};
type ProfileFetchResult = {
  ok: boolean;
  status: number;
  data: unknown;
};

const inFlightProfileRequests = new Map<string, Promise<ProfileFetchResult>>();

function fetchProfileOnce(membershipNumber: string) {
  const existing = inFlightProfileRequests.get(membershipNumber);
  if (existing) return existing;

  const request = fetch(
    "/api/profiles/" + encodeURIComponent(membershipNumber),
    { cache: "no-store" },
  )
    .then(async (response) => ({
      ok: response.ok,
      status: response.status,
      data: await response.json().catch(() => null),
    }))
    .finally(() => {
      if (inFlightProfileRequests.get(membershipNumber) === request) {
        inFlightProfileRequests.delete(membershipNumber);
      }
    });

  inFlightProfileRequests.set(membershipNumber, request);
  return request;
}

type Profile = {
  membershipNumber: number;
  profileCode: string;
  publicName: string;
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

export default function HomeProfileClient({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileStatus, setProfileStatus] = useState<
    "loading" | "profile" | "private" | "not-found" | "error"
  >("loading");
  const [gold, setGold] = useState(0);
  const [bonusGold, setBonusGold] = useState(0);
  const [collectingBonusGold, setCollectingBonusGold] = useState(false);
  const [recordTitleDrafts, setRecordTitleDrafts] = useState<
    Record<string, string>
  >({});
  const [savingRecordId, setSavingRecordId] = useState("");
  const [deletingName, setDeletingName] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [buyName, setBuyName] = useState("");
  const [namePurchasePrice, setNamePurchasePrice] = useState(1000);
  const [buyingName, setBuyingName] = useState(false);
  const [notice, setNotice] = useState("");

  async function refresh() {
    setLoading(true);
    if (!profile) setProfileStatus("loading");
    try {
      const response = await fetchProfileOnce(membershipNumber);
      const data = response.data as {
        error?: string;
        private?: boolean;
        profile: Profile;
        isOwner?: boolean;
      } | null;
      if (response.status === 404) {
        setProfile(null);
        setIsOwner(false);
        setNotice("");
        setProfileStatus("not-found");
        return;
      }
      if (!response.ok) throw new Error(data?.error ?? "Profil yüklenemedi.");
      if (!data)
        throw new Error("Profil sunucusundan geçerli yanıt alınamadı.");
      if (data.private) {
        setProfile(null);
        setIsOwner(false);
        setNotice("");
        setProfileStatus("private");
        return;
      }
      setProfile(data.profile);
      setProfileStatus("profile");
      setRecordTitleDrafts(
        Object.fromEntries(
          data.profile.recordOwnerships.map(
            (record: Profile["recordOwnerships"][number]) => [
              record.id,
              record.recordTitle,
            ],
          ),
        ),
      );
      setIsOwner(Boolean(data.isOwner));
      setName(data.profile.publicName);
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
        setBonusGold(walletData?.balance?.bonusGold ?? 0);
        setNamePurchasePrice(priceData?.priceGold ?? 1000);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Profil yüklenemedi.");
      setProfile(null);
      setProfileStatus("error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const handleClanUpdate = () => void refresh();
    void refresh();
    window.addEventListener("agarz:clans-updated", handleClanUpdate);
    return () =>
      window.removeEventListener("agarz:clans-updated", handleClanUpdate);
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

  async function collectBonusGold() {
    if (collectingBonusGold || bonusGold <= 0) return;
    setCollectingBonusGold(true);
    setNotice("");
    try {
      const response = await fetch("/api/wallet", {
        method: "POST",
        cache: "no-store",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Bonus Gold toplanamadı.");
      setGold(Number(result.balance?.gold ?? 0));
      setBonusGold(Number(result.balance?.bonusGold ?? 0));
      setNotice(
        Number(result.collected ?? 0).toLocaleString("tr-TR") +
          " Bonus Gold normal Gold bakiyene aktarıldı.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Bonus Gold toplanamadı.",
      );
    } finally {
      setCollectingBonusGold(false);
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
      // Reload only after the server confirms the database update. The same
      // localized profile URL then resolves to the owner's full profile or
      // the visitor-facing hidden state, depending on the authenticated user.
      window.location.assign(window.location.pathname);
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
      await refresh();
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
      await refresh();
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Fotoğraf kaldırılamadı.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function updateRecordTitle(recordId: string) {
    const record = profile?.recordOwnerships.find(
      (entry) => entry.id === recordId,
    );
    if (!record) return;
    const nextTitle = (
      recordTitleDrafts[recordId] ?? record.recordTitle
    ).trim();
    if (nextTitle.length < 2 || nextTitle.length > 48) {
      setNotice("Rekor ismi 2–48 karakter olmalı.");
      return;
    }
    setSavingRecordId(recordId);
    setNotice("");
    try {
      const response = await fetch(
        "/api/profile/records/" + encodeURIComponent(recordId),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recordTitle: nextTitle }),
        },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Rekor ismi güncellenemedi.");
      setProfile((current) =>
        current
          ? {
              ...current,
              recordOwnerships: current.recordOwnerships.map((entry) =>
                entry.id === recordId
                  ? { ...entry, recordTitle: result.record.recordTitle }
                  : entry,
              ),
            }
          : current,
      );
      setRecordTitleDrafts((current) => ({
        ...current,
        [recordId]: result.record.recordTitle,
      }));
      setNotice(
        result.record.roomId.toUpperCase() + " rekor ismi güncellendi.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Rekor ismi güncellenemedi.",
      );
    } finally {
      setSavingRecordId("");
    }
  }

  async function deleteRegisteredName(registeredName: string) {
    if (
      !window.confirm(
        registeredName + " isim kaydını kalıcı olarak silmek istiyor musun?",
      )
    )
      return;
    setDeletingName(registeredName);
    setNotice("");
    try {
      const nameKey = registeredName.normalize("NFKC").toLowerCase();
      const response = await fetch(
        "/api/profile/names/" + encodeURIComponent(nameKey),
        { method: "DELETE" },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? "İsim silinemedi.");
      await refresh();
      setNotice(
        '"' +
          registeredName +
          '" kalıcı olarak silindi ve yeniden satın alınabilir.',
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "İsim silinemedi.");
    } finally {
      setDeletingName("");
    }
  }

  const ffaWins =
    profile?.wins.filter((win) => /^ffa-[1-6]$/.test(win.roomId)) ?? [];

  if (!loading && profileStatus === "private") {
    return <ProfileStatusPage kind="private" />;
  }

  if (!loading && profileStatus === "not-found") {
    return <ProfileStatusPage kind="not-found" />;
  }

  return (
    <main className="agarz-account-page">
      <div className="agarz-account-shell">
        <header className="agarz-account-page-heading">
          <h1>Sayfam</h1>
          <nav className="agarz-account-profile-nav" aria-label="Profil menüsü">
            <Link className="is-active" href={"/home/" + membershipNumber}>
              Genel Bakış
            </Link>
            <Link href={"/home/" + membershipNumber + "/skins"}>Skinlerim</Link>
            <Link href="#clan">Klan</Link>
          </nav>
        </header>

        {loading && !profile && (
          <div className="agarz-account-state">Profil yükleniyor...</div>
        )}

        {!loading && !profile && (
          <section className="agarz-account-panel agarz-account-empty">
            <span className="agarz-account-eyebrow">OYUNCU PROFİLİ</span>
            <h2>Profil görüntülenemiyor</h2>
            <p>
              {notice ||
                "Bu üyelik numarasıyla eşleşen herkese açık bir profil bulunamadı."}
            </p>
            <Link className="agarz-account-button is-primary" href="/">
              Ana sayfaya dön
            </Link>
          </section>
        )}

        {profile && (
          <>
            {profile.recordOwnerships.length > 0 && (
              <section className="agarz-account-record-card">
                <div className="agarz-account-record-heading">
                  <span
                    className="agarz-account-record-icon"
                    aria-hidden="true"
                  >
                    ♛
                  </span>
                  <div>
                    <span className="agarz-account-record-label">
                      REKOR SAHİPLİĞİ
                    </span>
                    <div className="agarz-account-record-modes">
                      {profile.recordOwnerships.map((record) => (
                        <span key={record.id}>
                          {record.roomId.toUpperCase()}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="agarz-account-record-scores">
                  {profile.recordOwnerships.map((record) => (
                    <div key={record.id}>
                      <strong>{record.score.toLocaleString("tr-TR")}</strong>
                      <span>{record.roomId.toUpperCase()} · Skor</span>
                      {isOwner && (
                        <div className="agarz-account-record-edit">
                          <input
                            value={
                              recordTitleDrafts[record.id] ?? record.recordTitle
                            }
                            onChange={(event) =>
                              setRecordTitleDrafts((current) => ({
                                ...current,
                                [record.id]: event.target.value,
                              }))
                            }
                            minLength={2}
                            maxLength={48}
                            aria-label={
                              record.roomId.toUpperCase() + " rekor ismi"
                            }
                          />
                          <button
                            className="agarz-account-button is-quiet"
                            type="button"
                            disabled={
                              savingRecordId === record.id ||
                              (
                                recordTitleDrafts[record.id] ??
                                record.recordTitle
                              ).trim().length < 2
                            }
                            onClick={() => void updateRecordTitle(record.id)}
                          >
                            {savingRecordId === record.id
                              ? "Kaydediliyor..."
                              : "Rekor İsmini Düzenle"}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="agarz-account-profile-card">
              {isOwner && (
                <button
                  type="button"
                  className="agarz-account-visibility-button"
                  disabled={saving}
                  onClick={() => void togglePrivacy()}
                >
                  {saving
                    ? "Kaydediliyor..."
                    : profile.isPublic
                      ? "Profili Gizle"
                      : "Profili Göster"}
                </button>
              )}
              <div className="agarz-account-profile-main">
                <div className="agarz-account-avatar-wrap">
                  {profile.avatarUrl || profile.skinUrl ? (
                    <img
                      className="agarz-account-avatar"
                      src={profile.avatarUrl ?? profile.skinUrl ?? ""}
                      alt={profile.publicName + " profil resmi"}
                    />
                  ) : (
                    <span className="agarz-account-avatar-fallback">
                      {profile.publicName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="agarz-account-profile-info">
                  <div className="agarz-account-profile-name-row">
                    <h2>{profile.publicName}</h2>
                    <span
                      className={
                        profile.isPublic
                          ? "agarz-account-profile-status"
                          : "agarz-account-profile-status is-private"
                      }
                    >
                      {profile.isPublic ? "Profil açık" : "Profil gizli"}
                    </span>
                  </div>
                  <p className="agarz-account-profile-bio">
                    {profile.bio || "Henüz biyografi eklenmedi."}
                  </p>
                  <div className="agarz-account-profile-meta">
                    <span>
                      Oyuncu ID: <strong>{profile.membershipNumber}</strong>
                    </span>
                    <span>
                      Üyelik:{" "}
                      <strong>
                        {new Intl.DateTimeFormat("tr-TR", {
                          month: "long",
                          year: "numeric",
                        }).format(new Date(profile.createdAt))}
                      </strong>
                    </span>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      className="agarz-account-button is-primary"
                      onClick={() => setEditing((value) => !value)}
                    >
                      {editing ? "Düzenlemeyi Kapat" : "Profili Düzenle"}
                    </button>
                  )}
                </div>
              </div>
            </section>

            {isOwner && editing && (
              <section className="agarz-account-panel agarz-account-edit-panel">
                <div className="agarz-account-section-heading">
                  <div>
                    <span className="agarz-account-eyebrow">
                      HESAP AYARLARI
                    </span>
                    <h2>Profili Düzenle</h2>
                  </div>
                </div>
                <form className="agarz-account-edit-form" onSubmit={save}>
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
                  <label className="agarz-account-full-field">
                    Biyografi
                    <textarea
                      value={bio}
                      onChange={(event) => setBio(event.target.value)}
                      maxLength={500}
                      rows={3}
                    />
                  </label>
                  <label className="agarz-account-full-field">
                    Profil fotoğrafı
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      onChange={(event) =>
                        void uploadAvatar(event.target.files?.[0])
                      }
                    />
                  </label>
                  <div className="agarz-account-form-actions agarz-account-full-field">
                    <button
                      className="agarz-account-button is-primary"
                      type="submit"
                      disabled={saving}
                    >
                      {saving ? "Kaydediliyor..." : "Kaydet"}
                    </button>
                    <button
                      className="agarz-account-button"
                      type="button"
                      disabled={uploading || !profile.avatarUrl}
                      onClick={() => void removeAvatar()}
                    >
                      Fotoğrafı Kaldır
                    </button>
                    <button
                      className="agarz-account-button is-quiet"
                      type="button"
                      onClick={() => setEditing(false)}
                    >
                      Vazgeç
                    </button>
                  </div>
                </form>
              </section>
            )}

            {isOwner && (
              <section className="agarz-account-wallet-grid">
                <article className="agarz-account-panel agarz-account-wallet-card">
                  <span className="agarz-account-eyebrow">GOLD</span>
                  <strong>{gold.toLocaleString("tr-TR")}</strong>
                  <span>Hesap bakiyesi</span>
                </article>
                <article className="agarz-account-panel agarz-account-wallet-card is-bonus">
                  <span className="agarz-account-eyebrow">BONUS GOLD</span>
                  <strong>{bonusGold.toLocaleString("tr-TR")}</strong>
                  <span>FFA galibiyet ödülleri</span>
                  <button
                    className="agarz-account-button is-primary"
                    type="button"
                    disabled={collectingBonusGold || bonusGold <= 0}
                    onClick={() => void collectBonusGold()}
                  >
                    {collectingBonusGold
                      ? "Toplanıyor..."
                      : "Bonus Goldu Topla"}
                  </button>
                </article>
              </section>
            )}

            <section className="agarz-account-panel agarz-account-saved-names">
              <div className="agarz-account-section-heading">
                <h2>Kayıtlı İsimler</h2>
                <span>{profile.registeredNames.length} isim</span>
              </div>
              {profile.registeredNames.length ? (
                <div className="agarz-account-name-list">
                  {profile.registeredNames.map((registeredName) => (
                    <article key={registeredName}>
                      <strong>{registeredName}</strong>
                      {isOwner && (
                        <button
                          type="button"
                          className="agarz-account-button is-danger"
                          disabled={deletingName === registeredName}
                          onClick={() =>
                            void deleteRegisteredName(registeredName)
                          }
                        >
                          {deletingName === registeredName
                            ? "Siliniyor..."
                            : "Sil"}
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="agarz-account-muted">
                  Bu hesapta kayıtlı isim bulunmuyor.
                </p>
              )}

              {isOwner && (
                <form
                  className="agarz-account-name-purchase"
                  onSubmit={purchaseName}
                >
                  <div>
                    <input
                      value={buyName}
                      onChange={(event) => setBuyName(event.target.value)}
                      placeholder="Satın almak istediğin isim"
                      minLength={3}
                      maxLength={24}
                      pattern="[\\p{L}\\p{N}_-]+"
                      required
                      aria-label="Satın almak istediğin isim"
                    />
                    <button
                      type="submit"
                      className="agarz-account-button is-primary"
                      disabled={buyingName || !buyName.trim()}
                    >
                      {buyingName ? "Satın Alınıyor..." : "Satın Al"}
                    </button>
                  </div>
                  <span>
                    {namePurchasePrice.toLocaleString("tr-TR")} Gold
                    karşılığında
                  </span>
                </form>
              )}
            </section>

            <section
              id="clan"
              className="agarz-account-panel agarz-account-clan-panel"
            >
              <div className="agarz-account-section-heading">
                <h2>Klan</h2>
              </div>
              {profile.clan ? (
                <Link
                  className="agarz-account-clan-link"
                  href={"/clans/" + profile.clan.clanNumber}
                >
                  <span className="agarz-account-clan-tag">
                    [{profile.clan.tag}]
                  </span>
                  <strong>{profile.clan.name}</strong>
                  <span aria-hidden="true">↗</span>
                </Link>
              ) : isOwner ? (
                <ClansManagementClient
                  membershipNumber={String(profile.membershipNumber)}
                  embedded
                />
              ) : (
                <p className="agarz-account-muted">
                  Bu oyuncu henüz bir klana katılmamış.
                </p>
              )}
            </section>

            <section className="agarz-account-panel agarz-account-wins-panel">
              <div className="agarz-account-section-heading">
                <h2>Galibiyetler</h2>
                <span>{ffaWins.length} galibiyet</span>
              </div>
              {ffaWins.length ? (
                <div className="agarz-account-win-list">
                  {ffaWins.map((win) => (
                    <article key={win.id}>
                      <div>
                        <strong>{win.roomId.toUpperCase()}</strong>
                        <small>
                          {new Intl.DateTimeFormat("tr-TR", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          }).format(new Date(win.createdAt))}
                        </small>
                      </div>
                      <span>
                        {win.score.toLocaleString("tr-TR")}
                        <small>Skor</small>
                      </span>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="agarz-account-muted">
                  Henüz FFA galibiyetin bulunmuyor.
                </p>
              )}
            </section>
          </>
        )}

        {notice && profile && (
          <p className="agarz-account-notice" role="status">
            {notice}
          </p>
        )}
      </div>
      <footer className="agarz-account-footer">
        <span>AGARZ</span>
        <span>Oyuncu profili</span>
      </footer>
    </main>
  );
}
