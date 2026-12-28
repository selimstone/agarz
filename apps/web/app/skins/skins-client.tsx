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

    void fetch("/api/skins/gallery", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(data?.error ?? "Genel skin galerisi alınamadı.");
        }

        if (active) {
          setSkins(Array.isArray(data?.skins) ? data.skins : []);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setMessage(
            error instanceof Error ? error.message : "Galeri alınamadı.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="agarz-skin-gallery-page">
      <section className="agarz-skin-gallery-content">
        <header className="agarz-skin-gallery-heading">
          <h1>Genel Skin Galerisi</h1>
          <p>
            Onaylanmış ve tüm oyuncuların kullanabildiği skinler.
          </p>
        </header>

        {message && (
          <p className="agarz-skin-gallery-state is-error" role="alert">
            {message}
          </p>
        )}

        {loading && !message && (
          <p className="agarz-skin-gallery-state" role="status">
            Skin galerisi yükleniyor...
          </p>
        )}

        {!loading && !message && skins.length > 0 && (
          <div className="agarz-skin-grid">
            {skins.map((skin) => (
              <article className="agarz-skin-card" key={skin.id}>
                <div className="agarz-skin-preview">
                  {skin.imageUrl && !failedImages[skin.id] ? (
                    <img
                      className="agarz-skin-image"
                      src={skin.imageUrl}
                      alt={`${skin.name} skin önizlemesi`}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setFailedImages((current) => ({
                          ...current,
                          [skin.id]: true,
                        }))
                      }
                    />
                  ) : (
                    <span className="agarz-skin-image-fallback">
                      Görsel şu anda yüklenemiyor
                    </span>
                  )}
                </div>

                <div className="agarz-skin-card-body">
                  <h2 className="agarz-skin-name">
                    {skin.name}
                  </h2>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !message && skins.length === 0 && (
          <div className="agarz-skin-gallery-empty is-visible" role="status">
            Henüz herkese açık, onaylanmış skin bulunmuyor.
          </div>
        )}

        <p className="agarz-skin-gallery-home-wrap">
          <Link href="/" className="agarz-skin-gallery-home-link">
            Lobiye dön
          </Link>
        </p>
      </section>
    </main>
  );
}