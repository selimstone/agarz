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
    <main className="agarz-records-page">
      <section className="agarz-records-content">
        <h1 className="agarz-records-title">Son Rekorlar</h1>
        {error && (
          <p className="agarz-records-state is-error" role="alert">
            {error}
          </p>
        )}
        {loading && (
          <p className="agarz-records-state">Rekorlar yükleniyor...</p>
        )}
        {!loading && !error && records.length === 0 && (
          <p className="agarz-records-state">Henüz rekor kaydı bulunmuyor.</p>
        )}
        {records.length > 0 && (
          <div className="agarz-records-table-wrapper">
            <table className="agarz-records-table">
              <thead>
                <tr>
                  <th>FFA</th>
                  <th>Rekor İsmi</th>
                  <th>Skor</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.roomId}>
                    <td className="agarz-records-room">
                      {record.roomId.toUpperCase()}
                    </td>
                    <td className="agarz-records-name">
                      {record.membershipNumber ? (
                        <Link href={"/home/" + record.membershipNumber}>
                          {record.recordTitle || record.playerName}
                        </Link>
                      ) : (
                        record.recordTitle || record.playerName
                      )}
                    </td>
                    <td className="agarz-records-score">
                      {record.score.toLocaleString("tr-TR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
