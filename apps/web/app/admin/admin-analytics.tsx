"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Activity, Clock3, RefreshCw, TrendingUp, Users } from "lucide-react";
import { adminRoomLabel } from "@/lib/admin-display";

type Point = { label: string; value: number };
type RoomPoint = { roomId: string; sessions: number; uniquePlayers: number };
type WinnerPoint = { playerName: string; wins: number };
type RetentionPoint = {
  available: boolean;
  eligible: number;
  returned: number;
  rate: number | null;
};
type AnalyticsData = {
  checkedAt: string;
  tracking: {
    available: boolean;
    startedAt: string | null;
    message: string;
  };
  metrics: {
    totalUsers: number;
    dau: number | null;
    wau: number | null;
    mau: number | null;
    concurrentPlayers: number | null;
    averageSessionSeconds: number | null;
    newUsers24h: number;
    newUsers30d: number;
    returningPlayers: number | null;
    retention: { d1: RetentionPoint; d7: RetentionPoint; d30: RetentionPoint };
    firstMatch: { newUsers: number; reached: number; rate: number | null };
  };
  charts: {
    hourlyPlayers24h: Point[];
    dailyPlayers7d: Point[];
    dailyPlayers30d: Point[];
    peakHours: Point[];
    popularRooms: RoomPoint[];
    topWinners: WinnerPoint[];
    hourlyMatches24: Point[];
    dailyMatches30: Point[];
  };
};

function number(value: number | null | undefined) {
  return typeof value === "number"
    ? value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })
    : "—";
}
function duration(seconds: number | null) {
  if (seconds === null) return "—";
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  if (hours) return hours + " sa " + minutes + " dk";
  if (minutes) return minutes + " dk " + remainder + " sn";
  return remainder + " sn";
}
function percent(value: number | null) {
  return value === null ? "Veri yok" : "%" + number(value);
}
function MetricCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail?: string;
  icon: ReactNode;
}) {
  return (
    <article className="ac-stat-card">
      <span className="ac-stat-icon blue">{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        {detail ? <small>{detail}</small> : null}
      </div>
    </article>
  );
}

function Bars({
  title,
  subtitle,
  points,
  emptyMessage,
  compact = false,
}: {
  title: string;
  subtitle: string;
  points: Point[];
  emptyMessage: string;
  compact?: boolean;
}) {
  const max = Math.max(1, ...points.map((point) => point.value));
  const hasData = points.some((point) => point.value > 0);
  return (
    <section className="ac-panel aa-chart-panel">
      <div className="ac-panel-heading">
        <div>
          <span className="ac-eyebrow">GERÇEK OYUN VERİSİ</span>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>
      {hasData ? (
        <div className={"aa-bars " + (compact ? "is-compact" : "")}>
          {points.map((point, index) => (
            <div className="aa-bar-item" key={point.label + "-" + index}>
              <div className="aa-bar-value">{number(point.value)}</div>
              <div className="aa-bar-track">
                <span
                  className="aa-bar-fill"
                  style={{
                    height: Math.max(3, (point.value / max) * 100) + "%",
                  }}
                  title={point.label + ": " + point.value}
                />
              </div>
              <small>{compact && index % 5 !== 0 ? "" : point.label}</small>
            </div>
          ))}
        </div>
      ) : (
        <div className="ac-empty-state">
          <Activity size={22} />
          <strong>Henüz gösterilecek veri yok</strong>
          <p>{emptyMessage}</p>
        </div>
      )}
    </section>
  );
}

function RetentionCard({
  label,
  value,
  explanation,
}: {
  label: string;
  value: RetentionPoint;
  explanation: string;
}) {
  return (
    <article className="ac-stat-card aa-retention-card">
      <span className="ac-stat-icon amber"><TrendingUp size={18} /></span>
      <div>
        <small>{label} geri dönüş oranı</small>
        <strong>{value.available ? percent(value.rate) : "Veri bekleniyor"}</strong>
        <small>
          {value.available
            ? value.returned + " / " + value.eligible + " oyuncu"
            : explanation}
        </small>
      </div>
    </article>
  );
}

export default function AdminAnalytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/analytics", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as
        | (AnalyticsData & { error?: string })
        | null;
      if (!response.ok)
        throw new Error(payload?.error ?? "Oyun analitiği alınamadı.");
      setData(payload);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Oyun analitiği alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return (
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">OYUNCU DAVRANIŞI VE BÜYÜME</span>
          <h1>Oyun Analitiği</h1>
          <p>
            Günlük/haftalık/aylık etkin oyuncular, oturumlar, geri dönüş oranları, oda tercihleri ve maç
            yoğunluğu gerçek oyun sunucusu aktivitelerinden hesaplanır.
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
        <div className="ac-feedback is-error" role="status"><span>{error}</span></div>
      ) : null}

      {data ? (
        <>
          <div className={"aa-tracking-banner " + (data.tracking.available ? "is-active" : "is-pending")}>
            <div>
              <strong>
                {data.tracking.available
                  ? "Gerçek oyun aktivitesi kaydediliyor"
                  : "Oyun aktivitesi verisi henüz yok"}
              </strong>
              <p>{data.tracking.message}</p>
              {data.tracking.startedAt ? (
                <small>İlk kayıt: {new Date(data.tracking.startedAt).toLocaleString("tr-TR")}</small>
              ) : null}
            </div>
          </div>

          <section className="ac-stat-grid aa-metric-grid">
            <MetricCard label="Günlük etkin oyuncu · Son 24 saat" value={number(data.metrics.dau)} detail="Gerçek oyuna katılan hesaplar" icon={<Users size={18} />} />
            <MetricCard label="Haftalık etkin oyuncu · Son 7 gün" value={number(data.metrics.wau)} detail="Gerçek oyuna katılan hesaplar" icon={<Users size={18} />} />
            <MetricCard label="Aylık etkin oyuncu · Son 30 gün" value={number(data.metrics.mau)} detail="Gerçek oyuna katılan hesaplar" icon={<Users size={18} />} />
            <MetricCard label="Eşzamanlı oyuncu" value={number(data.metrics.concurrentPlayers)} detail="Oyun sunucusundan alınan canlı izleme verisi" icon={<Activity size={18} />} />
            <MetricCard label="Ortalama oyuncu oturumu" value={duration(data.metrics.averageSessionSeconds)} detail="Tamamlanan gerçek oyuncu oturumları" icon={<Clock3 size={18} />} />
            <MetricCard label="Oyuna dönen oyuncu" value={number(data.metrics.returningPlayers)} detail="İlk oyun aktivitesi 30 günden eski, son 30 günde aktif" icon={<TrendingUp size={18} />} />
            <MetricCard label="Yeni kayıt · 24 saat" value={number(data.metrics.newUsers24h)} detail="Yeni oluşturulan hesaplar" icon={<Users size={18} />} />
            <MetricCard label="Yeni kayıt · 30 gün" value={number(data.metrics.newUsers30d)} detail="Yeni oluşturulan hesaplar" icon={<Users size={18} />} />
          </section>

          <section className="ac-panel">
            <div className="ac-panel-heading">
              <div>
                <span className="ac-eyebrow">OYUNCU TUTMA</span>
                <h2>1, 7 ve 30 günlük geri dönüş oranı</h2>
                <p>İlk gerçek oyun gününden sonraki tam günlerde yeniden oyuna giren kullanıcılar.</p>
              </div>
            </div>
            <div className="ac-stat-grid aa-retention-grid">
              <RetentionCard label="1. gün" value={data.metrics.retention.d1} explanation="En az bir günlük takip süresi tamamlanmış oyuncu grubu gerekli." />
              <RetentionCard label="7. gün" value={data.metrics.retention.d7} explanation="En az yedi günlük takip süresi tamamlanmış oyuncu grubu gerekli." />
              <RetentionCard label="30. gün" value={data.metrics.retention.d30} explanation="En az otuz günlük takip süresi tamamlanmış oyuncu grubu gerekli." />
            </div>
          </section>

          <div className="aa-chart-grid">
            <Bars title="Son 24 saat oyuncu grafiği" subtitle="Saatlik tekil aktif oyuncu." points={data.charts.hourlyPlayers24h} emptyMessage="Oyun oturumları kaydedildikçe saatlik oyuncu sayısı burada oluşacak." compact />
            <Bars title="Son 7 gün oyuncu grafiği" subtitle="Günlük tekil aktif oyuncu." points={data.charts.dailyPlayers7d} emptyMessage="Günlük oyun aktivitesi henüz kaydedilmedi." />
            <Bars title="Son 30 gün oyuncu grafiği" subtitle="Günlük tekil aktif oyuncu." points={data.charts.dailyPlayers30d} emptyMessage="Günlük oyun aktivitesi henüz kaydedilmedi." compact />
            <Bars title="En yoğun saatler" subtitle="Son 30 günlük oturum başlangıçları · Türkiye saati." points={data.charts.peakHours} emptyMessage="Saatlik oyun aktivitesi henüz kaydedilmedi." compact />
            <Bars title="Saatlik maç yoğunluğu" subtitle="Son 24 saatte tamamlanmış/başlamış maç sayısı." points={data.charts.hourlyMatches24} emptyMessage="Son 24 saatte maç kaydı bulunamadı." compact />
            <Bars title="Günlük maç yoğunluğu" subtitle="Son 30 günde başlayan maç sayısı." points={data.charts.dailyMatches30} emptyMessage="Son 30 günde maç kaydı bulunamadı." compact />
          </div>

          <div className="aa-chart-grid">
            <section className="ac-panel">
              <div className="ac-panel-heading">
                <div><span className="ac-eyebrow">ODA TERCİHLERİ</span><h2>En popüler odalar</h2><p>Son 30 gündeki gerçek oyuncu katılımları.</p></div>
              </div>
              {data.charts.popularRooms.length ? (
                <div className="aa-ranked-list">
                  {data.charts.popularRooms.map((room, index) => (
                    <div className="aa-ranked-row" key={room.roomId}>
                      <span>{index + 1}</span>
                      <strong>{adminRoomLabel(room.roomId)}</strong>
                      <small>{number(room.uniquePlayers)} oyuncu</small>
                      <b>{number(room.sessions)} oturum</b>
                    </div>
                  ))}
                </div>
              ) : <div className="ac-empty-state"><strong>Oda aktivitesi henüz yok</strong><p>Oyun oturumları kaydedildikçe oda tercihleri burada gösterilecek.</p></div>}
            </section>

            <section className="ac-panel">
              <div className="ac-panel-heading">
                <div><span className="ac-eyebrow">GALİBİYETLER</span><h2>En çok maç kazanan oyuncular</h2><p>Doğrulanmış rank-1 sonuçlarının toplamı.</p></div>
              </div>
              {data.charts.topWinners.length ? (
                <div className="aa-ranked-list">
                  {data.charts.topWinners.map((winner, index) => (
                    <div className="aa-ranked-row" key={winner.playerName + "-" + index}>
                      <span>{index + 1}</span>
                      <strong>{winner.playerName}</strong>
                      <b>{number(winner.wins)} galibiyet</b>
                    </div>
                  ))}
                </div>
              ) : <div className="ac-empty-state"><strong>Doğrulanmış galibiyet bulunamadı</strong></div>}
            </section>
          </div>

          <section className="ac-panel">
            <div className="ac-panel-heading">
              <div>
                <span className="ac-eyebrow">İLK MAÇ DÖNÜŞÜMÜ</span>
                <h2>Yeni oyuncuların ilk maça ulaşma oranı</h2>
                <p>Son 30 günde kayıt olan hesaplardan en az bir gerçek oyun oturumu başlatanların oranı.</p>
              </div>
              <strong className="aa-first-match-rate">{percent(data.metrics.firstMatch.rate)}</strong>
            </div>
            <div className="aa-conversion">
              <span>{number(data.metrics.firstMatch.reached)} ilk maçına ulaştı</span>
              <span>{number(data.metrics.firstMatch.newUsers)} yeni kayıt</span>
              <div className="aa-conversion-track">
                <i style={{ width: (data.metrics.firstMatch.rate ?? 0) + "%" }} />
              </div>
            </div>
          </section>
        </>
      ) : (
        <div className="ac-loading">
          <span className="ac-loader" />
          <strong>{loading ? "Analitik veriler alınıyor" : "Analitik verisi yok"}</strong>
          <p>Gerçek oyuncu aktivitesi ve maç kayıtları yükleniyor.</p>
        </div>
      )}

      {data ? (
        <p className="aa-updated-at">
          Son güncelleme: {new Date(data.checkedAt).toLocaleString("tr-TR")}
        </p>
      ) : null}
    </main>
  );
}
