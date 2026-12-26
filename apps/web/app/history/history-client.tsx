"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type RoomRecord = {
  roomId: string;
  playerName: string | null;
  membershipNumber: number | null;
  avatarUrl: string | null;
  profileHidden: boolean;
  score: number | null;
  achievedAt: string | null;
};

export default function RecordsClient() {
  const [records, setRecords] = useState<RoomRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/records", { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error ?? "Rekorlar alınamadı.");
        if (active) {
          setRecords(data.records ?? []);
          setError("");
        }
      } catch (reason) {
        if (active)
          setError(
            reason instanceof Error ? reason.message : "Rekorlar alınamadı.",
          );
      } finally {
        if (active) setLoading(false);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <main className="white-data-page">
      <header className="white-data-header">
        <Link href="/" className="white-data-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/bestclans">En İyi Klanlar</Link>
          <Link href="/howtoplay">Nasıl Oynanır</Link>
          <Link href="/skins">Skin Galerisi</Link>
        </nav>
      </header>
      <section className="white-data-heading">
        <span>FFA SUNUCU REKORLARI</span>
        <h1>Son Rekorlar</h1>
        <p>
          Her sunucunun tamamlanmış maçlarda elde edilen en yüksek oyuncu skoru.
        </p>
      </section>
      {loading && <p className="white-data-state">Rekorlar yükleniyor...</p>}
      {!loading && error && <p className="white-data-state error">{error}</p>}
      {!loading && !error && (
        <section className="room-record-grid">
          {records.map((record) => (
            <article className="room-record-card" key={record.roomId}>
              <span className="room-record-label">
                {record.roomId.toUpperCase()}
              </span>
              {record.score === null ? (
                <p className="room-record-empty">
                  Bu sunucuda henüz rekor kaydı yok.
                </p>
              ) : (
                <>
                  <div className="room-record-player">
                    {record.avatarUrl ? (
                      <img
                        src={record.avatarUrl}
                        alt={record.playerName + " profil fotoğrafı"}
                      />
                    ) : (
                      <span>
                        {record.playerName
                          ?.slice(0, 1)
                          .toLocaleUpperCase("tr-TR")}
                      </span>
                    )}
                    <div>
                      {record.membershipNumber ? (
                        <Link href={"/home/" + record.membershipNumber}>
                          {record.playerName}
                        </Link>
                      ) : (
                        <strong>{record.playerName}</strong>
                      )}
                      <small>
                        {record.membershipNumber
                          ? "Üye #" + record.membershipNumber
                          : record.profileHidden
                            ? "Profil gizli"
                            : "Kayıtlı profil yok"}
                      </small>
                    </div>
                  </div>
                  <strong className="room-record-score">
                    {record.score.toLocaleString("tr-TR")}
                  </strong>
                  <small className="room-record-date">
                    {record.achievedAt
                      ? new Date(record.achievedAt).toLocaleDateString("tr-TR")
                      : ""}
                  </small>
                </>
              )}
            </article>
          ))}
        </section>
      )}
      <footer className="white-data-footer">
        AGARZ · Rekorlar 15 saniyede bir güncellenir.
      </footer>
    </main>
  );
}
