"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/lib/localized-link";

type MyReport = {
  id: string;
  category: string;
  details: string;
  status: "open" | "reviewing";
  createdAt: string;
  assignedModerator: {
    name: string;
    membershipNumber: number | null;
    roles: string[];
  } | null;
  matchId: string | null;
  roomId: string | null;
  evidenceUrl: string | null;
};

const categoryNames: Record<string, string> = {
  cheating: "Hile",
  harassment: "Oyuncuyu rahatsız etme",
  "inappropriate-name": "Uygunsuz oyuncu adı",
  bug: "Oyun hatası",
  other: "Diğer",
};

const statusNames: Record<MyReport["status"], string> = {
  open: "Açık",
  reviewing: "İnceleniyor",
};

const roleNames: Record<string, string> = {
  owner: "Kurucu",
  administrator: "Yönetici",
  moderator: "Moderatör",
  support: "Destek ekibi",
};

function date(value: string) {
  return new Date(value).toLocaleString("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  });
}

export default function MyReportsClient() {
  const [reports, setReports] = useState<MyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/reports", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Atanmış şikâyetlerin alınamadı.");
      setReports(data.reports ?? []);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Atanmış şikâyetlerin alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <main className="agarz-my-reports">
      <header className="agarz-my-reports-heading">
        <div>
          <span>OYUNCU DESTEK</span>
          <h1>Şikâyetlerim</h1>
          <p>
            Yalnızca bir yönetici veya moderatöre atanmış, henüz
            sonuçlandırılmamış şikâyetlerin burada görünür.
          </p>
        </div>
        <Link href="/" className="agarz-my-reports-back">
          Oyuna dön
        </Link>
      </header>

      {error ? (
        <p className="agarz-my-reports-error" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="agarz-my-reports-empty">Şikâyetlerin yükleniyor…</div>
      ) : reports.length ? (
        <div className="agarz-my-reports-list">
          {reports.map((report) => (
            <article className="agarz-my-report" key={report.id}>
              <div className="agarz-my-report-top">
                <div>
                  <span className="agarz-my-report-category">
                    {categoryNames[report.category] ?? "Diğer"}
                  </span>
                  <h2>{statusNames[report.status]}</h2>
                  <small>{date(report.createdAt)}</small>
                </div>
                <span
                  className={"agarz-my-report-status is-" + report.status}
                >
                  {statusNames[report.status]}
                </span>
              </div>
              <p>{report.details}</p>
              {report.assignedModerator ? (
                <div className="agarz-my-report-assignee">
                  <span>İlgilenen yetkili</span>
                  <strong>
                    {report.assignedModerator.name}
                    {report.assignedModerator.membershipNumber
                      ? " · #" + report.assignedModerator.membershipNumber
                      : ""}
                  </strong>
                  <small>
                    {report.assignedModerator.roles
                      .map((role) => roleNames[role] ?? "Yetkili")
                      .join(" · ")}
                  </small>
                </div>
              ) : null}
              <div className="agarz-my-report-links">
                {report.matchId ? (
                  <a
                    href={
                      "/tr/replays?matchId=" +
                      encodeURIComponent(report.matchId)
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Bağlı maçı izle
                    {report.roomId ? " · " + report.roomId.toUpperCase() : ""}
                  </a>
                ) : null}
                {report.evidenceUrl ? (
                  <a
                    href={report.evidenceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Kanıt bağlantısını aç
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="agarz-my-reports-empty">
          Şu anda sana atanmış, açık bir şikâyet bulunmuyor.
        </div>
      )}
    </main>
  );
}
