"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Skeleton,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui";

type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Tarih bilinmiyor"
    : new Intl.DateTimeFormat("tr-TR", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function safeHref(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/notifications";
}

export default function NotificationsClient() {
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/notifications?limit=100", {
        cache: "no-store",
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        window.location.assign("/?auth=login");
        return;
      }
      if (!response.ok)
        throw new Error(result?.error ?? "Bildirimler alınamadı.");
      setItems(result.notifications ?? []);
      setUnreadCount(result.unreadCount ?? 0);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Bildirimler alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function markRead(id?: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id } : { markAll: true }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Bildirim güncellenemedi.");
      setItems((current) =>
        current.map((item) =>
          (!id || item.id === id) && !item.readAt
            ? { ...item, readAt: new Date().toISOString() }
            : item,
        ),
      );
      setUnreadCount((current) => (id ? Math.max(0, current - 1) : 0));
      setNotice(
        id
          ? "Bildirim okundu olarak işaretlendi."
          : "Tüm bildirimler okundu olarak işaretlendi.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Bildirim güncellenemedi.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="social-page">
      <header className="social-header">
        <Link href="/" className="social-brand">
          AGARZ
        </Link>
        <nav aria-label="Hesap menüsü">
          <Link href="/">Lobi</Link>
          <Link href="/friends">Arkadaşlar</Link>
          <Link href="/messages">Mesajlar</Link>
          <Link href="/profile">Profil</Link>
        </nav>
      </header>
      <section className="social-shell">
        <div className="social-heading">
          <p>HESAP MERKEZİ</p>
          <h1>Bildirimler</h1>
          <span>
            Arkadaşlık istekleri, klan davetleri ve hesap etkinlikleri burada
            toplanır.
          </span>
        </div>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Gelen kutusu</CardTitle>
              <CardDescription>En son 100 bildirimin.</CardDescription>
            </div>
            <div className="social-actions">
              <Badge tone={unreadCount ? "info" : "neutral"}>
                {unreadCount} okunmamış
              </Badge>
              <Button
                variant="secondary"
                disabled={busy || unreadCount === 0}
                onClick={() => void markRead()}
              >
                Tümünü okundu işaretle
              </Button>
            </div>
          </CardHeader>
          {notice ? <Alert tone="info">{notice}</Alert> : null}
          {loading ? (
            <div className="ui-skeleton-group" aria-label="Bildirimler yükleniyor">
              <Skeleton height={66} />
              <Skeleton height={66} />
              <Skeleton height={66} />
            </div>
          ) : items.length ? (
            <div className="ui-list">
              {items.map((item) => (
                <article
                  className={
                    "notification-item" +
                    (item.readAt ? "" : " notification-item--unread")
                  }
                  key={item.id}
                >
                  <div className="notification-item__body">
                    <div className="ui-row">
                      <strong>{item.title}</strong>
                      {!item.readAt ? (
                        <Badge tone="info">Yeni</Badge>
                      ) : (
                        <Badge>Okundu</Badge>
                      )}
                    </div>
                    <p>{item.body}</p>
                    <small>{formatDate(item.createdAt)}</small>
                  </div>
                  <div className="social-actions">
                    {!item.readAt ? (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void markRead(item.id)}
                      >
                        Okundu
                      </Button>
                    ) : null}
                    <Link
                      className="ui-button ui-button--primary"
                      href={safeHref(item.href)}
                      onClick={() => {
                        if (!item.readAt) void markRead(item.id);
                      }}
                    >
                      Aç
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Henüz bildirimin yok"
              description="Arkadaşlık istekleri ve klan davetleri geldiğinde burada göreceksin."
            />
          )}
        </Card>
      </section>
      <footer className="social-footer">
        AGARZ · BİLDİRİM MERKEZİ · © 2026
      </footer>
    </main>
  );
}
