"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Match = {
  recordId: string;
  matchId: string;
  roomId: string;
  score: number;
  rank: number;
  playerName: string;
  matchStartedAt: string;
  matchEndedAt: string | null;
  createdAt: string;
};

type ActivityEntry = {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: "success" | "failed";
  source: string | null;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  createdAt: string;
};

function activityLabel(action: string) {
  const labels: Record<string, string> = {
    "name.purchase": "Oyuncu adı satın alındı",
    "clan.update": "Klan bilgisi düzenlendi",
    "clan.image.update": "Klan görseli değiştirildi",
    "profile.update": "Profil düzenlendi",
    "profile.avatar.update": "Profil fotoğrafı değiştirildi",
    "skin.upload": "Skin yüklendi",
    "skin.equip": "Skin değiştirildi",
    "auth.login": "Giriş yapıldı",
    "auth.logout": "Çıkış yapıldı",
    "account.temporary.create": "Geçici hesap oluşturuldu",
    "account.temporary.disable": "Geçici hesap devre dışı bırakıldı",
  };
  return labels[action] ?? action.replaceAll(".", " ");
}

export default function MatchHistoryClient() {
  const [rows, setRows] = useState<Match[]>([]);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/matches", { cache: "no-store" }),
      fetch("/api/activity", { cache: "no-store" }),
    ])
      .then(async ([matchesResponse, activityResponse]) => {
        const [matchesData, activityData] = await Promise.all([
          matchesResponse.json().catch(() => null),
          activityResponse.json().catch(() => null),
        ]);
        if (!matchesResponse.ok)
          throw new Error(matchesData?.error ?? "Maç geçmişi alınamadı.");
        if (!activityResponse.ok)
          throw new Error(activityData?.error ?? "İşlem geçmişi alınamadı.");
        if (active) {
          setRows(matchesData.matches ?? []);
          setActivities(activityData.entries ?? []);
        }
      })
      .catch((error: unknown) => {
        if (active)
          setMessage(
            error instanceof Error
              ? error.message
              : "Geçmiş kayıtları alınamadı.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="records-shell">
      <header className="records-topbar">
        <Link href="/" className="market-brand">
          <span>A</span> AGARZ <small>MATCH HISTORY</small>
        </Link>
        <nav>
          <Link href="/">Lobby</Link>
          <Link href="/bestplayers">En iyi oyuncular</Link>
          <Link href="/profile">Profilim</Link>
        </nav>
      </header>
      <section className="records-hero">
        <p className="market-kicker">YOUR PERFORMANCE</p>
        <h1>Maç geçmişi</h1>
        <p>Hesabınla tamamladığın son maçlar ve sıralamalar.</p>
      </section>
      <section className="records-panel">
        <div className="records-panel-heading">
          <h2>Hesap işlem geçmişi</h2>
          <span>Son 50 kayıt</span>
        </div>
        {activities.map((entry) => (
          <article className="history-row" key={entry.id}>
            <div>
              <strong>{activityLabel(entry.action)}</strong>
              <small>{new Date(entry.createdAt).toLocaleString("tr-TR")}</small>
            </div>
            <span>
              {entry.targetType ? entry.targetType : "Hesap"}
              {entry.targetId ? " · " + entry.targetId : ""}
            </span>
            <span>
              {entry.outcome === "success" ? "Başarılı" : "Başarısız"}
            </span>
            {entry.beforeState || entry.afterState ? (
              <details>
                <summary>Değişiklik ayrıntısı</summary>
                {entry.beforeState && (
                  <pre>Önce: {JSON.stringify(entry.beforeState, null, 2)}</pre>
                )}
                {entry.afterState && (
                  <pre>Sonra: {JSON.stringify(entry.afterState, null, 2)}</pre>
                )}
              </details>
            ) : null}
          </article>
        ))}
        {!loading && !message && activities.length === 0 && (
          <p className="records-empty">
            Henüz kaydedilmiş bir hesap işlemi bulunmuyor.
          </p>
        )}
      </section>
      <section className="records-panel">
        {rows.map((match) => (
          <article className="history-row" key={match.recordId}>
            <div>
              <strong>{match.roomId.toUpperCase()}</strong>
              <small>
                {new Date(match.matchStartedAt).toLocaleString("tr-TR")}
              </small>
            </div>
            <b>#{match.rank}</b>
            <span>{match.score.toLocaleString("tr-TR")} skor</span>
          </article>
        ))}
        {loading && <p className="records-empty">Maç geçmişi yükleniyor...</p>}
        {!loading && message && (
          <p className="records-empty">
            {message} <Link href="/?auth=login">Giriş yap</Link>
          </p>
        )}
        {!loading && !message && !rows.length && (
          <p className="records-empty">Henüz tamamlanmış maçın bulunmuyor.</p>
        )}
      </section>
      <footer className="market-footer">
        AGARZ REPLICA · Kişisel maç geçmişi
      </footer>
    </main>
  );
}
