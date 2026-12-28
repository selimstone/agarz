"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
type Skin = {
  id: string;
  name: string;
  imageUrl: string;
  visibility: string;
  moderationStatus: string;
  isActive: boolean;
  createdAt: string;
};
export default function PrivateSkinsClient({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const router = useRouter();
  const [skins, setSkins] = useState<Skin[]>([]);
  const [goldBalance, setGoldBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [skinName, setSkinName] = useState("");
  const [skinFile, setSkinFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [accessGranted, setAccessGranted] = useState(false);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const p = await fetch("/api/profile", { cache: "no-store" });
        if (p.status === 401) {
          router.replace("/?auth=login");
          return;
        }
        const pd = await p.json();
        if (!p.ok) throw new Error(pd.error);
        if (String(pd.profile.membershipNumber) !== membershipNumber) {
          router.replace("/home/" + membershipNumber);
          return;
        }
        if (active) setAccessGranted(true);
        const s = await fetch("/api/skins", { cache: "no-store" });
        const sd = await s.json();
        if (!s.ok) throw new Error(sd.error ?? "Skin listesi alınamadı");
        if (active) {
          setSkins(sd.skins ?? []);
          const walletResponse = await fetch("/api/wallet", {
            cache: "no-store",
          });
          const walletData = await walletResponse.json().catch(() => null);
          if (walletResponse.ok)
            setGoldBalance(Number(walletData?.balance?.gold ?? 0));
        }
      } catch (e) {
        if (active)
          setNotice(e instanceof Error ? e.message : "Skinler yüklenemedi");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [membershipNumber, router]);
  async function uploadSkin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!skinFile || !skinName.trim()) {
      setNotice("Skin adı ve görsel dosyası gerekli.");
      return;
    }
    setUploading(true);
    setNotice("");
    try {
      const form = new FormData();
      form.set("name", skinName.trim());
      form.set("skin", skinFile);
      const response = await fetch("/api/skins/upload", {
        method: "POST",
        body: form,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Skin yüklenemedi.");
      setSkinFile(null);
      setSkinName("");
      const refresh = await fetch("/api/skins", { cache: "no-store" });
      const refreshed = await refresh.json().catch(() => null);
      if (refresh.ok) {
        setSkins(refreshed.skins ?? []);
      }
      const walletResponse = await fetch("/api/wallet", { cache: "no-store" });
      const walletData = await walletResponse.json().catch(() => null);
      if (walletResponse.ok)
        setGoldBalance(Number(walletData?.balance?.gold ?? 0));
      setNotice(
        (data?.message ?? "Skin yüklendi. Yönetici incelemesi bekleniyor.") +
          " 1.000 Gold tahsil edildi.",
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Skin yüklenemedi.");
    } finally {
      setUploading(false);
    }
  }

  async function deleteSkin(skin: Skin) {
    if (!window.confirm(skin.name + " adlı skin silinsin mi?")) return;
    setBusy(skin.id);
    try {
      const response = await fetch("/api/skins/" + skin.id, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Skin silinemedi.");
      setSkins((current) => current.filter((item) => item.id !== skin.id));
      setNotice("Skin koleksiyonundan kaldırıldı.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Skin silinemedi.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="agarz-white-page agarz-shared-redesign agarz-skin-redesign">
      <header className="agarz-redesign-header">
        <Link href="/" className="agarz-white-brand">
          AGARZ
        </Link>
        <nav aria-label="Skin sayfası gezinme">
          <Link href={"/home/" + membershipNumber}>Profilim</Link>
          <Link href={"/home/" + membershipNumber + "/clans"}>Klanlarım</Link>
          <Link href="/skins">Skin Galerisi</Link>
        </nav>
      </header>

      <section className="agarz-redesign-content">
        <div className="agarz-page-intro">
          <span className="agarz-redesign-eyebrow">KİŞİSEL KOLEKSİYON</span>
          <h1>Skin Yükle</h1>
          <p>
            Kendi görselini yükle, inceleme sürecini takip et ve özel skin
            koleksiyonunu yönet.
          </p>
        </div>

        {!accessGranted ? (
          <div
            className="agarz-redesign-card agarz-redesign-state"
            role="status"
          >
            {loading
              ? "Hesap sahipliği doğrulanıyor..."
              : notice || "Bu özel koleksiyona erişim iznin bulunmuyor."}
          </div>
        ) : (
          <>
            {notice && (
              <p className="agarz-redesign-notice" role="status">
                {notice}
              </p>
            )}

            <section className="agarz-redesign-card agarz-skin-upload-card">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">YENİ SKIN</span>
                  <h2>Görselini Yükle</h2>
                </div>
                <div className="agarz-skin-upload-badges">
                  <span className="agarz-skin-upload-price">
                    YÜKLEME · 1.000 GOLD
                  </span>
                  <span className="agarz-skin-balance">
                    BAKİYE · {goldBalance.toLocaleString("tr-TR")} GOLD
                  </span>
                </div>
              </div>
              <form className="agarz-redesign-form" onSubmit={uploadSkin}>
                <label>
                  Skin adı
                  <input
                    value={skinName}
                    onChange={(event) => setSkinName(event.target.value)}
                    minLength={2}
                    maxLength={48}
                    placeholder="Skinine bir isim ver"
                    required
                  />
                </label>
                <label>
                  Skin görseli
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) =>
                      setSkinFile(event.target.files?.[0] ?? null)
                    }
                    required
                  />
                  <small>JPG, PNG veya WebP · En fazla 5 MB</small>
                </label>
                <p className="agarz-redesign-muted">
                  Yükleme ücreti 1.000 Gold. Skin, genel galeride görünmeden
                  önce yönetici incelemesinden geçer.
                </p>
                <button
                  className="agarz-redesign-button"
                  type="submit"
                  disabled={uploading || !skinFile}
                >
                  {uploading ? "Yükleniyor..." : "Skin Yükle · 1.000 Gold"}
                </button>
              </form>
            </section>

            <section className="agarz-redesign-card agarz-skin-collection-section">
              <div className="agarz-redesign-section-heading">
                <div>
                  <span className="agarz-redesign-eyebrow">KOLEKSİYON</span>
                  <h2>Yüklediğim Skinler</h2>
                </div>
                <span className="agarz-redesign-count">
                  {skins.length} skin
                </span>
              </div>
              {loading && (
                <p className="agarz-redesign-muted">Skinlerin yükleniyor...</p>
              )}
              <div className="agarz-redesign-skin-grid">
                {skins.map((skin) => (
                  <article className="agarz-redesign-skin-card" key={skin.id}>
                    <div className="agarz-redesign-skin-preview">
                      <img src={skin.imageUrl} alt={skin.name} />
                    </div>
                    <div className="agarz-redesign-skin-info">
                      <strong>{skin.name}</strong>
                      <span
                        className={
                          "agarz-skin-status " +
                          (!skin.isActive
                            ? "is-muted"
                            : skin.moderationStatus === "approved"
                              ? "is-approved"
                              : skin.moderationStatus === "pending"
                                ? "is-pending"
                                : "is-rejected")
                        }
                      >
                        {!skin.isActive
                          ? "Geçici olarak kaldırıldı"
                          : skin.moderationStatus === "approved"
                            ? "Onaylandı"
                            : skin.moderationStatus === "pending"
                              ? "İncelemede"
                              : "Reddedildi"}
                      </span>
                    </div>
                    {skin.visibility === "private" && (
                      <button
                        type="button"
                        className="agarz-redesign-button is-danger"
                        disabled={busy === skin.id}
                        onClick={() => void deleteSkin(skin)}
                      >
                        {busy === skin.id ? "Siliniyor..." : "Sil"}
                      </button>
                    )}
                  </article>
                ))}
              </div>
              {!loading && !skins.length && (
                <p className="agarz-redesign-muted">
                  Henüz yüklediğin bir skin bulunmuyor.
                </p>
              )}
            </section>
          </>
        )}
      </section>

      <footer className="agarz-white-footer agarz-redesign-footer">
        <span>© 2026 AGARZ</span>
        <span>Kişisel skin koleksiyonu</span>
      </footer>
    </main>
  );
}
