"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Skin = {
  id: string;
  name: string;
  imageUrl: string;
  visibility: string;
  moderationStatus: string;
  createdAt: string;
};

export default function SkinsClient() {
  const [skins, setSkins] = useState<Skin[]>([]);
  const [equippedSkinId, setEquippedSkinId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/skins", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (response.status === 401) {
        setNotice("Skin galerini görüntülemek için giriş yapmalısın.");
        return;
      }
      if (!response.ok)
        throw new Error(data?.error ?? "Skin galerisi alınamadı.");
      setSkins(data.skins ?? []);
      setEquippedSkinId(data.equippedSkinId ?? null);
      setNotice("");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Skin galerisi alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function equip(skin: Skin) {
    setBusy(skin.id);
    try {
      const isEquipped = equippedSkinId === skin.id;
      const response = await fetch("/api/skins/" + skin.id + "/equip", {
        method: isEquipped ? "DELETE" : "PATCH",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Skin durumu değiştirilemedi.");
      setEquippedSkinId(data.equippedSkinId ?? null);
      setNotice(isEquipped ? "Skin çıkarıldı." : skin.name + " kuşanıldı.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Skin durumu değiştirilemedi.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="agarz-gallery-shell">
      <header className="agarz-gallery-header">
        <Link href="/" className="agarz-brand-v2">
          <span className="agarz-brand-mark">A</span>
          <span>AGARZ</span>
          <small>SKIN GALLERY</small>
        </Link>
        <nav>
          <Link href="/">Lobby</Link>
          <Link href="/profile">Profilim</Link>
          <Link href="/bestplayers">En iyi oyuncular</Link>
        </nav>
      </header>
      <section className="agarz-gallery-hero">
        <span className="agarz-eyebrow">PLAYER COLLECTION</span>
        <h1>Skin galerisi</h1>
        <p>
          Hesabına ait skinleri görüntüle ve arenada kullanacağın görünümü seç.
        </p>
      </section>
      {notice && (
        <p className="agarz-gallery-notice" role="status">
          {notice}{" "}
          {notice.includes("giriş") && (
            <Link href="/?auth=login">Giriş yap →</Link>
          )}
        </p>
      )}
      <section className="agarz-skin-grid">
        {skins.map((skin) => (
          <article className="agarz-skin-card" key={skin.id}>
            <div className="agarz-skin-image">
              <img src={skin.imageUrl} alt={skin.name} loading="lazy" />
            </div>
            <div className="agarz-skin-info">
              <strong>{skin.name}</strong>
              <small>
                {skin.moderationStatus === "approved"
                  ? "Onaylandı"
                  : skin.moderationStatus === "pending"
                    ? "İncelemede"
                    : "Özel"}
              </small>
            </div>
            <button
              type="button"
              disabled={
                busy === skin.id || skin.moderationStatus !== "approved"
              }
              onClick={() => void equip(skin)}
            >
              {busy === skin.id
                ? "İşleniyor..."
                : equippedSkinId === skin.id
                  ? "Skin'i çıkar"
                  : "Kuşan"}
            </button>
          </article>
        ))}
        {!loading && skins.length === 0 && (
          <div className="agarz-gallery-empty">
            Henüz hesabına ait bir skin bulunmuyor.
          </div>
        )}
      </section>
      {loading && <p className="agarz-gallery-notice">Galerin yükleniyor...</p>}
    </main>
  );
}
