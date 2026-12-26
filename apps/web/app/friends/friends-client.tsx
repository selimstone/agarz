"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  EmptyState,
  Skeleton,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
} from "../../components/ui";

type Friend = {
  id: string;
  userId: string;
  publicName: string;
  membershipNumber: number;
  profileCode: string;
  since: string;
};
type FriendRequest = {
  id: string;
  createdAt: string;
  userId: string;
  publicName: string;
  membershipNumber: number;
  profileCode: string;
};
type FriendsPayload = {
  friends: Friend[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
};

export default function FriendsClient() {
  const [data, setData] = useState<FriendsPayload>({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
  });
  const [membershipNumber, setMembershipNumber] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [tone, setTone] = useState<"success" | "error">("success");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/friends", { cache: "no-store" });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        window.location.assign("/?auth=login");
        return;
      }
      if (!response.ok)
        throw new Error(result?.error ?? "Arkadaş listesi alınamadı.");
      setData({
        friends: result.friends ?? [],
        incomingRequests: result.incomingRequests ?? [],
        outgoingRequests: result.outgoingRequests ?? [],
      });
    } catch (error) {
      setTone("error");
      setNotice(
        error instanceof Error ? error.message : "Arkadaş listesi alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function sendRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const number = Number(membershipNumber);
    if (!Number.isSafeInteger(number) || number < 1) {
      setTone("error");
      setNotice("Geçerli bir üyelik numarası gir.");
      return;
    }
    setSending(true);
    setNotice("");
    try {
      const response = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipNumber: number }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "İstek gönderilemedi.");
      setMembershipNumber("");
      setTone("success");
      setNotice(result.message ?? "Arkadaşlık isteği gönderildi.");
      await refresh();
    } catch (error) {
      setTone("error");
      setNotice(
        error instanceof Error ? error.message : "İstek gönderilemedi.",
      );
    } finally {
      setSending(false);
    }
  }

  async function decide(requestId: string, decision: "accepted" | "rejected") {
    setBusyId(requestId);
    setNotice("");
    try {
      const response = await fetch("/api/friends/" + requestId, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "İstek yanıtlanamadı.");
      setTone("success");
      setNotice(result.message ?? "Arkadaşlık isteği güncellendi.");
      await refresh();
    } catch (error) {
      setTone("error");
      setNotice(
        error instanceof Error ? error.message : "İstek yanıtlanamadı.",
      );
    } finally {
      setBusyId("");
    }
  }

  async function removeFriend(friend: Friend) {
    if (
      !window.confirm(friend.publicName + " arkadaş listesinden çıkarılsın mı?")
    )
      return;
    setBusyId(friend.id);
    try {
      const response = await fetch("/api/friends/" + friend.id, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Arkadaş kaldırılamadı.");
      setTone("success");
      setNotice(friend.publicName + " arkadaş listesinden çıkarıldı.");
      await refresh();
    } catch (error) {
      setTone("error");
      setNotice(
        error instanceof Error ? error.message : "Arkadaş kaldırılamadı.",
      );
    } finally {
      setBusyId("");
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
          <Link href="/notifications">Bildirimler</Link>
          <Link href="/messages">Mesajlar</Link>
          <Link href="/profile">Profil</Link>
        </nav>
      </header>

      <section className="social-shell">
        <div className="social-heading">
          <p>SOSYAL MERKEZ</p>
          <h1>Arkadaşlar</h1>
          <span>
            Oyuncuları üyelik numarasıyla ekle, gelen istekleri yönet ve arkadaş
            listenle bağlantıda kal.
          </span>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Arkadaş ekle</CardTitle>
              <CardDescription>
                Arkadaşının profilinde görünen üyelik numarasını kullan.
              </CardDescription>
            </div>
            <Badge tone="info">{data.friends.length} arkadaş</Badge>
          </CardHeader>
          <form className="social-add-form" onSubmit={sendRequest}>
            <Field
              label="Üyelik numarası"
              type="number"
              inputMode="numeric"
              min={1}
              value={membershipNumber}
              onChange={(event) => setMembershipNumber(event.target.value)}
              placeholder="Örn. 1024"
              required
            />
            <Button
              type="submit"
              disabled={sending || !membershipNumber.trim()}
            >
              {sending ? "Gönderiliyor..." : "İstek gönder"}
            </Button>
          </form>
          {notice ? (
            <Alert tone={tone === "error" ? "danger" : "success"}>{notice}</Alert>
          ) : null}
        </Card>

        <div className="social-grid">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Gelen istekler</CardTitle>
                <CardDescription>
                  Sana gönderilen arkadaşlık istekleri.
                </CardDescription>
              </div>
              <Badge
                tone={data.incomingRequests.length ? "warning" : "neutral"}
              >
                {data.incomingRequests.length}
              </Badge>
            </CardHeader>
            {loading ? (
              <div className="ui-skeleton-group" aria-label="İstekler yükleniyor">
                <Skeleton height={52} />
                <Skeleton height={52} />
              </div>
            ) : data.incomingRequests.length ? (
              <div className="ui-list">
                {data.incomingRequests.map((item) => (
                  <div className="ui-list-item" key={item.id}>
                    <div className="ui-list-item__identity">
                      <strong>{item.publicName}</strong>
                      <small>Üye #{item.membershipNumber}</small>
                    </div>
                    <div className="social-actions">
                      <Button
                        disabled={busyId === item.id}
                        onClick={() => void decide(item.id, "accepted")}
                      >
                        Kabul et
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busyId === item.id}
                        onClick={() => void decide(item.id, "rejected")}
                      >
                        Reddet
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ui-empty-state">
                Bekleyen arkadaşlık isteğin yok.
              </div>
            )}
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Gönderilen istekler</CardTitle>
                <CardDescription>Yanıt beklediğin istekler.</CardDescription>
              </div>
              <Badge>{data.outgoingRequests.length}</Badge>
            </CardHeader>
            {loading ? (
              <div className="ui-empty-state">İstekler yükleniyor...</div>
            ) : data.outgoingRequests.length ? (
              <div className="ui-list">
                {data.outgoingRequests.map((item) => (
                  <div className="ui-list-item" key={item.id}>
                    <div className="ui-list-item__identity">
                      <strong>{item.publicName}</strong>
                      <small>Üye #{item.membershipNumber}</small>
                    </div>
                    <Badge tone="warning">Yanıt bekliyor</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ui-empty-state">
                Gönderilmiş bekleyen isteğin yok.
              </div>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Arkadaş listen</CardTitle>
              <CardDescription>Kabul edilmiş arkadaşlıkların.</CardDescription>
            </div>
            <Badge tone="success">{data.friends.length}</Badge>
          </CardHeader>
          {loading ? (
            <div className="ui-empty-state">Arkadaşların yükleniyor...</div>
          ) : data.friends.length ? (
            <div className="ui-list">
              {data.friends.map((friend) => (
                <div className="ui-list-item" key={friend.id}>
                  <Avatar
                    alt={friend.publicName}
                    fallback={friend.publicName}
                    size="md"
                  />
                  <div className="ui-list-item__identity">
                    <strong>{friend.publicName}</strong>
                    <small>
                      Üye #{friend.membershipNumber} · Profil kodu{" "}
                      {friend.profileCode}
                    </small>
                  </div>
                  <div className="social-actions">
                    <Link
                      className="ui-button ui-button--secondary"
                      href={"/profile/" + friend.membershipNumber}
                    >
                      Profili gör
                    </Link>
                    <Button
                      variant="danger"
                      disabled={busyId === friend.id}
                      onClick={() => void removeFriend(friend)}
                    >
                      Kaldır
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Henüz arkadaşın yok"
              description="Üyelik numarasıyla ilk isteğini gönderebilirsin."
            />
          )}
        </Card>
      </section>
      <footer className="social-footer">AGARZ · SOSYAL MERKEZ · © 2026</footer>
    </main>
  );
}
