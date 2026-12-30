"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/lib/localized-link";

type MyReport = {
  id: string;
  category: string;
  details: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  createdAt: string;
  matchId: string | null;
  roomId: string | null;
  evidenceUrl: string | null;
  appeal: { message: string; createdAt: string } | null;
};

const statusNames: Record<MyReport["status"], string> = {
  open: "Açık",
  reviewing: "İnceleniyor",
  resolved: "Çözüldü",
  dismissed: "Reddedildi",
};

export default function MyReportsClient() {
  const [reports, setReports] = useState<MyReport[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/reports", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Rapor geçmişi alınamadı.");
      setReports(data.reports ?? []);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Rapor geçmişi alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function appeal(report: MyReport) {
    const message = (drafts[report.id] ?? "").trim();
    if (message.length < 10) {
      setError("İtiraz açıklaması en az 10 karakter olmalı.");
      return;
    }
    setBusy(report.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        "/api/reports/" + report.id + "/appeal",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "İtiraz gönderilemedi.");
      setNotice("İtirazın moderasyon ekibine iletildi.");
      setDrafts((current) => ({ ...current, [report.id]: "" }));
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "İtiraz gönderilemedi.",
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="agarz-my-reports">
      <header className="agarz-my-reports-heading">
        <div>
          <span>OYUNCU DESTEK</span>
          <h1>Raporlarım</h1>
          <p>Gönderdiğin raporların durumunu takip edebilir ve karara itiraz edebilirsin.</p>
        </div>
        <Link href="/" className="agarz-my-reports-back">Oyuna dön</Link>
      </header>

      {notice ? <p className="agarz-my-reports-notice">{notice}</p> : null}
      {error ? <p className="agarz-my-reports-error" role="alert">{error}</p> : null}

      {loading ? (
        <div className="agarz-my-reports-empty">Raporların yükleniyor…</div>
      ) : reports.length ? (
        <div className="agarz-my-reports-list">
          {reports.map((report) => (
            <article className="agarz-my-report" key={report.id}>
              <div className="agarz-my-report-top">
                <div>
                  <span className="agarz-my-report-category">{report.category}</span>
                  <h2>{statusNames[report.status]}</h2>
                  <small>{new Date(report.createdAt).toLocaleString("tr-TR")}</small>
                </div>
                <span className={"agarz-my-report-status is-" + report.status}>
                  {statusNames[report.status]}
                </span>
              </div>
              <p>{report.details}</p>
              <div className="agarz-my-report-links">
                {report.matchId ? (
                  <a
                    href={"/tr/replays?matchId=" + encodeURIComponent(report.matchId)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Bağlı maçı izle{report.roomId ? " · " + report.roomId.toUpperCase() : ""}
                  </a>
                ) : null}
                {report.evidenceUrl ? (
                  <a href={report.evidenceUrl} target="_blank" rel="noreferrer">
                    Kanıt bağlantısını aç
                  </a>
                ) : null}
              </div>
              {report.appeal ? (
                <div className="agarz-my-report-appeal">
                  <strong>İtiraz gönderildi</strong>
                  <p>{report.appeal.message}</p>
                  <small>{new Date(report.appeal.createdAt).toLocaleString("tr-TR")}</small>
                </div>
              ) : report.status === "resolved" || report.status === "dismissed" ? (
                <div className="agarz-my-report-appeal-form">
                  <strong>Karara itiraz et</strong>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={drafts[report.id] ?? ""}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [report.id]: event.target.value,
                      }))
                    }
                    placeholder="Karara neden itiraz ettiğini açıkla."
                  />
                  <button
                    type="button"
                    onClick={() => void appeal(report)}
                    disabled={busy === report.id || (drafts[report.id] ?? "").trim().length < 10}
                  >
                    {busy === report.id ? "Gönderiliyor…" : "İtiraz gönder"}
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <div className="agarz-my-reports-empty">
          Henüz gönderdiğin bir rapor bulunmuyor.
        </div>
      )}
    </main>
  );
}
