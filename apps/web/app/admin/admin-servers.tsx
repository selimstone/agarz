"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Server } from "lucide-react";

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
  return (
    <section className="admin-section admin-server-section" id="servers">
      <div className="admin-section-title">
        <div>
          <h2>FFA Server Yönetimi</h2>
          <p>
            Sunucunun gerçek /health durumu, oda dolulukları ve FFA bağlantı
            kontrolü. Bilgiler 15 saniyede bir yenilenir.
          </p>
          <a href="/admin/settings" className="admin-action-link">
            FFA erişimini aç / kapat →
          </a>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void refresh();
          }}
          disabled={loading}
        >
          <RefreshCw size={14} /> Yenile
        </button>
      </div>
      {error && <p className="admin-message denied">{error}</p>}
      {!configured && (
        <p className="admin-empty">
          Sunucu adresi yapılandırılmamış. GAME_SERVER_PUBLIC_URL veya
          GAME_SERVER_HEALTH_URLS eklenmeli.
        </p>
      )}
      {configured && !servers.length && (
        <p className="admin-empty">
          {loading ? "Sunucu kontrol ediliyor..." : "Sunucu verisi alınamadı."}
        </p>
      )}
      <div className="admin-server-grid">
        {servers.map((server) => (
          <article className="admin-server-card" key={server.id}>
            <div className="admin-server-heading">
              <Server size={18} />
              <strong>{server.url}</strong>
              <span className={"admin-server-state " + server.status}>
                {server.status === "online"
                  ? "Çevrimiçi"
                  : server.status === "degraded"
                    ? "Sorunlu"
                    : "Çevrimdışı"}
              </span>
            </div>
            <div className="admin-server-metrics">
              <div>
                <b>{duration(server.uptimeSeconds)}</b>
                <small>Çalışma süresi</small>
              </div>
              <div>
                <b>{server.latencyMs} ms</b>
                <small>Yanıt süresi</small>
              </div>
              <div>
                <b>{server.rooms ?? "—"}</b>
                <small>Aktif oda</small>
              </div>
              <div>
                <b>{server.players ?? "—"}</b>
                <small>Oyuncu</small>
              </div>
            </div>
            <small className="admin-server-foot">
              FFA: {server.ffaEnabled ? "Bağlantılara açık" : "Kapalı"} · Redis:{" "}
              {server.redis} ·{" "}
              {server.startedAt
                ? new Date(server.startedAt).toLocaleString("tr-TR")
                : "Başlangıç bilgisi yok"}
            </small>
            <div className="admin-server-rooms">
              {server.roomStats.map((room) => (
                <span
                  key={room.roomId}
                  className={room.status === "active" ? "active" : ""}
                >
                  <b>{room.roomId.toUpperCase()}</b>
                  {room.status === "active"
                    ? "Aktif"
                    : room.status === "disabled"
                      ? "Kapalı"
                      : "Hazır"}
                  · {room.players} oyuncu
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
      {checkedAt && (
        <p className="admin-server-checked">
          Son kontrol: {new Date(checkedAt).toLocaleTimeString("tr-TR")}
        </p>
      )}
    </section>
  );
}
