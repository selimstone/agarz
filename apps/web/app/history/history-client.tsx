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
  metadata: Record<string, unknown>;
  createdAt: string;
};

function activityLabel(action: string) {
  const labels: Record<string, string> = {
    "name.purchase": "Oyuncu adı satın alındı",
    "name.activate": "Kayıtlı oyuncu adı etkinleştirildi",
    "wallet.gold.credit": "Gold bakiyesine ekleme yapıldı",
    "wallet.gold.debit": "Gold harcandı",
    "wallet.gold.adjustment": "Gold bakiyesi düzeltildi",
    "admin.temporary_account.create": "Yönetici geçici hesap oluşturdu",
    "admin.temporary_account.disable": "Yönetici geçici hesabı kapattı",
    "admin.user.ban": "Yönetici hesap kısıtlaması uyguladı",
    "clan.create": "Klan oluşturuldu",
    "clan.join_request": "Klana katılma talebi gönderildi",
    "clan.join.accept": "Klan katılımı onaylandı",
    "clan.join.reject": "Klan katılımı reddedildi",
    "clan.join.cancel": "Klan katılım talebi iptal edildi",
    "clan.leave": "Klandan ayrılındı",
    "clan.disband": "Klan dağıtıldı",
    "clan.member.role.update": "Klan üye yetkisi değiştirildi",
    "clan.member.remove": "Klan üyesi çıkarıldı",
    "clan.update": "Klan bilgisi düzenlendi",
    "clan.image.update": "Klan görseli değiştirildi",
    "profile.update": "Profil düzenlendi",
    "profile.avatar.update": "Profil fotoğrafı değiştirildi",
    "skin.upload": "Skin yüklendi",
    "skin.equip": "Skin değiştirildi",
    "skin.unequip": "Skin çıkarıldı",
    "skin.rename": "Skin adı değiştirildi",
    "skin.delete": "Skin silindi",
    "skin.purchase": "Skin Gold ile satın alındı",
    "team.create": "Takım oluşturuldu",
    "team.join": "Takıma katılındı",
    "team.leave": "Takımdan ayrılındı",
    "tournament.join": "Turnuvaya kayıt olundu",
    "report.create": "Destek/ihlal raporu oluşturuldu",
    "clan.leadership.transfer": "Klan liderliği devredildi",
    "auth.login": "Giriş yapıldı",
    "auth.logout": "Çıkış yapıldı",
    "account.temporary.create": "Geçici hesap oluşturuldu",
    "account.temporary.disable": "Geçici hesap devre dışı bırakıldı",
  };
  return labels[action] ?? action.replaceAll(".", " ").replaceAll("_", " ");
}

export default function MatchHistoryClient() {
  const [rows, setRows] = useState<Match[]>([]);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [activityOffset, setActivityOffset] = useState(0);
  const [activityHasMore, setActivityHasMore] = useState(false);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityMessage, setActivityMessage] = useState("");
  const activityLimit = 50;

  useEffect(() => {
    let active = true;
    fetch("/api/matches", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Maç geçmişi alınamadı.");
        if (active) setRows(data.matches ?? []);
      })
      .catch((error: unknown) => {
        if (active)
          setMessage(
            error instanceof Error ? error.message : "Maç geçmişi alınamadı.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setActivityLoading(true);
    setActivityMessage("");
    fetch(
      `/api/activity?limit=${activityLimit}&offset=${activityOffset}`,
      { cache: "no-store" },
    )
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "İşlem geçmişi alınamadı.");
        if (active) {
          setActivities(data.entries ?? []);
          setActivityHasMore(Boolean(data.hasMore));
        }
      })
      .catch((error: unknown) => {
        if (active)
          setActivityMessage(
            error instanceof Error
              ? error.message
              : "İşlem geçmişi alınamadı.",
          );
      })
      .finally(() => {
        if (active) setActivityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activityLimit, activityOffset]);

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
          <span>
            {activityOffset + 1}–{activityOffset + activities.length} kayıt
          </span>
        </div>
        <div className="history-pagination">
          <button
            type="button"
            disabled={activityLoading || activityOffset === 0}
            onClick={() =>
              setActivityOffset((offset) =>
                Math.max(0, offset - activityLimit),
              )
            }
          >
            Önceki
          </button>
          <span>
            {activityLoading ? "Yükleniyor..." : "Sayfa " + (activityOffset / activityLimit + 1)}
          </span>
          <button
            type="button"
            disabled={activityLoading || !activityHasMore}
            onClick={() =>
              setActivityOffset((offset) => offset + activityLimit)
            }
          >
            Sonraki
          </button>
        </div>
        {activityMessage && (
          <p className="records-empty" role="alert">{activityMessage}</p>
        )}
        {activities.map((entry) => (
          <article className="history-row" key={entry.id}>
            <div>
              <strong>{activityLabel(entry.action)}</strong>
              <small>
                {new Date(entry.createdAt).toLocaleString("tr-TR")}
                {entry.source ? " · " + entry.source : ""}
              </small>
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
                {Object.keys(entry.metadata ?? {}).length > 0 && (
                  <pre>
                    Ek bilgiler: {JSON.stringify(entry.metadata, null, 2)}
                  </pre>
                )}
              </details>
            ) : null}
          </article>
        ))}
        {!activityLoading && !activityMessage && activities.length === 0 && (
          <p className="records-empty">
            Henüz kaydedilmiş bir hesap işlemi bulunmuyor.
          </p>
        )}
        {activities.length > 0 && (
          <div className="history-pagination">
            <button
              type="button"
              disabled={activityLoading || activityOffset === 0}
              onClick={() =>
                setActivityOffset((offset) =>
                  Math.max(0, offset - activityLimit),
                )
              }
            >
              Önceki sayfa
            </button>
            <button
              type="button"
              disabled={activityLoading || !activityHasMore}
              onClick={() =>
                setActivityOffset((offset) => offset + activityLimit)
              }
            >
              Sonraki sayfa
            </button>
          </div>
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
