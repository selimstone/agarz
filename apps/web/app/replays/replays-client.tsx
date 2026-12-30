"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/lib/localized-link";

type ReplaySummary = {
  id: string;
  roomId: string;
  startedAt: string;
  endedAt: string;
  result: Record<string, unknown>;
  topPlayer: string | null;
  topScore: number;
};
type ReplayCell = { id: string; x: number; y: number; mass: number };
type ReplayPlayer = {
  id: string;
  name: string;
  clanTag: string | null;
  mass: number;
  cells: ReplayCell[];
};
type ReplayState = {
  roomId: string;
  tick: number;
  world: { width: number; height: number };
  players: ReplayPlayer[];
  food: { x: number; y: number; mass: number; color: string }[];
  viruses: { x: number; y: number; mass: number }[];
};
type ReplayFrame = {
  frameNumber: number;
  capturedAt: string;
  state: ReplayState;
};

function playerColor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return `hsl(${Math.abs(hash) % 360} 68% 65%)`;
}

export default function ReplaysClient() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [replays, setReplays] = useState<ReplaySummary[]>([]);
  const [selected, setSelected] = useState<ReplaySummary | null>(null);
  const [frames, setFrames] = useState<ReplayFrame[]>([]);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("Replay kayıtları yükleniyor...");

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/replays", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Replay kayıtları alınamadı.");
      setReplays(data.replays ?? []);
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Replay kayıtları alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const matchId = new URLSearchParams(window.location.search).get("matchId");
    if (!matchId || !/^[0-9a-f-]{36}$/i.test(matchId)) return;
    let active = true;
    setMessage("Seçilen maçın replay kaydı yükleniyor...");
    void fetch("/api/replays/" + encodeURIComponent(matchId), {
      cache: "no-store",
    })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Replay açılamadı.");
        return data;
      })
      .then((data) => {
        if (!active) return;
        setSelected(data.match);
        setFrames(data.frames ?? []);
        setCurrentFrame(0);
        setMessage(
          data.frames?.length
            ? ""
            : "Bu maç için henüz replay karesi kaydedilmemiş.",
        );
      })
      .catch((error: unknown) => {
        if (active)
          setMessage(
            error instanceof Error ? error.message : "Replay açılamadı.",
          );
      });
    return () => {
      active = false;
    };
  }, []);

  async function openReplay(replay: ReplaySummary) {
    setPlaying(false);
    setMessage(replay.roomId.toUpperCase() + " replay yükleniyor...");
    try {
      const response = await fetch(`/api/replays/${replay.id}`, {
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Replay açılamadı.");
      setSelected(data.match);
      setFrames(data.frames ?? []);
      setCurrentFrame(0);
      setMessage(
        data.frames?.length
          ? ""
          : "Bu maç için henüz replay karesi kaydedilmemiş.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Replay açılamadı.");
    }
  }

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = window.setInterval(() => {
      setCurrentFrame((index) => {
        if (index >= frames.length - 1) {
          setPlaying(false);
          return 0;
        }
        return index + 1;
      });
    }, 350);
    return () => window.clearInterval(timer);
  }, [playing, frames.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = frames[currentFrame];
    if (!canvas || !frame) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = "#081321";
    context.fillRect(0, 0, width, height);

    const worldWidth = frame.state.world?.width ?? 6000;
    const worldHeight = frame.state.world?.height ?? 6000;
    const scale = Math.min(
      (width - 32) / worldWidth,
      (height - 32) / worldHeight,
    );
    const offsetX = (width - worldWidth * scale) / 2;
    const offsetY = (height - worldHeight * scale) / 2;

    context.save();
    context.translate(offsetX, offsetY);
    context.scale(scale, scale);
    context.strokeStyle = "#344963";
    context.lineWidth = 8 / scale;
    context.strokeRect(0, 0, worldWidth, worldHeight);

    for (const food of frame.state.food ?? []) {
      context.beginPath();
      context.arc(
        food.x,
        food.y,
        Math.max(4, Math.min(15, Math.sqrt(food.mass) * 2.5)),
        0,
        Math.PI * 2,
      );
      context.fillStyle = food.color || "#70c1b3";
      context.fill();
    }
    for (const virus of frame.state.viruses ?? []) {
      context.beginPath();
      context.arc(
        virus.x,
        virus.y,
        Math.sqrt(virus.mass) * 2.1,
        0,
        Math.PI * 2,
      );
      context.fillStyle = "#69bd99";
      context.fill();
      context.strokeStyle = "#b1f0cd";
      context.lineWidth = 4 / scale;
      context.stroke();
    }
    for (const player of frame.state.players ?? []) {
      const color = playerColor(player.id);
      for (const cell of player.cells) {
        const radius = Math.max(12, Math.sqrt(cell.mass) * 3.5);
        context.beginPath();
        context.arc(cell.x, cell.y, radius, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
        context.strokeStyle = "#ffffffaa";
        context.lineWidth = 3 / scale;
        context.stroke();
      }
    }
    context.restore();
  }, [frames, currentFrame]);

  const frame = frames[currentFrame];
  const leaders = frame
    ? [...frame.state.players].sort((a, b) => b.mass - a.mass).slice(0, 8)
    : [];

  return (
    <main className="records-shell">
      <header className="records-topbar">
        <Link href="/" className="market-brand">
          <span>A</span> AGARZ <small>REPLAY</small>
        </Link>
        <nav>
          <Link href="/">Arena</Link>
          <Link href="/bestplayers">Sıralama</Link>
          <Link href="/profile#clan-management">Teams</Link>
          <Link href="/history">Maçlarım</Link>
        </nav>
      </header>
      <section className="records-hero">
        <p className="market-kicker">MATCH REWIND</p>
        <h1>Maç tekrarları</h1>
        <p>Kaydedilmiş arena anlarını kare kare izle.</p>
      </section>
      <section className="replay-layout">
        <aside className="replay-list">
          <div className="replay-list-heading">
            <h2>Son maçlar</h2>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              disabled={loading}
            >
              Yenile
            </button>
          </div>
          {replays.map((item) => (
            <button
              type="button"
              className={
                selected?.id === item.id
                  ? "replay-match active"
                  : "replay-match"
              }
              key={item.id}
              onClick={() => void openReplay(item)}
            >
              <span>
                <strong>{item.roomId.toUpperCase()}</strong>
                <small>
                  {new Date(item.startedAt).toLocaleString("tr-TR")}
                </small>
              </span>
              <b>{item.topPlayer ?? "—"}</b>
              <small>
                {Number(item.topScore).toLocaleString("tr-TR")} skor
              </small>
            </button>
          ))}
          {!loading && !replays.length && (
            <p className="records-empty">Henüz tamamlanmış maç bulunmuyor.</p>
          )}
        </aside>
        <section className="replay-player">
          {selected ? (
            <>
              <div className="replay-player-heading">
                <div>
                  <small>
                    {selected.roomId.toUpperCase()} ·{" "}
                    {new Date(selected.startedAt).toLocaleString("tr-TR")}
                  </small>
                  <h2>{frames.length} kayıtlı kare</h2>
                </div>
                <span>
                  {frame
                    ? new Date(frame.capturedAt).toLocaleTimeString("tr-TR")
                    : "—"}
                </span>
              </div>
              <canvas className="replay-canvas" ref={canvasRef} />
              <div className="replay-controls">
                <button
                  type="button"
                  onClick={() => setCurrentFrame(0)}
                  disabled={!frames.length}
                >
                  Başa dön
                </button>
                <button
                  type="button"
                  onClick={() => setPlaying((value) => !value)}
                  disabled={frames.length < 2}
                >
                  {playing ? "Duraklat" : "Oynat"}
                </button>
                <input
                  aria-label="Replay zaman çizelgesi"
                  type="range"
                  min="0"
                  max={Math.max(0, frames.length - 1)}
                  value={currentFrame}
                  onChange={(event) => {
                    setPlaying(false);
                    setCurrentFrame(Number(event.target.value));
                  }}
                  disabled={!frames.length}
                />
                <strong>
                  {currentFrame + 1}/{frames.length}
                </strong>
              </div>
              <div className="replay-leaders">
                {leaders.map((player, index) => (
                  <div key={player.id}>
                    <span>
                      {index + 1}.{" "}
                      {player.clanTag ? "[" + player.clanTag + "] " : ""}
                      {player.name}
                    </span>
                    <b>{player.mass.toLocaleString("tr-TR")}</b>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="replay-empty">
              <span>◉</span>
              <h2>Bir maç seç</h2>
              <p>
                Sol listeden tamamlanmış bir maçı seçerek kaydedilen anları
                izleyebilirsin.
              </p>
            </div>
          )}
        </section>
      </section>
      {message && <p className="records-empty">{message}</p>}
      <footer className="market-footer">
        AGARZ REPLICA · Replay kayıtları 5 saniyede bir alınır; bu özellik tam
        kare video kaydı değildir.
      </footer>
    </main>
  );
}
