"use client";

import { useEffect, useState } from "react";

type RecordEntry = {
  roomId: string;
  score: number;
  recordTitle: string;
  playerName: string;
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
        if (!response.ok) {
          throw new Error(data?.error ?? "Son rekorlar alınamadı.");
        }
        if (active) setRecords(data.records ?? []);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Son rekorlar alınamadı.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="agarz-ref-page agarz-ref-page--records">
      <div className="agarz-ref-container">
        <h1 className="agarz-ref-title">Son Rekorlar</h1>

        {loading && (
          <p className="agarz-ref-state" role="status">
            Rekor kayıtları yükleniyor...
          </p>
        )}
        {error && (
          <p className="agarz-ref-state is-error" role="alert">
            {error}
          </p>
        )}

        <div className="agarz-ref-records-wrap">
          <table className="agarz-ref-records">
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
                  <td className="agarz-ref-room">
                    {record.roomId.toUpperCase()}
                  </td>
                  <td className="agarz-ref-record-name">
                    {record.recordTitle || record.playerName}
                  </td>
                  <td className="agarz-ref-record-score">
                    {record.score.toLocaleString("tr-TR")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && !error && records.length === 0 && (
          <p className="agarz-ref-state">
            Henüz herkese açık bir rekor kaydı bulunmuyor.
          </p>
        )}
      </div>
    </main>
  );
}
