"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { History } from "lucide-react";

type Update = {
  id: string;
  title: string;
  version: string | null;
  content: string;
  publishedAt: string;
  isPublished: boolean;
};

export default function AdminUpdatesClient() {
  const [rows, setRows] = useState<Update[]>([]);
  const [canDelete, setCanDelete] = useState(false);
  const [nextVersion, setNextVersion] = useState("0.1.0");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch("/api/admin/lastupdates", {
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(data?.error ?? "Güncellemeler alınamadı.");
    setRows(data.updates ?? []);
    setNextVersion(
      typeof data.nextVersion === "string" ? data.nextVersion : "0.1.0",
    );
    setCanDelete(Boolean(data.permissions?.canDelete));
  }, []);

  useEffect(() => {
    void refresh().catch((error) =>
      setMessage(
        error instanceof Error ? error.message : "Güncellemeler alınamadı.",
      ),
    );
  }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/lastupdates", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          title,
          content,
          isPublished: true,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Güncelleme kaydedilemedi.");
      setTitle("");
      setContent("");
      setEditingId(null);
      await refresh();
      setMessage("Güncelleme kaydedildi.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "İşlem başarısız.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Bu güncelleme kalıcı olarak silinsin mi?")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/lastupdates", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Güncelleme silinemedi.");
      await refresh();
      setMessage("Güncelleme silindi.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Silme başarısız.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">ÜRÜN GÜNCELLEMELERİ</span>
          <h1>Yayın notları</h1>
          <p>
            Yeni özellikleri, düzeltmeleri ve sürüm duyurularını oyunculara
            ilet.
          </p>
        </div>
        <span className="ac-state-pill is-info">{rows.length} kayıt</span>
      </div>

      {message && (
        <div className="ac-feedback" role="status">
          <span>{message}</span>
        </div>
      )}

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">
              {editingId ? "YAYINI DÜZENLE" : "YENİ SÜRÜM NOTU"}
            </span>
            <h2>{editingId ? "Güncellemeyi düzenle" : "Güncelleme oluştur"}</h2>
            <p>
              Başlık ve içerik kaydedilerek son güncellemeler akışında
              yayınlanır.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              className="ac-button ac-button-secondary"
              onClick={() => {
                setEditingId(null);
                setTitle("");
                setContent("");
              }}
              disabled={busy}
            >
              Düzenlemeyi iptal et
            </button>
          )}
        </div>
        <form className="ac-stack" onSubmit={submit}>
          <label className="ac-field">
            Güncelleme başlığı
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              minLength={3}
              maxLength={160}
              placeholder="Örn. FFA oynanış iyileştirmeleri"
              required
            />
          </label>
          <div className="ac-field">
            <span>Otomatik sürüm numarası</span>
            <div className="ac-version-preview">
              <strong>{nextVersion}</strong>
              <small>Her yayında yama numarası artar; .9'dan sonra sonraki alt sürümün .0 değerine geçilir (v0.1.9 → v0.2.0). Sürüm otomatik atanır ve elle değiştirilemez.</small>
            </div>
          </div>
          <label className="ac-field">
            Sürüm notu içeriği
            <textarea
              className="ac-textarea"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              minLength={3}
              maxLength={8000}
              rows={8}
              placeholder="Eklenen özellikleri ve yapılan düzeltmeleri yaz..."
              required
            />
            <small>{content.length} / 8000 karakter</small>
          </label>
          <div className="ac-save-bar">
            <span>
              Bu kayıt oyuncuların güncellemeler sayfasında yayınlanır.
            </span>
            <button
              className="ac-button ac-button-primary"
              type="submit"
              disabled={busy}
            >
              {busy
                ? "Kaydediliyor..."
                : editingId
                  ? "Değişiklikleri kaydet"
                  : "Güncellemeyi yayınla"}
            </button>
          </div>
        </form>
      </section>

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">SÜRÜM GEÇMİŞİ</span>
            <h2>Yayınlanan güncellemeler</h2>
            <p>Yayındaki kayıtları incele, düzenle veya yetkin varsa kaldır.</p>
          </div>
          <span className="ac-count">{rows.length}</span>
        </div>
        <div className="ac-update-list">
          {rows.map((row) => (
            <article className="ac-update-card" key={row.id}>
              <div className="ac-update-marker">
                <History size={16} />
              </div>
              <div className="ac-update-main">
                <div className="ac-update-title-row">
                  <strong>{row.title}</strong>
                  <span
                    className={
                      "ac-state-pill " +
                      (row.isPublished ? "is-good" : "is-muted")
                    }
                  >
                    {row.isPublished ? "Yayında" : "Taslak"}
                  </span>
                </div>
                <time>
                  {row.version ? row.version + " · " : ""}
                  {new Date(row.publishedAt).toLocaleString("tr-TR")}
                </time>
                <p>{row.content}</p>
              </div>
              <div className="ac-update-actions">
                <button
                  className="ac-button ac-button-secondary"
                  type="button"
                  onClick={() => {
                    setEditingId(row.id);
                    setTitle(row.title);
                    setContent(row.content);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  Düzenle
                </button>
                {canDelete && (
                  <button
                    className="ac-button ac-button-secondary is-danger"
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(row.id)}
                  >
                    Sil
                  </button>
                )}
              </div>
            </article>
          ))}
          {!rows.length && (
            <div className="ac-empty-state">
              <History size={24} />
              <strong>Henüz yayın notu yok</strong>
              <p>İlk güncellemeni yukarıdaki formdan ekleyebilirsin.</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
