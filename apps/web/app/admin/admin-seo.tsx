"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type SeoEntry = { title: string; description: string; indexable: boolean };
type SeoPages = Record<string, SeoEntry>;

const pageLabels: Record<string, string> = {
  "/": "Ana sayfa",
  "/bestplayers": "En iyi oyuncular",
  "/howtoplay": "Nasıl oynanır",
  "/skins": "Skin galerisi",
  "/profile": "Oyuncu profili",
  "/halloffame": "FFA sunucu durumu",
  "/isimara": "Oyuncu ara",
  "/lastrecords": "Son maç kayıtları",
  "/lastupdates": "Son güncellemeler",
  "/tr/halloffame": "TR · FFA sunucu durumu",
  "/tr/isimara": "TR · Oyuncu ara",
  "/tr/lastrecords": "TR · Son maç kayıtları",
  "/tr/lastupdates": "TR · Son güncellemeler",
  "/tr/bestplayers": "TR · En iyi oyuncular",
  "/tr/howtoplay": "TR · Nasıl oynanır",
};

export default function AdminSeo({ canEdit }: { canEdit: boolean }) {
  const [pages, setPages] = useState<SeoPages>({});
  const [selected, setSelected] = useState("/");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const entry = pages[selected];

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/seo", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "SEO ayarları alınamadı.");
      setPages(data.pages ?? {});
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "SEO ayarları alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function update(patch: Partial<SeoEntry>) {
    setPages((current) => ({
      ...current,
      [selected]: { ...current[selected], ...patch },
    }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry || !canEdit) return;
    setSaving(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/seo", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: selected, ...entry }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "SEO ayarı kaydedilemedi.");
      setNotice("SEO ayarları Supabase'e kaydedildi.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "SEO ayarı kaydedilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-section admin-seo-section" id="seo">
      <div className="admin-section-title">
        <div>
          <h2>SEO ayarları</h2>
          <p>
            Sayfa başlıkları, meta açıklamaları ve arama motoru görünürlüğü.
          </p>
        </div>
      </div>
      {loading ? (
        <p className="admin-muted">SEO ayarları yükleniyor...</p>
      ) : (
        <form className="admin-seo-form" onSubmit={save}>
          <label>
            Sayfa
            <select
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              {Object.entries(pageLabels).map(([path, label]) => (
                <option key={path} value={path}>
                  {label} · {path}
                </option>
              ))}
            </select>
          </label>
          <label>
            SEO başlığı
            <input
              value={entry?.title ?? ""}
              onChange={(event) => update({ title: event.target.value })}
              maxLength={70}
              minLength={5}
              required
              disabled={!canEdit}
            />
          </label>
          <label>
            Meta açıklaması
            <textarea
              value={entry?.description ?? ""}
              onChange={(event) => update({ description: event.target.value })}
              maxLength={180}
              minLength={20}
              rows={3}
              required
              disabled={!canEdit}
            />
          </label>
          <label className="admin-setting-toggle">
            <span>
              <strong>Arama motorlarında indeksle</strong>
              <small>Kapalı olduğunda sayfa noindex olarak yayımlanır.</small>
            </span>
            <input
              type="checkbox"
              checked={entry?.indexable ?? false}
              onChange={(event) => update({ indexable: event.target.checked })}
              disabled={!canEdit}
            />
          </label>
          {canEdit ? (
            <button type="submit" disabled={saving || !entry}>
              {saving ? "Kaydediliyor..." : "SEO ayarlarını kaydet"}
            </button>
          ) : (
            <p className="admin-muted">
              Salt okunur rol: SEO ayarlarını yalnızca Owner veya Administrator
              değiştirebilir.
            </p>
          )}
        </form>
      )}
      {notice && (
        <p className="admin-message" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
