"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Member = {
  userId: string;
  membershipNumber: number;
  publicName: string;
  avatarPath: string | null;
  role: "leader" | "officer" | "member";
};
type JoinRequest = {
  id: string;
  userId?: string;
  membershipNumber?: number;
  publicName?: string;
  avatarPath?: string | null;
  tag?: string;
  clanName?: string;
  status?: string;
  requestedAt: string;
};
type ClanData = {
  clan: { id: string; name: string; tag: string; ownerUserId: string } | null;
  membership: { clanId: string; userId: string; role: Member["role"] } | null;
  members: Member[];
  incomingRequests: JoinRequest[];
  outgoingRequests: JoinRequest[];
  permissions?: { canReview: boolean; isLeader: boolean };
};

export default function PrivateClansClient({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const [data, setData] = useState<ClanData | null>(null);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [joinTag, setJoinTag] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch("/api/home/" + membershipNumber + "/clans", {
      cache: "no-store",
    });
    const body = await response.json().catch(() => null);
    if (response.status === 401 || response.status === 403) {
      window.location.replace("/home/" + membershipNumber);
      return;
    }
    if (!response.ok)
      throw new Error(body?.error ?? "Klan verileri alınamadı.");
    setData(body);
  }, [membershipNumber]);

  useEffect(() => {
    let active = true;
    refresh()
      .catch((error) => {
        if (active)
          setNotice(
            error instanceof Error ? error.message : "Klan verisi alınamadı.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refresh]);

  async function send(url: string, body?: unknown, method = "POST") {
    setBusy(url);
    setNotice("");
    try {
      const response = await fetch(url, {
        method,
        ...(body === undefined
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Klan işlemi tamamlanamadı.");
      setNotice(result?.message ?? "İşlem tamamlandı.");
      await refresh();
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Klan işlemi tamamlanamadı.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function createClan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await send("/api/clans/create", { name, tag });
    setName("");
    setTag("");
  }

  async function joinClan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await send("/api/clans/join", { tag: joinTag });
    setJoinTag("");
  }

  if (loading) {
    return (
      <main className="white-data-page">
        <p className="white-data-state">Klan bilgileri yükleniyor...</p>
      </main>
    );
  }

  const clan = data?.clan ?? null;
  const role = data?.membership?.role;
  const canReview = Boolean(data?.permissions?.canReview);
  const isLeader = Boolean(data?.permissions?.isLeader);

  return (
    <main className="white-data-page clan-management-page">
      <header className="white-data-header">
        <Link href={"/home/" + membershipNumber} className="white-data-brand">
          Profilime dön
        </Link>
        <nav>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/history">Son Rekorlar</Link>
        </nav>
      </header>
      <section className="white-data-heading">
        <span>ÜYE #{membershipNumber}</span>
        <h1>Klan Yönetimi</h1>
        <p>
          Klanını oluştur, başvuru taleplerini değerlendir ve üyelerini yönet.
        </p>
      </section>
      {notice && <p className="white-data-state">{notice}</p>}

      {!clan ? (
        <>
          <section className="clan-create-join-grid">
            <form className="clan-white-card" onSubmit={createClan}>
              <h2>Klan oluştur</h2>
              <p>
                Yeni klanının adını ve 1-3 haneli sayısal etiketini belirle.
              </p>
              <label>
                Klan adı
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  minLength={3}
                  maxLength={48}
                  required
                />
              </label>
              <label>
                Klan etiketi
                <input
                  value={tag}
                  onChange={(event) =>
                    setTag(event.target.value.replace(/\D/g, "").slice(0, 3))
                  }
                  inputMode="numeric"
                  pattern="[0-9]{1,3}"
                  maxLength={3}
                  required
                  placeholder="Örn. 27"
                />
              </label>
              <button type="submit" disabled={Boolean(busy)}>
                Klanı oluştur
              </button>
            </form>
            <form className="clan-white-card" onSubmit={joinClan}>
              <h2>Klana katılma talebi</h2>
              <p>
                Katılmak istediğin klanın sayısal etiketini gir. Talebin klan
                yetkililerine iletilir.
              </p>
              <label>
                Klan etiketi
                <input
                  value={joinTag}
                  onChange={(event) =>
                    setJoinTag(
                      event.target.value.replace(/\D/g, "").slice(0, 3),
                    )
                  }
                  inputMode="numeric"
                  pattern="[0-9]{1,3}"
                  maxLength={3}
                  required
                  placeholder="Örn. 27"
                />
              </label>
              <button type="submit" disabled={Boolean(busy)}>
                Talep gönder
              </button>
            </form>
          </section>
          <section className="clan-white-panel">
            <div className="clan-requests-section">
              <h2>Gönderdiğim katılma talepleri</h2>
              <p>Bekleyen taleplerini buradan iptal edebilirsin.</p>
              {!data?.outgoingRequests.length && (
                <p className="white-data-state">
                  Gönderilmiş katılma talebi bulunmuyor.
                </p>
              )}
              {data?.outgoingRequests.map((item) => (
                <article className="clan-request-row" key={item.id}>
                  <div>
                    <strong>
                      {item.tag ?? "Klan"} · {item.clanName ?? ""}
                    </strong>
                    <small>
                      {new Date(item.requestedAt).toLocaleString("tr-TR")}
                    </small>
                  </div>
                  <strong>
                    {item.status === "pending"
                      ? "Bekliyor"
                      : item.status === "accepted"
                        ? "Kabul edildi"
                        : item.status === "rejected"
                          ? "Reddedildi"
                          : "İptal edildi"}
                  </strong>
                  {item.status === "pending" && (
                    <button
                      className="secondary"
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        void send(
                          "/api/clans/requests/" + item.id,
                          { action: "cancel" },
                          "PATCH",
                        )
                      }
                    >
                      Talebi iptal et
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="clan-white-panel">
          <div className="clan-white-heading">
            <div>
              <span>KLANA ÜYESİN</span>
              <h2>
                {clan.name} <b>[{clan.tag}]</b>
              </h2>
              <p>
                {data?.members.length ?? 0} / 50 üye · Rolün:{" "}
                {role === "leader"
                  ? "Lider"
                  : role === "officer"
                    ? "Yetkili"
                    : "Üye"}
              </p>
            </div>
            <strong className="clan-big-tag">{clan.tag}</strong>
          </div>
          <div className="clan-white-members">
            {data?.members.map((member) => (
              <article key={member.userId}>
                <div className="clan-member-avatar">
                  {member.publicName.slice(0, 1).toLocaleUpperCase("tr-TR")}
                </div>
                <div>
                  <Link href={"/home/" + member.membershipNumber}>
                    {member.publicName}
                  </Link>
                  <small>Üye #{member.membershipNumber}</small>
                </div>
                <span>
                  {member.role === "leader"
                    ? "Lider"
                    : member.role === "officer"
                      ? "Yetkili"
                      : "Üye"}
                </span>
                {isLeader && member.role === "member" && (
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void send(
                        "/api/clans/members/" + member.userId,
                        { role: "officer" },
                        "PATCH",
                      )
                    }
                  >
                    Yetkili yap
                  </button>
                )}
                {isLeader && member.role === "officer" && (
                  <button
                    className="secondary"
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void send(
                        "/api/clans/members/" + member.userId,
                        { role: "member" },
                        "PATCH",
                      )
                    }
                  >
                    Yetkiliği kaldır
                  </button>
                )}
                {canReview &&
                  member.userId !== data?.membership?.userId &&
                  member.role !== "leader" &&
                  (isLeader || member.role === "member") && (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        void send(
                          "/api/clans/members/" + member.userId,
                          undefined,
                          "DELETE",
                        )
                      }
                    >
                      Üyeyi çıkar
                    </button>
                  )}
              </article>
            ))}
          </div>
          {canReview && (
            <section className="clan-requests-section">
              <div>
                <h2>Gelen katılma talepleri</h2>
                <p>Klanına katılmak isteyen oyuncuları incele.</p>
              </div>
              {!data?.incomingRequests.length && (
                <p className="white-data-state">Bekleyen katılma talebi yok.</p>
              )}
              {data?.incomingRequests.map((item) => (
                <article className="clan-request-row" key={item.id}>
                  <div>
                    <strong>{item.publicName}</strong>
                    <small>
                      Üye #{item.membershipNumber} ·{" "}
                      {new Date(item.requestedAt).toLocaleString("tr-TR")}
                    </small>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void send(
                        "/api/clans/requests/" + item.id,
                        { action: "accept" },
                        "PATCH",
                      )
                    }
                  >
                    Kabul et
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void send(
                        "/api/clans/requests/" + item.id,
                        { action: "reject" },
                        "PATCH",
                      )
                    }
                  >
                    Reddet
                  </button>
                </article>
              ))}
            </section>
          )}
          <section className="clan-requests-section">
            <div>
              <h2>Gönderdiğim talepler</h2>
              <p>Henüz sonuçlanmamış taleplerini buradan iptal edebilirsin.</p>
            </div>
            {!data?.outgoingRequests.length && (
              <p className="white-data-state">Gönderilmiş talep bulunmuyor.</p>
            )}
            {data?.outgoingRequests.map((item) => (
              <article className="clan-request-row" key={item.id}>
                <span>
                  {item.tag ?? clan.tag} · {item.clanName ?? clan.name}
                </span>
                <strong>
                  {item.status === "pending"
                    ? "Bekliyor"
                    : item.status === "accepted"
                      ? "Kabul edildi"
                      : item.status === "rejected"
                        ? "Reddedildi"
                        : "İptal edildi"}
                </strong>
                {item.status === "pending" && (
                  <button
                    className="secondary"
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void send(
                        "/api/clans/requests/" + item.id,
                        { action: "cancel" },
                        "PATCH",
                      )
                    }
                  >
                    Talebi iptal et
                  </button>
                )}
              </article>
            ))}
          </section>
          {role !== "leader" && (
            <button
              className="clan-leave-button"
              type="button"
              disabled={Boolean(busy)}
              onClick={() => {
                if (window.confirm("Klandan ayrılmak istediğine emin misin?"))
                  void send("/api/clans/leave");
              }}
            >
              Klandan ayrıl
            </button>
          )}
        </section>
      )}
    </main>
  );
}
