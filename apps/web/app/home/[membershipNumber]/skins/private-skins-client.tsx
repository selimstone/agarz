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
  const [equipped, setEquipped] = useState<string | null>(null);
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
          setEquipped(sd.equippedSkinId ?? null);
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
        setEquipped(refreshed.equippedSkinId ?? null);
      }
      setNotice(
        "Skin yüklendi ve koleksiyonuna eklendi. Güvenlik incelemesi tamamlanıp yönetici onayı verildikten sonra kuşanabileceksin.",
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
      if (equipped === skin.id) setEquipped(null);
      setNotice("Skin koleksiyonundan kaldırıldı.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Skin silinemedi.");
    } finally {
      setBusy("");
    }
  }

  async function equip(skin: Skin) {
    setBusy(skin.id);
    try {
      const isOn = equipped === skin.id;
      const r = await fetch("/api/skins/" + skin.id + "/equip", {
        method: isOn ? "DELETE" : "PATCH",
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error ?? "Skin durumu değiştirilemedi");
      setEquipped(d.equippedSkinId ?? null);
      setNotice(isOn ? "Skin çıkarıldı." : skin.name + " kuşanıldı.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "İşlem başarısız");
    } finally {
      setBusy("");
    }
  }
  return (
    <main className="agarz-white-page">
      <header className="agarz-white-header">
        <Link href="/" className="agarz-white-brand">
          AGARZ
        </Link>
        <nav>
          <Link href={"/home/" + membershipNumber}>Profilim</Link>
          <Link href={"/home/" + membershipNumber + "/clans"}>Klanlarım</Link>
          <Link href="/skins">Genel Skin Galerisi</Link>
        </nav>
      </header>
      <section className="agarz-white-content">
        <div className="agarz-white-heading">
          <p>ÖZEL KOLEKSİYON</p>
          <h1>Skinlerim</h1>
          <span>
            Bu sayfayı yalnızca hesabınla görüntüleyebilir ve skinlerini
            yönetebilirsin.
          </span>
        </div>
        {!accessGranted ? (
          <p className="agarz-white-state" role="status">
            {loading
              ? "Hesap sahipliği doğrulanıyor..."
              : notice || "Bu özel koleksiyona erişim iznin bulunmuyor."}
          </p>
        ) : (
          <>
            {notice && <p className="agarz-white-state">{notice}</p>}
            <form className="agarz-profile-edit" onSubmit={uploadSkin}>
              <label>
                Skin adı
                <input
                  value={skinName}
                  onChange={(event) => setSkinName(event.target.value)}
                  minLength={2}
                  maxLength={48}
                  placeholder="Özel skininin adı"
                  required
                />
              </label>
              <label>
                Skin görseli (JPG, PNG veya WebP · en fazla 5 MB)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) =>
                    setSkinFile(event.target.files?.[0] ?? null)
                  }
                  required
                />
              </label>
              <button type="submit" disabled={uploading || !skinFile}>
                {uploading ? "Yükleniyor..." : "Özel skin yükle"}
              </button>
            </form>
            {loading && (
              <p className="agarz-white-state">Skinlerin yükleniyor...</p>
            )}
            <div className="agarz-public-skin-grid">
              {skins.map((s) => (
                <article key={s.id}>
                  <div className="agarz-public-skin-image">
                    <img src={s.imageUrl} alt={s.name} />
                  </div>
                  <strong>{s.name}</strong>
                  <small>
                    {!s.isActive
                      ? "Geçici olarak kaldırıldı"
                      : s.moderationStatus === "approved"
                        ? "Onaylandı"
                        : s.moderationStatus === "pending"
                          ? "İncelemede"
                          : "Reddedildi"}
                  </small>
                  <button
                    disabled={
                      busy === s.id ||
                      !s.isActive ||
                      s.moderationStatus !== "approved"
                    }
                    onClick={() => void equip(s)}
                  >
                    {busy === s.id
                      ? "İşleniyor..."
                      : equipped === s.id
                        ? "Skin'i çıkar"
                        : "Kuşan"}
                  </button>
                  {s.visibility === "private" && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy === s.id}
                      onClick={() => void deleteSkin(s)}
                    >
                      Sil
                    </button>
                  )}
                </article>
              ))}
              {!loading && !skins.length && (
                <p className="agarz-white-state">
                  Hesabına ait özel skin bulunmuyor.
                </p>
              )}
            </div>
          </>
        )}
      </section>
      <footer className="agarz-white-footer">
        <span>© 2026 AGARZ</span>
        <span>Kullanıcıya özel skin koleksiyonu</span>
      </footer>
    </main>
  );
}
