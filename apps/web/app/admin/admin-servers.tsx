"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Database,
  Network,
  RefreshCw,
  Server,
  Users,
  Wifi,
} from "lucide-react";
import { adminRoomLabel } from "@/lib/admin-display";

type ServerStatus = {
  id: string;
  label: string;
  status: "online" | "degraded" | "offline";
  latencyMs: number;
  instanceId?: string;
  startedAt?: string;
  process?: {
    uptimeSeconds?: number;
    cpuPercent?: number;
    memory?: { rssBytes?: number; heapUsedBytes?: number; heapTotalBytes?: number };
  } | null;
  runtime?: {
    rooms?: number;
    players?: number;
    websocketConnections?: number;
    observers?: number;
    redisEnabled?: boolean;
    redisReady?: boolean | null;
    redisLatencyMs?: number | null;
  } | null;
  roomStats?: Array<{
    roomId: string;
    status: string;
    players: number;
    observers: number;
    maxPlayers?: number;
  }>;
  tick?: { p50Ms?: number; p95Ms?: number; p99Ms?: number; maxMs?: number };
  eventLoopDelay?: { meanMs?: number; p95Ms?: number; p99Ms?: number; maxMs?: number };
  database?: { ok?: boolean; latencyMs?: number | null };
  traffic?: { snapshotMessagesSent?: number; snapshotBytesSent?: number };
  connections?: { websocketReconnections?: number };
  errors?: { gameErrorMessagesSent?: number };
  error?: string;
};
type DatabaseStatus = { ok: boolean; latencyMs: number | null };

function formatNumber(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString("tr-TR", { maximumFractionDigits: 2 })
    : "—";
}
function formatMs(value: number | null | undefined) {
  return typeof value === "number" ? formatNumber(value) + " ms" : "—";
}
function formatBytes(value: number | null | undefined) {
  return typeof value === "number"
    ? (value / (1024 * 1024)).toLocaleString("tr-TR", {
        maximumFractionDigits: 1,
      }) + " MB"
    : "—";
}
function duration(seconds: number | null | undefined) {
  if (typeof seconds !== "number") return "Bilinmiyor";
  const value = Math.max(0, seconds);
  const days = Math.floor(value / 86400);
  const hours = Math.floor((value % 86400) / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  return [days ? days + "g" : null, hours ? hours + "s" : null, minutes + "d"]
    .filter(Boolean)
    .join(" ");
}
function stateLabel(status: ServerStatus["status"]) {
  return status === "online"
    ? "Çevrimiçi"
    : status === "degraded"
      ? "Sorunlu"
      : "Çevrimdışı";
}
function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="ac-server-metric">
      <strong>{value}</strong>
      <small>{label}</small>
      {detail ? <small>{detail}</small> : null}
    </div>
  );
}

export default function AdminServers() {
  const [servers, setServers] = useState<ServerStatus[]>([]);
  const [configured, setConfigured] = useState(false);
  const [applicationDatabase, setApplicationDatabase] =
    useState<DatabaseStatus | null>(null);
  const [configurationMessage, setConfigurationMessage] = useState<string | null>(
    null,
  );
  const [checkedAt, setCheckedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/servers", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Sunucu canlı izleme verisi alınamadı.");
      setServers(data.servers ?? []);
      setConfigured(Boolean(data.configured));
      setApplicationDatabase(data.applicationDatabase ?? null);
      setConfigurationMessage(data.configurationMessage ?? null);
      setCheckedAt(data.checkedAt ?? "");
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Sunucu canlı izleme verisi alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const onlineServers = servers.filter((server) => server.status === "online").length;
  const totalPlayers = servers.reduce(
    (sum, server) => sum + (server.runtime?.players ?? 0),
    0,
  );
  const totalConnections = servers.reduce(
    (sum, server) => sum + (server.runtime?.websocketConnections ?? 0),
    0,
  );
  const totalRooms = servers.reduce(
    (sum, server) => sum + (server.runtime?.rooms ?? 0),
    0,
  );

  return (
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">ALTYAPI GÖZETİMİ</span>
          <h1>Sunucu sağlığı</h1>
          <p>
            İşlemci, bellek, oyun döngüsü ve olay döngüsü gecikmeleri,
            bağlantılar, önbellek ve veritabanı ölçümleri yalnızca yönetici yetkisiyle görüntülenir.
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

      {error ? (
        <div className="ac-feedback is-error" role="status">
          <span>{error}</span>
        </div>
      ) : null}
      {!configured && configurationMessage ? (
        <div className="ac-feedback is-error" role="status">
          <span>{configurationMessage}</span>
        </div>
      ) : null}
      {!loading && configured && !onlineServers ? (
        <div className="ac-feedback is-error" role="status">
          <span>Oyun sunucularından güvenli bağlantı üzerinden canlı izleme yanıtı alınamıyor.</span>
        </div>
      ) : null}

      <section className="ac-stat-grid">
        <article className="ac-stat-card">
          <span className="ac-stat-icon green"><Server size={18} /></span>
          <div><small>Çevrimiçi sunucu</small><strong>{formatNumber(onlineServers)} / {formatNumber(servers.length)}</strong></div>
        </article>
        <article className="ac-stat-card">
          <span className="ac-stat-icon blue"><Users size={18} /></span>
          <div><small>Canlı oyuncu</small><strong>{formatNumber(totalPlayers)}</strong></div>
        </article>
        <article className="ac-stat-card">
          <span className="ac-stat-icon amber"><Wifi size={18} /></span>
          <div><small>Anlık oyun bağlantısı</small><strong>{formatNumber(totalConnections)}</strong></div>
        </article>
        <article className="ac-stat-card">
          <span className="ac-stat-icon blue"><Network size={18} /></span>
          <div><small>Oda</small><strong>{formatNumber(totalRooms)}</strong></div>
        </article>
      </section>

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">UYGULAMA VERİTABANI</span>
            <h2>Yönetim sistemi bağlantısı</h2>
            <p>Bu bağlantı web uygulamasının kendi PostgreSQL erişimini doğrular.</p>
          </div>
          <span className={"ac-state-pill " + (applicationDatabase?.ok ? "is-good" : "is-danger")}>
            {applicationDatabase?.ok ? "Bağlı" : applicationDatabase ? "Erişilemiyor" : "Kontrol ediliyor"}
          </span>
        </div>
        <p>
          Veritabanı bağlantı testi: <b>{formatMs(applicationDatabase?.latencyMs)}</b>
        </p>
      </section>

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">SUNUCU ÖRNEKLERİ</span>
            <h2>Performans ve bağlantı ölçümleri</h2>
            <p>Veriler 15 saniyede bir güvenli sunucu bağlantısı üzerinden yenilenir.</p>
          </div>
          <span className="ac-count">{servers.length} örnek · {checkedAt ? new Date(checkedAt).toLocaleTimeString("tr-TR") : "—"}</span>
        </div>
        <div className="ac-server-grid">
          {servers.map((server) => {
            const memory = server.process?.memory;
            const redisState = server.runtime?.redisEnabled
              ? server.runtime.redisReady ? "Hazır" : "Bağlantı yok"
              : "Kullanılmıyor";
            return (
              <article className="ac-server-card" key={server.id}>
                <header>
                  <div className="ac-server-mark"><Server size={18} /></div>
                  <div className="ac-server-title">
                    <strong>{server.label}</strong>
                    <small>{server.instanceId ? "Çalışan sunucu örneği" : "Sunucu örneği bilgisi yok"}</small>
                  </div>
                  <span className={"ac-state-pill " + (server.status === "online" ? "is-good" : server.status === "degraded" ? "is-warning" : "is-danger")}>
                    {stateLabel(server.status)}
                  </span>
                </header>
                {server.error ? <p className="ac-muted-warning">Sunucu ayrıntılarına ulaşılamadı. Bağlantı ve yapılandırma ayarlarını kontrol et.</p> : null}
                <div className="ac-server-metrics">
                  <Metric label="İşlemci" value={formatNumber(server.process?.cpuPercent) + "%"} />
                  <Metric label="Bellek kullanımı" value={formatBytes(memory?.rssBytes)} detail={"Yığın belleği " + formatBytes(memory?.heapUsedBytes)} />
                  <Metric label="Çalışma süresi" value={duration(server.process?.uptimeSeconds)} detail={server.startedAt ? new Date(server.startedAt).toLocaleString("tr-TR") : undefined} />
                  <Metric label="Yanıt gecikmesi" value={formatMs(server.latencyMs)} />
                  <Metric label="Oyun döngüsü · %95 / %99" value={formatMs(server.tick?.p95Ms) + " / " + formatMs(server.tick?.p99Ms)} detail={"En yüksek " + formatMs(server.tick?.maxMs)} />
                  <Metric label="Olay döngüsü · %95 / %99" value={formatMs(server.eventLoopDelay?.p95Ms) + " / " + formatMs(server.eventLoopDelay?.p99Ms)} detail={ "En yüksek " + formatMs(server.eventLoopDelay?.maxMs)} />
                  <Metric label="Anlık bağlantı" value={formatNumber(server.runtime?.websocketConnections)} detail={formatNumber(server.runtime?.observers) + " izleyici"} />
                  <Metric label="Canlı oyuncu / oda" value={formatNumber(server.runtime?.players) + " / " + formatNumber(server.runtime?.rooms)} />
                  <Metric label="Veritabanı" value={server.database?.ok ? formatMs(server.database.latencyMs) : "Erişilemiyor"} />
                  <Metric label="Önbellek" value={redisState} detail={formatMs(server.runtime?.redisLatencyMs)} />
                  <Metric label="Anlık durum verisi aktarımı" value={formatNumber(server.traffic?.snapshotMessagesSent) + " paket"} detail={formatBytes(server.traffic?.snapshotBytesSent) + " · süreç toplamı"} />
                  <Metric label="Yeniden bağlantı sayısı" value={formatNumber(server.connections?.websocketReconnections)} detail="Sunucu çalışma süresi boyunca" />
                  <Metric label="Oyun hata mesajı" value={formatNumber(server.errors?.gameErrorMessagesSent)} detail="Sunucu çalışma süresi boyunca" />
                </div>
                <div className="ac-server-details">
                  <span>İşlemci <b>{formatNumber(server.process?.cpuPercent)}%</b></span>
                  <span>Oyun döngüsü ortalaması <b>{formatMs(server.tick?.p50Ms)}</b></span>
                  <span>Olay döngüsü ortalaması <b>{formatMs(server.eventLoopDelay?.meanMs)}</b></span>
                  <span>Yığın belleği <b>{formatBytes(memory?.heapUsedBytes)} / {formatBytes(memory?.heapTotalBytes)}</b></span>
                </div>
                <div className="ac-server-rooms">
                  <strong>Oda durumu ve kapasite</strong>
                  {server.roomStats?.length ? server.roomStats.map((room) => (
                    <div className="ac-server-room" key={room.roomId}>
                      <span className={room.status === "active" ? "is-active" : ""}>{adminRoomLabel(room.roomId)}</span>
                      <small>{room.status === "active" ? "Aktif" : room.status === "disabled" ? "Kapalı" : "Hazır"}</small>
                      <b>{formatNumber(room.players)} / {formatNumber(room.maxPlayers)} oyuncu</b>
                      <small>{formatNumber(room.observers)} izleyici</small>
                    </div>
                  )) : <p>Bu örneğe atanmış oda yok.</p>}
                </div>
              </article>
            );
          })}
          {configured && !servers.length ? (
            <div className="ac-empty-state">
              <Server size={25} />
              <strong>Sunucu canlı izleme verisi alınamadı</strong>
              <p>{loading ? "Sunucular kontrol ediliyor." : "Sunucular yanıt verdiğinde burada görüntülenecek."}</p>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
