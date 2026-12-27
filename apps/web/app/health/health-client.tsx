"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/lib/localized-link";

type Health = {
  status: string;
  checkedAt: string;
  services: { database: string; gameServer: string; redis: string };
  gameDetails: { status?: string; rooms?: number; players?: number } | null;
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
    if (value === "not-checked") return "Kontrol edilmedi";
    if (value === "unavailable") return "Bağlantı yok";
    if (value === "unreachable")
      return "Server aktif değil. FFA'lar çalışmıyor.";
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
