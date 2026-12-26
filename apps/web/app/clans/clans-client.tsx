"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Member = {
  clanId: string;
  userId: string;
  publicName: string;
  role: "leader" | "officer" | "member";
};
type Clan = {
  id: string;
  name: string;
  tag: string;
  ownerUserId: string;
  ownerName: string;
  memberCount: number;
  members: Member[];
  createdAt: string;
};
type TopClan = {
  clanId: string;
  name: string;
  tag: string;
  memberCount: number;
  totalScore: number;
  matchesPlayed: number;
  rank: number;
};

export default function ClansClient() {
  const [clans, setClans] = useState<Clan[]>([]);
  const [topClans, setTopClans] = useState<TopClan[]>([]);
  const [myMembership, setMyMembership] = useState<Member | null>(null);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [joinTag, setJoinTag] = useState("");
  const [newLeader, setNewLeader] = useState("");
  const [message, setMessage] = useState("Klanlar yükleniyor...");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/clans", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Klanlar yüklenemedi.");
      setClans(data.clans ?? []);
      setTopClans(data.topClans ?? []);
      setMyMembership(data.myMembership ?? null);
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Klan listesi yüklenemedi.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function mutate(url: string, method: "POST" = "POST", body?: unknown) {
    setBusy(true);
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
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Klan işlemi başarısız.");
      setMessage("İşlem başarıyla tamamlandı.");
      await refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Klan işlemi başarısız.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function createClan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await mutate("/api/clans/create", "POST", { name, tag });
    setName("");
    setTag("");
  }

  async function joinClan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await mutate("/api/clans/join", "POST", { tag: joinTag });
    setJoinTag("");
  }

  const myClan = myMembership
    ? (clans.find((clan) => clan.id === myMembership.clanId) ?? null)
    : null;
  const canTransfer = myMembership?.role === "leader";

  return (
    <main className="clan-shell">
      <header className="clan-topbar">
        <Link href="/" className="market-brand">
          <span>A</span> AGARZ <small>CLANS</small>
        </Link>
        <nav>
          <Link href="/play">Arena</Link>
          <Link href="/teams">Teams</Link>
          <Link href="/market">Skin Market</Link>
          <Link href="/">Ana sayfa</Link>
        </nav>
      </header>
      <section className="clan-hero">
        <p className="market-kicker">TEAM UP · GROW TOGETHER</p>
        <h1>Klanlar</h1>
        <p>
          Oyuncularını bir araya getir, etiketini arenada göster ve takımınla
          büyü.
        </p>
      </section>
      {message && (
        <p className="clan-message" role="status">
          {message}
          {message.includes("giriş") && (
            <Link href="/account">Giriş yap →</Link>
          )}
        </p>
      )}

      {myClan ? (
        <section className="clan-my-panel">
          <div className="clan-my-heading">
            <div>
              <small>KLANA ÜYESİN</small>
              <h2>
                {myClan.name} <span>[{myClan.tag}]</span>
              </h2>
              <p>
                {myClan.memberCount} / 50 üye · Rolün: {myMembership?.role}
              </p>
            </div>
            <strong>{myClan.tag}</strong>
          </div>
          <div className="clan-member-grid">
            {myClan.members.map((member) => (
              <div key={member.userId}>
                <span>{member.publicName}</span>
                <small>
                  {member.role === "leader"
                    ? "Lider"
                    : member.role === "officer"
                      ? "Subay"
                      : "Üye"}
                </small>
              </div>
            ))}
          </div>
          {canTransfer && (
            <form
              className="clan-inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                void mutate("/api/clans/transfer", "POST", {
                  newLeaderUserId: newLeader,
                });
                setNewLeader("");
              }}
            >
              <label htmlFor="clan-new-leader">Liderliği devret</label>
              <select
                id="clan-new-leader"
                value={newLeader}
                onChange={(event) => setNewLeader(event.target.value)}
                required
              >
                <option value="">Yeni lider seç</option>
                {myClan.members
                  .filter((member) => member.userId !== myMembership?.userId)
                  .map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.publicName}
                    </option>
                  ))}
              </select>
              <button type="submit" disabled={busy || !newLeader}>
                Devret
              </button>
            </form>
          )}
          <div className="clan-danger-actions">
            {!canTransfer && (
              <button
                type="button"
                onClick={() => void mutate("/api/clans/leave")}
                disabled={busy}
              >
                Klandan ayrıl
              </button>
            )}
            {canTransfer && (
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      "Bu klan ve üyelikleri kalıcı olarak silinsin mi?",
                    )
                  )
                    void mutate("/api/clans/disband");
                }}
                disabled={busy}
              >
                Klanı dağıt
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="clan-action-grid">
          <form className="clan-panel" onSubmit={createClan}>
            <h2>Klan oluştur</h2>
            <p>
              Yeni bir topluluk kur. Etiketin arenada adının yanında görünür.
            </p>
            <label htmlFor="new-clan-name">Klan adı</label>
            <input
              id="new-clan-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={3}
              maxLength={48}
              required
              placeholder="Klan adı"
            />
            <label htmlFor="new-clan-tag">Klan etiketi</label>
            <input
              id="new-clan-tag"
              value={tag}
              onChange={(event) => setTag(event.target.value.toUpperCase())}
              minLength={2}
              maxLength={6}
              pattern="[A-Za-z0-9]{2,6}"
              required
              placeholder="TAG"
            />
            <button type="submit" disabled={busy}>
              Klanı oluştur
            </button>
          </form>
          <form className="clan-panel" onSubmit={joinClan}>
            <h2>Klana katıl</h2>
            <p>Katılmak istediğin klanın kısa etiketini yaz.</p>
            <label htmlFor="join-clan-tag">Klan etiketi</label>
            <input
              id="join-clan-tag"
              value={joinTag}
              onChange={(event) => setJoinTag(event.target.value.toUpperCase())}
              minLength={2}
              maxLength={6}
              required
              placeholder="TAG"
            />
            <button type="submit" disabled={busy}>
              Katıl
            </button>
          </form>
        </section>
      )}

      <section className="clan-top-rankings">
        <div>
          <h2>En iyi klanlar</h2>
          <p>
            Üyelerin tamamlanmış maçlardaki toplam kayıtlı puanına göre
            sıralama.
          </p>
        </div>
        <div className="clan-ranking-list">
          {topClans.map((clan) => (
            <article key={clan.clanId}>
              <b>#{clan.rank}</b>
              <strong>
                [{clan.tag}] {clan.name}
              </strong>
              <span>{clan.totalScore.toLocaleString("tr-TR")} puan</span>
              <small>
                {clan.memberCount} üye · {clan.matchesPlayed} maç
              </small>
            </article>
          ))}
          {!topClans.length && (
            <p className="clan-empty">
              Tamamlanmış maçlar kaydedildikçe klan sıralaması oluşacak.
            </p>
          )}
        </div>
      </section>
      <section className="clan-directory">
        <div className="clan-directory-head">
          <div>
            <h2>Topluluk klanları</h2>
            <p>Son oluşturulan klanlar ve üyeleri.</p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
          >
            Yenile
          </button>
        </div>
        <div className="clan-list">
          {clans.map((clan) => (
            <article className="clan-card" key={clan.id}>
              <div className="clan-tag">{clan.tag}</div>
              <div className="clan-card-main">
                <h3>{clan.name}</h3>
                <p>
                  Lider: {clan.ownerName} · {clan.memberCount}/50 üye
                </p>
                <small>
                  {clan.members.map((member) => member.publicName).join(" · ")}
                </small>
              </div>
              {!myMembership && (
                <button
                  type="button"
                  onClick={() => {
                    setJoinTag(clan.tag);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  disabled={busy}
                >
                  Etiketi kullan
                </button>
              )}
            </article>
          ))}
          {!clans.length && !loading && (
            <p className="clan-empty">
              Henüz klan kurulmamış. İlk klanı sen oluştur.
            </p>
          )}
        </div>
      </section>
      <footer className="market-footer">
        AGARZ REPLICA · Oyuncu toplulukları · Resmî AgarZ ürünü değildir.
      </footer>
    </main>
  );
}
