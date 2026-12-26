"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Health = {
  status: string;
  checkedAt: string;
  services: { database: string; gameServer: string; redis: string };
  gameDetails: {
    status?: string;
    rooms?: number;
    players?: number;
    metrics?: {
      activeWebSockets?: number;
      processRssMb?: number;
      tick?: {
        targetRate?: number;
        totalTicks?: number;
        latestProcessingMs?: number;
        maxProcessingMs?: number;
        latestLagMs?: number;
      };
      security?: {
        protocolViolations?: number;
        protocolDisconnects?: number;
        rateLimitDisconnects?: number;
        replayedSequences?: number;
        invalidPayloads?: number;
        observerWriteAttempts?: number;
      };
    };
  } | null;
};

export default function HealthClient() {
  const [health, setHealth] = useState<Health | null>(null);
  const [message, setMessage] = useState("Servis durumu kontrol ediliyor...");
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (data) setHealth(data);
      setMessage(
        response.ok
          ? "Servis kontrolleri tamamlandı."
          : "Bir veya daha fazla servis erişilemiyor.",
      );
    } catch {
      setMessage("Sağlık kontrolü çalıştırılamadı.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function statusLabel(value: string) {
    if (value === "ok") return "Çalışıyor";
    if (value === "configured-not-integrated")
      return "Tanımlı · Uygulama entegrasyonu yok";
    if (value === "not-configured") return "Tanımlanmamış";
    if (value === "unavailable") return "Bağlantı yok";
    return "Erişilemiyor";
  }

  return (
    <main className="records-shell">
      <header className="records-topbar">
        <Link href="/" className="market-brand">
          <span>A</span> AGARZ <small>HEALTH</small>
        </Link>
        <nav>
          <Link href="/">Lobby</Link>
        </nav>
      </header>
      <section className="records-hero">
        <p className="market-kicker">SYSTEM STATUS</p>
        <h1>Sağlık kontrolü</h1>
        <p>PostgreSQL, oyun sunucusu ve altyapı durumları.</p>
      </section>
      <section className="health-panel">
        {health &&
          Object.entries(health.services).map(([key, value]) => (
            <article key={key}>
              <div>
                <strong>
                  {key === "database"
                    ? "PostgreSQL"
                    : key === "gameServer"
                      ? "Oyun sunucusu"
                      : "Redis"}
                </strong>
                <small>
                  {key === "redis"
                    ? "Şu anda uygulama tarafından kullanılmıyor."
                    : "Son kontrol edilen servis."}
                </small>
              </div>
              <span
                className={value === "ok" ? "health-good" : "health-neutral"}
              >
                {statusLabel(value)}
              </span>
            </article>
          ))}
        {health?.gameDetails && (
          <article>
            <div>
              <strong>Oyun odaları</strong>
              <small>Aktif odalar ve bağlı oyuncular</small>
            </div>
            <span>
              {health.gameDetails.rooms ?? 0} oda ·{" "}
              {health.gameDetails.players ?? 0} oyuncu
            </span>
          </article>
        )}
        {health?.gameDetails?.metrics && (
          <>
            <article>
              <div>
                <strong>Canlı çalışma metrikleri</strong>
                <small>
                  WebSocket bağlantıları · process belleği · oyun döngüsü
                </small>
              </div>
              <span>
                {health.gameDetails.metrics.activeWebSockets ?? 0} bağlantı ·{" "}
                {health.gameDetails.metrics.processRssMb ?? 0} MB RAM ·{" "}
                {health.gameDetails.metrics.tick?.latestProcessingMs ?? 0}{" "}
                ms/tick
              </span>
            </article>
            <article>
              <div>
                <strong>Güvenlik sayaçları</strong>
                <small>
                  Bu sunucu süreci başladıktan sonraki protokol olayları
                </small>
              </div>
              <span>
                {health.gameDetails.metrics.security?.protocolViolations ?? 0}{" "}
                ihlal ·{" "}
                {health.gameDetails.metrics.security?.rateLimitDisconnects ?? 0}{" "}
                hız kesme ·{" "}
                {health.gameDetails.metrics.security?.replayedSequences ?? 0}{" "}
                tekrar sıra
              </span>
            </article>
          </>
        )}
        <div className="health-footer">
          <span>
            {message}
            {health?.checkedAt
              ? " · " + new Date(health.checkedAt).toLocaleString("tr-TR")
              : ""}
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
          >
            {loading ? "Kontrol ediliyor..." : "Yeniden kontrol et"}
          </button>
        </div>
      </section>
      <footer className="market-footer">
        AGARZ REPLICA · Canlı servis kontrolü
      </footer>
    </main>
  );
}
