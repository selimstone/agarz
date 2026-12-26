"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Skeleton,
} from "../../components/ui";

type Friend = {
  id: string;
  userId: string;
  publicName: string;
  membershipNumber: number;
  profileCode: string;
  since: string;
};

type Message = {
  id: string;
  senderUserId: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  isOwn: boolean;
};

type Conversation = {
  peer: {
    userId: string;
    membershipNumber: number;
    publicName: string;
  };
  messages: Message[];
};

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "short",
      }).format(date);
}

export default function MessagesClient() {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [selectedMembership, setSelectedMembership] = useState("");
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [draft, setDraft] = useState("");
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"info" | "danger">("info");

  const selectedFriend = useMemo(
    () => friends.find((friend) => String(friend.membershipNumber) === selectedMembership) ?? null,
    [friends, selectedMembership],
  );

  const loadFriends = useCallback(async () => {
    setLoadingFriends(true);
    try {
      const response = await fetch("/api/friends", { cache: "no-store" });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        window.location.assign("/?auth=login");
        return;
      }
      if (!response.ok) throw new Error(result?.error ?? "Arkadaş listesi alınamadı.");
      const list: Friend[] = result.friends ?? [];
      setFriends(list);

      const queryMembership = new URLSearchParams(window.location.search).get("with") ?? "";
      const queryIsFriend = list.some(
        (friend) => String(friend.membershipNumber) === queryMembership,
      );
      const initial = queryIsFriend
        ? queryMembership
        : list.length
          ? String(list[0].membershipNumber)
          : "";
      setSelectedMembership((current) => current || initial);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Arkadaş listesi alınamadı.");
      setNoticeTone("danger");
    } finally {
      setLoadingFriends(false);
    }
  }, []);

  const loadConversation = useCallback(async () => {
    const membership = Number(selectedMembership);
    if (!Number.isSafeInteger(membership) || membership < 1) {
      setConversation(null);
      return;
    }

    setLoadingConversation(true);
    try {
      const conversationUrl =
        "/api/messages?with=" + encodeURIComponent(String(membership));
      const response = await fetch(conversationUrl, { cache: "no-store" });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? "Konuşma alınamadı.");

      let messages: Message[] = result.messages ?? [];
      if (messages.some((message) => !message.isOwn && !message.readAt)) {
        const readResponse = await fetch(conversationUrl, {
          method: "PATCH",
          cache: "no-store",
        });
        const readResult = await readResponse.json().catch(() => null);
        if (!readResponse.ok)
          throw new Error(
            readResult?.error ?? "Konuşma okunmuş işaretlenemedi.",
          );
        const readAt = new Date().toISOString();
        messages = messages.map((message) =>
          !message.isOwn && !message.readAt ? { ...message, readAt } : message,
        );
      }

      setConversation({ peer: result.peer, messages });
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Konuşma alınamadı.");
      setNoticeTone("danger");
    } finally {
      setLoadingConversation(false);
    }
  }, [selectedMembership]);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  useEffect(() => {
    if (!selectedMembership) {
      setConversation(null);
      setLoadingConversation(false);
      return;
    }

    let active = true;
    setConversation(null);
    const refresh = async () => {
      if (!active) return;
      await loadConversation();
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 3_000);

    window.history.replaceState(
      null,
      "",
      "/messages?with=" + encodeURIComponent(selectedMembership),
    );

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [selectedMembership, loadConversation]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    const recipientMembershipNumber = Number(selectedMembership);
    if (!body || body.length > 1_000 || !Number.isSafeInteger(recipientMembershipNumber)) {
      setNotice("Mesaj 1–1000 karakter olmalı ve bir arkadaş seçmelisin.");
      setNoticeTone("danger");
      return;
    }

    setSending(true);
    setNotice("");
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientMembershipNumber, body }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? "Mesaj gönderilemedi.");
      setDraft("");
      await loadConversation();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Mesaj gönderilemedi.");
      setNoticeTone("danger");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="social-page">
      <header className="social-header">
        <Link href="/" className="social-brand">AGARZ</Link>
        <nav aria-label="Hesap menüsü">
          <Link href="/">Lobi</Link>
          <Link href="/friends">Arkadaşlar</Link>
          <Link href="/notifications">Bildirimler</Link>
        </nav>
      </header>

      <section className="social-shell messages-shell">
        <div className="social-heading">
          <p>ÖZEL SOHBET</p>
          <h1>Mesajlar</h1>
          <span>Özel mesajlar yalnızca kabul edilmiş arkadaşlarınla paylaşılır.</span>
        </div>

        {notice ? <Alert tone={noticeTone}>{notice}</Alert> : null}

        <Card className="messages-card">
          <aside className="messages-sidebar" aria-label="Arkadaşlar">
            <div className="messages-sidebar__heading">
              <strong>Arkadaşların</strong>
              <Badge>{friends.length}</Badge>
            </div>
            {loadingFriends ? (
              <div className="ui-skeleton-group">
                <Skeleton height={54} />
                <Skeleton height={54} />
                <Skeleton height={54} />
              </div>
            ) : friends.length ? (
              <div className="messages-contact-list">
                {friends.map((friend) => (
                  <button
                    type="button"
                    key={friend.id}
                    className={
                      "messages-contact" +
                      (selectedMembership === String(friend.membershipNumber)
                        ? " messages-contact--active"
                        : "")
                    }
                    onClick={() => setSelectedMembership(String(friend.membershipNumber))}
                  >
                    <Avatar alt={friend.publicName} fallback={friend.publicName} />
                    <span>
                      <strong>{friend.publicName}</strong>
                      <small>Üye #{friend.membershipNumber}</small>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                title="Henüz arkadaşın yok"
                description="Özel mesajlaşmak için önce arkadaşlık isteği gönder."
                action={<Link className="ui-button ui-button--secondary" href="/friends">Arkadaş ekle</Link>}
              />
            )}
          </aside>

          <section className="messages-conversation" aria-label="Mesaj konuşması">
            {selectedFriend ? (
              <>
                <header className="messages-conversation__header">
                  <Avatar
                    size="md"
                    alt={selectedFriend.publicName}
                    fallback={selectedFriend.publicName}
                  />
                  <div>
                    <strong>{selectedFriend.publicName}</strong>
                    <small>Üye #{selectedFriend.membershipNumber}</small>
                  </div>
                  <Link
                    className="ui-button ui-button--ghost"
                    href={"/home/" + selectedFriend.membershipNumber}
                  >
                    Profili gör
                  </Link>
                </header>

                <div className="messages-thread" aria-live="polite">
                  {loadingConversation && !conversation ? (
                    <div className="ui-skeleton-group">
                      <Skeleton width="72%" height={52} />
                      <Skeleton width="62%" height={52} />
                      <Skeleton width="78%" height={52} />
                    </div>
                  ) : conversation?.messages.length ? (
                    conversation.messages.map((message) => (
                      <article
                        key={message.id}
                        className={
                          "message-bubble" +
                          (message.isOwn ? " message-bubble--own" : "")
                        }
                      >
                        <p>{message.body}</p>
                        <small>{formatTime(message.createdAt)}</small>
                      </article>
                    ))
                  ) : (
                    <EmptyState
                      title="Konuşma yeni başlıyor"
                      description={"İlk mesajı " + selectedFriend.publicName + " oyuncusuna gönder."}
                    />
                  )}
                </div>

                <form className="messages-compose" onSubmit={sendMessage}>
                  <Field
                    label="Mesaj"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Mesajını yaz..."
                    maxLength={1_000}
                    autoComplete="off"
                    required
                  />
                  <Button type="submit" disabled={sending || !draft.trim()}>
                    {sending ? "Gönderiliyor..." : "Gönder"}
                  </Button>
                </form>
              </>
            ) : (
              <EmptyState
                title="Bir arkadaş seç"
                description="Özel konuşmayı açmak için soldaki arkadaş listesinden bir kişi seç."
              />
            )}
          </section>
        </Card>
      </section>

      <footer className="social-footer">AGARZ · ÖZEL MESAJLAR · © 2026</footer>
    </main>
  );
}
