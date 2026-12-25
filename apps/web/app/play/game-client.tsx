"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";

type Cell = { id: string; x: number; y: number; mass: number };
type Player = { id: string; name: string; accountId?: string | null; clanTag?: string | null; teamId?: string | null; skinUrl?: string | null; cells: Cell[] };
type Food = { id: string; x: number; y: number; mass: number; color: string };
type Virus = { id: string; x: number; y: number; mass: number };
type Snapshot = { type: "snapshot"; tick: number; players: Player[]; food: Food[]; viruses: Virus[]; world?: { width: number; height: number } };
type ChatMessage = { id: string; channel: "everyone" | "team" | "clan"; sender: string; clanTag: string | null; teamId: string | null; message: string; sentAt: number };
type TeamInfo = { teamId: string; code: string; expiresAt: string; memberCount: number; isLeader: boolean; members?: { userId: string; publicName: string }[] };
type GameTheme = "light" | "dark";
type OwnedSkin = { id: string; name: string; imageUrl: string; moderationStatus: string };

const WS_URL = process.env.NEXT_PUBLIC_GAME_WS_URL ?? "ws://localhost:4000";

const playerSkinImages = new Map<string, HTMLImageElement>();

function getPlayerSkinImage(url: string): HTMLImageElement {
  const existing = playerSkinImages.get(url);
  if (existing) return existing;
  const image = new Image();
  image.src = url;
  playerSkinImages.set(url, image);
  return image;
}


export default function GameClient() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const snapshotRef = useRef<Snapshot>({ type: "snapshot", tick: 0, players: [], food: [], viruses: [] });
  const previousSnapshotRef = useRef<Snapshot | null>(null);
  const snapshotReceivedAtRef = useRef(0);
  const playerIdRef = useRef("");
  const observedPlayerIdRef = useRef("");
  const pointerRef = useRef({ x: 0, y: 0 });
  const sequenceRef = useRef(0);
  const zoomRef = useRef(1);
  const zoomTargetRef = useRef(1);
  const cameraRef = useRef({ x: 5_000, y: 5_000 });
  const worldSizeRef = useRef({ width: 10_000, height: 10_000 });
  const [name, setName] = useState("");
  const [room, setRoom] = useState("ffa-1");
  const [mode, setMode] = useState<"player" | "observer">("player");
  const [spectator, setSpectator] = useState(false);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState("Bağlantı bekleniyor");
  const [joined, setJoined] = useState(false);
  const [score, setScore] = useState(0);
  const [leaders, setLeaders] = useState<Player[]>([]);
  const [playerCount, setPlayerCount] = useState(0);
  const [isAlive, setIsAlive] = useState(true);
  const [myClanTag, setMyClanTag] = useState<string | null>(null);
  const [myTeamId, setMyTeamId] = useState<string | null>(null);
  const [myTeamCode, setMyTeamCode] = useState<string | null>(null);
  const [teamInfo, setTeamInfo] = useState<TeamInfo | null>(null);
  const [teamCodeInput, setTeamCodeInput] = useState("");
  const [teamBusy, setTeamBusy] = useState(false);
  const [ownedSkins, setOwnedSkins] = useState<OwnedSkin[]>([]);
  const [skinId, setSkinId] = useState("");
  const [skinLoading, setSkinLoading] = useState(false);
  const [theme, setTheme] = useState<GameTheme>("light");
  const [showSettings, setShowSettings] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatChannel, setChatChannel] = useState<"everyone" | "team" | "clan">("everyone");
  const [chatText, setChatText] = useState("");
  const [chatOpen, setChatOpen] = useState(true);
  const [reportTarget, setReportTarget] = useState<{ id: string; accountId?: string | null; name: string } | null>(null);
  const [reportCategory, setReportCategory] = useState("cheating");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSending, setReportSending] = useState(false);
  const [reportNotice, setReportNotice] = useState("");

  const connect = useCallback(async () => {
    if (socketRef.current && socketRef.current.readyState <= WebSocket.OPEN) return;
    setStatus("Oyun bileti alınıyor...");
    try {
      const ticketResponse = await fetch("/api/game-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim().slice(0, 24) || "Guest", room, mode, ...(skinId ? { skinId } : {}) }),
        cache: "no-store",
      });
      if (!ticketResponse.ok) {
        const problem = await ticketResponse.json().catch(() => null);
        throw new Error(problem?.error ?? "Oyun bileti alınamadı.");
      }
      const { ticket } = await ticketResponse.json() as { ticket: string };
      if (!ticket) throw new Error("Sunucudan geçersiz oyun bileti alındı.");
      setStatus("Sunucuya bağlanılıyor...");
      const socket = new WebSocket(`${WS_URL}?room=${encodeURIComponent(room)}`);
      socketRef.current = socket;
    socket.addEventListener("open", () => {
      setConnected(true);
      setStatus("Güvenli oyun bağlantısı kuruluyor...");
      socket.send(JSON.stringify({ type: "auth", ticket }));
    });
    socket.addEventListener("message", (event) => {
      let data: any;
      try { data = JSON.parse(event.data); } catch { return; }
      if (data.type === "welcome") {
        const watching = data.mode === "observer";
        playerIdRef.current = typeof data.playerId === "string" ? data.playerId : "";
        setSpectator(watching);
        setMyClanTag(data.clanTag ?? null);
        setMyTeamId(data.teamId ?? null);
        setMyTeamCode(data.teamCode ?? null);
        if (data.world?.width && data.world?.height) {
          worldSizeRef.current = { width: data.world.width, height: data.world.height };
          cameraRef.current = { x: data.world.width / 2, y: data.world.height / 2 };
        }
        setJoined(true);
        setStatus(watching ? "İzleyici modu · Skor tablosundan oyuncu seçerek takip et" : "Canlı oyun · Hareket etmek için fareyi kullan");
      } else if (data.type === "snapshot") {
        previousSnapshotRef.current = snapshotRef.current;
        snapshotRef.current = data as Snapshot;
        if (data.world?.width && data.world?.height) worldSizeRef.current = data.world;
        snapshotReceivedAtRef.current = performance.now();
        const me = data.players.find((player: Player) => player.id === playerIdRef.current);
        setScore(me ? Math.floor(me.cells.reduce((sum: number, cell: Cell) => sum + cell.mass, 0)) : 0);
        setIsAlive(mode === "observer" || Boolean(me?.cells.length));
        setPlayerCount(data.players.length);
        setLeaders([...data.players].sort((a: Player, b: Player) => b.cells.reduce((sum, cell) => sum + cell.mass, 0) - a.cells.reduce((sum, cell) => sum + cell.mass, 0)).slice(0, 10));
      } else if (data.type === "chat") {
        setChatMessages((current) => [...current.slice(-39), data as ChatMessage]);
      } else if (data.type === "chat:error") {
        setStatus(data.message ?? "Sohbet mesajı gönderilemedi.");
      } else if (data.type === "pong") {
        // Latency samples will be displayed when the network HUD is added.
      }
    });
    socket.addEventListener("close", () => {
      setConnected(false);
      setJoined(false);
      setStatus("Bağlantı kesildi. Yeniden bağlanmak için tekrar katıl.");
    });
      socket.addEventListener("error", () => setStatus("Sunucuya ulaşılamıyor. Game server çalışıyor mu?"));
    } catch (error) {
      setConnected(false);
      setStatus(error instanceof Error ? error.message : "Oyuna bağlanırken bilinmeyen bir hata oluştu.");
    }
  }, [mode, name, room, skinId]);

  const refreshSkins = useCallback(async () => {
    setSkinLoading(true);
    try {
      const response = await fetch("/api/skins", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (response.ok) {
        setOwnedSkins(data.skins ?? []);
        setSkinId(data.equippedSkinId ?? "");
      } else if (response.status === 401) {
        setOwnedSkins([]);
        setSkinId("");
      }
    } catch {
      setOwnedSkins([]);
    } finally {
      setSkinLoading(false);
    }
  }, []);

  const refreshTeam = useCallback(async () => {
    try {
      const response = await fetch("/api/teams", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (response.ok) setTeamInfo(data.team ?? null);
    } catch {
      // Team information is optional for guest play.
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryName = params.get("name");
    const queryRoom = params.get("room");
    const queryMode = params.get("mode");
    const queryTeam = params.get("team");
    if (queryName) setName(queryName.slice(0, 24));
    if (queryRoom && /^ffa-[1-5]$/.test(queryRoom)) setRoom(queryRoom);
    if (queryMode === "observer" || queryMode === "player") setMode(queryMode);
    if (queryTeam) setTeamCodeInput(queryTeam.slice(0, 8).toUpperCase());
    const saved = window.localStorage.getItem("agarz-game-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
    void refreshTeam();
    void refreshSkins();
  }, [refreshTeam, refreshSkins]);

  useEffect(() => {
    window.localStorage.setItem("agarz-game-theme", theme);
  }, [theme]);

  async function createTeam() {
    setTeamBusy(true);
    setStatus("Takım oluşturuluyor...");
    try {
      const response = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Takım oluşturulamadı.");
      await refreshTeam();
      setTeamCodeInput(data.team?.code ?? "");
      setStatus(data.alreadyInTeam ? "Zaten bir takımın üyesisin." : "Takım oluşturuldu. Kodu arkadaşlarınla paylaş.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Takım oluşturulamadı.");
    } finally {
      setTeamBusy(false);
    }
  }

  async function joinTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTeamBusy(true);
    try {
      const response = await fetch("/api/teams/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: teamCodeInput.trim().toUpperCase() }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Takıma katılınamadı.");
      await refreshTeam();
      setStatus(data.alreadyMember ? "Bu takımın zaten üyesisin." : "Takıma katıldın. Takım arkadaşların sarı görünecek.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Takıma katılınamadı.");
    } finally {
      setTeamBusy(false);
    }
  }

  async function leaveTeam() {
    setTeamBusy(true);
    try {
      const response = await fetch("/api/teams/leave", { method: "POST" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Takımdan ayrılamadın.");
      setTeamInfo(null);
      setMyTeamId(null);
      setMyTeamCode(null);
      setStatus("Takımdan ayrıldın.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Takımdan ayrılamadın.");
    } finally {
      setTeamBusy(false);
    }
  }

  async function submitPlayerReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reportTarget) return;
    setReportSending(true);
    setReportNotice("");
    try {
      const detailText = `Oyuncu: ${reportTarget.name} (oyuncu oturumu: ${reportTarget.id})\n\n${reportDetails.trim()}`;
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: reportCategory,
          details: detailText,
          ...(reportTarget.accountId ? { targetUserId: reportTarget.accountId } : {}),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Rapor gönderilemedi.");
      setReportNotice("Raporun moderasyon ekibine iletildi.");
      setReportDetails("");
      window.setTimeout(() => setReportTarget(null), 1_300);
    } catch (error) {
      setReportNotice(error instanceof Error ? error.message : "Rapor gönderilemedi.");
    } finally {
      setReportSending(false);
    }
  }

  function sendChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = chatText.trim();
    const socket = socketRef.current;
    if (!message || !socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "chat", channel: chatChannel, message }));
    setChatText("");
  }

  useEffect(() => () => {
    socketRef.current?.close();
  }, []);

  useEffect(() => {
    if (!joined) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    let frame = 0;
    let animation = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(canvas.clientWidth * dpr);
      canvas.height = Math.floor(canvas.clientHeight * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const state = snapshotRef.current;
      const previous = previousSnapshotRef.current;
      const alpha = Math.min(1, Math.max(0, (performance.now() - snapshotReceivedAtRef.current) / 66.67));
      const interpolatedPosition = (playerId: string, cell: Cell) => {
        const oldPlayer = previous?.players.find((player) => player.id === playerId);
        const oldCell = oldPlayer?.cells.find((candidate) => candidate.id === cell.id);
        if (!oldCell) return { x: cell.x, y: cell.y };
        return {
          x: oldCell.x + (cell.x - oldCell.x) * alpha,
          y: oldCell.y + (cell.y - oldCell.y) * alpha,
        };
      };
      const me = state.players.find((player) => player.id === playerIdRef.current);
      const followedPlayer = spectator
        ? state.players.find((player) => player.id === observedPlayerIdRef.current)
          ?? [...state.players].sort((a, b) => b.cells.reduce((sum, cell) => sum + cell.mass, 0) - a.cells.reduce((sum, cell) => sum + cell.mass, 0))[0]
        : me;
      const mainCell = followedPlayer?.cells[0];
      const cameraPosition = mainCell && followedPlayer ? interpolatedPosition(followedPlayer.id, mainCell) : null;
      const targetCameraX = cameraPosition?.x ?? worldSizeRef.current.width / 2;
      const targetCameraY = cameraPosition?.y ?? worldSizeRef.current.height / 2;
      cameraRef.current.x += (targetCameraX - cameraRef.current.x) * 0.16;
      cameraRef.current.y += (targetCameraY - cameraRef.current.y) * 0.16;
      zoomRef.current += (zoomTargetRef.current - zoomRef.current) * 0.12;
      const cameraX = cameraRef.current.x;
      const cameraY = cameraRef.current.y;
      const scale = (Math.min(width, height) / 1_100) * zoomRef.current;
      context.clearRect(0, 0, width, height);
      context.fillStyle = theme === "light" ? "#f5f7fb" : "#080d16";
      context.fillRect(0, 0, width, height);

      context.save();
      context.translate(width / 2 - cameraX * scale, height / 2 - cameraY * scale);
      context.scale(scale, scale);

      context.strokeStyle = theme === "light" ? "#dce2ea" : "#18283d";
      context.lineWidth = 1 / scale;
      for (let x = 0; x <= worldSizeRef.current.width; x += 120) {
        context.beginPath(); context.moveTo(x, 0); context.lineTo(x, 6_000); context.stroke();
      }
      for (let y = 0; y <= worldSizeRef.current.height; y += 120) {
        context.beginPath(); context.moveTo(0, y); context.lineTo(6_000, y); context.stroke();
      }
      context.strokeStyle = theme === "light" ? "#9aa6b5" : "#40536e";
      context.lineWidth = 8 / scale;
      context.strokeRect(0, 0, worldSizeRef.current.width, worldSizeRef.current.height);

      for (const food of state.food) {
        const foodRadius = Math.max(4, Math.min(15, Math.sqrt(food.mass) * 2.5));
        context.beginPath(); context.arc(food.x, food.y, foodRadius, 0, Math.PI * 2);
        context.fillStyle = food.color;
        context.fill();
        if (food.mass >= 10) {
          context.strokeStyle = "#fff2b0";
          context.lineWidth = 2;
          context.stroke();
        }
      }
      for (const virus of state.viruses ?? []) {
        const radius = Math.sqrt(virus.mass * 100);
        context.beginPath();
        for (let point = 0; point < 40; point += 1) {
          const angle = (Math.PI * 2 * point) / 40;
          const r = radius * (point % 2 === 0 ? 1 : 0.88);
          const x = virus.x + Math.cos(angle) * r;
          const y = virus.y + Math.sin(angle) * r;
          if (point === 0) context.moveTo(x, y); else context.lineTo(x, y);
        }
        context.closePath();
        context.fillStyle = "#64d69b";
        context.fill();
        context.strokeStyle = "#b5ffd4";
        context.lineWidth = 4;
        context.stroke();
      }
      for (const player of state.players) {
        for (const cell of player.cells) {
          const position = interpolatedPosition(player.id, cell);
          const radius = Math.sqrt(cell.mass * 100);
          context.beginPath();
          context.arc(position.x, position.y, radius, 0, Math.PI * 2);
          const isSelf = player.id === (spectator ? followedPlayer?.id : playerIdRef.current);
          const isTeammate = Boolean(player.teamId && (spectator ? followedPlayer?.teamId : myTeamId) === player.teamId);
          const isClanmate = Boolean(player.clanTag && (spectator ? followedPlayer?.clanTag : myClanTag) === player.clanTag);
          const relationshipColor = isSelf ? "#3b82f6" : isTeammate ? "#f4c542" : isClanmate ? "#153e75" : "#dc7474";
          const skinImage = player.skinUrl ? getPlayerSkinImage(player.skinUrl) : null;
          if (skinImage?.complete && skinImage.naturalWidth > 0) {
            context.save();
            context.clip();
            context.drawImage(skinImage, position.x - radius, position.y - radius, radius * 2, radius * 2);
            context.restore();
          } else {
            context.fillStyle = relationshipColor;
            context.fill();
          }
          context.lineWidth = 6;
          context.strokeStyle = relationshipColor;
          context.stroke();
          context.fillStyle = theme === "light" ? "#17202b" : "#fff";
          context.textAlign = "center";
          context.font = `${Math.max(12, radius * 0.28)}px sans-serif`;
          context.fillText(player.clanTag ? `[${player.clanTag}] ${player.name}` : player.name, position.x, position.y + 4);
        }
      }
      context.restore();

      const mapSize = Math.min(196, width * 0.36);
      const mapX = width - mapSize - 18;
      const mapY = height - mapSize - 18;
      context.fillStyle = theme === "light" ? "rgba(255,255,255,.94)" : "#07101ddd";
      context.fillRect(mapX, mapY, mapSize, mapSize);
      context.strokeStyle = theme === "light" ? "#8290a2" : "#7188a8";
      context.lineWidth = 1;
      context.strokeRect(mapX, mapY, mapSize, mapSize);
      const mapFocus = spectator ? followedPlayer : me;
      let allyLabels = 0;
      for (const player of state.players) {
        const first = player.cells[0];
        if (!first || !mapFocus) continue;
        const isSelf = player.id === mapFocus.id;
        const isTeammate = Boolean(player.teamId && mapFocus.teamId && player.teamId === mapFocus.teamId);
        const isClanmate = Boolean(player.clanTag && mapFocus.clanTag && player.clanTag === mapFocus.clanTag);
        // Normal enemies are deliberately hidden from the minimap.
        if (!isSelf && !isTeammate && !isClanmate) continue;
        const position = interpolatedPosition(player.id, first);
        const dotX = mapX + (position.x / worldSizeRef.current.width) * mapSize;
        const dotY = mapY + (position.y / worldSizeRef.current.height) * mapSize;
        const color = isSelf ? "#3b82f6" : isTeammate ? "#f4c542" : "#153e75";
        context.beginPath();
        context.arc(dotX, dotY, isSelf ? 4.5 : 3.5, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
        if (!isSelf && allyLabels < 14) {
          context.font = "9px sans-serif";
          context.textAlign = "left";
          context.fillStyle = theme === "light" ? "#17202b" : "#edf4ff";
          context.fillText(player.name.slice(0, 12), dotX + 5, dotY - 5);
          allyLabels += 1;
        }
      }

      context.fillStyle = theme === "light" ? "#253245" : "#dce9ff";
      context.font = "12px sans-serif";
      context.textAlign = "left";
      context.fillText(`TICK ${state.tick}`, 18, 24);
      frame += 1;
      animation = requestAnimationFrame(draw);
    };
    animation = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animation);
      window.removeEventListener("resize", resize);
    };
  }, [joined, spectator, theme, myTeamId, myClanTag]);

  useEffect(() => {
    if (!joined) return;
    const sendInput = () => {
      const canvas = canvasRef.current;
      const socket = socketRef.current;
      if (!canvas || !socket || socket.readyState !== WebSocket.OPEN) return;
      const me = snapshotRef.current.players.find((player) => player.id === playerIdRef.current);
      const cell = me?.cells[0];
      if (!cell) return;
      const rect = canvas.getBoundingClientRect();
      const scale = (Math.min(rect.width, rect.height) / 1_100) * zoomRef.current;
      const x = cell.x + (pointerRef.current.x - rect.width / 2) / scale;
      const y = cell.y + (pointerRef.current.y - rect.height / 2) / scale;
      socket.send(JSON.stringify({ type: "input", sequence: ++sequenceRef.current, x: Math.max(0, Math.min(worldSizeRef.current.width, x)), y: Math.max(0, Math.min(worldSizeRef.current.height, y)) }));
    };
    const inputTimer = spectator ? 0 : window.setInterval(sendInput, 33);
    let ejectTimer = 0;
    const onKeyDown = (event: KeyboardEvent) => {
      if (spectator) return;
      if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) return;
      if (event.code === "Space") {
        event.preventDefault();
        socketRef.current?.send(JSON.stringify({ type: "split" }));
      }
      if (event.key.toLowerCase() === "w") socketRef.current?.send(JSON.stringify({ type: "eject" }));
      if (event.key.toLowerCase() === "e" && !ejectTimer) ejectTimer = window.setInterval(() => socketRef.current?.send(JSON.stringify({ type: "eject" })), 110);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (spectator) return;
      if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) return;
      if (event.key.toLowerCase() === "e" && ejectTimer) { window.clearInterval(ejectTimer); ejectTimer = 0; }
    };
    const onPointerMove = (event: PointerEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) pointerRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomTargetRef.current = Math.max(0.62, Math.min(1.65, zoomTargetRef.current * (event.deltaY > 0 ? 0.975 : 1.025)));
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvasRef.current?.addEventListener("pointermove", onPointerMove);
    canvasRef.current?.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearInterval(inputTimer);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      if (ejectTimer) window.clearInterval(ejectTimer);
      canvasRef.current?.removeEventListener("pointermove", onPointerMove);
      canvasRef.current?.removeEventListener("wheel", onWheel);
    };
  }, [joined, spectator]);

  if (!joined) {
    return <main className="game-entry"><Link href="/" className="back-link">← Ana sayfa</Link><section className="entry-card"><div className="entry-logo">A</div><p className="entry-kicker">AGARZ REPLICA · MULTIPLAYER ARENA</p><h1>{mode === "observer" ? "Arenayı izle" : "Arenaya katıl"}</h1><p>Oyun modunu ve odanı seç. İzleyici bağlantısı salt okunurdur.</p><div className="entry-mode-switch"><button type="button" className={mode === "player" ? "active" : ""} onClick={() => setMode("player")}>Oyna</button><button type="button" className={mode === "observer" ? "active" : ""} onClick={() => setMode("observer")}>İzle</button></div>{mode === "player" && <><label htmlFor="game-name">Oyuncu adı</label><input id="game-name" maxLength={24} value={name} onChange={(event) => setName(event.target.value)} placeholder="Oyuncu adın" /></>}<label htmlFor="game-room">Oyun odası</label><select id="game-room" value={room} onChange={(event) => setRoom(event.target.value)}><option value="ffa-1">FFA-1</option><option value="ffa-2">FFA-2</option><option value="ffa-3">FFA-3</option><option value="ffa-4">FFA-4</option><option value="ffa-5">FFA-5</option></select><button onClick={connect} disabled={connected}>{connected ? "Bağlanıyor..." : mode === "observer" ? "İzlemeye başla" : "Oyuna katıl"}</button><span className="connection-status">{status}</span></section></main>;
  }

  return <main className="game-screen"><canvas ref={canvasRef} className="game-canvas" /><div className="game-hud"><Link href="/" className="hud-brand">AGARZ REPLICA</Link><nav className="game-hud-links"><Link href="/clans">Klanlar</Link><Link href="/market">Market</Link><Link href="/leaderboard">Sıralama</Link></nav><span>{status}</span><strong>{room.toUpperCase()} · {spectator ? "İZLEYİCİ" : `Kütle: ${score}`} · {playerCount} oyuncu</strong><button onClick={() => socketRef.current?.close()}>Çıkış</button></div><aside className="game-leaderboard"><b>SKOR TABLOSU</b>{leaders.map((player, index) => <button className="game-leaderboard-player" type="button" key={player.id} onClick={() => { if (spectator) { observedPlayerIdRef.current = player.id; setStatus(`${player.name} takip ediliyor.`); } else { setReportTarget({ id: player.id, accountId: player.accountId, name: player.name }); setReportNotice(""); setReportDetails(""); } }} title={spectator ? `Oyuncuyu izle: ${player.name}` : `Oyuncuyu raporla: ${player.name}`}><span>{index + 1}. {player.clanTag ? `[${player.clanTag}] ` : ""}{player.name}</span><strong>{Math.floor(player.cells.reduce((sum, cell) => sum + cell.mass, 0))}</strong></button>)}</aside>{!spectator && !isAlive && <div className="death-notice">Yeniden doğuyorsun...</div>}<div className="game-help">{spectator ? "İzleyici modu · Skor tablosundan bir oyuncu seçerek takip edebilirsin." : "Fare: hareket · Space: bölün · W: bir yem · E: sürekli yem · R: hızlı yem · A/S: Gold ile kütle"}</div><aside className="game-chat"><header><strong>SOHBET</strong><button type="button" onClick={() => setChatOpen((value) => !value)}>{chatOpen ? "Gizle" : "Aç"}</button></header>{chatOpen && <><div className="game-chat-messages">{chatMessages.slice(-30).map((item) => <p key={item.id}><small>{item.channel === "everyone" ? "HERKES" : item.channel === "team" ? "TAKIM" : "KLAN"}</small><b>{item.channel === "clan" && item.clanTag ? `[${item.clanTag}] ` : ""}{item.sender}</b> {item.message}</p>)}</div>{!spectator && <form onSubmit={sendChat}><select aria-label="Sohbet kanalı" value={chatChannel} onChange={(event) => setChatChannel(event.target.value as typeof chatChannel)}><option value="everyone">Herkes</option><option value="team" disabled={!myTeamId}>Takım</option><option value="clan" disabled={!myClanTag}>Klan</option></select><input value={chatText} onChange={(event) => setChatText(event.target.value)} maxLength={200} placeholder="Mesaj yaz..." /><button type="submit" disabled={!chatText.trim()}>Gönder</button></form>}</>}</aside>{!spectator && <div className="mobile-controls"><button onClick={() => socketRef.current?.send(JSON.stringify({ type: "split" }))}>Bölün</button><button onClick={() => socketRef.current?.send(JSON.stringify({ type: "eject" }))}>Yem at</button></div>}{!spectator && reportTarget && <div className="game-report-backdrop"><section className="game-report-dialog" role="dialog" aria-modal="true" aria-labelledby="game-report-title"><button type="button" className="game-report-close" onClick={() => setReportTarget(null)} disabled={reportSending} aria-label="Kapat">×</button><p className="entry-kicker">OYUNCU GÜVENLİĞİ</p><h2 id="game-report-title">{reportTarget.name} oyuncusunu bildir</h2><form onSubmit={submitPlayerReport}><label htmlFor="report-category">Rapor kategorisi</label><select id="report-category" value={reportCategory} onChange={(event) => setReportCategory(event.target.value)}><option value="cheating">Hile / oyun manipülasyonu</option><option value="harassment">Taciz / rahatsız edici davranış</option><option value="inappropriate-name">Uygunsuz oyuncu adı</option><option value="bug">Oyun hatası</option><option value="other">Diğer</option></select><label htmlFor="report-details">Açıklama</label><textarea id="report-details" minLength={10} maxLength={1800} required value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} placeholder="Ne olduğunu ve mümkünse nerede gerçekleştiğini açıkla." /><p className="game-report-notice" role="status">{reportNotice}</p><div><button type="button" onClick={() => setReportTarget(null)} disabled={reportSending}>Vazgeç</button><button type="submit" disabled={reportSending || reportDetails.trim().length < 10}>{reportSending ? "Gönderiliyor..." : "Raporu gönder"}</button></div></form></section></div>}</main>;
}
