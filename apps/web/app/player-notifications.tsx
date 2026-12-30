"use client";

import { useEffect, useState } from "react";

type PlayerNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  createdAt: string;
};

export default function PlayerNotifications({
  userId,
}: {
  userId: string | null;
}) {
  const [items, setItems] = useState<PlayerNotification[]>([]);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) {
      setItems([]);
      return;
    }
    let active = true;
    void fetch("/api/notifications", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as { notifications?: PlayerNotification[] };
      })
      .then((data) => {
        if (active) setItems(data?.notifications ?? []);
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  async function close(id: string) {
    if (busyId) return;
    setBusyId(id);
    setError("");
    try {
      const response = await fetch("/api/notifications/" + encodeURIComponent(id), {
        method: "PATCH",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Bildirim kapatılamadı.");
      setItems((current) => current.filter((item) => item.id !== id));
    } catch {
      setError("Bildirim kapatılamadı. Yeniden deneyebilirsin.");
    } finally {
      setBusyId("");
    }
  }

  if (!items.length) return null;
  return (
    <section
      aria-label="Hesap bildirimleri"
      style={{
        width: "min(100% - 32px, 760px)",
        margin: "14px auto",
        display: "grid",
        gap: 10,
      }}
    >
      {error ? <p role="alert">{error}</p> : null}
      {items.map((item) => (
        <article
          key={item.id}
          role="status"
          style={{
            display: "grid",
            gap: 8,
            padding: 16,
            borderRadius: 14,
            border: "1px solid rgba(211, 166, 66, .42)",
            background: "rgba(211, 166, 66, .09)",
            color: "inherit",
          }}
        >
          <strong>{item.title}</strong>
          <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{item.message}</p>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              disabled={busyId === item.id}
              onClick={() => void close(item.id)}
            >
              {busyId === item.id ? "Kapatılıyor..." : "Kapat"}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
