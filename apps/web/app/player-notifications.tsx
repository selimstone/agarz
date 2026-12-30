"use client";

import { useEffect, useState } from "react";

type PlayerNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  createdAt: string;
};

const notificationTypeLabels: Record<string, string> = {
  gold_penalty: "Gold işlemi",
  gold_penalty_refund: "Gold iadesi",
  report_resolved: "Şikâyet sonucu",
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
      setError("");
      return;
    }

    let active = true;
    void fetch("/api/notifications", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | { notifications?: PlayerNotification[] }
          | null;
        if (!response.ok)
          throw new Error("Bildirimler şu anda alınamıyor.");
        if (active) setItems(data?.notifications ?? []);
      })
      .catch(() => {
        if (active) {
          setItems([]);
          setError("Bildirimler şu anda alınamıyor.");
        }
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
      const response = await fetch(
        "/api/notifications/" + encodeURIComponent(id),
        {
          method: "PATCH",
          credentials: "same-origin",
          cache: "no-store",
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { success?: boolean; closed?: boolean; error?: string }
        | null;
      if (!response.ok || !data?.success || !data.closed) {
        throw new Error(data?.error ?? "Bildirim kapatılamadı.");
      }
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Bildirim kapatılamadı. Yeniden deneyebilirsin.",
      );
    } finally {
      setBusyId("");
    }
  }

  if (!items.length && !error) return null;

  const current = items[0];

  return (
    <div
      className="agarz-player-notification-backdrop"
      role="presentation"
      aria-live="polite"
    >
      {current ? (
        <section
          className="agarz-player-notification-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="agarz-player-notification-title"
        >
          <span className="agarz-player-notification-eyebrow">
            {notificationTypeLabels[current.type] ?? "Hesap bildirimi"}
          </span>
          <h2 id="agarz-player-notification-title">{current.title}</h2>
          <p>{current.message}</p>
          {items.length > 1 ? (
            <small className="agarz-player-notification-count">
              {items.length} okunmamış bildirim
            </small>
          ) : null}
          {error ? (
            <p className="agarz-player-notification-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="agarz-player-notification-actions">
            <button
              type="button"
              disabled={busyId === current.id}
              onClick={() => void close(current.id)}
            >
              {busyId === current.id ? "Kapatılıyor..." : "Kapat"}
            </button>
          </div>
        </section>
      ) : (
        <p className="agarz-player-notification-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
