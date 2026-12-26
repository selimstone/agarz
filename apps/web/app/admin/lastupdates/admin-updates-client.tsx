"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAdminTheme } from "../admin-theme-provider";

type Update = {
  id: string;
  title: string;
  content: string;
  publishedAt: string;
  isPublished: boolean;
};

export default function AdminUpdatesClient() {
  const { theme, toggleTheme } = useAdminTheme();
  const [rows, setRows] = useState<Update[]>([]);
  const [canDelete, setCanDelete] = useState(false);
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
    <main className="pq6-admin-updates">
      <div className="pq6-admin-updates-top">
        <div>
          <p>AGARZ YÖNETİM</p>
          <h1>Son Güncellemeler</h1>
        </div>
        <div className="admin-updates-toolbar">
          <button
            type="button"
            className="admin-theme-toggle"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"
            }
          >
            {theme === "dark" ? "☀ Açık tema" : "◐ Koyu tema"}
          </button>
          <Link href="/admin">Yönetim paneline dön</Link>
        </div>
      </div>
      <form onSubmit={submit} className="pq6-admin-updates-form">
        <h2>{editingId ? "Güncellemeyi düzenle" : "Yeni güncelleme ekle"}</h2>
        <label>
          Başlık
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            minLength={3}
            maxLength={160}
            required
          />
        </label>
        <label>
          Güncelleme içeriği
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            minLength={3}
            maxLength={8000}
            rows={6}
            required
          />
        </label>
        <div>
          <button type="submit" disabled={busy}>
            {busy
              ? "Kaydediliyor..."
              : editingId
                ? "Değişiklikleri kaydet"
                : "Güncelleme ekle"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setTitle("");
                setContent("");
              }}
            >
              Vazgeç
            </button>
          )}
        </div>
      </form>
      {message && <p role="status">{message}</p>}
      <section className="pq6-admin-updates-list">
        <h2>Yayınlanan ve taslak güncellemeler</h2>
        {rows.map((row) => (
          <article key={row.id}>
            <div>
              <strong>{row.title}</strong>
              <time>{new Date(row.publishedAt).toLocaleString("tr-TR")}</time>
              <p>{row.content}</p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => {
                  setEditingId(row.id);
                  setTitle(row.title);
                  setContent(row.content);
                }}
              >
                Düzenle
              </button>
              {canDelete && (
                <button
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
        {!rows.length && <p>Henüz güncelleme eklenmemiş.</p>}
      </section>
    </main>
  );
}
