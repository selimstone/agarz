"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Megaphone } from "lucide-react";

type Announcement = {
  id: string;
  title: string;
  message: string;
  subText: string | null;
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
  const [items, setItems] = useState<Announcement[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [subText, setSubText] = useState("");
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
    const load = () =>
      void refresh().catch((error) =>
        setStatus(
          error instanceof Error ? error.message : "Duyurular alınamadı.",
        ),
      );
    load();
    const timer = window.setInterval(load, 15_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setMessage("");
    setSubText("");
    setPublished(true);
    setStartsAt("");
    setEndsAt("");
  }

  function edit(item: Announcement) {
    setEditingId(item.id);
    setTitle(item.title);
    setMessage(item.message);
    setSubText(item.subText ?? "");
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
          subText,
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
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">OYUNCU İLETİŞİMİ</span>
          <h1>Duyuru merkezi</h1>
          <p>Oyun ekranında yayınlanacak duyuruları yaz, planla ve yönet.</p>
        </div>
        <span className="ac-state-pill is-info">{items.length} kayıt</span>
      </div>

      {status && (
        <div className="ac-feedback" role="status">
          <span>{status}</span>
        </div>
      )}

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">
              {editingId ? "KAYDI DÜZENLE" : "YENİ BİLGİLENDİRME"}
            </span>
            <h2>{editingId ? "Duyuruyu düzenle" : "Yeni duyuru oluştur"}</h2>
            <p>
              Yayın zamanı belirle veya hemen yayına al. Bitiş tarihi isteğe
              bağlıdır.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              className="ac-button ac-button-secondary"
              onClick={resetForm}
              disabled={busy}
            >
              Düzenlemeyi iptal et
            </button>
          )}
        </div>
        <form className="ac-stack" onSubmit={submit}>
          <div className="ac-form-grid">
            <label>
              Duyuru başlığı
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                minLength={3}
                maxLength={120}
                placeholder="Örn. Sunucu bakımı tamamlandı"
                required
              />
            </label>
            <label className="ac-setting-switch ac-announce-publish">
              <span>
                <strong>Yayın durumu</strong>
                <small>
                  Etkinleştirildiğinde uygun zamanda oyunculara gösterilir.
                </small>
              </span>
              <input
                type="checkbox"
                checked={published}
                onChange={(event) => setPublished(event.target.checked)}
              />
              <i />
            </label>
          </div>
          <label className="ac-field">
            Duyuru metni
            <textarea
              className="ac-textarea"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              minLength={3}
              maxLength={2000}
              rows={5}
              placeholder="Oyunculara gösterilecek açıklamayı yaz..."
              required
            />
            <small>{message.length} / 2000 karakter</small>
          </label>
          <label className="ac-field">
            Duyuru alt metni
            <textarea
              className="ac-textarea"
              value={subText}
              onChange={(event) => setSubText(event.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Duyuruya eşlik edecek üçüncü satırı yaz..."
            />
            <small>{subText.length} / 1000 karakter · İsteğe bağlı</small>
          </label>
          <div className="ac-form-grid">
            <label>
              Yayın başlangıcı
              <input
                type="datetime-local"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
              />
              <small>Boş bırakılırsa hemen yayınlanır.</small>
            </label>
            <label>
              Yayın bitişi
              <input
                type="datetime-local"
                value={endsAt}
                onChange={(event) => setEndsAt(event.target.value)}
              />
              <small>Boş bırakılırsa yayından otomatik kalkmaz.</small>
            </label>
          </div>
          <div className="ac-save-bar">
            <span>
              {editingId
                ? "Mevcut duyuru güncellenecek."
                : "Yeni duyuru kayıt edilecek."}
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
                  : "Duyuruyu oluştur"}
            </button>
          </div>
        </form>
      </section>

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">YAYIN TAKVİMİ</span>
            <h2>Kayıtlı duyurular</h2>
            <p>Yayın durumu, zaman aralığı ve içerik burada listelenir.</p>
          </div>
          <span className="ac-count">{items.length}</span>
        </div>
        <div className="ac-announcement-list">
          {items.map((item) => {
            const ended =
              item.endsAt !== null && Date.parse(item.endsAt) <= Date.now();
            return (
            <article className="ac-announcement-card" key={item.id}>
              <div className="ac-announcement-card-top">
                <div>
                  <span
                    className={
                      "ac-state-pill " +
                      (item.isPublished ? "is-good" : "is-muted")
                    }
                  >
                    {item.isPublished
                      ? "Yayında / planlandı"
                      : ended
                        ? "Sona erdi"
                        : "Taslak"}
                  </span>
                  <strong>{item.title}</strong>
                </div>
                <div className="ac-announcement-actions">
                  <button
                    type="button"
                    className="ac-button ac-button-secondary"
                    disabled={busy}
                    onClick={() => edit(item)}
                  >
                    Düzenle
                  </button>
                  <button
                    type="button"
                    className="ac-button ac-button-secondary is-danger"
                    disabled={busy}
                    onClick={() => void remove(item.id)}
                  >
                    Sil
                  </button>
                </div>
              </div>
              <p>{item.message}</p>
              {item.subText && (
                <p className="ac-announcement-subtext">{item.subText}</p>
              )}
              <div className="ac-announcement-meta">
                <span>
                  Başlangıç:{" "}
                  {item.startsAt
                    ? new Date(item.startsAt).toLocaleString("tr-TR")
                    : "Hemen"}
                </span>
                <span>
                  Bitiş:{" "}
                  {item.endsAt
                    ? new Date(item.endsAt).toLocaleString("tr-TR")
                    : "Süresiz"}
                </span>
                <span>
                  Son değişiklik:{" "}
                  {new Date(item.updatedAt).toLocaleString("tr-TR")}
                </span>
              </div>
            </article>
            );
          })}
          {!items.length && (
            <div className="ac-empty-state">
              <Megaphone size={24} />
              <strong>Henüz duyuru bulunmuyor</strong>
              <p>İlk duyurunu yukarıdaki formdan oluşturabilirsin.</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
