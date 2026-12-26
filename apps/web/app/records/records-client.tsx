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
          <span>Rekoru elinde tutan oyuncunun profiline git.</span>
        </div>
        {loading && (
          <p className="agarz-white-state">Rekor kayıtları yükleniyor...</p>
        )}
        {error && <p className="agarz-white-state error">{error}</p>}
        {!loading && !error && (
          <div className="agarz-record-list">
            {records.map((record) => (
              <Link
                key={record.roomId}
                href={"/home/" + record.membershipNumber}
                className="agarz-record-row"
              >
                <strong className="agarz-record-player">
                  {record.playerName}
                </strong>
              </Link>
            ))}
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
