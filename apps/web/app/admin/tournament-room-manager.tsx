"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Clock3, Plus, RefreshCw, Trophy, X } from "lucide-react";
import "./tournament-room-manager.css";
import { adminRoomLabel } from "@/lib/admin-display";

type TournamentRoom = {
  id: string;
  name: string;
  status: "inactive" | "running" | "closed" | "completed";
  durationMinutes: number;
  entryLockSeconds: number;
  maxPlayers: number;
  startedAt: string | null;
  endsAt: string | null;
  remainingSeconds: number | null;
  playerCount: number | null;
  observerCount: number | null;
  liveCountsKnown: boolean;
};

type RoomDraft = {
  name: string;
  durationMinutes: number;
  entryLockSeconds: number;
};

type StartDraft = {
  roomId: string;
  publishAnnouncement: boolean;
  announcementTitle: string;
  announcementMessage: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => null)) as
    (T & { error?: string }) | null;
  if (!response.ok)
    throw new Error(data?.error ?? "Turnuva odası işlemi tamamlanamadı.");
  return data as T;
}

function formatTime(seconds: number | null) {
  if (seconds === null) return "—";
  const safe = Math.max(0, Math.floor(seconds));
  return (
    String(Math.floor(safe / 60)).padStart(2, "0") +
    ":" +
    String(safe % 60).padStart(2, "0")
  );
}

function statusLabel(status: TournamentRoom["status"]) {
  return {
    inactive: "Başlatılmadı",
    running: "Yayında",
    closed: "Kapalı",
    completed: "Süresi doldu",
  }[status];
}

export default function TournamentRoomManager() {
  const [rooms, setRooms] = useState<TournamentRoom[]>([]);
  const [drafts, setDrafts] = useState<Record<string, RoomDraft>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [startDraft, setStartDraft] = useState<StartDraft | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const data = await request<{ rooms: TournamentRoom[] }>(
        "/api/admin/tournament-rooms",
      );
      setRooms(data.rooms ?? []);
      setDrafts((current) => {
        const next = { ...current };
        for (const room of data.rooms ?? []) {
          next[room.id] ??= {
            name: room.name,
            durationMinutes: room.durationMinutes,
            entryLockSeconds: room.entryLockSeconds,
          };
        }
        for (const id of Object.keys(next))
          if (!(data.rooms ?? []).some((room) => room.id === id))
            delete next[id];
        return next;
      });
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Odalar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const refreshTimer = window.setInterval(() => void load(), 15_000);
    const clockTimer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      window.clearInterval(refreshTimer);
      window.clearInterval(clockTimer);
    };
  }, [load]);

  function updateDraft(roomId: string, patch: Partial<RoomDraft>) {
    setDrafts((current) => ({
      ...current,
      [roomId]: { ...current[roomId]!, ...patch },
    }));
  }

  async function run(key: string, action: () => Promise<string>) {
    setBusy(key);
    setError("");
    setNotice("");
    try {
      setNotice(await action());
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "İşlem tamamlanamadı.");
    } finally {
      setBusy("");
    }
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run("create", async () => {
      const data = await request<{ message?: string }>(
        "/api/admin/tournament-rooms",
        {
          method: "POST",
          body: JSON.stringify({ name: newName.trim() || undefined }),
        },
      );
      setNewName("");
      return data.message ?? "Yeni turnuva odası oluşturuldu.";
    });
  }

  async function saveRoom(room: TournamentRoom) {
    const draft = drafts[room.id];
    if (!draft) return;
    await run("save-" + room.id, async () => {
      await request("/api/admin/tournament-rooms", {
        method: "PATCH",
        body: JSON.stringify({
          action: "update",
          roomId: room.id,
          name: draft.name.trim(),
          durationMinutes: Number(draft.durationMinutes),
          entryLockSeconds: Number(draft.entryLockSeconds),
        }),
      });
      return room.name + " ayarları kaydedildi.";
    });
  }

  async function startRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!startDraft) return;
    const draft = startDraft;
    await run("start-" + draft.roomId, async () => {
      const data = await request<{ message?: string }>(
        "/api/admin/tournament-rooms",
        {
          method: "PATCH",
          body: JSON.stringify({
            action: "start",
            roomId: draft.roomId,
            publishAnnouncement: draft.publishAnnouncement,
            ...(draft.publishAnnouncement
              ? {
                  announcementTitle: draft.announcementTitle.trim(),
                  announcementMessage: draft.announcementMessage.trim(),
                }
              : {}),
          }),
        },
      );
      setStartDraft(null);
      return data.message ?? "Turnuva başlatıldı.";
    });
  }

  async function closeRoom(room: TournamentRoom) {
    await run("close-" + room.id, async () => {
      await request("/api/admin/tournament-rooms", {
        method: "PATCH",
        body: JSON.stringify({ action: "close", roomId: room.id }),
      });
      return room.name + " yeni katılıma kapatıldı.";
    });
  }

  async function deleteRoom(room: TournamentRoom) {
    if (
      !window.confirm(
        room.name + " odasını kalıcı olarak silmek istiyor musun?",
      )
    )
      return;
    await run("delete-" + room.id, async () => {
      await request("/api/admin/tournament-rooms", {
        method: "DELETE",
        body: JSON.stringify({ roomId: room.id }),
      });
      return room.name + " silindi.";
    });
  }

  return (
    <div className="trm-root">
      <header className="trm-heading">
        <div>
          <span className="trm-eyebrow">AGARZ / OYUN OPERASYONU</span>
          <h1>Turnuva Odaları</h1>
          <p>
            FFA ve Güvenli Alan odalarından bağımsız turnuva alanlarını oluştur,
            başlat ve yönet.
          </p>
        </div>
        <button
          type="button"
          className="trm-button trm-secondary"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? "trm-spin" : ""} />
          Yenile
        </button>
      </header>

      {notice ? (
        <div className="trm-notice">
          <CheckCircle2 size={16} />
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="trm-error" role="alert">
          {error}
        </div>
      ) : null}

      <section className="trm-create">
        <div>
          <strong>Yeni turnuva odası</strong>
          <small>
            Oda numarası otomatik verilir. Oda, admin başlatana kadar pasif
            kalır.
          </small>
        </div>
        <form onSubmit={(event) => void createRoom(event)}>
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            maxLength={80}
            placeholder="Örn. Hafta Sonu Turnuvası"
            aria-label="Yeni turnuva odası adı"
          />
          <button
            className="trm-button trm-primary"
            type="submit"
            disabled={busy === "create"}
          >
            <Plus size={16} /> Oda oluştur
          </button>
        </form>
      </section>

      <div className="trm-section-title">
        <div>
          <span className="trm-eyebrow">CANLI YÖNETİM</span>
          <h2>Tanımlı odalar</h2>
        </div>
        <span className="trm-count">{rooms.length} oda</span>
      </div>

      {loading && rooms.length === 0 ? (
        <div className="trm-empty">Turnuva odaları yükleniyor…</div>
      ) : rooms.length === 0 ? (
        <div className="trm-empty">Henüz turnuva odası bulunmuyor.</div>
      ) : (
        <div className="trm-grid">
          {rooms.map((room) => {
            const draft = drafts[room.id] ?? {
              name: room.name,
              durationMinutes: room.durationMinutes,
              entryLockSeconds: room.entryLockSeconds,
            };
            return (
              <article className="trm-card" key={room.id}>
                <header>
                  <div className="trm-card-title">
                    <span className="trm-room-icon">
                      <Trophy size={17} />
                    </span>
                    <div>
                      <small>{adminRoomLabel(room.id)}</small>
                      <h3>{room.name}</h3>
                    </div>
                  </div>
                  <span className={"trm-status trm-status-" + room.status}>
                    {statusLabel(room.status)}
                  </span>
                </header>

                <div className="trm-stats">
                  <div>
                    <small>Oyuncu</small>
                    <strong>
                      {room.liveCountsKnown ? room.playerCount : "—"}
                    </strong>
                  </div>
                  <div>
                    <small>İzleyici</small>
                    <strong>
                      {room.liveCountsKnown ? room.observerCount : "—"}
                    </strong>
                  </div>
                  <div>
                    <small>Kalan süre</small>
                    <strong>
                      <Clock3 size={14} />{" "}
                      {room.status === "running"
                        ? formatTime(
                            room.endsAt && room.status === "running"
                              ? Math.max(
                                  0,
                                  Math.ceil(
                                    (Date.parse(room.endsAt) - now) / 1_000,
                                  ),
                                )
                              : room.remainingSeconds,
                          )
                        : "—"}
                    </strong>
                  </div>
                </div>

                <div className="trm-entry-note">
                  {room.status === "running"
                    ? "Son " +
                      room.entryLockSeconds +
                      " saniyede yeni oyuncu girişi kapanır; izleyiciler maç bitene kadar girebilir."
                    : "Oda oyunculara ve izleyicilere kapalıdır. Başlatıldığında oyun arayüzünde kullanılabilir olur."}
                </div>

                <div className="trm-fields">
                  <label>
                    Oda adı
                    <input
                      value={draft.name}
                      maxLength={80}
                      onChange={(event) =>
                        updateDraft(room.id, { name: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Turnuva süresi (dakika)
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={draft.durationMinutes}
                      onChange={(event) =>
                        updateDraft(room.id, {
                          durationMinutes: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    Son giriş kilidi (saniye)
                    <input
                      type="number"
                      min={0}
                      max={3600}
                      value={draft.entryLockSeconds}
                      onChange={(event) =>
                        updateDraft(room.id, {
                          entryLockSeconds: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                </div>

                <div className="trm-actions">
                  <button
                    type="button"
                    className="trm-button trm-secondary"
                    onClick={() => void saveRoom(room)}
                    disabled={
                      Boolean(busy) ||
                      !draft.name.trim() ||
                      draft.durationMinutes < 1 ||
                      draft.durationMinutes > 180 ||
                      draft.entryLockSeconds < 0 ||
                      draft.entryLockSeconds > 3600
                    }
                  >
                    {busy === "save-" + room.id
                      ? "Kaydediliyor…"
                      : "Ayarları kaydet"}
                  </button>
                  {room.status === "running" ? (
                    <button
                      type="button"
                      className="trm-button trm-warning"
                      onClick={() => void closeRoom(room)}
                      disabled={Boolean(busy)}
                    >
                      Turnuvayı kapat
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="trm-button trm-primary"
                      onClick={() =>
                        setStartDraft({
                          roomId: room.id,
                          publishAnnouncement: false,
                          announcementTitle: room.name + " başladı",
                          announcementMessage:
                            room.name +
                            " turnuvası başladı. Oyunu canlı izleyebilirsin.",
                        })
                      }
                      disabled={Boolean(busy)}
                    >
                      Turnuvayı başlat
                    </button>
                  )}
                  <button
                    type="button"
                    className="trm-button trm-danger"
                    onClick={() => void deleteRoom(room)}
                    disabled={
                      Boolean(busy) ||
                      !room.liveCountsKnown ||
                      (room.playerCount ?? 0) > 0 ||
                      (room.observerCount ?? 0) > 0
                    }
                  >
                    Sil
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {startDraft ? (
        <div
          className="trm-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setStartDraft(null);
          }}
        >
          <form
            className="trm-modal"
            onSubmit={(event) => void startRoom(event)}
          >
            <header>
              <div>
                <span className="trm-eyebrow">TURNUVA BAŞLATMA</span>
                <h2>
                  {rooms.find((room) => room.id === startDraft.roomId)?.name ??
                    adminRoomLabel(startDraft.roomId)}
                </h2>
              </div>
              <button
                type="button"
                className="trm-close"
                onClick={() => setStartDraft(null)}
                aria-label="Pencereyi kapat"
              >
                <X size={18} />
              </button>
            </header>
            <p>
              Turnuvayı başlatmak üzeresin. Bu turnuva için özel bir duyuru
              yayınlamak ister misin?
            </p>
            <label className="trm-checkbox">
              <input
                type="checkbox"
                checked={startDraft.publishAnnouncement}
                onChange={(event) =>
                  setStartDraft((current) =>
                    current
                      ? {
                          ...current,
                          publishAnnouncement: event.target.checked,
                        }
                      : current,
                  )
                }
              />
              Turnuvaya özel duyuru yayınla
            </label>
            {startDraft.publishAnnouncement ? (
              <div className="trm-fields trm-announcement-fields">
                <label>
                  Duyuru başlığı
                  <input
                    value={startDraft.announcementTitle}
                    maxLength={120}
                    onChange={(event) =>
                      setStartDraft((current) =>
                        current
                          ? {
                              ...current,
                              announcementTitle: event.target.value,
                            }
                          : current,
                      )
                    }
                    required
                    minLength={3}
                  />
                </label>
                <label>
                  Duyuru metni
                  <textarea
                    value={startDraft.announcementMessage}
                    maxLength={2000}
                    onChange={(event) =>
                      setStartDraft((current) =>
                        current
                          ? {
                              ...current,
                              announcementMessage: event.target.value,
                            }
                          : current,
                      )
                    }
                    required
                    minLength={3}
                    rows={4}
                  />
                </label>
                <small>
                  Duyuru mevcut oyun duyuruları sisteminde yayınlanır ve turnuva
                  süresi bitince otomatik olarak sona erer.
                </small>
              </div>
            ) : null}
            <footer>
              <button
                type="button"
                className="trm-button trm-secondary"
                onClick={() => setStartDraft(null)}
              >
                Vazgeç
              </button>
              <button
                type="submit"
                className="trm-button trm-primary"
                disabled={
                  Boolean(busy) ||
                  (startDraft.publishAnnouncement &&
                    (startDraft.announcementTitle.trim().length < 3 ||
                      startDraft.announcementMessage.trim().length < 3))
                }
              >
                {busy === "start-" + startDraft.roomId
                  ? "Başlatılıyor…"
                  : "Başlat"}
              </button>
            </footer>
          </form>
        </div>
      ) : null}
    </div>
  );
}
