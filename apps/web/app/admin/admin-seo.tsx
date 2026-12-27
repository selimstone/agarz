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
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">ARAMA MOTORU GÖRÜNÜRLÜĞÜ</span>
          <h1>SEO yönetimi</h1>
          <p>
            Sayfa başlıklarını, açıklamaları ve indeksleme tercihlerini düzenle.
          </p>
        </div>
        <button
          type="button"
          className="ac-button ac-button-secondary"
          onClick={() => {
            setLoading(true);
            void refresh();
          }}
          disabled={loading}
        >
          Yenile
        </button>
      </div>

      {notice && (
        <div className="ac-feedback" role="status">
          <span>{notice}</span>
        </div>
      )}

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">SAYFA METADATA</span>
            <h2>Arama görünümü</h2>
            <p>
              Bir sayfa seçerek Google ve sosyal arama sonuçlarında kullanılan
              metaveriyi düzenle.
            </p>
          </div>
          <span className="ac-state-pill is-info">
            {Object.keys(pages).length} sayfa
          </span>
        </div>
        {loading ? (
          <div className="ac-loading">
            <span className="ac-loader" />
            <strong>SEO ayarları yükleniyor</strong>
          </div>
        ) : (
          <form className="ac-stack" onSubmit={save}>
            <label className="ac-field">
              Düzenlenecek sayfa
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
            <div className="ac-seo-preview">
              <span className="ac-eyebrow">ARAMA SONUCU ÖNİZLEMESİ</span>
              <strong>{entry?.title || "Sayfa başlığı"}</strong>
              <small>agarz.com{selected}</small>
              <p>
                {entry?.description || "Meta açıklaması burada görüntülenecek."}
              </p>
            </div>
            <label className="ac-field">
              SEO başlığı
              <input
                value={entry?.title ?? ""}
                onChange={(event) => update({ title: event.target.value })}
                maxLength={70}
                minLength={5}
                required
                disabled={!canEdit || !entry}
              />
              <small>{entry?.title.length ?? 0} / 70 karakter</small>
            </label>
            <label className="ac-field">
              Meta açıklaması
              <textarea
                className="ac-textarea"
                value={entry?.description ?? ""}
                onChange={(event) =>
                  update({ description: event.target.value })
                }
                maxLength={180}
                minLength={20}
                rows={4}
                required
                disabled={!canEdit || !entry}
              />
              <small>{entry?.description.length ?? 0} / 180 karakter</small>
            </label>
            <label className="ac-setting-switch">
              <span>
                <strong>Arama motorlarında indeksle</strong>
                <small>Kapalı olduğunda sayfa noindex olarak yayımlanır.</small>
              </span>
              <input
                type="checkbox"
                checked={entry?.indexable ?? false}
                onChange={(event) =>
                  update({ indexable: event.target.checked })
                }
                disabled={!canEdit || !entry}
              />
              <i />
            </label>
            <div className="ac-save-bar">
              <span>
                {canEdit
                  ? "Değişiklikler Supabase SEO kayıtlarına yazılır."
                  : "Bu hesap yalnızca SEO ayarlarını görüntüleyebilir."}
              </span>
              {canEdit && (
                <button
                  className="ac-button ac-button-primary"
                  type="submit"
                  disabled={saving || !entry}
                >
                  {saving ? "Kaydediliyor..." : "SEO ayarlarını kaydet"}
                </button>
              )}
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
