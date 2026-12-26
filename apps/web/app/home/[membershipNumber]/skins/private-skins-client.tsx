"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Skin = {
  id: string;
  name: string;
  imageUrl: string;
  visibility: string;
  moderationStatus: string;
  priceGold: number;
};

export default function PrivateSkinsClient({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const [skins, setSkins] = useState<Skin[]>([]);
  const [equippedSkinId, setEquippedSkinId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function refresh() {
    const response = await fetch("/api/home/" + membershipNumber + "/skins", {
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401 || response.status === 403) {
      window.location.replace("/home/" + membershipNumber);
      return;
    }
    if (!response.ok) throw new Error(data?.error ?? "Özel skinler alınamadı.");
    setSkins(data.skins ?? []);
    setEquippedSkinId(data.equippedSkinId ?? null);
  }

  useEffect(() => {
    let active = true;
    refresh()
      .catch((error) => {
        if (active)
          setNotice(
            error instanceof Error ? error.message : "Skinler alınamadı.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [membershipNumber]);

  async function changeSkin(skin: Skin) {
    setBusy(skin.id);
    try {
      const active = skin.id === equippedSkinId;
      const response = await fetch("/api/skins/" + skin.id + "/equip", {
        method: active ? "DELETE" : "PATCH",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Skin durumu değiştirilemedi.");
      setEquippedSkinId(data.equippedSkinId ?? null);
      setNotice(active ? "Skin çıkarıldı." : "Skin kuşanıldı.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "İşlem başarısız.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="white-data-page">
      <header className="white-data-header">
        <Link href={"/home/" + membershipNumber} className="white-data-brand">
          Profilime dön
        </Link>
        <nav>
          <Link href="/skins">Genel Skin Galerisi</Link>
          <Link href="/">Lobi</Link>
        </nav>
      </header>
      <section className="white-data-heading">
        <span>ÜYE #{membershipNumber}</span>
        <h1>Özel Skinlerim</h1>
        <p>
          Yalnızca bu hesabın sahibi kendi skinlerini görüntüleyebilir ve
          kuşanabilir.
        </p>
      </section>
      {notice && <p className="white-data-state">{notice}</p>}
      {loading && <p className="white-data-state">Skinlerin yükleniyor...</p>}
      {!loading && !skins.length && (
        <p className="white-data-state">Bu hesaba ait özel skin bulunmuyor.</p>
      )}
      <section className="public-skin-grid">
        {skins.map((skin) => (
          <article className="public-skin-card" key={skin.id}>
            <div className="public-skin-image">
              <img src={skin.imageUrl} alt={skin.name} loading="lazy" />
            </div>
            <h2>{skin.name}</h2>
            <p>
              {skin.moderationStatus === "approved"
                ? "Onaylandı"
                : skin.moderationStatus === "pending"
                  ? "Onay bekliyor"
                  : "Reddedildi"}{" "}
              · {skin.visibility === "public" ? "Genel" : "Özel"}
            </p>
            <button
              type="button"
              disabled={
                busy === skin.id || skin.moderationStatus !== "approved"
              }
              onClick={() => void changeSkin(skin)}
            >
              {busy === skin.id
                ? "İşleniyor..."
                : equippedSkinId === skin.id
                  ? "Skin'i çıkar"
                  : "Kuşan"}
            </button>
          </article>
        ))}
      </section>
    </main>
  );
}
