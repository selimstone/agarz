"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Shield, ShieldOff } from "lucide-react";

type IpControl = {
  ipAddress: string;
  failedAttempts: number;
  lockedUntil: string | null;
  bannedAt: string | null;
  lastFailedAt: string | null;
  lastAttemptedEmail: string | null;
  lastUserAgent: string | null;
  updatedAt: string;
  state: "banned" | "locked" | "attempts";
};

function date(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString("tr-TR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Europe/Istanbul",
      });
}

export default function AdminIpControls() {
  const [entries, setEntries] = useState<IpControl[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyIp, setBusyIp] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/ip-controls", {
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "IP engel kayıtları alınamadı.");
      setEntries(data.entries ?? []);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "IP engel kayıtları alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function clear(ipAddress: string) {
    setBusyIp(ipAddress);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/ip-controls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ipAddress }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "IP engeli kaldırılamadı.");
      setNotice(ipAddress + " adresinin engeli kaldırıldı.");
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "IP engeli kaldırılamadı.",
      );
    } finally {
      setBusyIp("");
    }
  }

  return (
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">KURUC U GÜVENLİĞİ</span>
          <h1>IP engelleri</h1>
          <p>
            Yönetici girişindeki hatalı denemeleri ve geçici veya kalıcı IP
            engellerini yönet.
          </p>
        </div>
        <button
          className="ac-button ac-button-secondary"
          type="button"
          disabled={loading}
          onClick={() => void refresh()}
        >
          <RefreshCw size={14} />
          Yenile
        </button>
      </div>

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">OTOMATİK KORUMA</span>
            <h2>Giriş denemesi sınırları</h2>
          </div>
        </div>
        <div className="ac-ip-rules">
          <div><strong>3 hatalı giriş</strong><span>15 dakika kilit</span></div>
          <div><strong>6 hatalı giriş</strong><span>30 dakika kilit</span></div>
          <div><strong>9 hatalı giriş</strong><span>Kalıcı IP engeli</span></div>
        </div>
        <p className="ac-ip-note">
          Başarılı yönetici girişi deneme sayacını sıfırlar. Kilit süresi bitince
          denemeler kaldığı sayıdan devam eder. Kalıcı engeli yalnızca kurucu
          kaldırabilir.
        </p>
      </section>

      {notice ? <div className="ac-feedback" role="status">{notice}</div> : null}
      {error ? <div className="ac-feedback is-danger" role="alert">{error}</div> : null}

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">IP KAYITLARI</span>
            <h2>Engellenen ve şüpheli adresler</h2>
            <p>Yalnızca kurucu bu kayıtları görüntüleyebilir ve engeli kaldırabilir.</p>
          </div>
          <span className="ac-count">{entries.length}</span>
        </div>

        {loading ? (
          <div className="ac-empty-state">IP kayıtları yükleniyor…</div>
        ) : entries.length ? (
          <div className="ac-ip-list">
            {entries.map((entry) => {
              const banned = Boolean(entry.bannedAt);
              const locked = Boolean(
                entry.lockedUntil && new Date(entry.lockedUntil).getTime() > Date.now(),
              );
              return (
                <article className="ac-ip-card" key={entry.ipAddress}>
                  <div className="ac-ip-card-main">
                    <div className="ac-ip-card-heading">
                      <strong>{entry.ipAddress}</strong>
                      <span className={"ac-state-pill " + (banned ? "is-danger" : locked ? "is-warning" : "is-muted")}>
                        {banned ? "Kalıcı engel" : locked ? "Geçici kilit" : "Deneme kaydı"}
                      </span>
                    </div>
                    <div className="ac-ip-card-details">
                      <span>Hatalı giriş: <b>{entry.failedAttempts}</b></span>
                      <span>Kilit bitişi: <b>{date(entry.lockedUntil)}</b></span>
                      <span>Engel tarihi: <b>{date(entry.bannedAt)}</b></span>
                      <span>Son deneme: <b>{date(entry.lastFailedAt)}</b></span>
                      {entry.lastAttemptedEmail ? (
                        <span>Deneme e-postası: <b>{entry.lastAttemptedEmail}</b></span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    className="ac-button ac-button-secondary"
                    type="button"
                    disabled={busyIp === entry.ipAddress || (!banned && !locked && entry.failedAttempts === 0)}
                    onClick={() => void clear(entry.ipAddress)}
                  >
                    <ShieldOff size={14} />
                    {busyIp === entry.ipAddress ? "Kaldırılıyor..." : "Engeli kaldır"}
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="ac-empty-state">
            <Shield size={24} />
            <strong>IP engel kaydı yok</strong>
            <p>Başarısız yönetici girişleri burada görünür.</p>
          </div>
        )}
      </section>
    </main>
  );
}
