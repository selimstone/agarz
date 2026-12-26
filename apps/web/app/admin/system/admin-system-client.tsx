"use client";

import { useCallback, useEffect, useState } from "react";

type RoomId = "ffa-1" | "ffa-2" | "ffa-3" | "ffa-4" | "ffa-5";
type RoomSettings = {
  enabled: boolean;
  durationMinutes: number;
  maxPlayers: number;
  startingMass: number;
  foodTargetCount: number;
  virusTargetCount: number;
  goldBoostSmallCost: number;
  goldBoostSmallMass: number;
  goldBoostLargeCost: number;
  goldBoostLargeMass: number;
};
type LivePlayer = {
  playerId: string;
  accountId: string | null;
  membershipNumber: number | null;
  name: string;
  score: number;
  cells: number;
  alive: boolean;
  gold: number | null;
};
type LiveRoom = {
  roomId: RoomId;
  enabled: boolean;
  durationMinutes: number;
  maxPlayers: number;
  startingMass: number;
  foodTargetCount: number;
  virusTargetCount: number;
  goldBoostSmallCost: number;
  goldBoostSmallMass: number;
  goldBoostLargeCost: number;
  goldBoostLargeMass: number;
  remainingSeconds: number;
  matchId: string | null;
  players: LivePlayer[];
};
type Server = {
  url: string;
  ok: boolean;
  status: string;
  instanceId: string | null;
  region: string;
  redis: string;
  metrics: {
    activeWebSockets?: number;
    processRssMb?: number;
    tick?: {
      latestProcessingMs?: number;
      maxProcessingMs?: number;
      latestLagMs?: number;
      totalTicks?: number;
    };
    security?: {
      protocolViolations?: number;
      protocolDisconnects?: number;
      rateLimitDisconnects?: number;
      replayedSequences?: number;
      invalidPayloads?: number;
      observerWriteAttempts?: number;
    };
  } | null;
  ownedRooms: string[];
  rooms: LiveRoom[];
  error: string | null;
};
type RoomMap = Record<RoomId, RoomSettings>;
type GlobalSettings = {
  maintenanceMode: boolean;
  chatEnabled: boolean;
  ffaEnabled: boolean;
  maxPlayersPerRoom: number;
  matchDurationMinutes: number;
};
const roomIds: RoomId[] = ["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"];
const fields: Array<{
  key: Exclude<keyof RoomSettings, "enabled">;
  label: string;
  min: number;
  max: number;
}> = [
  { key: "durationMinutes", label: "Oyun süresi (dakika)", min: 1, max: 180 },
  { key: "maxPlayers", label: "Maksimum oyuncu", min: 2, max: 200 },
  {
    key: "startingMass",
    label: "Başlangıç skoru/kütlesi",
    min: 10,
    max: 10_000,
  },
  { key: "foodTargetCount", label: "Food hedefi", min: 100, max: 10_000 },
  { key: "virusTargetCount", label: "Virus hedefi", min: 0, max: 500 },
  {
    key: "goldBoostSmallCost",
    label: "Küçük Gold boost maliyeti",
    min: 1,
    max: 100_000,
  },
  {
    key: "goldBoostSmallMass",
    label: "Küçük Gold boost kazancı",
    min: 1,
    max: 100_000,
  },
  {
    key: "goldBoostLargeCost",
    label: "Büyük Gold boost maliyeti",
    min: 1,
    max: 1_000_000,
  },
  {
    key: "goldBoostLargeMass",
    label: "Büyük Gold boost kazancı",
    min: 1,
    max: 1_000_000,
  },
];
function formatTime(value: number) {
  const seconds = Math.max(0, value);
  const minutes = Math.floor(seconds / 60);
  return (
    String(minutes).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0")
  );
}
export default function AdminSystemClient() {
  const [rooms, setRooms] = useState<RoomMap | null>(null);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(
    null,
  );
  const [servers, setServers] = useState<Server[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [serverAdminConfigured, setServerAdminConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [lastChecked, setLastChecked] = useState("");
  const [serverStateReceivedAt, setServerStateReceivedAt] = useState(0);
  const [busyCommand, setBusyCommand] = useState("");
  const [tick, setTick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/system", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "FFA sistem verileri alınamadı.");
      setRooms(data.rooms ?? null);
      setGlobalSettings(data.globalSettings ?? null);
      setServers(data.servers ?? []);
      setCanEdit(Boolean(data.permissions?.canEdit));
      setServerAdminConfigured(Boolean(data.serverAdminConfigured));
      setLastChecked(data.checkedAt ?? "");
      setServerStateReceivedAt(Date.now());
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "FFA sistem verileri alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const refreshTimer = window.setInterval(() => void refresh(), 10_000);
    const clockTimer = window.setInterval(
      () => setTick((value) => value + 1),
      1_000,
    );
    return () => {
      window.clearInterval(refreshTimer);
      window.clearInterval(clockTimer);
    };
  }, [refresh]);

  function changeRoom<K extends keyof RoomSettings>(
    roomId: RoomId,
    key: K,
    value: RoomSettings[K],
  ) {
    setRooms((current) =>
      current
        ? {
            ...current,
            [roomId]: { ...current[roomId], [key]: value },
          }
        : current,
    );
  }

  function changeGlobal<K extends keyof GlobalSettings>(
    key: K,
    value: GlobalSettings[K],
  ) {
    setGlobalSettings((current) =>
      current ? { ...current, [key]: value } : current,
    );
  }

  async function saveSettings() {
    if (!rooms || !globalSettings || !canEdit) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/system", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rooms, globalSettings }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "FFA ayarları kaydedilemedi.");
      setRooms(data.rooms ?? rooms);
      setMessage(data.message ?? "FFA ayarları kaydedildi.");
      await refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "FFA ayarları kaydedilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function sendCommand(
    action: "start-match" | "end-match" | "score-add" | "gold-add",
    roomId: RoomId,
    player?: LivePlayer,
  ) {
    const isMatchAction = action === "start-match" || action === "end-match";
    if (!isMatchAction && (!player?.accountId || !player.alive)) {
      setMessage("İşlem için o odada canlı ve hesaba bağlı bir oyuncu seç.");
      return;
    }
    let amount: number | undefined;
    if (!isMatchAction) {
      const raw = window.prompt(
        action === "score-add"
          ? player!.name + " için eklenecek skor miktarı:"
          : player!.name + " için eklenecek Gold miktarı:",
        action === "score-add" ? "100" : "100",
      );
      if (raw === null) return;
      amount = Number(raw);
      if (!Number.isSafeInteger(amount) || amount < 1) {
        setMessage("Pozitif tam sayı gir.");
        return;
      }
    } else if (
      !window.confirm(
        action === "end-match"
          ? roomId.toUpperCase() +
              " maçını bitirip sonuçları kaydetmek ve yeni tur açmak istiyor musun?"
          : roomId.toUpperCase() +
              " maçının sayacını şimdi başlatmak / sıfırlamak istiyor musun?",
      )
    ) {
      return;
    }
    const reason = window.prompt(
      "İşlem gerekçesi (en az 5 karakter):",
      action === "end-match"
        ? "Admin tarafından maç sonlandırıldı."
        : action === "start-match"
          ? "Admin FFA maç zamanlayıcısını başlattı."
          : "Admin FFA oyuncu düzeltmesi",
    );
    if (!reason || reason.trim().length < 5) {
      setMessage("İşlem gerekçesi en az 5 karakter olmalı.");
      return;
    }
    const key = roomId + ":" + (player?.accountId ?? action);
    setBusyCommand(key);
    setMessage("");
    try {
      const response = await fetch("/api/admin/system/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          roomId,
          ...(player?.accountId ? { accountId: player.accountId } : {}),
          ...(amount !== undefined ? { amount } : {}),
          reason: reason.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "FFA komutu uygulanamadı.");
      setMessage(
        action === "end-match"
          ? roomId.toUpperCase() + " maçı kaydedildi ve yeni tur açıldı."
          : action === "start-match"
            ? roomId.toUpperCase() + " maç sayacı sunucuda sıfırlandı."
            : player!.name +
              " için değişiklik canlı oyuna ve veritabanına uygulandı.",
      );
      await refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "FFA komutu uygulanamadı.",
      );
    } finally {
      setBusyCommand("");
    }
  }

  function findLiveRoom(roomId: RoomId) {
    for (const server of servers) {
      const room = server.rooms.find((entry) => entry.roomId === roomId);
      if (room) return { server, room };
    }
    return null;
  }

  return (
    <section className="admin-section admin-system-page">
      <div className="admin-section-title">
        <div>
          <h2>FFA Server / System Yönetimi</h2>
          <p>
            Oda ayarları Supabase'de saklanır. Canlı oyuncu ve kontrol verileri
            doğrudan oda sahibi FFA sunucusundan okunur.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void refresh();
          }}
          disabled={loading}
        >
          {loading ? "Yenileniyor..." : "Durumu yenile"}
        </button>
      </div>

      {!serverAdminConfigured && (
        <p className="admin-message denied">
          GAME_SERVER_ADMIN_TOKEN yapılandırılmamış. Ayarlar veritabanına
          kaydedilebilir ancak canlı oyuncu/komut bağlantısı için aynı en az 32
          karakterli token web ve oyun sunucusu ortamına eklenmelidir.
        </p>
      )}
      {message && (
        <p className="admin-message" role="status">
          {message}
        </p>
      )}

      {rooms && globalSettings && (
        <>
          <div className="admin-system-summary">
            <div>
              <strong>{servers.filter((server) => server.ok).length}</strong>
              <span>Bağlı sunucu örneği</span>
            </div>
            <div>
              <strong>
                {servers.reduce(
                  (total, server) =>
                    total +
                    server.rooms.reduce(
                      (sum, room) => sum + room.players.length,
                      0,
                    ),
                  0,
                )}
              </strong>
              <span>Canlı oyuncu</span>
            </div>
            <div>
              <strong>
                {serverAdminConfigured ? "Yetkili" : "Salt kayıt"}
              </strong>
              <span>Kontrol bağlantısı</span>
            </div>
            <div>
              <strong>
                {lastChecked
                  ? new Date(lastChecked).toLocaleTimeString("tr-TR")
                  : "—"}
              </strong>
              <span>Son kontrol</span>
            </div>
          </div>
          <div className="admin-system-server-grid">
            {servers.map((server) => (
              <article className="admin-system-server-card" key={server.url}>
                <div className="admin-system-server-card__heading">
                  <strong>{server.instanceId ?? server.url}</strong>
                  <span className={server.ok ? "online" : "offline"}>
                    {server.ok ? "Çevrimiçi" : "Erişilemiyor"}
                  </span>
                </div>
                <small>
                  Bölge: {server.region.toUpperCase()} · Redis: {server.redis}
                </small>
                <small>
                  Sahip olunan odalar:{" "}
                  {server.ownedRooms.length
                    ? server.ownedRooms.map((room) => room.toUpperCase()).join(", ")
                    : "Henüz oda yok"}
                </small>
                {server.metrics ? (
                  <div className="admin-system-server-card__metrics">
                    <span>{server.metrics.activeWebSockets ?? 0} WS</span>
                    <span>{server.metrics.processRssMb ?? 0} MB RAM</span>
                    <span>{server.metrics.tick?.latestProcessingMs ?? 0} ms/tick</span>
                    <span>{server.metrics.tick?.latestLagMs ?? 0} ms gecikme</span>
                  </div>
                ) : (
                  <small>Canlı performans ölçümü alınamadı.</small>
                )}
                {server.metrics ? (
                  server.ok &&
                  server.redis === "ok" &&
                  (server.metrics.processRssMb ?? 0) <= 512 &&
                  (server.metrics.tick?.latestProcessingMs ?? 0) <= 30 &&
                  (server.metrics.tick?.latestLagMs ?? 0) <= 100 ? (
                    <small className="admin-system-server-card__health admin-system-server-card__health--ok">
                      İzleme: eşikler normal
                    </small>
                  ) : (
                    <small className="admin-system-server-card__health admin-system-server-card__health--warning">
                      Uyarı: Redis, RAM, tick süresi veya gecikme eşiğini kontrol et.
                    </small>
                  )
                ) : null}
                {server.metrics?.security ? (
                  <small>
                    Protokol ihlali: {server.metrics.security.protocolViolations ?? 0}
                    {" · "}Rate limit: {server.metrics.security.rateLimitDisconnects ?? 0}
                  </small>
                ) : null}
                {server.error ? (
                  <small className="admin-system-server-card__error">{server.error}</small>
                ) : null}
              </article>
            ))}
          </div>
          {globalSettings && (
            <section className="admin-system-global-settings">
              <div className="admin-section-title">
                <div>
                  <h3>Genel oyun ayarları</h3>
                  <p>
                    Tüm FFA odalarını etkileyen çalışma ayarları. Değişiklikler
                    Supabase'e kaydedilir ve bağlı oyun sunucularına iletilir.
                  </p>
                </div>
              </div>
              <div className="admin-ffa-global-grid">
                <label>
                  <input
                    type="checkbox"
                    checked={globalSettings.ffaEnabled}
                    disabled={!canEdit}
                    onChange={(event) =>
                      changeGlobal("ffaEnabled", event.target.checked)
                    }
                  />
                  FFA genel olarak aktif
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={globalSettings.maintenanceMode}
                    disabled={!canEdit}
                    onChange={(event) =>
                      changeGlobal("maintenanceMode", event.target.checked)
                    }
                  />
                  Bakım modu
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={globalSettings.chatEnabled}
                    disabled={!canEdit}
                    onChange={(event) =>
                      changeGlobal("chatEnabled", event.target.checked)
                    }
                  />
                  Sohbet aktif
                </label>
                <label>
                  Varsayılan oyuncu sınırı
                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={globalSettings.maxPlayersPerRoom}
                    disabled={!canEdit}
                    onChange={(event) =>
                      changeGlobal(
                        "maxPlayersPerRoom",
                        Number(event.target.value),
                      )
                    }
                  />
                </label>
                <label>
                  Genel varsayılan maç süresi (dakika)
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={globalSettings.matchDurationMinutes}
                    disabled={!canEdit}
                    onChange={(event) =>
                      changeGlobal(
                        "matchDurationMinutes",
                        Number(event.target.value),
                      )
                    }
                  />
                </label>
              </div>
            </section>
          )}
          <div className="admin-ffa-room-grid">
            {roomIds.map((roomId) => {
              const settings = rooms[roomId];
              const live = findLiveRoom(roomId);
              const liveRoom = live?.room;
              const shownRemaining =
                liveRoom && typeof liveRoom.remainingSeconds === "number"
                  ? Math.max(
                      0,
                      liveRoom.remainingSeconds -
                        Math.floor(
                          (Date.now() - serverStateReceivedAt) / 1_000,
                        ),
                    )
                  : null;
              return (
                <article className="admin-ffa-room-card" key={roomId}>
                  <header>
                    <div>
                      <h3>{roomId.toUpperCase()}</h3>
                      <small>
                        {live?.server.instanceId ??
                          "Sunucu bağlantısı bekleniyor"}
                      </small>
                    </div>
                    <span
                      className={
                        liveRoom?.enabled
                          ? "admin-server-state online"
                          : "admin-server-state offline"
                      }
                    >
                      {liveRoom
                        ? liveRoom.enabled
                          ? "Açık"
                          : "Kapalı"
                        : "Çevrimdışı"}
                    </span>
                  </header>
                  <div className="admin-ffa-live-stats">
                    <div>
                      <strong>
                        {shownRemaining === null
                          ? "—"
                          : formatTime(shownRemaining)}
                      </strong>
                      <span>Kalan süre</span>
                    </div>
                    <div>
                      <strong>
                        {liveRoom?.players.length ?? "—"}/
                        {liveRoom?.maxPlayers ?? settings.maxPlayers}
                      </strong>
                      <span>Oyuncu</span>
                    </div>
                    <div>
                      <strong>
                        {liveRoom?.matchId ? liveRoom.matchId.slice(0, 8) : "—"}
                      </strong>
                      <span>Maç ID</span>
                    </div>
                  </div>
                  <label className="admin-ffa-toggle">
                    <input
                      type="checkbox"
                      checked={settings.enabled}
                      disabled={!canEdit}
                      onChange={(event) =>
                        changeRoom(roomId, "enabled", event.target.checked)
                      }
                    />
                    Oda bağlantılara açık
                  </label>
                  <div className="admin-ffa-settings-grid">
                    {fields.map((field) => (
                      <label key={field.key}>
                        {field.label}
                        <input
                          type="number"
                          min={field.min}
                          max={field.max}
                          value={settings[field.key]}
                          disabled={!canEdit}
                          onChange={(event) =>
                            changeRoom(
                              roomId,
                              field.key,
                              Number(event.target.value),
                            )
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <div className="admin-ffa-actions">
                    <button
                      type="button"
                      disabled={
                        !canEdit ||
                        !serverAdminConfigured ||
                        !liveRoom ||
                        busyCommand === roomId + ":start-match"
                      }
                      onClick={() => void sendCommand("start-match", roomId)}
                    >
                      Süreyi başlat / sıfırla
                    </button>
                    <button
                      type="button"
                      disabled={
                        !canEdit ||
                        !serverAdminConfigured ||
                        !liveRoom ||
                        busyCommand === roomId + ":end-match"
                      }
                      onClick={() => void sendCommand("end-match", roomId)}
                    >
                      Maçı bitir ve yeni tur aç
                    </button>
                  </div>
                  <div className="admin-ffa-player-list">
                    <h4>Canlı oyuncular ({liveRoom?.players.length ?? 0})</h4>
                    {!liveRoom?.players.length ? (
                      <p className="admin-empty">
                        Bu oda örneğinde canlı oyuncu yok.
                      </p>
                    ) : (
                      liveRoom.players.map((player) => (
                        <article key={player.playerId}>
                          <div>
                            <strong>{player.name}</strong>
                            <small>
                              {player.membershipNumber
                                ? "Üye #" + player.membershipNumber
                                : "Misafir"}
                              {" · "}
                              {player.score.toLocaleString("tr-TR")} skor
                              {" · "}
                              {player.gold === null
                                ? "Gold —"
                                : player.gold.toLocaleString("tr-TR") + " Gold"}
                            </small>
                          </div>
                          {player.accountId && player.alive && (
                            <div className="admin-ffa-player-actions">
                              <button
                                type="button"
                                disabled={
                                  !canEdit ||
                                  !serverAdminConfigured ||
                                  busyCommand ===
                                    roomId + ":" + player.accountId
                                }
                                onClick={() =>
                                  void sendCommand("score-add", roomId, player)
                                }
                              >
                                Skor ekle
                              </button>
                              <button
                                type="button"
                                disabled={
                                  !canEdit ||
                                  !serverAdminConfigured ||
                                  busyCommand ===
                                    roomId + ":" + player.accountId
                                }
                                onClick={() =>
                                  void sendCommand("gold-add", roomId, player)
                                }
                              >
                                Gold ekle
                              </button>
                            </div>
                          )}
                        </article>
                      ))
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {canEdit && (
            <div className="admin-system-save">
              <p>
                Kaydetme sonrası ayarlar Supabase'e yazılır, bağlı oyun
                sunucuları reload komutuyla güncellenir; ayrıca sunucu 10
                saniyede bir DB ayarlarını yeniler.
              </p>
              <button
                type="button"
                onClick={() => void saveSettings()}
                disabled={saving}
              >
                {saving ? "Kaydediliyor..." : "Bütün FFA ayarlarını kaydet"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
