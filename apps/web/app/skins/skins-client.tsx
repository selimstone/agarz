"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Skin = {
  id: string;
  name: string;
  imageUrl: string;
  priceGold: number;
  createdAt: string;
};

export default function SkinsClient() {
  const [skins, setSkins] = useState<Skin[]>([]);
  const [equippedSkinId, setEquippedSkinId] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [catalog, account] = await Promise.all([
        fetch("/api/skins", { cache: "no-store" }),
        fetch("/api/auth/me", { cache: "no-store" }),
      ]);
      const data = await catalog.json().catch(() => null);
      const accountData = await account.json().catch(() => null);
      if (!catalog.ok)
        throw new Error(data?.error ?? "Skin kataloğu alınamadı.");
      setSkins(data.skins ?? []);
      setEquippedSkinId(data.equippedSkinId ?? null);
      setAuthenticated(Boolean(accountData?.user));
      setMessage("");
    } catch (error) {
      setMessage(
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
    if (!authenticated) {
      window.location.assign("/?auth=login");
      return;
    }
    setBusy(skin.id);
    try {
      const active = equippedSkinId === skin.id;
      const response = await fetch("/api/skins/" + skin.id + "/equip", {
        method: active ? "DELETE" : "PATCH",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Skin durumu değiştirilemedi.");
      setEquippedSkinId(data.equippedSkinId ?? null);
      setMessage(active ? "Skin çıkarıldı." : skin.name + " kuşanıldı.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Skin durumu değiştirilemedi.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="white-data-page">
      <header className="white-data-header skin-gallery-header">
        <Link href="/" className="white-data-brand">
          Ana sayfa
        </Link>
      </header>
      <section className="white-data-heading">
        <span>GENEL KOLEKSİYON</span>
        <h1>Skin Galerisi</h1>
        <p>
          Herkese açık ve onaylanmış skinleri görüntüle. Bir skin kullanmak için
          giriş yap.
        </p>
      </section>
      {message && <p className="white-data-state">{message}</p>}
      {loading && (
        <p className="white-data-state">Genel skinler yükleniyor...</p>
      )}
      {!loading && !skins.length && (
        <p className="white-data-state">
          Genel galeride henüz yayınlanmış skin yok.
        </p>
      )}
      <section className="public-skin-grid">
        {skins.map((skin) => (
          <article className="public-skin-card" key={skin.id}>
            <div className="public-skin-image">
              <img src={skin.imageUrl} alt={skin.name} loading="lazy" />
            </div>
            <h2>{skin.name}</h2>
            <p>
              {skin.priceGold > 0
                ? skin.priceGold.toLocaleString("tr-TR") + " Gold"
                : "Genel kullanım"}
            </p>
            <button
              type="button"
              disabled={busy === skin.id}
              onClick={() => void equip(skin)}
            >
              {busy === skin.id
                ? "İşleniyor..."
                : equippedSkinId === skin.id
                  ? "Kuşanıldı"
                  : authenticated
                    ? "Kuşan"
                    : "Giriş yap"}
            </button>
          </article>
        ))}
      </section>
      <footer className="white-data-footer">AGARZ · Genel skin kataloğu</footer>
    </main>
  );
}
