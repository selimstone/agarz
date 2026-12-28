"use client";

import { useCallback, useEffect, useState } from "react";
import { Gamepad2, Server, ShieldCheck, Users } from "lucide-react";

type RoomId = string;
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
  winnerRewardGold: number;
  safeZoneEnabled: boolean;
  safeZoneCount: number;
  safeZoneStartDelaySeconds: number;
  safeZoneShrinkIntervalSeconds: number;
  safeZoneShrinkFactor: number;
  safeZoneMinimumRadius: number;
  safeZoneDamagePerSecond: number;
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
  observers?: number;
};
type Server = {
  url: string;
  ok: boolean;
  status: string;
  instanceId: string | null;
  ownedRooms: string[];
  rooms: LiveRoom[];
  error: string | null;
};
type RoomMap = Record<string, RoomSettings>;
type GlobalSettings = {
  maintenanceMode: boolean;
  chatEnabled: boolean;
  ffaEnabled: boolean;
  maxPlayersPerRoom: number;
  matchDurationMinutes: number;
};
const defaultRoomIds: RoomId[] = [
  "ffa-1",
  "ffa-2",
  "ffa-3",
  "ffa-4",
  "ffa-5",
  "ffa-6",
  "safe-zone-1",
  "safe-zone-2",
];
const fields: Array<{
  key: Exclude<
    keyof RoomSettings,
    | "enabled"
    | "safeZoneEnabled"
    | "safeZoneCount"
    | "safeZoneStartDelaySeconds"
    | "safeZoneShrinkIntervalSeconds"
    | "safeZoneShrinkFactor"
    | "safeZoneMinimumRadius"
    | "safeZoneDamagePerSecond"
  >;
  label: string;
  min: number;
  max: number;
  step?: number;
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
  {
    key: "winnerRewardGold",
    label: "Maç birincisi Gold ödülü",
    min: 0,
    max: 1_000_000,
  },
];
const safeZoneFields: Array<{
  key:
    | "safeZoneCount"
    | "safeZoneStartDelaySeconds"
    | "safeZoneShrinkIntervalSeconds"
    | "safeZoneShrinkFactor"
    | "safeZoneMinimumRadius"
    | "safeZoneDamagePerSecond";
  label: string;
  min: number;
  max: number;
  step?: number;
}> = [
  {
    key: "safeZoneCount",
    label: "Safe Zone bölge sayısı",
    min: 1,
    max: 4,
  },
  {
    key: "safeZoneStartDelaySeconds",
    label: "Safe Zone başlangıç gecikmesi (sn)",
    min: 0,
    max: 3_600,
  },
  {
    key: "safeZoneShrinkIntervalSeconds",
    label: "Safe Zone küçülme aralığı (sn)",
    min: 10,
    max: 3_600,
  },
  {
    key: "safeZoneShrinkFactor",
    label: "Safe Zone küçülme katsayısı",
    min: 0.5,
    max: 0.99,
    step: 0.01,
  },
  {
    key: "safeZoneMinimumRadius",
    label: "Safe Zone minimum yarıçap",
    min: 100,
    max: 5_000,
  },
  {
    key: "safeZoneDamagePerSecond",
    label: "Safe Zone saniyelik kütle hasarı",
    min: 0,
    max: 1_000,
    step: 0.1,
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
  const [newRoomType, setNewRoomType] = useState<"ffa" | "safe-zone">("ffa");
  const roomIds: RoomId[] = rooms
    ? Object.keys(rooms).sort((a, b) => {
        const aSafe = a.startsWith("safe-zone-") ? 1 : 0;
        const bSafe = b.startsWith("safe-zone-") ? 1 : 0;
        return (
          aSafe - bSafe || a.localeCompare(b, undefined, { numeric: true })
        );
      })
    : defaultRoomIds;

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

  async function removeRoom(roomId: RoomId, playerCount: number) {
    if (!rooms || !globalSettings || !canEdit || saving) return;
    if (playerCount > 0) {
      setMessage("Canlı oyuncusu veya izleyicisi olan oda kaldırılamaz.");
      return;
    }
    if (
      !window.confirm(
        roomId.toUpperCase() +
          " odasını kalıcı olarak silmek istediğine emin misin?",
      )
    )
      return;

    const next = { ...rooms };
    delete next[roomId];
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/system", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rooms: next, globalSettings }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Oyun modu silinemedi.");
      setRooms(data.rooms ?? next);
      await refresh();
      setMessage(roomId.toUpperCase() + " kalıcı olarak silindi.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Oyun modu silinemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function addRoom() {
    if (!rooms || !globalSettings || !canEdit || saving) return;
    if (Object.keys(rooms).length >= 100) {
      setMessage("En fazla 100 oyun odası tanımlanabilir.");
      return;
    }
    const prefix = newRoomType;
    const lastNumber = Object.keys(rooms)
      .filter((id) => id.startsWith(prefix + "-"))
      .map((id) => Number(id.slice(prefix.length + 1)))
      .filter(Number.isSafeInteger)
      .reduce((max, value) => Math.max(max, value), 0);
    const nextNumber = lastNumber + 1;
    if (nextNumber > 999) {
      setMessage("Bu oda türü için en fazla 999 numaraya ulaşılabilir.");
      return;
    }
    const roomId = prefix + "-" + nextNumber;
    const template =
      rooms[prefix === "ffa" ? "ffa-2" : "safe-zone-1"] ??
      rooms["ffa-1"] ??
      Object.values(rooms)[0] ?? {
        enabled: true,
        durationMinutes: 10,
        maxPlayers: 100,
        startingMass: 30,
        foodTargetCount: 1_450,
        virusTargetCount: 42,
        goldBoostSmallCost: 10,
        goldBoostSmallMass: 50,
        goldBoostLargeCost: 100,
        goldBoostLargeMass: 250,
        winnerRewardGold: 50_000,
        safeZoneEnabled: prefix === "safe-zone",
        safeZoneCount: 1,
        safeZoneStartDelaySeconds: 60,
        safeZoneShrinkIntervalSeconds: 90,
        safeZoneShrinkFactor: 0.82,
        safeZoneMinimumRadius: 600,
        safeZoneDamagePerSecond: 0,
      };

    const nextRooms = {
      ...rooms,
      [roomId]: {
        ...template,
        enabled: true,
        safeZoneEnabled: prefix === "safe-zone",
      },
    };

    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/system", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rooms: nextRooms, globalSettings }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Yeni FFA odası kaydedilemedi.");
      setRooms(data.rooms ?? nextRooms);
      const runtimeMessage =
        typeof data.message === "string"
          ? data.message
          : "Oyun sunucusu oda ayarlarını yenileyecek.";
      await refresh();
      setMessage(
        roomId.toUpperCase() +
          " odası Supabase'e kaydedildi. " +
          runtimeMessage,
      );
    } catch (error) {
      setRooms(rooms);
      setMessage(
        error instanceof Error
          ? error.message
          : "Yeni FFA odası kaydedilemedi.",
      );
    } finally {
      setSaving(false);
    }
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
      const successMessage = data.message ?? "FFA ayarları kaydedildi.";
      await refresh();
      setMessage(successMessage);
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
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">CANLI OYUN OPERASYONU</span>
          <h1>FFA kontrol merkezi</h1>
          <p>
            Tüm FFA ve Safe Zone odalarının ayarlarını, canlı oyuncularını ve
            maç komutlarını buradan yönet.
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
          Yenile
        </button>
      </div>

      {!serverAdminConfigured && (
        <div className="ac-feedback is-error" role="status">
          <span>
            Canlı sunucu komutları kapalı. GAME_SERVER_ADMIN_TOKEN web ve oyun
            sunucusu ortamlarında aynı değerle yapılandırılmalı.
          </span>
        </div>
      )}
      {message && (
        <div className="ac-feedback" role="status">
          <span>{message}</span>
        </div>
      )}
      {loading && !rooms && (
        <div className="ac-loading">
          <span className="ac-loader" />
          <strong>FFA odaları yükleniyor</strong>
          <p>Oda ayarları ve canlı sunucu verileri alınıyor.</p>
        </div>
      )}

      {rooms && globalSettings && (
        <>
          <section className="ac-stat-grid">
            <article className="ac-stat-card">
              <span className="ac-stat-icon blue">
                <Server size={18} />
              </span>
              <div>
                <small>Bağlı sunucu</small>
                <strong>{servers.filter((server) => server.ok).length}</strong>
              </div>
            </article>
            <article className="ac-stat-card">
              <span className="ac-stat-icon green">
                <Users size={18} />
              </span>
              <div>
                <small>Canlı oyuncu</small>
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
              </div>
            </article>
            <article className="ac-stat-card">
              <span className="ac-stat-icon amber">
                <Gamepad2 size={18} />
              </span>
              <div>
                <small>Aktif FFA odası</small>
                <strong>
                  {servers.reduce(
                    (total, server) =>
                      total +
                      server.rooms.filter((room) => Boolean(room.matchId))
                        .length,
                    0,
                  )}
                </strong>
              </div>
            </article>
            <article className="ac-stat-card">
              <span className="ac-stat-icon red">
                <ShieldCheck size={18} />
              </span>
              <div>
                <small>Kontrol yetkisi</small>
                <strong>{serverAdminConfigured ? "Hazır" : "Kapalı"}</strong>
              </div>
            </article>
          </section>

          <section className="ac-panel">
            <div className="ac-panel-heading">
              <div>
                <span className="ac-eyebrow">GENEL OYUN POLİTİKASI</span>
                <h2>Platform ayarları</h2>
                <p>
                  Bu seçenekler tüm FFA odalarının bağlantı ve oyun davranışını
                  etkiler.
                </p>
              </div>
              <span className="ac-state-pill is-info">
                {canEdit ? "Düzenleme yetkisi" : "Salt okunur"}
              </span>
            </div>
            <div className="ac-setting-list">
              {(
                [
                  [
                    "ffaEnabled",
                    "FFA erişimi",
                    "Kapatıldığında yeni oyuncu ve izleyici bağlantıları reddedilir.",
                  ],
                  [
                    "maintenanceMode",
                    "Bakım modu",
                    "Yeni oyuncu girişlerini bakım süresince durdurur.",
                  ],
                  [
                    "chatEnabled",
                    "Oyun içi sohbet",
                    "FFA odalarındaki sohbet kanallarını açar veya kapatır.",
                  ],
                ] as const
              ).map(([key, title, description]) => (
                <label className="ac-setting-switch" key={key}>
                  <span>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={globalSettings[key]}
                    disabled={!canEdit}
                    onChange={(event) =>
                      changeGlobal(key, event.target.checked)
                    }
                  />
                  <i />
                </label>
              ))}
            </div>
            <div className="ac-form-grid ac-ffa-global-fields">
              <label>
                Genel maksimum oyuncu
                <input
                  type="number"
                  min="2"
                  max="100"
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
                Genel maç süresi (dakika)
                <input
                  type="number"
                  min="5"
                  max="120"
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

          <div className="ac-section-heading">
            <div>
              <span className="ac-eyebrow">ODA OPERASYONLARI</span>
              <h2>Oyun odaları</h2>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className="ac-count">{roomIds.length} oda</span>
              <select
                value={newRoomType}
                onChange={(event) =>
                  setNewRoomType(event.target.value as typeof newRoomType)
                }
                disabled={!canEdit || saving || roomIds.length >= 100}
                aria-label="Yeni oda türü"
              >
                <option value="ffa">FFA</option>
                <option value="safe-zone">Safe Zone</option>
              </select>
              <button
                className="ac-button ac-button-primary"
                type="button"
                onClick={addRoom}
                disabled={!canEdit || saving || roomIds.length >= 100}
              >
                Yeni oda ekle
              </button>
            </div>
          </div>

          <div className="ac-ffa-room-grid">
            {roomIds.map((roomId) => {
              const settings = rooms[roomId];
              const found = findLiveRoom(roomId);
              const liveRoom = found?.room;
              const server = found?.server;
              const remaining = liveRoom
                ? Math.max(
                    0,
                    liveRoom.remainingSeconds -
                      Math.floor((Date.now() - serverStateReceivedAt) / 1000),
                  )
                : null;
              const currentCount =
                (liveRoom?.players.length ?? 0) + (liveRoom?.observers ?? 0);
              const isRoomBusy = busyCommand.startsWith(roomId + ":");
              return (
                <article className="ac-ffa-room-card" key={roomId}>
                  <header className="ac-ffa-room-header">
                    <div>
                      <span className="ac-eyebrow">
                        {roomId.startsWith("safe-zone-")
                          ? "SAFE ZONE / BAĞIMSIZ MOD"
                          : "ARENA / MÜCADELE FFA"}
                      </span>
                      <h3>
                        {roomId.startsWith("safe-zone-")
                          ? "SAFE ZONE " + roomId.slice("safe-zone-".length)
                          : roomId.toUpperCase()}
                      </h3>
                      {
                        <button
                          type="button"
                          className="ac-button ac-button-quiet"
                          onClick={() => void removeRoom(roomId, currentCount)}
                          disabled={
                            !canEdit ||
                            saving ||
                            !serverAdminConfigured ||
                            currentCount > 0
                          }
                        >
                          Odayı kaldır
                        </button>
                      }
                    </div>
                    <span
                      className={
                        "ac-state-pill " +
                        (server?.ok ? "is-good" : "is-danger")
                      }
                    >
                      {server?.ok
                        ? "Sunucu bağlı"
                        : server
                          ? "Bağlantı yok"
                          : "Oda sahibi bulunamadı"}
                    </span>
                  </header>

                  <div className="ac-ffa-live-strip">
                    <div>
                      <small>Canlı oyuncu</small>
                      <strong>
                        {currentCount} <i>/ {settings.maxPlayers}</i>
                      </strong>
                    </div>
                    <div>
                      <small>Maç süresi</small>
                      <strong>
                        {remaining === null ? "—" : formatTime(remaining)}
                      </strong>
                    </div>
                    <div>
                      <small>Oyun durumu</small>
                      <strong className={liveRoom ? "is-live" : "is-idle"}>
                        {liveRoom ? "Aktif" : "Beklemede"}
                      </strong>
                    </div>
                  </div>

                  <div className="ac-ffa-switches">
                    <label className="ac-setting-switch">
                      <span>
                        <strong>Oda erişimi</strong>
                        <small>Oyuncuların odaya bağlanmasına izin ver.</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={settings.enabled}
                        disabled={!canEdit}
                        onChange={(event) =>
                          changeRoom(roomId, "enabled", event.target.checked)
                        }
                      />
                      <i />
                    </label>
                    {roomId.startsWith("safe-zone-") && (
                      <div className="ac-safe-zone-tag">
                        Safe Zone modu etkin · Mücadeleci FFA odalarından
                        bağımsız
                      </div>
                    )}
                  </div>

                  <details className="ac-ffa-details">
                    <summary>Oda kurallarını ve ödülleri düzenle</summary>
                    <div className="ac-ffa-settings-grid">
                      {fields.map((field) => (
                        <label key={field.key}>
                          {field.label}
                          <input
                            type="number"
                            min={field.min}
                            max={field.max}
                            step={field.step ?? 1}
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
                  </details>
                  {roomId.startsWith("safe-zone-") && (
                    <details className="ac-ffa-details" open>
                      <summary>Safe Zone kuralları</summary>
                      <div className="ac-ffa-settings-grid">
                        {safeZoneFields.map((field) => (
                          <label key={field.key}>
                            {field.label}
                            <input
                              type="number"
                              min={field.min}
                              max={field.max}
                              step={field.step ?? 1}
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
                    </details>
                  )}

                  <div className="ac-ffa-command-row">
                    <button
                      className="ac-button ac-button-secondary"
                      type="button"
                      disabled={
                        !canEdit ||
                        !serverAdminConfigured ||
                        !liveRoom ||
                        isRoomBusy
                      }
                      onClick={() => void sendCommand("start-match", roomId)}
                    >
                      Sayacı başlat / sıfırla
                    </button>
                    <button
                      className="ac-button ac-button-danger"
                      type="button"
                      disabled={
                        !canEdit ||
                        !serverAdminConfigured ||
                        !liveRoom ||
                        isRoomBusy
                      }
                      onClick={() => void sendCommand("end-match", roomId)}
                    >
                      Maçı bitir
                    </button>
                  </div>

                  <div className="ac-ffa-players">
                    <div className="ac-ffa-players-heading">
                      <strong>Canlı oyuncular</strong>
                      <span>{currentCount}</span>
                    </div>
                    {!liveRoom?.players.length ? (
                      <div className="ac-ffa-no-players">
                        Bu odada şu anda canlı oyuncu yok.
                      </div>
                    ) : (
                      liveRoom.players.map((player) => (
                        <div className="ac-ffa-player" key={player.playerId}>
                          <div className="ac-ffa-player-avatar">
                            {player.name.slice(0, 1).toLocaleUpperCase("tr-TR")}
                          </div>
                          <div className="ac-ffa-player-meta">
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
                          {roomId.startsWith("ffa-") &&
                            player.accountId &&
                            player.alive && (
                              <div className="ac-ffa-player-actions">
                                <button
                                  type="button"
                                  className="ac-button ac-button-quiet"
                                  disabled={
                                    !canEdit ||
                                    !serverAdminConfigured ||
                                    isRoomBusy
                                  }
                                  onClick={() =>
                                    void sendCommand(
                                      "score-add",
                                      roomId,
                                      player,
                                    )
                                  }
                                >
                                  Skor ekle
                                </button>
                                <button
                                  type="button"
                                  className="ac-button ac-button-quiet"
                                  disabled={
                                    !canEdit ||
                                    !serverAdminConfigured ||
                                    isRoomBusy
                                  }
                                  onClick={() =>
                                    void sendCommand("gold-add", roomId, player)
                                  }
                                >
                                  Gold ekle
                                </button>
                              </div>
                            )}
                        </div>
                      ))
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {canEdit && (
            <section className="ac-ffa-save">
              <div>
                <span className="ac-eyebrow">DEĞİŞİKLİKLER</span>
                <strong>Oda ve genel ayarları kaydet</strong>
                <small>
                  Supabase'e kaydedilir. Bağlı oyun sunucuları yeni ayarları
                  alır.
                </small>
              </div>
              <button
                className="ac-button ac-button-primary"
                type="button"
                onClick={() => void saveSettings()}
                disabled={saving}
              >
                {saving ? "Kaydediliyor..." : "Bütün ayarları kaydet"}
              </button>
            </section>
          )}
          <p className="ac-ffa-last-check">
            Son kontrol:{" "}
            {lastChecked
              ? new Date(lastChecked).toLocaleTimeString("tr-TR")
              : "—"}{" "}
            · Canlı sayaç {tick >= 0 ? "etkin" : ""}
          </p>
        </>
      )}
    </main>
  );
}
