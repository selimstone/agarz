"use client";
import { useEffect, useState } from "react";
import Link from "@/lib/localized-link";
type PublicSkin = {
  id: string;
  name: string;
  imageUrl: string | null;
  ownerName: string;
};
export default function SkinsClient() {
  const [skins, setSkins] = useState<PublicSkin[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [equipped, setEquipped] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let active = true;
    const savedGuestSkin = window.sessionStorage.getItem("agarz-guest-skin");
    if (savedGuestSkin && /^[0-9a-f-]{36}$/i.test(savedGuestSkin)) {
      setEquipped(savedGuestSkin);
    }
    fetch("/api/skins/gallery", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok)
          throw new Error(d?.error ?? "Genel skin galerisi alınamadı.");
        if (active) setSkins(d.skins ?? []);
        const accountResponse = await fetch("/api/skins", {
          cache: "no-store",
        });
        if (accountResponse.ok) {
          const accountData = await accountResponse.json().catch(() => null);
          if (active) setEquipped(accountData?.equippedSkinId ?? null);
        }
      })
      .catch((e) => {
        if (active)
          setMessage(e instanceof Error ? e.message : "Galeri alınamadı.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function equip(skin: PublicSkin) {
    setBusy(skin.id);
    setMessage("");
    try {
      const isEquipped = equipped === skin.id;
      const response = await fetch("/api/skins/" + skin.id + "/equip", {
        method: isEquipped ? "DELETE" : "PATCH",
      });
      const data = await response.json().catch(() => null);
      if (response.status === 401) {
        // Anonymous visitors may select public skins for this browser session.
        if (isEquipped) {
          window.sessionStorage.removeItem("agarz-guest-skin");
          setEquipped(null);
          setMessage("Misafir skin seçimi kaldırıldı.");
        } else {
          window.sessionStorage.setItem("agarz-guest-skin", skin.id);
          setEquipped(skin.id);
          setMessage("Bu public skin misafir oyunların için seçildi.");
        }
        return;
      }
      if (!response.ok) {
        throw new Error(data?.error ?? "Skin seçimi kaydedilemedi.");
      }
      setEquipped(data.equippedSkinId ?? null);
      setMessage(
        isEquipped
          ? "Genel skin çıkarıldı."
          : skin.name + " oyunlarda kullanılacak şekilde kuşanıldı.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Skin seçimi kaydedilemedi.",
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="agarz-white-page">
      <section className="agarz-white-content">
        <div className="agarz-white-heading">
          <p>HERKESE AÇIK KOLEKSİYON</p>
          <h1>Genel Skin Galerisi</h1>
          <span>Onaylanmış ve tüm oyuncuların kullanabildiği skinler.</span>
          <Link href="/" className="agarz-skin-gallery-back">
            Lobiye dön
          </Link>
        </div>
        {message && <p className="agarz-white-state error">{message}</p>}
        {loading && (
          <p className="agarz-white-state">Skin galerisi yükleniyor...</p>
        )}
        <div className="agarz-public-skin-grid">
          {skins.map((s) => (
            <article key={s.id}>
              <div className="agarz-public-skin-image">
                {s.imageUrl && !failedImages[s.id] ? (
                  <img
                    src={s.imageUrl}
                    alt={s.name}
                    loading="lazy"
                    onError={() =>
                      setFailedImages((current) => ({
                        ...current,
                        [s.id]: true,
                      }))
                    }
                  />
                ) : (
                  <span className="agarz-skin-image-fallback">
                    Görsel şu anda yüklenemiyor
                  </span>
                )}
              </div>
              <strong>{s.name}</strong>
              <small>Paylaşan: {s.ownerName}</small>
              <button
                type="button"
                disabled={busy === s.id}
                aria-pressed={equipped === s.id}
                onClick={() => void equip(s)}
              >
                {busy === s.id
                  ? "İşleniyor..."
                  : equipped === s.id
                    ? "Kuşanıldı · Çıkar"
                    : "Oyunda kullan"}
              </button>
            </article>
          ))}
          {!loading && !message && !skins.length && (
            <p className="agarz-white-state">
              Henüz herkese açık, onaylanmış skin bulunmuyor.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
