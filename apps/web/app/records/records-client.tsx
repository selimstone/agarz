"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
type RecordEntry = {
  roomId: string;
  score: number;
  createdAt: string;
  playerName: string;
  membershipNumber: number | null;
  avatarUrl: string | null;
  isPublic: boolean;
};
const rooms = ["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"];
export default function RecordsClient() {
  const [records, setRecords] = useState<RecordEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/records", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok) throw new Error(d?.error ?? "Son rekorlar alınamadı.");
        if (active) setRecords(d.records ?? []);
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "Son rekorlar alınamadı.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="agarz-white-page">
      <header className="agarz-white-header">
        <Link href="/" className="agarz-white-brand">
          AGARZ
        </Link>
        <nav>
          <Link href="/">Ana Sayfa</Link>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/howtoplay">Nasıl Oynanır</Link>
        </nav>
      </header>
      <section className="agarz-white-content">
        <div className="agarz-white-heading">
          <p>FFA SUNUCULARININ TARİHİ REKORLARI</p>
          <h1>Son Rekorlar</h1>
          <span>
            Her sunucuda kaydedilmiş en yüksek oyuncu skoru gösterilir.
          </span>
        </div>
        {loading && (
          <p className="agarz-white-state">Rekor kayıtları yükleniyor...</p>
        )}
        {error && <p className="agarz-white-state error">{error}</p>}
        {!loading && !error && (
          <div className="agarz-record-list">
            {rooms.map((room) => {
              const e = records.find((x) => x.roomId === room);
              return (
                <article className="agarz-record-row" key={room}>
                  <div className="agarz-record-room">{room.toUpperCase()}</div>
                  {e ? (
                    <>
                      {e.membershipNumber ? (
                        <Link
                          href={"/home/" + e.membershipNumber}
                          className="agarz-record-player"
                        >
                          <span className="agarz-record-avatar">
                            {e.avatarUrl ? (
                              <img src={e.avatarUrl} alt="" />
                            ) : (
                              e.playerName.slice(0, 1)
                            )}
                          </span>
                          <span>
                            <strong>{e.playerName}</strong>
                            <small>Üye #{e.membershipNumber}</small>
                          </span>
                        </Link>
                      ) : (
                        <div className="agarz-record-player">
                          <span className="agarz-record-avatar">?</span>
                          <span>
                            <strong>Gizli oyuncu</strong>
                            <small>Profil gizli</small>
                          </span>
                        </div>
                      )}
                      <strong className="agarz-record-score">
                        {e.score.toLocaleString("tr-TR")} skor
                      </strong>
                      <time>
                        {new Date(e.createdAt).toLocaleDateString("tr-TR")}
                      </time>
                    </>
                  ) : (
                    <p className="agarz-record-no-data">
                      Bu sunucuda henüz rekor kaydı bulunmuyor.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
      <footer className="agarz-white-footer">
        <span>© 2026 AGARZ</span>
        <span>Her oda için en yüksek gerçek maç skoru.</span>
      </footer>
    </main>
  );
}
