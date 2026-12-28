"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";
import ClansManagementClient from "./clans/clans-management-client";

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
  recordDisplayNameCustomized: boolean;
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
  const [recordDisplayName, setRecordDisplayName] = useState("");
  const [recordDisplayNameDirty, setRecordDisplayNameDirty] = useState(false);
  const [bio, setBio] = useState("");
  const [buyName, setBuyName] = useState("");
  const [namePurchasePrice, setNamePurchasePrice] = useState(1000);
  const [buyingName, setBuyingName] = useState(false);
  const [notice, setNotice] = useState("");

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
      setRecordDisplayName(
        data.profile.recordDisplayNameCustomized
          ? data.profile.recordDisplayName
          : data.profile.publicName,
      );
      setRecordDisplayNameDirty(false);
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
          ...(recordDisplayNameDirty ? { recordDisplayName } : {}),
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

  return (
    <main className="agarz-white-page agarz-shared-redesign agarz-home-redesign">
      <section className="agarz-redesign-content">
        {loading && !profile && (
          <div className="agarz-redesign-state">Profil yükleniyor...</div>
        )}

        {!loading && !profile && (
          <section className="agarz-redesign-empty">
            <span className="agarz-redesign-eyebrow">OYUNCU PROFİLİ</span>
            <h1>Profil görüntülenemiyor</h1>
            <p>
              {notice ||
                "Bu üyelik numarasıyla eşleşen herkese açık bir profil bulunamadı."}
            </p>
            <Link href="/">Ana sayfaya dön</Link>
          </section>
        )}

        {profile && (
          <>
            <section className="agarz-profile-intro">
              <div>
                <span className="agarz-redesign-eyebrow">
                  OYUNCU MERKEZİ · #{profile.membershipNumber}
                </span>
                <h1>{profile.publicName}</h1>
                <p>Profilin, rekorların ve oyun geçmişin tek yerde.</p>
                {isOwner && (
                  <Link
                    className="agarz-redesign-button is-secondary agarz-profile-skin-link"
                    href={"/home/" + profile.membershipNumber + "/skins"}
                  >
                    Skin Yükle
                  </Link>
                )}
              </div>
              <div className="agarz-profile-stat-strip">
                <article>
                  <span>FFA GALİBİYETİ</span>
                  <strong>{ffaWins.length.toLocaleString("tr-TR")}</strong>
                </article>
                <article>
                  <span>REKOR</span>
                  <strong>
                    {profile.recordOwnerships.length.toLocaleString("tr-TR")}
                  </strong>
                </article>
                <article>
                  <span>EN YÜKSEK SKOR</span>
                  <strong>
                    {Number(profile.stats.bestScore).toLocaleString("tr-TR")}
                  </strong>
                </article>
              </div>
            </section>

            <section className="agarz-redesign-card agarz-profile-clan-section">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">TOPLULUK</span>
                  <h2>Klan</h2>
                </div>
              </div>
              {profile.clan ? (
                <Link
                  className="agarz-clan-identity-link"
                  href={"/tr/clans/" + profile.clan.clanNumber}
                >
                  <span className="agarz-clan-tag">[{profile.clan.tag}]</span>
                  <strong>{profile.clan.name}</strong>
                  <span aria-hidden="true">↗</span>
                </Link>
              ) : (
                <div className="agarz-clan-empty">
                  <p>Henüz bir klana katılmadın.</p>
                  {isOwner && (
                    <Link
                      className="agarz-redesign-button"
                      href="#clan-create-panel"
                    >
                      Klan Oluştur
                    </Link>
                  )}
                </div>
              )}
            </section>

            {!profile.clan && isOwner && (
              <section
                id="clan-create-panel"
                className="agarz-redesign-card agarz-clan-create-section"
              >
                <ClansManagementClient
                  membershipNumber={String(profile.membershipNumber)}
                  embedded
                />
              </section>
            )}

            <section className="agarz-redesign-card agarz-record-ownership-section">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">FFA REKORLARI</span>
                  <h2>Rekor Sahipliği</h2>
                </div>
                <span className="agarz-redesign-count">
                  {profile.recordOwnerships.length} kayıt
                </span>
              </div>
              {profile.recordOwnerships.length ? (
                <div className="agarz-record-list">
                  {profile.recordOwnerships.map((record) => (
                    <article className="agarz-record-item" key={record.id}>
                      <div className="agarz-record-item-primary">
                        <span className="agarz-record-mode">
                          {record.roomId.toUpperCase()}
                        </span>
                        <strong>{record.score.toLocaleString("tr-TR")}</strong>
                        <small>Skor</small>
                      </div>
                      <div className="agarz-record-item-title">
                        <span>Rekor ismi</span>
                        {isOwner ? (
                          <div className="agarz-record-title-edit">
                            <input
                              value={
                                recordTitleDrafts[record.id] ??
                                record.recordTitle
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
                              type="button"
                              className="agarz-redesign-button"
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
                        ) : (
                          <strong>{record.recordTitle}</strong>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="agarz-redesign-muted">
                  Henüz sahip olduğun bir FFA rekoru yok.
                </p>
              )}
            </section>

            <section className="agarz-redesign-card agarz-profile-details-section">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">HESAP</span>
                  <h2>Profil Bilgileri</h2>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    className="agarz-redesign-button"
                    onClick={() => setEditing((value) => !value)}
                  >
                    {editing ? "Düzenlemeyi Kapat" : "Profili Düzenle"}
                  </button>
                )}
              </div>
              <div className="agarz-profile-details">
                <div className="agarz-profile-avatar-large">
                  {profile.skinUrl || profile.avatarUrl ? (
                    <img
                      src={profile.skinUrl ?? profile.avatarUrl ?? ""}
                      alt={profile.publicName + " profil resmi"}
                    />
                  ) : (
                    <span>{profile.publicName.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <div className="agarz-profile-detail-copy">
                  <span className="agarz-redesign-eyebrow">
                    ÜYE KODU · {profile.membershipNumber}
                  </span>
                  <h3>{profile.publicName}</h3>
                  <p>{profile.bio || "Henüz biyografi eklenmedi."}</p>
                  <small>
                    {profile.skinUrl
                      ? "Kullanılan profil resmi: Skin"
                      : profile.avatarUrl
                        ? "Kullanılan profil resmi: Yüklenen fotoğraf"
                        : "Özel profil resmi kullanılmıyor"}
                  </small>
                </div>
              </div>
              {isOwner && editing && (
                <form
                  className="agarz-redesign-form agarz-profile-edit-form"
                  onSubmit={save}
                >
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
                    Varsayılan rekor ismi
                    <input
                      value={recordDisplayName}
                      onChange={(event) => {
                        setRecordDisplayName(event.target.value);
                        setRecordDisplayNameDirty(true);
                      }}
                      minLength={3}
                      maxLength={24}
                      required
                    />
                    <small>
                      Yeni oyun kayıtlarında kullanılacak varsayılan isim.
                    </small>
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
                  <label>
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
                  <div className="agarz-redesign-form-actions">
                    <button
                      type="submit"
                      className="agarz-redesign-button"
                      disabled={saving}
                    >
                      {saving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
                    </button>
                    <button
                      type="button"
                      className="agarz-redesign-button is-secondary"
                      onClick={() => void removeAvatar()}
                      disabled={uploading || !profile.avatarUrl}
                    >
                      Fotoğrafı Kaldır
                    </button>
                  </div>
                </form>
              )}
              {isOwner && (
                <div className="agarz-profile-privacy">
                  <span>
                    {profile.isPublic
                      ? "Profilin herkese açık."
                      : "Profilin diğer ziyaretçilere gizli."}
                  </span>
                  <button
                    type="button"
                    className="agarz-redesign-button is-secondary"
                    disabled={saving}
                    onClick={() => void togglePrivacy()}
                  >
                    {profile.isPublic
                      ? "Hesabını Gizle"
                      : "Hesabını Görünür Yap"}
                  </button>
                </div>
              )}
            </section>

            {isOwner && (
              <section className="agarz-redesign-card agarz-wallet-section">
                <div className="agarz-redesign-section-heading">
                  <div>
                    <span className="agarz-redesign-eyebrow">BAKİYE</span>
                    <h2>Gold & Bonus Gold</h2>
                  </div>
                </div>
                <div className="agarz-wallet-balances">
                  <article>
                    <span>GOLD</span>
                    <strong>{gold.toLocaleString("tr-TR")}</strong>
                  </article>
                  <article>
                    <span>BONUS GOLD</span>
                    <strong>{bonusGold.toLocaleString("tr-TR")}</strong>
                    <small>FFA galibiyet ödülleri burada birikir.</small>
                    <button
                      type="button"
                      className="agarz-redesign-button"
                      disabled={collectingBonusGold || bonusGold <= 0}
                      onClick={() => void collectBonusGold()}
                    >
                      {collectingBonusGold
                        ? "Toplanıyor..."
                        : "Bonus Goldu Topla"}
                    </button>
                  </article>
                </div>
              </section>
            )}

            <section className="agarz-redesign-card agarz-registered-names-section">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">OYUNCU KİMLİĞİ</span>
                  <h2>Kayıtlı İsimler</h2>
                </div>
              </div>
              {profile.registeredNames.length ? (
                <div className="agarz-registered-name-list">
                  {profile.registeredNames.map((registeredName) => (
                    <article key={registeredName}>
                      <strong>{registeredName}</strong>
                      {isOwner && (
                        <button
                          type="button"
                          className="agarz-redesign-button is-danger"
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
                <p className="agarz-redesign-muted">
                  Bu hesapta kayıtlı isim bulunmuyor.
                </p>
              )}
            </section>

            {isOwner && (
              <section className="agarz-redesign-card agarz-name-purchase-section">
                <div className="agarz-redesign-section-heading">
                  <div>
                    <span className="agarz-redesign-eyebrow">YENİ KİMLİK</span>
                    <h2>İsim Satın Al</h2>
                  </div>
                </div>
                <form
                  className="agarz-redesign-purchase-form"
                  onSubmit={purchaseName}
                >
                  <label htmlFor="agarz-buy-name">
                    Satın almak istediğin oyuncu adı
                  </label>
                  <input
                    id="agarz-buy-name"
                    value={buyName}
                    onChange={(event) => setBuyName(event.target.value)}
                    minLength={3}
                    maxLength={24}
                    pattern="[\\p{L}\\p{N}_-]+"
                    required
                  />
                  <p>
                    Ücret:{" "}
                    <strong>
                      {namePurchasePrice.toLocaleString("tr-TR")} Gold
                    </strong>
                    <span>
                      Mevcut bakiye: {gold.toLocaleString("tr-TR")} Gold
                    </span>
                  </p>
                  <button
                    type="submit"
                    className="agarz-redesign-button"
                    disabled={buyingName || !buyName.trim()}
                  >
                    {buyingName ? "Satın Alınıyor..." : "İsmi Satın Al"}
                  </button>
                </form>
              </section>
            )}

            <section className="agarz-redesign-card agarz-profile-wins-section">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">OYUN GEÇMİŞİ</span>
                  <h2>Galibiyetler</h2>
                </div>
              </div>
              {ffaWins.length ? (
                <div className="agarz-win-list">
                  {ffaWins.map((win) => (
                    <article key={win.id}>
                      <strong>{win.roomId.toUpperCase()}</strong>
                      <span>{win.score.toLocaleString("tr-TR")}</span>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="agarz-redesign-muted">
                  Henüz FFA galibiyetin bulunmuyor.
                </p>
              )}
            </section>
          </>
        )}
        {notice && profile && (
          <p className="agarz-redesign-notice" role="status">
            {notice}
          </p>
        )}
      </section>

      <footer className="agarz-white-footer agarz-redesign-footer">
        <span>© 2026 AGARZ</span>
        <span>Oyuncu profili</span>
      </footer>
    </main>
  );
}
