"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "@/lib/localized-link";

type PublicSkin = {
  id: string;
  name: string;
  imageUrl: string | null;
  ownerName: string;
};

function normalizeSearch(value: string) {
  return value
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i");
}

export default function SkinsClient() {
  const [skins, setSkins] = useState<PublicSkin[]>([]);
  const [query, setQuery] = useState("");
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

  const filteredSkins = useMemo(() => {
    const normalizedQuery = normalizeSearch(query.trim());
    if (!normalizedQuery) return skins;
    return skins.filter((skin) =>
      normalizeSearch(skin.name).includes(normalizedQuery),
    );
  }, [query, skins]);

  return (
    <main className="agarz-skin-gallery-page">
      <section className="agarz-skin-gallery-content">
        <header className="agarz-skin-gallery-heading">
          <h1>Genel Skin Galerisi</h1>
          <p>Onaylanmış ve tüm oyuncuların kullanabildiği skinler.</p>
        </header>

        <div className="agarz-skin-gallery-toolbar">
          <label
            className="agarz-skin-search-wrap"
            htmlFor="skin-gallery-search"
          >
            <span className="agarz-skin-search-icon" aria-hidden="true" />
            <input
              id="skin-gallery-search"
              className="agarz-skin-search-input"
              type="search"
              placeholder="Skin ara..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
            />
          </label>
          <p className="agarz-skin-count" aria-live="polite">
            <strong>{filteredSkins.length}</strong> skin gösteriliyor
          </p>
        </div>

        {message && (
          <p className="agarz-skin-gallery-state is-error" role="alert">
            {message}
          </p>
        )}
        {loading && (
          <p className="agarz-skin-gallery-state" role="status">
            Skin galerisi yükleniyor...
          </p>
        )}

        {!message && !loading && filteredSkins.length > 0 && (
          <div className="agarz-skin-grid">
            {filteredSkins.map((skin) => (
              <article className="agarz-skin-card" key={skin.id}>
                <div className="agarz-skin-preview">
                  {/* Render the signed image URL belonging to this skin record. */}
                  {skin.imageUrl && !failedImages[skin.id] ? (
                    <img
                      src={skin.imageUrl}
                      alt={skin.name}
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
                  <strong className="agarz-skin-name">{skin.name}</strong>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !message && filteredSkins.length === 0 && (
          <p className="agarz-skin-gallery-empty" role="status">
            {skins.length
              ? "Aradığın skin bulunamadı."
              : "Henüz herkese açık, onaylanmış skin bulunmuyor."}
          </p>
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
