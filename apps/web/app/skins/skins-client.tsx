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
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let active = true;
    fetch("/api/skins/gallery", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok)
          throw new Error(d?.error ?? "Genel skin galerisi alınamadı.");
        if (active) setSkins(d.skins ?? []);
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

  return (
    <main className="agarz-white-page agarz-shared-redesign agarz-skin-gallery-redesign">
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
