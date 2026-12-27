"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Network, RefreshCw, Server, Users } from "lucide-react";

type ServerStatus = {
  id: string;
  url: string;
  status: "online" | "degraded" | "offline";
  latencyMs: number;
  uptimeSeconds: number | null;
  startedAt: string | null;
  rooms: number | null;
  players: number | null;
  ffaEnabled: boolean;
  availableRooms: string[];
  roomStats: Array<{
    roomId: string;
    status: string;
    players: number;
    observers: number;
  }>;
  redis: string;
  instanceId: string | null;
};
function formatNumber(value: number | null | undefined) {
  return typeof value === "number" ? value.toLocaleString("tr-TR") : "—";
}

function duration(seconds: number | null) {
  if (seconds === null) return "Bilinmiyor";
  const value = Math.max(0, seconds);
  const days = Math.floor(value / 86400);
  const hours = Math.floor((value % 86400) / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  return [days ? days + "g" : null, hours ? hours + "s" : null, minutes + "d"]
    .filter(Boolean)
    .join(" ");
}
export default function AdminServers() {
  const [servers, setServers] = useState<ServerStatus[]>([]);
  const [configured, setConfigured] = useState(false);
  const [checkedAt, setCheckedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/servers", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Sunucu durumları alınamadı.");
      setServers(data.servers ?? []);
      setConfigured(Boolean(data.configured));
      setCheckedAt(data.checkedAt ?? "");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sunucu durumları alınamadı.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const totalPlayers = servers.reduce(
    (sum, server) => sum + (server.players ?? 0),
    0,
  );
  const totalRooms = servers.reduce(
    (sum, server) => sum + (server.rooms ?? 0),
    0,
  );
  const onlineServers = servers.filter(
    (server) => server.status === "online",
  ).length;

  return (
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">ALTYAPI GÖZETİMİ</span>
          <h1>Sunucu sağlığı</h1>
          <p>
            Gerçek health yanıtlarını, gecikmeyi, Redis bağlantısını ve oda
            doluluklarını takip et.
          </p>
        </div>
        <button
          className="ac-button ac-button-secondary"
          type="button"
          onClick={() => {
            setLoading(true);
            void refresh();
          }}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? "ac-spin" : ""} /> Yenile
        </button>
      </div>

      {error && (
        <div className="ac-feedback is-error" role="status">
          <span>{error}</span>
        </div>
      )}
      {!configured && (
        <div className="ac-feedback is-error" role="status">
          <span>
            Sunucu adresi yapılandırılmamış. GAME_SERVER_PUBLIC_URL veya
            GAME_SERVER_HEALTH_URLS değişkenlerini kontrol et.
          </span>
        </div>
      )}

      <section className="ac-stat-grid">
        <article className="ac-stat-card">
          <span className="ac-stat-icon green">
            <Server size={18} />
          </span>
          <div>
            <small>Çevrimiçi sunucu</small>
            <strong>
              {formatNumber(onlineServers)} / {formatNumber(servers.length)}
            </strong>
          </div>
        </article>
        <article className="ac-stat-card">
          <span className="ac-stat-icon blue">
            <Users size={18} />
          </span>
          <div>
            <small>Canlı oyuncu</small>
            <strong>{formatNumber(totalPlayers)}</strong>
          </div>
        </article>
        <article className="ac-stat-card">
          <span className="ac-stat-icon amber">
            <Network size={18} />
          </span>
          <div>
            <small>Aktif oda</small>
            <strong>{formatNumber(totalRooms)}</strong>
          </div>
        </article>
        <article className="ac-stat-card">
          <span className="ac-stat-icon blue">
            <Activity size={18} />
          </span>
          <div>
            <small>Son kontrol</small>
            <strong>
              {checkedAt
                ? new Date(checkedAt).toLocaleTimeString("tr-TR")
                : "—"}
            </strong>
          </div>
        </article>
      </section>

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">SUNUCU ÖRNEKLERİ</span>
            <h2>Bağlantı durumu</h2>
            <p>Veriler otomatik olarak 15 saniyede bir yenilenir.</p>
          </div>
          <span className="ac-count">{servers.length} örnek</span>
        </div>
        <div className="ac-server-grid">
          {servers.map((server) => (
            <article className="ac-server-card" key={server.id}>
              <header>
                <div className="ac-server-mark">
                  <Server size={18} />
                </div>
                <div className="ac-server-title">
                  <strong>{server.url}</strong>
                  <small>
                    {server.instanceId ?? "Instance kimliği bulunamadı"}
                  </small>
                </div>
                <span
                  className={
                    "ac-state-pill " +
                    (server.status === "online"
                      ? "is-good"
                      : server.status === "degraded"
                        ? "is-warning"
                        : "is-danger")
                  }
                >
                  {server.status === "online"
                    ? "Çevrimiçi"
                    : server.status === "degraded"
                      ? "Sorunlu"
                      : "Çevrimdışı"}
                </span>
              </header>
              <div className="ac-server-metrics">
                <div>
                  <strong>{duration(server.uptimeSeconds)}</strong>
                  <small>Çalışma süresi</small>
                </div>
                <div>
                  <strong>{formatNumber(server.latencyMs)} ms</strong>
                  <small>Yanıt süresi</small>
                </div>
                <div>
                  <strong>{formatNumber(server.rooms)}</strong>
                  <small>Oda</small>
                </div>
                <div>
                  <strong>{formatNumber(server.players)}</strong>
                  <small>Oyuncu</small>
                </div>
              </div>
              <div className="ac-server-details">
                <span>
                  FFA <b>{server.ffaEnabled ? "Açık" : "Kapalı"}</b>
                </span>
                <span>
                  Redis <b>{server.redis}</b>
                </span>
                <span>
                  Başlangıç{" "}
                  <b>
                    {server.startedAt
                      ? new Date(server.startedAt).toLocaleString("tr-TR")
                      : "—"}
                  </b>
                </span>
              </div>
              <div className="ac-server-rooms">
                <strong>Oda durumu</strong>
                {server.roomStats.length ? (
                  server.roomStats.map((room) => (
                    <div className="ac-server-room" key={room.roomId}>
                      <span
                        className={room.status === "active" ? "is-active" : ""}
                      >
                        {room.roomId.toUpperCase()}
                      </span>
                      <small>
                        {room.status === "active"
                          ? "Aktif"
                          : room.status === "disabled"
                            ? "Kapalı"
                            : "Hazır"}
                      </small>
                      <b>{room.players} oyuncu</b>
                      <small>{room.observers} izleyici</small>
                    </div>
                  ))
                ) : (
                  <p>Bu sunucuda listelenecek oda bulunamadı.</p>
                )}
              </div>
            </article>
          ))}
          {configured && !servers.length && (
            <div className="ac-empty-state">
              <Server size={25} />
              <strong>Sunucu verisi alınamadı</strong>
              <p>
                {loading
                  ? "Health endpoint kontrol ediliyor."
                  : "Sunucular yanıt verdiğinde burada görüntülenecek."}
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
