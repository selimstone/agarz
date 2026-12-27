"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { useAdminTheme } from "../admin-theme-provider";

type Announcement = {
  id: string;
  title: string;
  message: string;
  isPublished: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function toLocalInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function toIso(value: string) {
  return value ? new Date(value).toISOString() : null;
}

export default function AdminAnnouncementsClient() {
  const { theme, toggleTheme } = useAdminTheme();
  const [items, setItems] = useState<Announcement[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [published, setPublished] = useState(true);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch("/api/admin/announcements", {
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error ?? "Duyurular alınamadı.");
    setItems(data.announcements ?? []);
  }, []);

  useEffect(() => {
    void refresh().catch((error) =>
      setStatus(
        error instanceof Error ? error.message : "Duyurular alınamadı.",
      ),
    );
  }, [refresh]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setMessage("");
    setPublished(true);
    setStartsAt("");
    setEndsAt("");
  }

  function edit(item: Announcement) {
    setEditingId(item.id);
    setTitle(item.title);
    setMessage(item.message);
    setPublished(item.isPublished);
    setStartsAt(toLocalInput(item.startsAt));
    setEndsAt(toLocalInput(item.endsAt));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const wasEditing = Boolean(editingId);
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/admin/announcements", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          title,
          message,
          isPublished: published,
          startsAt: toIso(startsAt),
          endsAt: toIso(endsAt),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Duyuru kaydedilemedi.");
      resetForm();
      await refresh();
      setStatus(wasEditing ? "Duyuru güncellendi." : "Duyuru oluşturuldu.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Duyuru kaydedilemedi.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Bu duyuru kalıcı olarak silinsin mi?")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/announcements", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Duyuru silinemedi.");
      await refresh();
      setStatus("Duyuru silindi.");
      if (editingId === id) resetForm();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Duyuru silinemedi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="pq6-admin-updates">
      <div className="pq6-admin-updates-top">
        <div>
          <p>AGARZ CONTROL</p>
          <h1>Oyuncu Duyuruları</h1>
          <p>Oyun ekranının üst bölümünde yayınlanan bilgilendirmeler.</p>
        </div>
        <div className="admin-updates-toolbar">
          <button
            type="button"
            className="admin-theme-toggle"
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            {theme === "dark" ? "Açık tema" : "Koyu tema"}
          </button>
          <Link href="/admin">Yönetim paneline dön</Link>
        </div>
      </div>

      <form
        onSubmit={submit}
        className="pq6-admin-updates-form admin-announce-form"
      >
        <h2>{editingId ? "Duyuruyu düzenle" : "Yeni duyuru oluştur"}</h2>
        <label>
          Başlık
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            minLength={3}
            maxLength={120}
            required
          />
        </label>
        <label>
          Duyuru metni
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            minLength={3}
            maxLength={2000}
            rows={4}
            required
          />
        </label>
        <div className="admin-announce-dates">
          <label>
            Yayın başlangıcı (isteğe bağlı)
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
            />
          </label>
          <label>
            Yayın bitişi (isteğe bağlı)
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(event) => setEndsAt(event.target.value)}
            />
          </label>
        </div>
        <label className="admin-announce-publish">
          <input
            type="checkbox"
            checked={published}
            onChange={(event) => setPublished(event.target.checked)}
          />
          Duyuruyu yayımla
        </label>
        <div>
          <button type="submit" disabled={busy}>
            {busy
              ? "Kaydediliyor..."
              : editingId
                ? "Değişiklikleri kaydet"
                : "Duyuru oluştur"}
          </button>
          {editingId && (
            <button type="button" disabled={busy} onClick={resetForm}>
              Vazgeç
            </button>
          )}
        </div>
      </form>

      {status && <p role="status">{status}</p>}

      <section className="pq6-admin-updates-list admin-announcement-list">
        <h2>Kayıtlı duyurular</h2>
        {items.map((item) => (
          <article className="admin-announcement-card" key={item.id}>
            <header>
              <div>
                <strong>{item.title}</strong>
                <small>{item.isPublished ? "Yayında" : "Taslak"}</small>
              </div>
              <div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => edit(item)}
                >
                  Düzenle
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void remove(item.id)}
                >
                  Sil
                </button>
              </div>
            </header>
            <p>{item.message}</p>
            <small>
              {item.startsAt
                ? "Başlangıç: " +
                  new Date(item.startsAt).toLocaleString("tr-TR")
                : "Hemen"}
              {item.endsAt
                ? " · Bitiş: " + new Date(item.endsAt).toLocaleString("tr-TR")
                : " · Bitiş yok"}
            </small>
          </article>
        ))}
        {!items.length && <p>Henüz duyuru oluşturulmadı.</p>}
      </section>
    </main>
  );
}
