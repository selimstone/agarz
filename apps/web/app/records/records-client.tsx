"use client";

import { useEffect, useState } from "react";
import Link from "@/lib/localized-link";

type RecordEntry = {
  roomId: string;
  score: number;
  recordTitle: string;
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
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Son rekorlar alınamadı.");
        if (active) setRecords(data.records ?? []);
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Son rekorlar alınamadı.",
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
    <main className="agarz-white-page agarz-shared-redesign agarz-last-records-redesign">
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
          <p>FFA SUNUCULARININ GÜNCEL REKORLARI</p>
          <h1>Son Rekorlar</h1>
          <span>
            Her oyun modunun güncel rekoru ve onu elinde tutan oyuncu.
          </span>
        </div>
        {loading && (
          <p className="agarz-white-state">Rekor kayıtları yükleniyor...</p>
        )}
        {error && <p className="agarz-white-state error">{error}</p>}
        <div className="agarz-record-list">
          {records.map((record) =>
            record.membershipNumber ? (
              <Link
                className="agarz-record-row"
                key={record.roomId}
                href={"/home/" + record.membershipNumber}
                aria-label={
                  record.roomId.toUpperCase() +
                  " " +
                  record.recordTitle +
                  " rekoru, oyuncu profiline git"
                }
              >
                <strong className="agarz-record-room">
                  {record.roomId.toUpperCase()}
                </strong>
                <span className="agarz-record-player">
                  {record.recordTitle}
                </span>
                <span>[home/{record.membershipNumber}]</span>
                <strong className="agarz-record-score">
                  Alınan skor: {record.score.toLocaleString("tr-TR")}
                </strong>
              </Link>
            ) : null,
          )}
          {!loading && !error && records.length === 0 && (
            <p className="agarz-white-state">
              Henüz herkese açık bir rekor kaydı bulunmuyor.
            </p>
          )}
        </div>
      </section>
      <footer className="agarz-white-footer">
        <span>© 2026 AGARZ</span>
        <span>Her FFA odasının en yüksek doğrulanmış oyuncu skoru.</span>
      </footer>
    </main>
  );
}
