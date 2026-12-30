"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  Award,
  Bell,
  CheckCircle2,
  Clock3,
  Cpu,
  Database,
  ExternalLink,
  Flag,
  Gauge,
  RefreshCw,
  Server,
  ShieldCheck,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import "./admin-operations.css";

type Analytics = {
  users: { total: number; new24h: number; new7d: number; new30d: number };
  activeUsers5m: number;
  loginActivity: { dau: number; wau: number; mau: number; source: string };
  matches: { last24h: number; last7d: number; averageDurationSeconds: number };
  records: number;
  openReports: number;
  goldLast30d: { credited: number; debited: number };
  dailyMatches: Array<{ day: string; total: number }>;
  loginEvents7d: number;
  retention: { available: boolean; message: string };
};
type Telemetry = {
  url: string;
  ok: boolean;
  error?: string;
  process?: {
    uptimeSeconds?: number;
    cpuPercent?: number;
    memory?: { rssBytes?: number; heapUsedBytes?: number };
  };
  runtime?: {
    rooms?: number;
    players?: number;
    websocketConnections?: number;
    observers?: number;
    redisEnabled?: boolean;
    redisReady?: boolean | null;
  };
  tick?: { p95Ms?: number; p99Ms?: number; maxMs?: number };
  eventLoopDelay?: { p95Ms?: number; p99Ms?: number };
  database?: { ok?: boolean; latencyMs?: number | null };
};
type Tournament = {
  id: string;
  name: string;
  description: string;
  status: string;
  capacity: number;
  startsAt: string | null;
  createdAt: string;
  entrantCount: number;
  gameCount: number;
  completedGameCount: number;
  isDefaultTournament: boolean;
};
type TournamentDetail = {
  tournament: Tournament;
  entrants: Array<{ userId: string; playerName: string; seed: number | null }>;
  games: Array<{
    id: string;
    roundNumber: number;
    matchNumber: number;
    playerOneUserId: string | null;
    playerTwoUserId: string | null;
    winnerUserId: string | null;
    playerOneName: string | null;
    playerTwoName: string | null;
    winnerName: string | null;
    status: string;
    roomId: string | null;
  }>;
};
type Report = {
  id: string;
  reporterName: string;
  targetName: string | null;
  category: string;
  details: string;
  status: string;
  createdAt: string;
  workflow: {
    assignedToUserId: string | null;
    priority: string;
    internalNote: string | null;
  };
};
type RecordItem = {
  id: string;
  matchId: string;
  userId: string | null;
  playerName: string;
  recordTitle: string | null;
  publicName: string | null;
  email: string | null;
  roomId: string;
  score: number;
  rank: number;
  reviewStatus: string;
  reviewNote: string | null;
  createdAt: string;
  matchStartedAt: string | null;
  matchEndedAt: string | null;
  matchResult: Record<string, unknown> | null;
};
type RecordPlayerOption = {
  id: string;
  publicName: string | null;
  email: string;
  membershipNumber: number | null;
};
type AdminSession = {
  id: string;
  userId: string;
  email: string | null;
  publicName: string | null;
  roles: string[];
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string | null;
};
type SecurityEvent = {
  id: string;
  action: string;
  outcome: string;
  createdAt: string;
  email: string | null;
  publicName: string | null;
  attemptedEmail: string | null;
  suspicious: boolean;
};
type AdminSecurityProfile = {
  userId: string;
  email: string | null;
  publicName: string | null;
  roles: string[];
  lastActivityAt: string | null;
  inactiveDays: number | null;
};
type AlertItem = {
  id: string;
  category: string;
  severity: string;
  title: string;
  message: string;
  status: string;
  targetType: string | null;
  targetId: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  history: Array<{
    id: string;
    action: string;
    actorUserId: string | null;
    reason: string | null;
    createdAt: string;
  }>;
};
type TabId =
  | "tournaments"
  | "analytics"
  | "servers"
  | "reports"
  | "records"
  | "security"
  | "alerts";
const TABS: Array<{ id: TabId; label: string; icon: typeof Trophy }> = [
  { id: "tournaments", label: "Turnuvalar", icon: Trophy },
  { id: "analytics", label: "Oyun analitiği", icon: Activity },
  { id: "servers", label: "Sunucu izleme", icon: Server },
  { id: "reports", label: "Rapor iş akışı", icon: Flag },
  { id: "records", label: "Rekor inceleme", icon: Award },
  { id: "security", label: "Admin güvenliği", icon: ShieldCheck },
  { id: "alerts", label: "Uyarı merkezi", icon: Bell },
];

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  const data = (await response.json().catch(() => null)) as
    (T & { error?: string }) | null;
  if (!response.ok) throw new Error(data?.error ?? "İşlem tamamlanamadı.");
  return data as T;
}
function number(value: number | null | undefined) {
  return new Intl.NumberFormat("tr-TR").format(value ?? 0);
}
function date(value: string | null | undefined) {
  return value
    ? new Date(value).toLocaleString("tr-TR", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
}
function duration(value: number | null | undefined) {
  const seconds = Math.max(0, Math.round(value ?? 0));
  return seconds < 60
    ? seconds + " sn"
    : Math.floor(seconds / 60) + " dk " + (seconds % 60) + " sn";
}
function bytes(value: number | null | undefined) {
  if (!value) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let amount = value,
    index = 0;
  while (amount >= 1024 && index < 3) {
    amount /= 1024;
    index += 1;
  }
  return amount.toFixed(index ? 1 : 0) + " " + units[index];
}
function Status({ value }: { value: string }) {
  const labels: Record<string, string> = {
    online: "Çevrimiçi",
    offline: "Çevrimdışı",
    degraded: "Sorunlu",
    registration: "Kayıt açık",
    running: "Devam ediyor",
    completed: "Tamamlandı",
    cancelled: "İptal",
    pending: "Bekliyor",
    verified: "Onaylı",
    void: "Geçersiz",
    active: "Aktif",
    resolved: "Çözüldü",
    critical: "Kritik",
    warning: "Uyarı",
    info: "Bilgi",
  };
  const kind = ["online", "verified", "completed", "resolved"].includes(value)
    ? "good"
    : ["offline", "critical", "void", "cancelled"].includes(value)
      ? "bad"
      : ["degraded", "warning", "pending", "registration", "running"].includes(
            value,
          )
        ? "warn"
        : "neutral";
  return <span className={"op-status " + kind}>{labels[value] ?? value}</span>;
}
function Stat({
  icon,
  label,
  value,
  detail,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="op-stat">
      <span className="op-stat-icon">{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        {detail ? <em>{detail}</em> : null}
      </div>
    </div>
  );
}

export default function AdminOperationsCenter({
  initialTab = "tournaments",
  showTabs = true,
}: {
  initialTab?: TabId;
  showTabs?: boolean;
} = {}) {
  const [tab, setTab] = useState<TabId>(initialTab);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [telemetry, setTelemetry] = useState<Telemetry[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [adminProfiles, setAdminProfiles] = useState<AdminSecurityProfile[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [detail, setDetail] = useState<TournamentDetail | null>(null);
  const [reportDrafts, setReportDrafts] = useState<
    Record<
      string,
      { assignedToUserId: string; priority: string; internalNote: string }
    >
  >({});
  const [recordDrafts, setRecordDrafts] = useState<
    Record<
      string,
      {
        reviewStatus: string;
        reviewNote: string;
        userId: string;
        recordTitle: string;
      }
    >
  >({});
  const [recordPlayerSearch, setRecordPlayerSearch] = useState("");
  const [recordPlayerOptions, setRecordPlayerOptions] = useState<
    RecordPlayerOption[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const term = recordPlayerSearch.trim();
    if (!term) {
      setRecordPlayerOptions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void api<{ users: RecordPlayerOption[] }>(
        "/api/admin/users?q=" + encodeURIComponent(term),
      )
        .then((data) => {
          if (active) setRecordPlayerOptions(data.users ?? []);
        })
        .catch(() => {
          if (active) setRecordPlayerOptions([]);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [recordPlayerSearch]);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await Promise.allSettled([
      api<{ analytics: Analytics; telemetry: { servers: Telemetry[] } }>(
        "/api/admin/operations",
      ),
      api<{ tournaments: Tournament[] }>("/api/admin/tournaments"),
      api<{ reports: Report[] }>("/api/admin/reports"),
      api<{ records: RecordItem[] }>("/api/admin/records"),
      api<{
        sessions: AdminSession[];
        events: SecurityEvent[];
        admins: AdminSecurityProfile[];
        currentUserId: string;
      }>("/api/admin/security"),
      api<{ alerts: AlertItem[] }>("/api/admin/alerts"),
    ]);
    if (result[0].status === "fulfilled") {
      setAnalytics(result[0].value.analytics);
      setTelemetry(result[0].value.telemetry.servers ?? []);
    } else
      setError(
        result[0].reason instanceof Error
          ? result[0].reason.message
          : "Analitik verileri alınamadı.",
      );
    if (result[1].status === "fulfilled")
      setTournaments(result[1].value.tournaments ?? []);
    if (result[2].status === "fulfilled")
      setReports(result[2].value.reports ?? []);
    if (result[3].status === "fulfilled")
      setRecords(result[3].value.records ?? []);
    if (result[4].status === "fulfilled") {
      setSessions(result[4].value.sessions ?? []);
      setEvents(result[4].value.events ?? []);
      setAdminProfiles(result[4].value.admins ?? []);
      setCurrentUserId(result[4].value.currentUserId ?? "");
    }
    if (result[5].status === "fulfilled")
      setAlerts(result[5].value.alerts ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (initialTab === "tournaments") {
        try {
          const seeded = await api<{
            created: Array<{ id: string; name: string }>;
          }>("/api/admin/tournaments/bootstrap", { method: "POST" });
          if (active && seeded.created.length)
            setNotice(
              "Eksik olan Turnuva 1 ve Turnuva 2 kayıtları oluşturuldu. Diğer turnuvalara dokunulmadı.",
            );
        } catch (cause) {
          if (active)
            setError(
              cause instanceof Error
                ? cause.message
                : "Varsayılan turnuvalar hazırlanamadı.",
            );
        }
      }
      if (active) await load();
    })();
    return () => {
      active = false;
    };
  }, [initialTab, load]);

  async function runAction(
    key: string,
    action: () => Promise<void>,
    success: string,
  ) {
    setBusy(key);
    setNotice("");
    setError("");
    try {
      await action();
      setNotice(success);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "İşlem tamamlanamadı.");
    } finally {
      setBusy("");
    }
  }
  async function openTournament(id: string) {
    const value = await api<TournamentDetail>("/api/tournaments/" + id);
    setDetail(value);
  }
  async function startTournament(id: string) {
    await runAction(
      "start-" + id,
      async () => {
        await api("/api/admin/tournaments/" + id + "/start", {
          method: "POST",
        });
        await openTournament(id);
      },
      "Turnuva başlatıldı. İlk tur odaları game-server tarafından yönetilecek.",
    );
  }
  async function saveWinner(
    tournamentId: string,
    gameId: string,
    winnerUserId: string,
  ) {
    await runAction(
      "winner-" + gameId,
      async () => {
        await api(
          "/api/admin/tournaments/" + tournamentId + "/games/" + gameId,
          {
            method: "PATCH",
            body: JSON.stringify({
              winnerUserId,
              reason: "Operasyon merkezinden sonuç kaydı.",
            }),
          },
        );
        await openTournament(tournamentId);
      },
      "Maç sonucu kaydedildi.",
    );
  }
  async function saveReport(report: Report) {
    const draft = reportDrafts[report.id] ?? {
      assignedToUserId: report.workflow.assignedToUserId ?? "",
      priority: report.workflow.priority ?? "normal",
      internalNote: report.workflow.internalNote ?? "",
    };
    await runAction(
      "report-" + report.id,
      async () => {
        await api("/api/admin/reports/" + report.id + "/workflow", {
          method: "PATCH",
          body: JSON.stringify({
            assignedToUserId: draft.assignedToUserId.trim() || null,
            priority: draft.priority,
            internalNote: draft.internalNote.trim() || null,
          }),
        });
      },
      "Rapor iş akışı kaydedildi.",
    );
  }
  async function saveRecord(record: RecordItem) {
    const draft = recordDrafts[record.id] ?? {
      reviewStatus: record.reviewStatus,
      reviewNote: record.reviewNote ?? "",
      userId: record.userId ?? "",
      recordTitle: record.recordTitle ?? record.playerName,
    };
    await runAction(
      "record-" + record.id,
      async () => {
        await api("/api/admin/records/" + record.id, {
          method: "PATCH",
          body: JSON.stringify({
            action: "review",
            reviewStatus: draft.reviewStatus,
            reviewNote: draft.reviewNote.trim() || null,
            ...(draft.userId !== (record.userId ?? "")
              ? { userId: draft.userId.trim() || null }
              : {}),
          }),
        });
      },
      "Rekor durumu/sahibi güncellendi. Galibiyet geçmişi korunur.",
    );
  }
  async function saveHallOfFameName(record: RecordItem) {
    const draft = recordDrafts[record.id] ?? {
      reviewStatus: record.reviewStatus,
      reviewNote: record.reviewNote ?? "",
      userId: record.userId ?? "",
      recordTitle: record.recordTitle ?? record.playerName,
    };
    await runAction(
      "record-name-" + record.id,
      async () => {
        await api("/api/admin/records/" + record.id, {
          method: "PATCH",
          body: JSON.stringify({
            action: "hall-of-fame-name",
            recordTitle: draft.recordTitle.trim(),
          }),
        });
      },
      "Onur Tablosu görünen adı düzenlendi. Galibiyet ve oyuncu sahipliği değişmedi.",
    );
  }

  return (
    <main className="op-page">
      <header className="op-heading">
        <div>
          <div className="op-eyebrow">AGARZ / ADMINISTRATION</div>
          <h1>{{
            tournaments: "Turnuva Yönetimi",
            analytics: "Oyun Analitiği",
            servers: "Sunucu Sağlığı",
            reports: "Rapor İş Akışı",
            records: "Rekor İnceleme",
            security: "Yönetici Güvenliği",
            alerts: "Sistem Uyarıları",
          }[tab]}</h1>
          <p>{{
            tournaments: "Turnuva organizasyonları ve bracket işlemleri.",
            analytics: "Oyuncu aktivitesi, maç hacmi ve büyüme metrikleri.",
            servers: "Bu görünüm Sunucu Sağlığı sayfasına taşındı.",
            reports: "Mevcut rapor akışının atama ve öncelik kontrolleri.",
            records: "Gerçek rekorların, maçlarının ve Onur Tablosu adlarının denetimi.",
            security: "Yönetici oturumları ve güvenlik olayları.",
            alerts: "Sunucu ve oyun sisteminin tespit ettiği uyarılar.",
          }[tab]}</p>
        </div>
        <button
          type="button"
          className="op-button secondary"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? "op-spin" : ""} /> Yenile
        </button>
      </header>
      {notice ? (
        <div className="op-notice">
          <CheckCircle2 size={16} />
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="op-error">
          <AlertTriangle size={16} />
          {error}
        </div>
      ) : null}
      {showTabs ? <nav className="op-tabs" aria-label="Bölüm geçişleri">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "active" : ""}
              onClick={() => setTab(item.id)}
            >
              <Icon size={16} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav> : null}
      {loading ? (
        <div className="op-loading">
          <span className="op-loader" /> Bölüm verileri yükleniyor…
        </div>
      ) : null}

      {tab === "tournaments" ? (
        <section className="op-section">
          <div className="op-section-head">
            <div>
              <h2>Turnuva yönetimi</h2>
              <p>
                Kurulum yalnızca Turnuva 1 ve Turnuva 2 adlarını kontrol eder;
                mevcut diğer turnuvalara müdahale etmez.
              </p>
            </div>
            <span className="op-count">{tournaments.length} turnuva</span>
          </div>
          <div className="op-callout">
            <Trophy size={18} />
            <div>
              <strong>Game-server entegrasyonu</strong>
              <p>
                Turnuva maçları mevcut oyun sunucusunda kendilerine ait turnuva
                odalarında çalışır. Oyuncu bileti, sunucu sahipliği ve maç
                bitişinde bracket ilerlemesi mevcut game-server akışında kalır.
              </p>
            </div>
          </div>
          <div className="op-tournament-grid">
            {tournaments.map((item) => (
              <article className="op-card" key={item.id}>
                <div className="op-card-top">
                  <div>
                    <div className="op-card-kicker">
                      {item.isDefaultTournament
                        ? "VARSAYILAN TURNUVA"
                        : "TURNUVA"}
                    </div>
                    <h3>{item.name}</h3>
                  </div>
                  <Status value={item.status} />
                </div>
                <p className="op-muted">
                  {item.description || "Açıklama girilmemiş."}
                </p>
                <div className="op-mini-stats">
                  <div>
                    <strong>
                      {number(item.entrantCount)} / {number(item.capacity)}
                    </strong>
                    <small>Katılımcı</small>
                  </div>
                  <div>
                    <strong>
                      {number(item.completedGameCount)} /{" "}
                      {number(item.gameCount)}
                    </strong>
                    <small>Tamamlanan maç</small>
                  </div>
                </div>
                <div className="op-card-meta">
                  <span>
                    <Clock3 size={14} /> {date(item.startsAt ?? item.createdAt)}
                  </span>
                  <span>{item.id.slice(0, 8)}</span>
                </div>
                <div className="op-actions">
                  <button
                    className="op-button secondary"
                    type="button"
                    onClick={() =>
                      void openTournament(item.id).catch((cause) =>
                        setError(
                          cause instanceof Error
                            ? cause.message
                            : "Turnuva açılamadı.",
                        ),
                      )
                    }
                  >
                    Bracket / ayrıntı
                  </button>
                  {item.status === "registration" ? (
                    <button
                      className="op-button primary"
                      type="button"
                      onClick={() => void startTournament(item.id)}
                      disabled={
                        busy === "start-" + item.id ||
                        item.entrantCount < 4 ||
                        (item.entrantCount & (item.entrantCount - 1)) !== 0
                      }
                    >
                      Turnuvayı başlat
                    </button>
                  ) : null}
                  <a
                    className="op-link"
                    href={"/tr/tournaments/" + item.id}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Katılım sayfası <ExternalLink size={13} />
                  </a>
                </div>
                {item.status === "registration" &&
                (item.entrantCount < 4 ||
                  (item.entrantCount & (item.entrantCount - 1)) !== 0) ? (
                  <small className="op-hint">
                    Başlatmak için 4, 8, 16 gibi 2’nin kuvveti kadar oyuncu
                    gerekir.
                  </small>
                ) : null}
              </article>
            ))}
          </div>
          {detail ? (
            <div className="op-card op-detail">
              <div className="op-section-head">
                <div>
                  <div className="op-card-kicker">TURNUVA BRACKET'I</div>
                  <h3>{detail.tournament.name}</h3>
                  <p>
                    {number(detail.entrants.length)} katılımcı ·{" "}
                    {number(detail.games.length)} maç
                  </p>
                </div>
                <button
                  type="button"
                  className="op-icon-button"
                  onClick={() => setDetail(null)}
                  aria-label="Ayrıntıyı kapat"
                >
                  ×
                </button>
              </div>
              <div className="op-detail-columns">
                <div>
                  <h4>Katılımcılar</h4>
                  {detail.entrants.map((entrant) => (
                    <div className="op-list-row" key={entrant.userId}>
                      <span>
                        {entrant.seed ? "#" + entrant.seed : "—"}{" "}
                        {entrant.playerName}
                      </span>
                      <small>{entrant.userId.slice(0, 8)}</small>
                    </div>
                  ))}
                </div>
                <div>
                  <h4>Maçlar</h4>
                  {detail.games.length ? (
                    detail.games.map((game) => (
                      <div className="op-game-row" key={game.id}>
                        <div>
                          <small>
                            Tur {game.roundNumber} · Maç {game.matchNumber}
                          </small>
                          <strong>
                            {game.playerOneName ?? "Oyuncu 1"} <span>vs</span>{" "}
                            {game.playerTwoName ?? "Oyuncu 2"}
                          </strong>
                          <Status value={game.status} />
                          {game.winnerName ? (
                            <small>Kazanan: {game.winnerName}</small>
                          ) : null}
                        </div>
                        {game.status === "pending" ? (
                          <div className="op-game-actions">
                            {game.playerOneUserId ? (
                              <button
                                type="button"
                                className="op-button tiny secondary"
                                onClick={() =>
                                  void saveWinner(
                                    detail.tournament.id,
                                    game.id,
                                    game.playerOneUserId!,
                                  )
                                }
                              >
                                1. oyuncu kazandı
                              </button>
                            ) : null}
                            {game.playerTwoUserId ? (
                              <button
                                type="button"
                                className="op-button tiny secondary"
                                onClick={() =>
                                  void saveWinner(
                                    detail.tournament.id,
                                    game.id,
                                    game.playerTwoUserId!,
                                  )
                                }
                              >
                                2. oyuncu kazandı
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <p className="op-muted">
                      Bracket henüz oluşturulmadı. Yeterli oyuncu kayıt olduktan
                      sonra turnuvayı başlat.
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "analytics" ? (
        <section className="op-section">
          <div className="op-section-head">
            <div>
              <h2>Oyun analitiği</h2>
              <p>
                Veritabanında gerçekten bulunan oyuncu, maç, oturum ve ekonomi
                kayıtları.
              </p>
            </div>
          </div>
          <div className="op-stat-grid">
            <Stat
              icon={<Users size={18} />}
              label="Toplam oyuncu"
              value={number(analytics?.users.total)}
              detail={"Son 24 saatte +" + number(analytics?.users.new24h)}
            />
            <Stat
              icon={<Activity size={18} />}
              label="Aktif oyuncu"
              value={number(analytics?.activeUsers5m)}
              detail="Son 5 dakika / oturum"
            />
            <Stat
              icon={<Trophy size={18} />}
              label="Maç hacmi"
              value={number(analytics?.matches.last24h)}
              detail={number(analytics?.matches.last7d) + " maç / 7 gün"}
            />
            <Stat
              icon={<Clock3 size={18} />}
              label="Ortalama maç"
              value={duration(analytics?.matches.averageDurationSeconds)}
              detail="Tamamlanan maçlar"
            />
            <Stat
              icon={<Activity size={18} />}
              label="DAU · giriş"
              value={number(analytics?.loginActivity.dau)}
              detail="Son 24 saatte giriş yapan"
            />
            <Stat
              icon={<Users size={18} />}
              label="WAU · giriş"
              value={number(analytics?.loginActivity.wau)}
              detail="Son 7 günde giriş yapan"
            />
            <Stat
              icon={<Users size={18} />}
              label="MAU · giriş"
              value={number(analytics?.loginActivity.mau)}
              detail="Son 30 günde giriş yapan"
            />
            <Stat
              icon={<Award size={18} />}
              label="Kayıtlı rekor"
              value={number(analytics?.records)}
              detail="Tüm rekor kayıtları"
            />
            <Stat
              icon={<Flag size={18} />}
              label="Açık rapor"
              value={number(analytics?.openReports)}
              detail="Açık veya inceleniyor"
            />
          </div>
          <div className="op-card">
            <h3>Son 7 gün · maç hacmi</h3>
            <div className="op-bars">
              {(analytics?.dailyMatches ?? []).map((item) => {
                const max = Math.max(
                  1,
                  ...(analytics?.dailyMatches ?? []).map((row) => row.total),
                );
                return (
                  <div className="op-bar-column" key={item.day}>
                    <span>{number(item.total)}</span>
                    <div className="op-bar-track">
                      <i
                        style={{
                          height: Math.max(4, (item.total / max) * 100) + "%",
                        }}
                      />
                    </div>
                    <small>
                      {new Date(item.day + "T12:00:00").toLocaleDateString(
                        "tr-TR",
                        { day: "2-digit", month: "short" },
                      )}
                    </small>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="op-two-col">
            <div className="op-card">
              <h3>Oyuncu büyümesi</h3>
              <div className="op-kv">
                <span>Son 7 gün kayıt</span>
                <strong>{number(analytics?.users.new7d)}</strong>
              </div>
              <div className="op-kv">
                <span>Son 30 gün kayıt</span>
                <strong>{number(analytics?.users.new30d)}</strong>
              </div>
              <div className="op-kv">
                <span>Son 7 gün giriş olayı</span>
                <strong>{number(analytics?.loginEvents7d)}</strong>
              </div>
            </div>
            <div className="op-card">
              <h3>Gold ekonomisi · 30 gün</h3>
              <div className="op-kv">
                <span>Verilen Gold</span>
                <strong>{number(analytics?.goldLast30d.credited)}</strong>
              </div>
              <div className="op-kv">
                <span>Harcanan Gold</span>
                <strong>{number(analytics?.goldLast30d.debited)}</strong>
              </div>
            </div>
          </div>
          <div className="op-callout muted">
            <AlertTriangle size={18} />
            <div>
              <strong>Retention verisi henüz toplanmıyor</strong>
              <p>
                {analytics?.retention.message ??
                  "D1/D7/D30 kohortları için kalıcı günlük aktivite ölçümü etkin değil."}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {tab === "servers" ? (
        <section className="op-section">
          <div className="op-section-head">
            <div>
              <h2>Gelişmiş sunucu izleme</h2>
              <p>
                CPU, bellek, event-loop gecikmesi, 30 Hz oyun tick'i, WebSocket
                ve DB/Redis sağlığı.
              </p>
            </div>
          </div>
          {!telemetry.length ? (
            <div className="op-empty">
              Game-server telemetrisi yapılandırılmamış veya sunucuya
              erişilemiyor.
            </div>
          ) : null}
          {telemetry.map((server, index) => (
            <article className="op-card" key={server.url + index}>
              <div className="op-card-top">
                <div>
                  <div className="op-card-kicker">{server.url}</div>
                  <h3>Game-server {index + 1}</h3>
                </div>
                <Status value={server.ok ? "online" : "offline"} />
              </div>
              {!server.ok ? (
                <p className="op-muted">
                  {server.error ?? "Telemetri alınamadı."}
                </p>
              ) : (
                <>
                  <div className="op-stat-grid compact">
                    <Stat
                      icon={<Cpu size={17} />}
                      label="CPU kullanımı"
                      value={(server.process?.cpuPercent ?? 0).toFixed(1) + "%"}
                    />
                    <Stat
                      icon={<Gauge size={17} />}
                      label="RAM / RSS"
                      value={bytes(server.process?.memory?.rssBytes)}
                      detail={
                        "Heap " + bytes(server.process?.memory?.heapUsedBytes)
                      }
                    />
                    <Stat
                      icon={<Activity size={17} />}
                      label="Tick p95"
                      value={(server.tick?.p95Ms ?? 0).toFixed(2) + " ms"}
                      detail={
                        "p99 " + (server.tick?.p99Ms ?? 0).toFixed(2) + " ms"
                      }
                    />
                    <Stat
                      icon={<Clock3 size={17} />}
                      label="Event loop p99"
                      value={
                        (server.eventLoopDelay?.p99Ms ?? 0).toFixed(2) + " ms"
                      }
                      detail={
                        "p95 " +
                        (server.eventLoopDelay?.p95Ms ?? 0).toFixed(2) +
                        " ms"
                      }
                    />
                    <Stat
                      icon={<Users size={17} />}
                      label="Oyuncu / bağlantı"
                      value={number(server.runtime?.players)}
                      detail={
                        number(server.runtime?.websocketConnections) +
                        " WebSocket"
                      }
                    />
                    <Stat
                      icon={<Server size={17} />}
                      label="Oda sayısı"
                      value={number(server.runtime?.rooms)}
                      detail={number(server.runtime?.observers) + " izleyici"}
                    />
                  </div>
                  <div className="op-health-row">
                    <span>
                      <Database size={15} /> DB{" "}
                      {server.database?.ok
                        ? (server.database.latencyMs ?? 0) + " ms"
                        : "erişilemiyor"}
                    </span>
                    <span>
                      Redis{" "}
                      {server.runtime?.redisEnabled
                        ? server.runtime.redisReady
                          ? "hazır"
                          : "bağlantı yok"
                        : "kullanılmıyor"}
                    </span>
                    <span>
                      Çalışma {duration(server.process?.uptimeSeconds)}
                    </span>
                  </div>
                </>
              )}
            </article>
          ))}
        </section>
      ) : null}

      {tab === "reports" ? (
        <section className="op-section">
          <div className="op-section-head">
            <div>
              <h2>Gelişmiş rapor iş akışı</h2>
              <p>
                Moderatör atama, öncelik ve gizli iç not. Bu notlar raporu açan
                oyuncuya gösterilmez.
              </p>
            </div>
            <span className="op-count">{reports.length} rapor</span>
          </div>
          {reports.map((report) => {
            const draft = reportDrafts[report.id] ?? {
              assignedToUserId: report.workflow.assignedToUserId ?? "",
              priority: report.workflow.priority ?? "normal",
              internalNote: report.workflow.internalNote ?? "",
            };
            return (
              <article className="op-card op-report-card" key={report.id}>
                <div className="op-card-top">
                  <div>
                    <div className="op-card-kicker">
                      {report.category} · {date(report.createdAt)}
                    </div>
                    <h3>
                      {report.reporterName} →{" "}
                      {report.targetName ?? "Hedef belirtilmemiş"}
                    </h3>
                  </div>
                  <Status value={report.status} />
                </div>
                <p>{report.details}</p>
                <div className="op-form-grid">
                  <label>
                    Atanan admin kullanıcı UUID
                    <input
                      value={draft.assignedToUserId}
                      placeholder="Admin kullanıcı kimliği"
                      onChange={(event) =>
                        setReportDrafts((prev) => ({
                          ...prev,
                          [report.id]: {
                            ...draft,
                            assignedToUserId: event.target.value,
                          },
                        }))
                      }
                    />
                  </label>
                  <label>
                    Öncelik
                    <select
                      value={draft.priority}
                      onChange={(event) =>
                        setReportDrafts((prev) => ({
                          ...prev,
                          [report.id]: {
                            ...draft,
                            priority: event.target.value,
                          },
                        }))
                      }
                    >
                      <option value="low">Düşük</option>
                      <option value="normal">Normal</option>
                      <option value="high">Yüksek</option>
                      <option value="urgent">Acil</option>
                    </select>
                  </label>
                </div>
                <label className="op-full-label">
                  Yalnızca adminlerin görebildiği iç not
                  <textarea
                    rows={2}
                    value={draft.internalNote}
                    onChange={(event) =>
                      setReportDrafts((prev) => ({
                        ...prev,
                        [report.id]: {
                          ...draft,
                          internalNote: event.target.value,
                        },
                      }))
                    }
                  />
                </label>
                <div className="op-actions">
                  <button
                    type="button"
                    className="op-button primary"
                    disabled={busy === "report-" + report.id}
                    onClick={() => void saveReport(report)}
                  >
                    İş akışını kaydet
                  </button>
                  <small>
                    Atama, öncelik ve not değişiklikleri denetim kaydına
                    yazılır.
                  </small>
                </div>
              </article>
            );
          })}
          {!reports.length ? (
            <div className="op-empty">İşlem bekleyen rapor bulunamadı.</div>
          ) : null}
        </section>
      ) : null}

      {tab === "records" ? (
        <section className="op-section">
          <div className="op-section-head">
            <div>
              <h2>Gerçek rekorlar</h2>
              <p>
                Her odanın yalnızca mevcut en iyi rank-1 kaydı gösterilir.
                Maç başına oyuncu sıralamaları ayrı rekor olarak listelenmez.
              </p>
            </div>
            <span className="op-count">{records.length} rekor</span>
          </div>
          {records.map((record) => {
            const draft = recordDrafts[record.id] ?? {
              reviewStatus: record.reviewStatus,
              reviewNote: record.reviewNote ?? "",
              userId: record.userId ?? "",
              recordTitle: record.recordTitle ?? record.playerName,
            };
            const hasCurrentOwner = Boolean(record.userId);
            const currentOwnerInOptions = recordPlayerOptions.some(
              (player) => player.id === record.userId,
            );
            return (
              <article className="op-card op-record-card" key={record.id}>
                <div className="op-card-top">
                  <div>
                    <div className="op-card-kicker">
                      {record.roomId.toUpperCase()} · {date(record.createdAt)}
                    </div>
                    <h3>{record.publicName ?? record.playerName}</h3>
                  </div>
                  <Status value={record.reviewStatus} />
                </div>
                <div className="op-record-summary">
                  <strong>{number(record.score)} puan</strong>
                  <span>Oda rekoru</span>
                  <span>Oyuncu: {record.publicName ?? record.playerName}</span>
                  <span>Maç: {date(record.matchStartedAt ?? record.createdAt)}</span>
                  {record.matchEndedAt ? (
                    <span>Bitiş: {date(record.matchEndedAt)}</span>
                  ) : null}
                  <a
                    className="op-button secondary"
                    href={"/tr/replays?matchId=" + encodeURIComponent(record.matchId)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Bağlı maçı izle
                  </a>
                </div>

                <div className="op-section-head">
                  <div>
                    <h3>Rekor denetimi</h3>
                    <p>
                      Doğrulama ve yanlış sahip düzeltmesi. Sahip değişikliği
                      için listeden oyuncu seç; UUID girilmez.
                    </p>
                  </div>
                </div>
                <div className="op-form-grid three">
                  <label>
                    İnceleme durumu
                    <select
                      value={draft.reviewStatus}
                      onChange={(event) =>
                        setRecordDrafts((prev) => ({
                          ...prev,
                          [record.id]: {
                            ...draft,
                            reviewStatus: event.target.value,
                          },
                        }))
                      }
                    >
                      <option value="pending">İnceleme bekliyor</option>
                      <option value="verified">Doğrulandı</option>
                      <option value="void">Geçersiz</option>
                    </select>
                  </label>
                  <label>
                    Oyuncu ara
                    <input
                      value={recordPlayerSearch}
                      placeholder="Oyuncu adı veya e-posta"
                      onChange={(event) => setRecordPlayerSearch(event.target.value)}
                    />
                  </label>
                  <label>
                    Yeni rekor sahibi
                    <select
                      value={draft.userId}
                      onChange={(event) =>
                        setRecordDrafts((prev) => ({
                          ...prev,
                          [record.id]: { ...draft, userId: event.target.value },
                        }))
                      }
                    >
                      <option value="">Sahip atama / değiştirme yok</option>
                      {hasCurrentOwner && !currentOwnerInOptions ? (
                        <option value={record.userId ?? ""}>
                          {(record.publicName ?? record.playerName) + " · mevcut sahip"}
                        </option>
                      ) : null}
                      {recordPlayerOptions.map((player) => (
                        <option key={player.id} value={player.id}>
                          {(player.publicName ?? player.email) +
                            (player.membershipNumber
                              ? " · #" + player.membershipNumber
                              : "")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="op-full-label">
                    Denetim notu
                    <input
                      value={draft.reviewNote}
                      placeholder="İşlem gerekçesi"
                      onChange={(event) =>
                        setRecordDrafts((prev) => ({
                          ...prev,
                          [record.id]: {
                            ...draft,
                            reviewNote: event.target.value,
                          },
                        }))
                      }
                    />
                  </label>
                </div>
                <div className="op-actions">
                  <button
                    type="button"
                    className="op-button primary"
                    disabled={busy === "record-" + record.id}
                    onClick={() => void saveRecord(record)}
                  >
                    Rekoru denetle / sahibini düzelt
                  </button>
                  <small>
                    Bu işlem maç sonucunu veya kazanılmış galibiyet sayısını silmez.
                  </small>
                </div>

                <div className="op-section-head">
                  <div>
                    <h3>Onur Tablosu adı moderasyonu</h3>
                    <p>
                      Yalnızca Onur Tablosu'nda gösterilen kayıt adı değişir.
                      Oyuncu adı, maç sonucu, sahiplik ve galibiyet korunur.
                    </p>
                  </div>
                </div>
                <div className="op-form-grid">
                  <label>
                    Görünen rekor adı
                    <input
                      value={draft.recordTitle}
                      maxLength={80}
                      onChange={(event) =>
                        setRecordDrafts((prev) => ({
                          ...prev,
                          [record.id]: {
                            ...draft,
                            recordTitle: event.target.value,
                          },
                        }))
                      }
                    />
                  </label>
                </div>
                <div className="op-actions">
                  <button
                    type="button"
                    className="op-button secondary"
                    disabled={
                      busy === "record-name-" + record.id ||
                      !draft.recordTitle.trim()
                    }
                    onClick={() => void saveHallOfFameName(record)}
                  >
                    Yalnızca Onur Tablosu adını kaydet
                  </button>
                </div>
              </article>
            );
          })}
          {!records.length ? (
            <div className="op-empty">
              Denetlenecek gerçek oda rekoru bulunamadı. Henüz doğrulanmış veya
              incelemede rank-1 kayıt yok.
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "security" ? (
        <section className="op-section">
          <div className="op-section-head">
            <div>
              <h2>Admin güvenlik merkezi</h2>
              <p>
                Aktif admin oturumları ve giriş/çıkış geçmişi. Kendi aktif
                oturumun bu ekrandan sonlandırılamaz.
              </p>
            </div>
            <span className="op-count">{sessions.length} aktif oturum</span>
          </div>
          <div className="op-card">
            <h3>Aktif yönetici oturumları</h3>
            {sessions.map((session) => (
              <div className="op-session-row" key={session.id}>
                <div>
                  <strong>
                    {session.publicName ?? session.email ?? session.userId}
                  </strong>
                  <small>
                    {session.roles.join(" · ")} · Son aktivite{" "}
                    {date(session.lastSeenAt)}
                  </small>
                  <small>{session.userAgent ?? "İstemci bilgisi yok"}</small>
                </div>
                <div className="op-session-actions">
                  <Status value="active" />
                  {session.userId === currentUserId ? (
                    <span className="op-muted">Bu oturum</span>
                  ) : (
                    <button
                      type="button"
                      className="op-button danger tiny"
                      disabled={busy === "session-" + session.id}
                      onClick={() =>
                        void runAction(
                          "session-" + session.id,
                          async () => {
                            await api(
                              "/api/admin/security/sessions/" + session.id,
                              { method: "DELETE" },
                            );
                          },
                          "Yönetici oturumu sonlandırıldı.",
                        )
                      }
                    >
                      Oturumu kapat
                    </button>
                  )}
                </div>
              </div>
            ))}
            {!sessions.length ? (
              <p className="op-muted">Aktif yönetici oturumu bulunamadı.</p>
            ) : null}
          </div>
          <div className="op-card">
            <h3>Son kimlik doğrulama olayları</h3>
            {events.map((event) => (
              <div className="op-list-row" key={event.id}>
                <span>
                  {event.publicName ?? event.email ?? "Yönetici"} ·{" "}
                  {event.action} ·{" "}
                  {event.outcome === "failed" ? "başarısız" : "başarılı"}
                  {event.attemptedEmail ? " · " + event.attemptedEmail : ""}
                  {event.suspicious ? " · ŞÜPHELİ TEKRAR" : ""}
                </span>
                <small>{date(event.createdAt)}</small>
              </div>
            ))}
            {!events.length ? (
              <p className="op-muted">
                Henüz kimlik doğrulama olayı kaydedilmedi.
              </p>
            ) : null}
          </div>
          <div className="op-card">
            <h3>Yönetici hesap etkinliği</h3>
            <p className="op-muted">
              Son yönetici aktivitesine göre 30 günden uzun süredir işlem yapmayan hesaplar işaretlenir.
            </p>
            {adminProfiles.map((admin) => (
              <div className="op-list-row" key={admin.userId}>
                <span>
                  <strong>{admin.publicName ?? admin.email ?? admin.userId}</strong>
                  {" · "}{admin.roles.join(" / ")}
                </span>
                <small>
                  {admin.lastActivityAt
                    ? "Son işlem " + date(admin.lastActivityAt)
                    : "Henüz işlem kaydı yok"}
                  {admin.inactiveDays !== null
                    ? " · " + admin.inactiveDays + " gündür pasif"
                    : ""}
                  {admin.inactiveDays !== null && admin.inactiveDays >= 30
                    ? " · İnceleme gerekli"
                    : ""}
                </small>
              </div>
            ))}
            {!adminProfiles.length ? (
              <p className="op-muted">Yönetici hesabı bulunamadı.</p>
            ) : null}
          </div>
        </section>
      ) : null}

      {tab === "alerts" ? (
        <section className="op-section">
          <div className="op-section-head">
            <div>
              <h2>Uyarı ve olay merkezi</h2>
              <p>
                Sunucu erişimi ve 24 saati aşan açık raporları tarar;
                aktif/çözüldü geçmişini saklar.
              </p>
            </div>
            <button
              type="button"
              className="op-button primary"
              disabled={busy === "alert-scan"}
              onClick={() =>
                void runAction(
                  "alert-scan",
                  async () => {
                    await api("/api/admin/alerts", { method: "POST" });
                  },
                  "Uyarı taraması tamamlandı.",
                )
              }
            >
              <Bell size={15} /> Uyarıları tara
            </button>
          </div>
          {alerts.map((alert) => (
            <article className="op-card op-alert-row" key={alert.id}>
              <div className="op-alert-icon">
                {alert.severity === "critical" ? (
                  <XCircle size={18} />
                ) : alert.status === "resolved" ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertTriangle size={18} />
                )}
              </div>
              <div className="op-alert-content">
                <div className="op-card-top">
                  <h3>{alert.title}</h3>
                  <div className="op-statuses">
                    <Status value={alert.severity} />
                    <Status value={alert.status} />
                  </div>
                </div>
                <p>{alert.message}</p>
                <small>
                  {alert.category}
                  {alert.targetType ? " · " + alert.targetType : ""}
                  {alert.targetId ? " · " + alert.targetId : ""}
                  {" · "}İlk görülme {date(alert.firstSeenAt)} · Son görülme {date(alert.lastSeenAt)}
                  {alert.resolvedAt ? " · Çözülme " + date(alert.resolvedAt) : ""}
                </small>
                {alert.history?.length ? (
                  <details className="op-alert-history">
                    <summary>İşlem geçmişi ({alert.history.length})</summary>
                    {alert.history.map((item) => (
                      <div className="op-list-row" key={item.id}>
                        <span>{item.action} · {item.reason ?? "Açıklama yok"}</span>
                        <small>{date(item.createdAt)}</small>
                      </div>
                    ))}
                  </details>
                ) : null}
              </div>
            </article>
          ))}
          {!alerts.length ? (
            <div className="op-empty">
              Henüz uyarı kaydı yok. İlk taramayı çalıştır.
            </div>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
