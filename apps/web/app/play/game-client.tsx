"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";

type Cell = { id: string; x: number; y: number; mass: number };
type Player = {
  id: string;
  name: string;
  accountId?: string | null;
  membershipNumber?: number | null;
  clanTag?: string | null;
  teamId?: string | null;
  teamCode?: string | null;
  skinUrl?: string | null;
  cells: Cell[];
};
type Food = { id: string; x: number; y: number; mass: number; color: string };
type Virus = { id: string; x: number; y: number; mass: number };
type SafeZone = {
  id: string;
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetRadius: number;
  phase: number;
  startsAt: number;
  endsAt: number;
};
type RoomHighlight = {
  playerName: string;
  score: number;
  roomId: string;
  recordTitle?: string | null;
};
type PlayerAnnouncement = { id: string; title: string; message: string };
type Snapshot = {
  type: "snapshot";
  lastWinner?: RoomHighlight | null;
  lastWinners?: RoomHighlight[];
  roomRecord?: RoomHighlight | null;
  remainingSeconds?: number;
  winnerRewardGold?: number;
  observerCount?: number;
  virusCount?: number;
  tick: number;
  players: Player[];
  food: Food[];
  viruses: Virus[];
  safeZones?: SafeZone[];
  world?: { width: number; height: number };
};
type ChatMessage = {
  id: string;
  channel: "everyone" | "team" | "clan";
  sender: string;
  membershipNumber: number | null;
  clanTag: string | null;
  teamId: string | null;
  message: string;
  sentAt: number;
};
type TeamInfo = {
  teamId: string;
  code: string;
  expiresAt: string;
  memberCount: number;
  isLeader: boolean;
  members?: { userId: string; publicName: string }[];
};
type GameTheme = "light" | "dark";
type OwnedSkin = {
  id: string;
  name: string;
  imageUrl: string;
  moderationStatus: string;
};
type PendingSocketAction = {
  resolve: () => void;
  reject: (error: Error) => void;
  timeoutId: number;
};

type ReferencePlayCardFieldsProps = {
  name: string;
  onNameChange: (value: string) => void;
  skinName: string;
  onSkinNameChange: (value: string) => void;
  room: string;
  onRoomChange: (value: string) => void;
  skinOptions: Array<{ id: string; name: string }>;
  skinLoading?: boolean;
  skinHint?: string;
  notice?: string;
  disabled?: boolean;
  onPlay: () => void;
  onWatch: () => void;
  skinListId: string;
};

export function ReferencePlayCardFields({
  name,
  onNameChange,
  skinName,
  onSkinNameChange,
  room,
  onRoomChange,
  skinOptions,
  skinLoading = false,
  skinHint,
  notice = "",
  disabled = false,
  onPlay,
  onWatch,
  skinListId,
}: ReferencePlayCardFieldsProps) {
  return (
    <>
      <div className="agarz-reference-logo">AGARZ</div>
      <p className="agarz-reference-tagline">ÇOK OYUNCULU FFA ARENASI</p>

      <label className="agarz-reference-field">
        <span>Oyuncu Adı</span>
        <input
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          maxLength={24}
          minLength={1}
          autoComplete="off"
          placeholder="Oyuncu adını yaz"
          aria-describedby="agarz-reference-name-help"
          disabled={disabled}
        />
      </label>
      <small id="agarz-reference-name-help">
        Boşta olan herhangi bir oyuncu adını kullanabilirsin.
      </small>

      <label className="agarz-reference-field">
        <span>Skin Adı</span>
        <input
          list={skinListId}
          value={skinName}
          onChange={(event) => onSkinNameChange(event.target.value)}
          placeholder="Skin adı yaz (boş: skinsiz)"
          autoComplete="off"
          aria-describedby="agarz-reference-skin-help"
          disabled={disabled || skinLoading}
        />
        <datalist id={skinListId}>
          {skinOptions.map((skin) => (
            <option key={skin.id} value={skin.name} />
          ))}
        </datalist>
      </label>
      <div className="agarz-reference-skin-row">
        <span id="agarz-reference-skin-help">
          {skinLoading
            ? "Skinler yükleniyor..."
            : (skinHint ??
              (skinName.trim()
                ? "Yazdığın skin adı kontrol edilecek."
                : "Skin kullanmadan oynayabilirsin."))}
        </span>
        <Link href="/skins">Skin Galerisi</Link>
      </div>

      <label className="agarz-reference-field">
        <span>FFA Sunucusu</span>
        <select
          value={room}
          onChange={(event) => onRoomChange(event.target.value)}
          disabled={disabled}
        >
          {["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"].map((id) => (
            <option key={id} value={id}>
              {id.toUpperCase()}
            </option>
          ))}
        </select>
      </label>

      <div className="agarz-reference-play-actions">
        <button
          type="button"
          className="primary"
          onClick={onPlay}
          disabled={disabled || skinLoading}
        >
          Oyna
        </button>
        <button
          type="button"
          onClick={onWatch}
          disabled={disabled || skinLoading}
        >
          İzle
        </button>
      </div>
      {notice && (
        <p className="agarz-reference-notice" role="status">
          {notice}
        </p>
      )}
    </>
  );
}
export type GamePreferences = {
  theme: GameTheme;
  showNames: boolean;
  showSkins: boolean;
  showLeaderboard: boolean;
  showChat: boolean;
  transparent: boolean;
  simple: boolean;
  green: boolean;
  macro: boolean;
  showAround: boolean;
  showInfo: boolean;
  showBorder: boolean;
  showClan: boolean;
  fastChat: boolean;
  showAccountNumber: boolean;
};
type GameClientProps = {
  initialName?: string;
  initialRoom?: string;
  initialMode?: "player" | "observer";
  initialTournamentGameId?: string | null;
  initialSkinId?: string | null;
  autoStart?: boolean;
  onExit?: () => void;
  preferences?: GamePreferences;
};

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

export default function GameClient({
  initialName = "",
  initialRoom = "ffa-1",
  initialMode = "player",
  initialTournamentGameId = null,
  initialSkinId = null,
  autoStart = false,
  preferences,
  onExit,
}: GameClientProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const connectingRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const intentionalCloseRef = useRef(false);
  const sessionIdRef = useRef<string | null>(null);
  const sessionStorageKeyRef = useRef<string | null>(null);
  const connectFunctionRef = useRef<() => void>(() => undefined);
  const snapshotRef = useRef<Snapshot>({
    type: "snapshot",
    tick: 0,
    players: [],
    food: [],
    viruses: [],
  });
  const previousSnapshotRef = useRef<Snapshot | null>(null);
  const snapshotReceivedAtRef = useRef(0);
  const matchNoticeTimerRef = useRef<number | null>(null);
  const playerIdRef = useRef("");
  const observedPlayerIdRef = useRef("");
  const pointerRef = useRef({ x: 0, y: 0 });
  const autoMoveRef = useRef(false);
  const sequenceRef = useRef(0);
  const zoomRef = useRef(1);
  const zoomTargetRef = useRef(1);
  const cameraRef = useRef({ x: 5_000, y: 5_000 });
  const worldSizeRef = useRef({ width: 10_000, height: 10_000 });
  const [name, setName] = useState(initialName);
  const [room, setRoom] = useState(initialRoom);
  const [mode, setMode] = useState<"player" | "observer">(initialMode);
  const [tournamentGameId, setTournamentGameId] = useState<string | null>(
    initialTournamentGameId,
  );
  const [spectator, setSpectator] = useState(false);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState("Bağlantı bekleniyor");
  const [joined, setJoined] = useState(false);
  const [score, setScore] = useState(0);
  const [maxScore, setMaxScore] = useState(0);
  const [partsCount, setPartsCount] = useState(0);
  const [largestCellSize, setLargestCellSize] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [matchNotice, setMatchNotice] = useState("");
  const [winnerRewardGold, setWinnerRewardGold] = useState(50_000);
  const [visibleVirusCount, setVisibleVirusCount] = useState(0);
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [fps, setFps] = useState(0);
  const [announcement, setAnnouncement] = useState<PlayerAnnouncement | null>(
    null,
  );
  const [goldBalance, setGoldBalance] = useState(0);
  const [adminRole, setAdminRole] = useState<
    "owner" | "administrator" | "moderator" | "support" | null
  >(null);
  const [lastWinner, setLastWinner] = useState<RoomHighlight | null>(null);
  const [activeLeaderboard, setActiveLeaderboard] = useState<
    Array<{ id: string; name: string; score: number }>
  >([]);
  const [roomRecord, setRoomRecord] = useState<RoomHighlight | null>(null);
  const [isAlive, setIsAlive] = useState(true);
  const [myClanTag, setMyClanTag] = useState<string | null>(null);
  const [myTeamId, setMyTeamId] = useState<string | null>(null);
  const [myTeamCode, setMyTeamCode] = useState<string | null>(null);
  const [teamInfo, setTeamInfo] = useState<TeamInfo | null>(null);
  const [teamCodeInput, setTeamCodeInput] = useState("");
  const [teamBusy, setTeamBusy] = useState(false);
  const [ownedSkins, setOwnedSkins] = useState<OwnedSkin[]>([]);
  const [skinId, setSkinId] = useState(initialSkinId ?? "");
  const [skinLoading, setSkinLoading] = useState(false);
  const [skinReady, setSkinReady] = useState(false);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [menuName, setMenuName] = useState(initialName);
  const [menuRoom, setMenuRoom] = useState(initialRoom);
  const [menuSkinName, setMenuSkinName] = useState("");
  const [menuBusy, setMenuBusy] = useState(false);
  const [menuNotice, setMenuNotice] = useState("");
  const [reconnectAfterMenu, setReconnectAfterMenu] = useState(false);
  const pendingRenameRef = useRef<PendingSocketAction | null>(null);
  const pendingSkinChangeRef = useRef<PendingSocketAction | null>(null);
  const renameAfterReconnectRef = useRef<string | null>(null);
  const [theme, setTheme] = useState<GameTheme>(preferences?.theme ?? "light");
  const [showNames, setShowNames] = useState(preferences?.showNames ?? true);
  const [showSkins, setShowSkins] = useState(preferences?.showSkins ?? true);
  const [showLeaderboard, setShowLeaderboard] = useState(
    preferences?.showLeaderboard ?? true,
  );
  const [showChat, setShowChat] = useState(preferences?.showChat ?? true);
  const [transparent] = useState(preferences?.transparent ?? false);
  const [simple] = useState(preferences?.simple ?? false);
  const [green] = useState(preferences?.green ?? false);
  const [macro, setMacro] = useState(preferences?.macro ?? true);
  const [showAround] = useState(preferences?.showAround ?? false);
  const [showInfo] = useState(preferences?.showInfo ?? true);
  const [showBorder] = useState(preferences?.showBorder ?? true);
  const [showClan] = useState(preferences?.showClan ?? true);
  const [fastChat] = useState(preferences?.fastChat ?? true);
  const [showAccountNumber] = useState(preferences?.showAccountNumber ?? false);
  const [showSettings, setShowSettings] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatChannel, setChatChannel] = useState<"everyone" | "team" | "clan">(
    "everyone",
  );
  const [chatText, setChatText] = useState("");
  const [chatOpen, setChatOpen] = useState(true);
  const chatMessagesRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    id: string;
    accountId?: string | null;
    name: string;
  } | null>(null);
  const [reportCategory, setReportCategory] = useState("cheating");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSending, setReportSending] = useState(false);
  const [reportNotice, setReportNotice] = useState("");

  useEffect(() => {
    if (!chatOpen) return;
    const container = chatMessagesRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [chatMessages, chatOpen]);

  const scheduleReconnect = useCallback(() => {
    if (
      !autoStart ||
      intentionalCloseRef.current ||
      reconnectTimerRef.current !== null
    )
      return;
    const delay = Math.min(
      15_000,
      1_000 * 2 ** Math.min(reconnectAttemptRef.current, 4),
    );
    reconnectAttemptRef.current += 1;
    setStatus(
      "Bağlantı kesildi. " +
        Math.ceil(delay / 1_000) +
        " saniye içinde otomatik yeniden bağlanılıyor...",
    );
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      connectFunctionRef.current();
    }, delay);
  }, [autoStart]);

  const connect = useCallback(async () => {
    if (intentionalCloseRef.current || connectingRef.current) return;
    if (socketRef.current && socketRef.current.readyState <= WebSocket.OPEN)
      return;
    connectingRef.current = true;
    setStatus("");
    try {
      const storageKey =
        "agarz-player-session:" +
        room +
        ":" +
        mode +
        ":" +
        (tournamentGameId ?? "ffa");
      if (sessionStorageKeyRef.current !== storageKey) {
        sessionStorageKeyRef.current = storageKey;
        sessionIdRef.current = null;
      }
      if (!sessionIdRef.current) {
        try {
          const savedSession = window.sessionStorage.getItem(storageKey);
          sessionIdRef.current =
            savedSession && /^[0-9a-f-]{36}$/i.test(savedSession)
              ? savedSession
              : window.crypto.randomUUID();
          window.sessionStorage.setItem(storageKey, sessionIdRef.current);
        } catch {
          sessionIdRef.current = window.crypto.randomUUID();
        }
      }
      const ticketResponse = await fetch("/api/game-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim().slice(0, 24) || "Guest",
          room,
          mode,
          sessionId: sessionIdRef.current,
          ...(skinId ? { skinId } : {}),
          ...(tournamentGameId ? { tournamentGameId } : {}),
        }),
        cache: "no-store",
      });
      if (!ticketResponse.ok) {
        const problem = await ticketResponse.json().catch(() => null);
        throw new Error(problem?.error ?? "Oyun bileti alınamadı.");
      }
      const ticketData = (await ticketResponse.json()) as {
        ticket: string;
        gameServerUrl?: string;
        roomId?: string;
        sessionId?: string;
      };
      if (!ticketData.ticket)
        throw new Error("Sunucudan geçersiz oyun bileti alındı.");
      if (ticketData.sessionId) {
        sessionIdRef.current = ticketData.sessionId;
        try {
          if (sessionStorageKeyRef.current)
            window.sessionStorage.setItem(
              sessionStorageKeyRef.current,
              ticketData.sessionId,
            );
        } catch {
          // The in-memory session id remains usable for this page lifetime.
        }
      }
      const targetUrl = new URL(ticketData.gameServerUrl ?? WS_URL);
      if (targetUrl.protocol !== "ws:" && targetUrl.protocol !== "wss:") {
        throw new Error("Oyun sunucusu WebSocket adresi geçersiz.");
      }
      targetUrl.searchParams.set("room", ticketData.roomId ?? room);
      setStatus("");
      const socket = new WebSocket(targetUrl.toString());
      socketRef.current = socket;
      socket.addEventListener("open", () => {
        connectingRef.current = false;
        setConnected(true);
        setStatus("");
        socket.send(
          JSON.stringify({ type: "auth", ticket: ticketData.ticket }),
        );
      });
      socket.addEventListener("message", (event) => {
        let data: any;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }
        if (data.type === "welcome") {
          if (reconnectTimerRef.current !== null) {
            window.clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
          reconnectAttemptRef.current = 0;
          const watching = data.mode === "observer";
          playerIdRef.current =
            typeof data.playerId === "string" ? data.playerId : "";
          setSpectator(watching);
          setMyClanTag(data.clanTag ?? null);
          setMyTeamId(data.teamId ?? null);
          setMyTeamCode(data.teamCode ?? null);
          if (data.world?.width && data.world?.height) {
            worldSizeRef.current = {
              width: data.world.width,
              height: data.world.height,
            };
            cameraRef.current = {
              x: data.world.width / 2,
              y: data.world.height / 2,
            };
          }
          setJoined(true);
          const pendingName = renameAfterReconnectRef.current;
          if (!watching && pendingName) {
            renameAfterReconnectRef.current = null;
            socket.send(JSON.stringify({ type: "rename", name: pendingName }));
          }
          setStatus(
            watching
              ? "İzleyici modu · Skor tablosundan oyuncu seçerek takip et"
              : "Canlı oyun · Hareket etmek için fareyi kullan",
          );
        } else if (data.type === "snapshot") {
          previousSnapshotRef.current = snapshotRef.current;
          snapshotRef.current = data as Snapshot;
          if (data.world?.width && data.world?.height)
            worldSizeRef.current = data.world;
          snapshotReceivedAtRef.current = performance.now();
          const me = data.players.find(
            (player: Player) => player.id === playerIdRef.current,
          );
          const currentScore = me
            ? Math.floor(
                me.cells.reduce(
                  (sum: number, cell: Cell) => sum + cell.mass,
                  0,
                ),
              )
            : 0;
          setScore(currentScore);
          setMaxScore((previousMax) => Math.max(previousMax, currentScore));
          setPartsCount(me?.cells.length ?? 0);
          setLargestCellSize(
            me?.cells.length
              ? Math.max(...me.cells.map((cell: Cell) => Math.floor(cell.mass)))
              : 0,
          );
          setIsAlive(mode === "observer" || Boolean(me?.cells.length));
          setLastWinner(data.lastWinner ?? null);
          setActiveLeaderboard(
            (data.players ?? [])
              .map((current: Player) => ({
                id: current.id,
                name: current.name,
                score: Math.floor(
                  current.cells.reduce(
                    (sum: number, cell: Cell) => sum + cell.mass,
                    0,
                  ),
                ),
              }))
              .sort(
                (a: { score: number }, b: { score: number }) =>
                  b.score - a.score,
              )
              .slice(0, 20),
          );
          setRoomRecord(data.roomRecord ?? null);
          setRemainingSeconds(
            typeof data.remainingSeconds === "number"
              ? Math.max(0, data.remainingSeconds)
              : null,
          );
          setWinnerRewardGold(
            typeof data.winnerRewardGold === "number"
              ? Math.max(0, data.winnerRewardGold)
              : 50_000,
          );
          setVisibleVirusCount(
            typeof data.virusCount === "number"
              ? data.virusCount
              : (data.viruses?.length ?? 0),
          );
          setSpectatorCount(
            typeof data.observerCount === "number" ? data.observerCount : 0,
          );
        } else if (data.type === "match:ending") {
          setMatchNotice("Süre doldu · maç sonucu kaydediliyor...");
        } else if (data.type === "match:ended") {
          const winnerName =
            typeof data.winner === "string" ? data.winner : null;
          const winningScore = Number(data.score ?? 0);
          const rewardNote = data.rewardUnavailable
            ? " · Gold ödülü için veritabanı güncellemesi gerekli"
            : "";
          setMatchNotice(
            winnerName
              ? `MAÇ TAMAMLANDI · Kazanan: ${winnerName} · ${winningScore.toLocaleString("tr-TR")} skor${rewardNote}`
              : "MAÇ TAMAMLANDI · Bu maçta kazanan belirlenemedi.",
          );
          if (matchNoticeTimerRef.current !== null)
            window.clearTimeout(matchNoticeTimerRef.current);
          matchNoticeTimerRef.current = window.setTimeout(() => {
            setMatchNotice("");
            matchNoticeTimerRef.current = null;
          }, 7_000);
        } else if (data.type === "rename:success") {
          const nextName = String(data.name ?? "").slice(0, 24);
          setName(nextName);
          setStatus("Oyuncu adın güncellendi; oyun bağlantın korundu.");
          const pending = pendingRenameRef.current;
          if (pending) {
            window.clearTimeout(pending.timeoutId);
            pendingRenameRef.current = null;
            pending.resolve();
          }
        } else if (data.type === "rename:error") {
          const message = data.message ?? "Oyuncu adı değiştirilemedi.";
          setStatus(message);
          const pending = pendingRenameRef.current;
          if (pending) {
            window.clearTimeout(pending.timeoutId);
            pendingRenameRef.current = null;
            pending.reject(new Error(message));
          }
        } else if (data.type === "skin:success") {
          const nextSkinId = typeof data.skinId === "string" ? data.skinId : "";
          setSkinId(nextSkinId);
          setStatus("Skin oyun içinde güncellendi.");
          const pending = pendingSkinChangeRef.current;
          if (pending) {
            window.clearTimeout(pending.timeoutId);
            pendingSkinChangeRef.current = null;
            pending.resolve();
          }
        } else if (data.type === "skin:error") {
          const message = data.message ?? "Skin değiştirilemedi.";
          setStatus(message);
          const pending = pendingSkinChangeRef.current;
          if (pending) {
            window.clearTimeout(pending.timeoutId);
            pendingSkinChangeRef.current = null;
            pending.reject(new Error(message));
          }
        } else if (data.type === "gold:balance") {
          setGoldBalance(Number(data.balance ?? 0));
          setStatus(
            typeof data.rewardAmount === "number" && data.rewardAmount > 0
              ? `FFA birincilik ödülü: +${data.rewardAmount.toLocaleString("tr-TR")} Gold`
              : `+${data.massGain ?? 0} mass · ${Number(data.balance ?? 0).toLocaleString("tr-TR")} Gold remaining`,
          );
        } else if (data.type === "gold:error") {
          if (typeof data.balance === "number") setGoldBalance(data.balance);
          setStatus(data.message ?? "Gold transaction failed.");
        } else if (data.type === "chat") {
          setChatMessages((current) => [
            ...current.slice(-39),
            data as ChatMessage,
          ]);
        } else if (data.type === "chat:error") {
          setStatus(data.message ?? "Sohbet mesajı gönderilemedi.");
        } else if (data.type === "pong") {
          if (typeof data.sentAt === "number")
            setPingMs(Math.max(0, Date.now() - data.sentAt));
        }
      });
      socket.addEventListener("close", (event) => {
        if (socketRef.current !== socket) return;
        socketRef.current = null;
        connectingRef.current = false;
        setConnected(false);
        setJoined(false);
        setStatus(
          event.reason === "leave"
            ? "Lobiye dönülüyor..."
            : "Bağlantı kesildi. Oturum korunuyor.",
        );
        if (event.reason !== "leave") scheduleReconnect();
      });
      socket.addEventListener("error", () =>
        setStatus("Sunucuya ulaşılamıyor. Game server çalışıyor mu?"),
      );
    } catch (error) {
      connectingRef.current = false;
      setConnected(false);
      setStatus(
        error instanceof Error
          ? error.message
          : "Oyuna bağlanırken bilinmeyen bir hata oluştu.",
      );
      scheduleReconnect();
    }
  }, [mode, name, room, skinId, tournamentGameId, scheduleReconnect]);

  useEffect(() => {
    connectFunctionRef.current = () => {
      void connect();
    };
  }, [connect]);

  useEffect(() => {
    if (!reconnectAfterMenu) return;
    setReconnectAfterMenu(false);
    intentionalCloseRef.current = false;
    connectFunctionRef.current();
  }, [reconnectAfterMenu, room, mode, name, skinId]);

  useEffect(() => {
    if (!preferences) return;
    setTheme(preferences.theme);
    setShowNames(preferences.showNames);
    setShowSkins(preferences.showSkins);
    setShowLeaderboard(preferences.showLeaderboard);
    setShowChat(preferences.showChat);
    setChatOpen(preferences.showChat);
  }, [preferences]);

  useEffect(() => {
    if (!autoStart || !skinReady) return;
    intentionalCloseRef.current = false;
    connectFunctionRef.current();
    const handleOnline = () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      connectFunctionRef.current();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [autoStart, skinReady]);

  const refreshSkins = useCallback(async () => {
    setSkinLoading(true);
    try {
      const [galleryResponse, accountResponse] = await Promise.all([
        fetch("/api/skins/gallery", { cache: "no-store" }).catch(() => null),
        fetch("/api/skins", { cache: "no-store" }).catch(() => null),
      ]);
      const galleryData = galleryResponse?.ok
        ? await galleryResponse.json().catch(() => null)
        : null;
      const accountData = accountResponse?.ok
        ? await accountResponse.json().catch(() => null)
        : null;

      const publicSkins = (galleryData?.skins ?? []).map(
        (skin: { id: string; name: string; imageUrl?: string | null }) => ({
          id: skin.id,
          name: skin.name,
          imageUrl: skin.imageUrl ?? "",
          moderationStatus: "approved",
        }),
      );
      const personalSkins = accountData?.skins ?? [];
      const uniqueSkins = new Map<string, OwnedSkin>();
      for (const skin of [...publicSkins, ...personalSkins]) {
        if (skin.moderationStatus === "approved")
          uniqueSkins.set(skin.id, skin);
      }
      setOwnedSkins([...uniqueSkins.values()]);

      if (accountResponse?.ok) {
        const selectedSkinId = accountData?.equippedSkinId ?? "";
        setSkinId(selectedSkinId);
        setMenuSkinId(selectedSkinId);
      } else {
        const savedGuestSkin =
          window.sessionStorage.getItem("agarz-guest-skin");
        const selectedSkinId =
          savedGuestSkin && /^[0-9a-f-]{36}$/i.test(savedGuestSkin)
            ? savedGuestSkin
            : (initialSkinId ?? "");
        setSkinId(selectedSkinId);
        setMenuSkinId(selectedSkinId);
      }
    } catch {
      setOwnedSkins([]);
      const selectedSkinId = initialSkinId ?? "";
      setSkinId(selectedSkinId);
      setMenuSkinId(selectedSkinId);
    } finally {
      setSkinLoading(false);
      setSkinReady(true);
    }
  }, [initialSkinId]);

  const refreshWallet = useCallback(async () => {
    try {
      const response = await fetch("/api/wallet", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (response.ok) setGoldBalance(Number(data.balance?.gold ?? 0));
    } catch {
      // Guests and temporarily offline wallets display zero until the next refresh.
    }
  }, []);

  const refreshAdminRole = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      const role = data?.adminRole;
      if (
        response.ok &&
        ["owner", "administrator", "moderator", "support"].includes(role)
      ) {
        setAdminRole(role);
      } else {
        setAdminRole(null);
      }
    } catch {
      setAdminRole(null);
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

  function requestRenameOnSocket(nextName: string) {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN)
      return Promise.reject(new Error("Oyun bağlantısı hazır değil."));

    return new Promise<void>((resolve, reject) => {
      if (pendingRenameRef.current) {
        window.clearTimeout(pendingRenameRef.current.timeoutId);
        pendingRenameRef.current.reject(
          new Error("Önceki isim değişikliği iptal edildi."),
        );
      }
      const timeoutId = window.setTimeout(() => {
        if (pendingRenameRef.current?.timeoutId !== timeoutId) return;
        pendingRenameRef.current = null;
        reject(new Error("İsim değişikliği sunucudan doğrulanamadı."));
      }, 5_000);
      pendingRenameRef.current = { resolve, reject, timeoutId };
      try {
        socket.send(JSON.stringify({ type: "rename", name: nextName }));
      } catch {
        window.clearTimeout(timeoutId);
        pendingRenameRef.current = null;
        reject(new Error("İsim değişikliği sunucuya gönderilemedi."));
      }
    });
  }

  function requestSkinOnSocket(nextSkinId: string | null) {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN)
      return Promise.reject(new Error("Oyun bağlantısı hazır değil."));

    return new Promise<void>((resolve, reject) => {
      if (pendingSkinChangeRef.current) {
        window.clearTimeout(pendingSkinChangeRef.current.timeoutId);
        pendingSkinChangeRef.current.reject(
          new Error("Önceki skin değişikliği iptal edildi."),
        );
      }
      const timeoutId = window.setTimeout(() => {
        if (pendingSkinChangeRef.current?.timeoutId !== timeoutId) return;
        pendingSkinChangeRef.current = null;
        reject(new Error("Skin değişikliği sunucudan doğrulanamadı."));
      }, 5_000);
      pendingSkinChangeRef.current = { resolve, reject, timeoutId };
      try {
        socket.send(JSON.stringify({ type: "skin", skinId: nextSkinId }));
      } catch {
        window.clearTimeout(timeoutId);
        pendingSkinChangeRef.current = null;
        reject(new Error("Skin değişikliği sunucuya gönderilemedi."));
      }
    });
  }

  async function persistMenuSkinSelection(nextSkinId: string) {
    if (nextSkinId === skinId) return;

    if (nextSkinId) {
      const response = await fetch("/api/skins/" + nextSkinId + "/equip", {
        method: "PATCH",
      });
      if (response.status === 401) {
        window.sessionStorage.setItem("agarz-guest-skin", nextSkinId);
      } else {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Skin seçimi kaydedilemedi.");
        window.sessionStorage.removeItem("agarz-guest-skin");
      }
      return;
    }

    if (skinId) {
      const response = await fetch("/api/skins/" + skinId + "/equip", {
        method: "DELETE",
      });
      if (response.status !== 401) {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Skin seçimi kaldırılamadı.");
      }
    }
    window.sessionStorage.removeItem("agarz-guest-skin");
  }

  async function closeSocketForMenuReconnect() {
    const socket = socketRef.current;
    if (!socket || socket.readyState === WebSocket.CLOSED) return;
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        resolve();
      };
      const timeoutId = window.setTimeout(finish, 3_000);
      socket.addEventListener("close", finish, { once: true });
      try {
        socket.close(1000, "leave");
      } catch {
        finish();
      }
    });
  }

  async function submitInGameMenu(nextMode: "player" | "observer") {
    const nextName = menuName.normalize("NFKC").trim();
    if (
      nextName.length < 1 ||
      nextName.length > 24 ||
      !/^[\p{L}\p{N}_ .-]+$/u.test(nextName)
    ) {
      setMenuNotice(
        "İsim 1–24 karakter olmalı; harf, rakam, boşluk, nokta, tire ve alt çizgi kullanabilirsin.",
      );
      return;
    }
    if (!/^ffa-[1-5]$/.test(menuRoom)) {
      setMenuNotice("Geçerli bir FFA odası seçmelisin.");
      return;
    }
    const requestedSkinName = menuSkinName.trim();
    const selectedSkin = requestedSkinName
      ? ownedSkins.find(
          (skin) =>
            skin.name.normalize("NFKC").trim().toLowerCase() ===
            requestedSkinName.normalize("NFKC").toLowerCase(),
        )
      : undefined;
    if (requestedSkinName && !selectedSkin) {
      setMenuNotice(
        "Bu isimde kullanılabilir bir skin bulunamadı. Skin adını galeride göründüğü şekilde yaz.",
      );
      return;
    }
    const nextSkinId = selectedSkin?.id ?? "";

    setMenuBusy(true);
    setMenuNotice("");
    try {
      const sameLiveSession =
        nextMode === mode &&
        menuRoom === room &&
        socketRef.current?.readyState === WebSocket.OPEN;

      if (sameLiveSession) {
        if (mode === "player" && nextName !== name)
          await requestRenameOnSocket(nextName);
        else if (mode === "observer") setName(nextName);

        if (nextSkinId !== skinId) {
          await persistMenuSkinSelection(nextSkinId);
          if (mode === "player") await requestSkinOnSocket(nextSkinId || null);
          setSkinId(nextSkinId);
        }
        setPauseMenuOpen(false);
        setMenuNotice("");
        return;
      }

      await persistMenuSkinSelection(nextSkinId);
      renameAfterReconnectRef.current = nextMode === "player" ? nextName : null;
      setName(nextName);
      setRoom(menuRoom);
      setMode(nextMode);
      setSkinId(nextSkinId);
      setPauseMenuOpen(false);
      setStatus(
        menuRoom === room && nextMode === mode
          ? "Oyun bağlantısı yeniden kuruluyor..."
          : "Seçtiğin FFA odasına bağlanılıyor...",
      );
      await closeSocketForMenuReconnect();
      setReconnectAfterMenu(true);
    } catch (error) {
      setMenuNotice(
        error instanceof Error
          ? error.message
          : "Oyun tercihleri kaydedilemedi.",
      );
    } finally {
      setMenuBusy(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryName = params.get("name");
    const queryRoom = params.get("room");
    const queryMode = params.get("mode");
    const queryTeam = params.get("team");
    const queryTournamentGame = params.get("tournamentGameId");
    if (queryName) setName(queryName.slice(0, 24));
    if (queryRoom && /^ffa-[1-5]$/.test(queryRoom)) setRoom(queryRoom);
    if (queryMode === "observer" || queryMode === "player") setMode(queryMode);
    if (queryTeam) setTeamCodeInput(queryTeam.slice(0, 8).toUpperCase());
    if (queryTournamentGame && /^[0-9a-f-]{36}$/i.test(queryTournamentGame))
      setTournamentGameId(queryTournamentGame);
    if (!preferences) {
      const saved = window.localStorage.getItem("agarz-game-theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
    }
    void refreshTeam();
    void refreshSkins();
    void refreshWallet();
    void refreshAdminRole();
  }, [refreshTeam, refreshSkins, refreshWallet, refreshAdminRole]);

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
      setStatus(
        data.alreadyInTeam
          ? "Zaten bir takımın üyesisin."
          : "Takım oluşturuldu. Kodu arkadaşlarınla paylaş.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Takım oluşturulamadı.",
      );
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
      setStatus(
        data.alreadyMember
          ? "Bu takımın zaten üyesisin."
          : "Takıma katıldın. Takım arkadaşların sarı görünecek.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Takıma katılınamadı.",
      );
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
      setStatus(
        error instanceof Error ? error.message : "Takımdan ayrılamadın.",
      );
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
          ...(reportTarget.accountId
            ? { targetUserId: reportTarget.accountId }
            : {}),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Rapor gönderilemedi.");
      setReportNotice("Raporun moderasyon ekibine iletildi.");
      setReportDetails("");
      window.setTimeout(() => setReportTarget(null), 1_300);
    } catch (error) {
      setReportNotice(
        error instanceof Error ? error.message : "Rapor gönderilemedi.",
      );
    } finally {
      setReportSending(false);
    }
  }

  function sendChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let message = chatText.trim();
    let channel = chatChannel;
    if (message.startsWith("-t ")) {
      channel = "team";
      message = message.slice(3).trim();
    } else if (message.startsWith("-c ")) {
      channel = "clan";
      message = message.slice(3).trim();
    }
    if (!message) return;
    if (channel === "team" && !myTeamId) {
      setStatus("Team chat requires an active team.");
      return;
    }
    if (channel === "clan" && !myClanTag) {
      setStatus("Clan chat requires a clan membership.");
      return;
    }
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "chat", channel, message }));
    setChatText("");
  }

  useEffect(() => {
    if (!connected) return;
    const pingTimer = window.setInterval(() => {
      const socket = socketRef.current;
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "ping", sentAt: Date.now() }));
      }
    }, 1_000);
    return () => window.clearInterval(pingTimer);
  }, [connected]);

  useEffect(() => {
    let active = true;
    const refreshAnnouncement = async () => {
      try {
        const response = await fetch("/api/announcements", {
          cache: "no-store",
        });
        const data = await response.json().catch(() => null);
        if (active && response.ok) {
          setAnnouncement(data.announcements?.[0] ?? null);
        }
      } catch {
        // Keep the last successful announcement visible during transient network errors.
      }
    };
    void refreshAnnouncement();
    const interval = window.setInterval(refreshAnnouncement, 20_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(
    () => () => {
      // Prevent the closing socket from scheduling a reconnect after unmount.
      intentionalCloseRef.current = true;
      if (reconnectTimerRef.current !== null)
        window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
      const socket = socketRef.current;
      socketRef.current = null;
      // Normal unmount/refresh keeps the player in its 30-second resume window.
      if (socket && socket.readyState < WebSocket.CLOSING)
        socket.close(1000, "resume");
    },
    [],
  );

  useEffect(() => {
    if (!joined) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    let fpsFrames = 0;
    let fpsWindowStartedAt = performance.now();
    let animation = 0;
    let lastDrawAt = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(canvas.clientWidth * dpr);
      canvas.height = Math.floor(canvas.clientHeight * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const now = performance.now();
      const deltaSeconds = Math.min(
        0.05,
        Math.max(0, (now - lastDrawAt) / 1_000),
      );
      lastDrawAt = now;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const state = snapshotRef.current;
      const previous = previousSnapshotRef.current;
      const alpha = Math.min(
        1,
        Math.max(0, (now - snapshotReceivedAtRef.current) / 66.67),
      );
      const interpolatedPosition = (playerId: string, cell: Cell) => {
        const oldPlayer = previous?.players.find(
          (player) => player.id === playerId,
        );
        const oldCell = oldPlayer?.cells.find(
          (candidate) => candidate.id === cell.id,
        );
        if (!oldCell) return { x: cell.x, y: cell.y };
        return {
          x: oldCell.x + (cell.x - oldCell.x) * alpha,
          y: oldCell.y + (cell.y - oldCell.y) * alpha,
        };
      };
      const me = state.players.find(
        (player) => player.id === playerIdRef.current,
      );
      const followedPlayer = spectator
        ? (state.players.find(
            (player) => player.id === observedPlayerIdRef.current,
          ) ??
          [...state.players].sort(
            (a, b) =>
              b.cells.reduce((sum, cell) => sum + cell.mass, 0) -
              a.cells.reduce((sum, cell) => sum + cell.mass, 0),
          )[0])
        : me;
      const cameraPosition =
        followedPlayer && followedPlayer.cells.length
          ? followedPlayer.cells.reduce(
              (center, cell) => {
                const position = interpolatedPosition(followedPlayer.id, cell);
                const weight = Math.max(1, cell.mass);
                center.x += position.x * weight;
                center.y += position.y * weight;
                center.weight += weight;
                return center;
              },
              { x: 0, y: 0, weight: 0 },
            )
          : null;
      if (cameraPosition && cameraPosition.weight > 0) {
        cameraPosition.x /= cameraPosition.weight;
        cameraPosition.y /= cameraPosition.weight;
      }
      const targetCameraX = cameraPosition?.x ?? worldSizeRef.current.width / 2;
      const targetCameraY =
        cameraPosition?.y ?? worldSizeRef.current.height / 2;
      const cameraLerp = 1 - Math.pow(0.84, deltaSeconds * 60);
      const zoomLerp = 1 - Math.pow(0.88, deltaSeconds * 60);
      cameraRef.current.x += (targetCameraX - cameraRef.current.x) * cameraLerp;
      cameraRef.current.y += (targetCameraY - cameraRef.current.y) * cameraLerp;
      zoomRef.current += (zoomTargetRef.current - zoomRef.current) * zoomLerp;
      const cameraX = cameraRef.current.x;
      const cameraY = cameraRef.current.y;
      const scale = (Math.min(width, height) / 1_100) * zoomRef.current;
      context.clearRect(0, 0, width, height);
      context.fillStyle = transparent
        ? theme === "light"
          ? "rgba(245,247,251,.76)"
          : "rgba(8,13,22,.76)"
        : theme === "light"
          ? "#f5f7fb"
          : "#080d16";
      context.fillRect(0, 0, width, height);

      context.save();
      context.translate(
        width / 2 - cameraX * scale,
        height / 2 - cameraY * scale,
      );
      context.scale(scale, scale);

      if (!simple) {
        context.strokeStyle = theme === "light" ? "#dce2ea" : "#18283d";
        context.lineWidth = 1 / scale;
        for (let x = 0; x <= worldSizeRef.current.width; x += 120) {
          context.beginPath();
          context.moveTo(x, 0);
          context.lineTo(x, worldSizeRef.current.height);
          context.stroke();
        }
        for (let y = 0; y <= worldSizeRef.current.height; y += 120) {
          context.beginPath();
          context.moveTo(0, y);
          context.lineTo(worldSizeRef.current.width, y);
          context.stroke();
        }
      }
      if (showBorder) {
        context.strokeStyle = theme === "light" ? "#9aa6b5" : "#40536e";
        context.lineWidth = 8 / scale;
        context.strokeRect(
          0,
          0,
          worldSizeRef.current.width,
          worldSizeRef.current.height,
        );
        context.beginPath();
        context.moveTo(worldSizeRef.current.width, 0);
        context.lineTo(worldSizeRef.current.width, worldSizeRef.current.height);
        context.strokeStyle = "#ff0016";
        context.lineWidth = 18 / scale;
        context.stroke();
      }

      for (const zone of state.safeZones ?? []) {
        context.beginPath();
        context.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        context.fillStyle = "rgba(34,197,94,0.035)";
        context.fill();
        context.strokeStyle = "#34d399";
        context.lineWidth = 10 / scale;
        context.setLineDash([42 / scale, 24 / scale]);
        context.stroke();
        context.setLineDash([]);
        if (zone.targetRadius < zone.radius - 1) {
          context.beginPath();
          context.arc(
            zone.targetX,
            zone.targetY,
            zone.targetRadius,
            0,
            Math.PI * 2,
          );
          context.strokeStyle = "#f59e0b";
          context.lineWidth = 5 / scale;
          context.setLineDash([18 / scale, 18 / scale]);
          context.stroke();
          context.setLineDash([]);
        }
      }

      for (const food of state.food) {
        const foodRadius = Math.max(
          4,
          Math.min(15, Math.sqrt(food.mass) * 2.5),
        );
        context.beginPath();
        context.arc(food.x, food.y, foodRadius, 0, Math.PI * 2);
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
          if (point === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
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
          const isSelf =
            player.id ===
            (spectator ? followedPlayer?.id : playerIdRef.current);
          const isTeammate = Boolean(
            player.teamId &&
            (spectator ? followedPlayer?.teamId : myTeamId) === player.teamId,
          );
          const isClanmate = Boolean(
            showClan &&
            player.clanTag &&
            (spectator ? followedPlayer?.clanTag : myClanTag) ===
              player.clanTag,
          );
          const relationshipColor = isSelf
            ? "#8b22ef"
            : isTeammate
              ? "#f4c542"
              : isClanmate
                ? "#153e75"
                : green
                  ? "#37b978"
                  : "#dc7474";
          const skinImage =
            showSkins && player.skinUrl
              ? getPlayerSkinImage(player.skinUrl)
              : null;
          if (skinImage?.complete && skinImage.naturalWidth > 0) {
            context.save();
            context.clip();
            context.drawImage(
              skinImage,
              position.x - radius,
              position.y - radius,
              radius * 2,
              radius * 2,
            );
            context.restore();
          } else {
            context.fillStyle = relationshipColor;
            context.fill();
          }
          if (showBorder) {
            context.lineWidth = 6;
            context.strokeStyle = relationshipColor;
            context.stroke();
          }
          context.fillStyle = theme === "light" ? "#17202b" : "#fff";
          context.textAlign = "center";
          context.font = `${Math.max(12, radius * 0.28)}px sans-serif`;
          if (showNames) {
            const clanLabel =
              showClan && player.clanTag ? `[${player.clanTag}] ` : "";
            const teamLabel = player.teamCode
              ? `[${player.teamCode}] `
              : clanLabel;
            context.fillText(
              `${teamLabel}${player.name}`,
              position.x,
              position.y - 3,
            );
          }
          context.fillStyle = "#f7f9ff";
          context.font = `bold ${Math.max(14, Math.min(28, radius * 0.42))}px sans-serif`;
          context.fillText(
            Math.floor(cell.mass).toLocaleString("tr-TR"),
            position.x,
            position.y + 14,
          );
        }
      }
      context.restore();

      const mapSize = Math.min(96, width * 0.22);
      const mapX = 8;
      const mapY = 58;
      context.fillStyle =
        theme === "light" ? "rgba(255,255,255,.28)" : "rgba(7,16,29,.28)";
      context.fillRect(mapX, mapY, mapSize, mapSize);
      context.strokeStyle =
        theme === "light" ? "rgba(130,144,162,.45)" : "rgba(113,136,168,.42)";
      context.lineWidth = 1;
      context.strokeRect(mapX, mapY, mapSize, mapSize);
      for (const zone of state.safeZones ?? []) {
        const mapScale = mapSize / worldSizeRef.current.width;
        const mapCenterX = mapX + zone.x * mapScale;
        const mapCenterY = mapY + zone.y * mapScale;
        context.beginPath();
        context.arc(
          mapCenterX,
          mapCenterY,
          zone.radius * mapScale,
          0,
          Math.PI * 2,
        );
        context.strokeStyle = "#34d399";
        context.lineWidth = 2;
        context.setLineDash([5, 3]);
        context.stroke();
        if (zone.targetRadius < zone.radius - 1) {
          context.beginPath();
          context.arc(
            mapX + zone.targetX * mapScale,
            mapY + zone.targetY * mapScale,
            zone.targetRadius * mapScale,
            0,
            Math.PI * 2,
          );
          context.strokeStyle = "#f59e0b";
          context.setLineDash([3, 3]);
          context.stroke();
        }
        context.setLineDash([]);
      }
      const mapFocus = spectator ? followedPlayer : me;
      let allyLabels = 0;
      for (const player of state.players) {
        if (!player.cells.length || !mapFocus) continue;
        const isSelf = player.id === mapFocus.id;
        const isTeammate = Boolean(
          player.teamId && mapFocus.teamId && player.teamId === mapFocus.teamId,
        );
        const isClanmate = Boolean(
          showClan &&
          player.clanTag &&
          mapFocus.clanTag &&
          player.clanTag === mapFocus.clanTag,
        );
        const isEnemy = !isSelf && !isTeammate && !isClanmate;
        if (isEnemy && !showAround) continue;
        const labelCell = [...player.cells].sort((a, b) => b.mass - a.mass)[0]!;
        for (const cell of player.cells) {
          const position = interpolatedPosition(player.id, cell);
          const dotX =
            mapX + (position.x / worldSizeRef.current.width) * mapSize;
          const dotY =
            mapY + (position.y / worldSizeRef.current.height) * mapSize;
          const color = isSelf
            ? "#3b82f6"
            : isTeammate
              ? "#f4c542"
              : isClanmate
                ? "#153e75"
                : "#dc7474";
          context.beginPath();
          context.arc(dotX, dotY, isSelf ? 4.5 : 3.5, 0, Math.PI * 2);
          context.fillStyle = color;
          context.fill();
          if (cell.id === labelCell.id && !isSelf && allyLabels < 14) {
            context.font = "9px sans-serif";
            context.textAlign = "left";
            context.fillStyle = theme === "light" ? "#17202b" : "#edf4ff";
            context.fillText(player.name.slice(0, 12), dotX + 5, dotY - 5);
            allyLabels += 1;
          }
        }
      }

      if (mapFocus?.cells.length) {
        const focusCell = mapFocus.cells[0]!;
        const locationX = Math.floor(
          (focusCell.x / worldSizeRef.current.width) * 100,
        );
        const locationY = Math.floor(
          (focusCell.y / worldSizeRef.current.height) * 100,
        );
        context.fillStyle = theme === "light" ? "#253245" : "#f0f4ff";
        context.font = "bold 10px sans-serif";
        context.textAlign = "left";
        context.fillText(
          `${locationX}, ${locationY} konum`,
          mapX,
          mapY + mapSize + 14,
        );
      }

      if (showInfo) {
        context.fillStyle = theme === "light" ? "#253245" : "#dce9ff";
        context.font = "12px sans-serif";
        context.textAlign = "left";
        context.fillText(`TICK ${state.tick}`, 18, 24);
      }
      fpsFrames += 1;
      const fpsElapsed = now - fpsWindowStartedAt;
      if (fpsElapsed >= 1_000) {
        setFps(Math.round((fpsFrames * 1_000) / fpsElapsed));
        fpsFrames = 0;
        fpsWindowStartedAt = now;
      }
      animation = requestAnimationFrame(draw);
    };
    animation = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animation);
      window.removeEventListener("resize", resize);
    };
  }, [
    joined,
    spectator,
    theme,
    myTeamId,
    myClanTag,
    showClan,
    showAround,
    showNames,
    showSkins,
    showBorder,
    showInfo,
    showAccountNumber,
    simple,
    transparent,
    green,
  ]);

  useEffect(() => {
    if (!joined) return;
    const countdownTimer = window.setInterval(() => {
      setRemainingSeconds((current) =>
        current === null ? null : Math.max(0, current - 1),
      );
    }, 1_000);
    const sendInput = () => {
      if (pauseMenuOpen) return;
      const canvas = canvasRef.current;
      const socket = socketRef.current;
      if (!canvas || !socket || socket.readyState !== WebSocket.OPEN) return;
      const me = snapshotRef.current.players.find(
        (player) => player.id === playerIdRef.current,
      );
      if (!me?.cells.length) return;
      const rect = canvas.getBoundingClientRect();
      const scale =
        (Math.min(rect.width, rect.height) / 1_100) * zoomRef.current;
      let x =
        cameraRef.current.x + (pointerRef.current.x - rect.width / 2) / scale;
      let y =
        cameraRef.current.y + (pointerRef.current.y - rect.height / 2) / scale;
      if (autoMoveRef.current) {
        const center = me.cells.reduce(
          (sum, cell) => ({
            x: sum.x + cell.x / me.cells.length,
            y: sum.y + cell.y / me.cells.length,
          }),
          { x: 0, y: 0 },
        );
        const dx = x - center.x;
        const dy = y - center.y;
        const distance = Math.hypot(dx, dy) || 1;
        const travelDistance = Math.max(
          worldSizeRef.current.width,
          worldSizeRef.current.height,
        );
        x = center.x + (dx / distance) * travelDistance;
        y = center.y + (dy / distance) * travelDistance;
      }
      socket.send(
        JSON.stringify({
          type: "input",
          sequence: ++sequenceRef.current,
          x: Math.max(0, Math.min(worldSizeRef.current.width, x)),
          y: Math.max(0, Math.min(worldSizeRef.current.height, y)),
        }),
      );
    };
    const inputTimer = spectator ? 0 : window.setInterval(sendInput, 33);
    let ejectTimer = 0;
    let rapidEjectTimer = 0;
    const sendAction = (message: Record<string, unknown>) => {
      const socket = socketRef.current;
      if (socket?.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify(message));
    };
    const followRank = (rank: number) => {
      const ranked = [...snapshotRef.current.players].sort(
        (a, b) =>
          b.cells.reduce((sum, cell) => sum + cell.mass, 0) -
          a.cells.reduce((sum, cell) => sum + cell.mass, 0),
      );
      if (ranked[rank]) {
        observedPlayerIdRef.current = ranked[rank]!.id;
        setStatus(`Following ${ranked[rank]!.name}.`);
      }
    };
    const followLast = () => {
      const ranked = [...snapshotRef.current.players].sort(
        (a, b) =>
          b.cells.reduce((sum, cell) => sum + cell.mass, 0) -
          a.cells.reduce((sum, cell) => sum + cell.mass, 0),
      );
      if (ranked.length) followRank(ranked.length - 1);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!pauseMenuOpen) {
          setMenuName(name);
          setMenuRoom(room);
          setMenuSkinName(
            ownedSkins.find((skin) => skin.id === skinId)?.name ?? "",
          );
          setMenuNotice("");

          // Hold the current target near the player while the menu is open.
          if (ejectTimer) {
            window.clearInterval(ejectTimer);
            ejectTimer = 0;
          }
          if (rapidEjectTimer) {
            window.clearInterval(rapidEjectTimer);
            rapidEjectTimer = 0;
          }
          const socket = socketRef.current;
          const currentPlayer = snapshotRef.current.players.find(
            (player) => player.id === playerIdRef.current,
          );
          if (
            socket?.readyState === WebSocket.OPEN &&
            currentPlayer?.cells.length
          ) {
            const center = currentPlayer.cells.reduce(
              (sum, cell) => ({
                x: sum.x + cell.x / currentPlayer.cells.length,
                y: sum.y + cell.y / currentPlayer.cells.length,
              }),
              { x: 0, y: 0 },
            );
            socket.send(
              JSON.stringify({
                type: "input",
                sequence: ++sequenceRef.current,
                x: center.x,
                y: center.y,
              }),
            );
          }
          void refreshSkins();
        }
        setPauseMenuOpen((current) => !current);
        return;
      }
      if (pauseMenuOpen) return;
      if (
        event.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)
      )
        return;
      if (spectator) {
        if (event.key === "1") followRank(0);
        if (event.key === "2") followRank(1);
        if (event.key.toLowerCase() === "q") followLast();
        return;
      }
      if (event.key === "Enter" && fastChat && showChat) {
        event.preventDefault();
        chatInputRef.current?.focus();
      }
      if (event.code === "Space" && !event.repeat) {
        event.preventDefault();
        sendAction({ type: "split" });
      }
      const key = event.key.toLowerCase();
      if (key === "z" && !event.repeat) {
        setMacro(true);
        setStatus("Makro modu açıldı.");
      }
      if (key === "x" && !event.repeat) {
        setMacro(false);
        if (rapidEjectTimer) {
          window.clearInterval(rapidEjectTimer);
          rapidEjectTimer = 0;
        }
        setStatus("Makro modu kapatıldı.");
      }
      if (key === "t" && !event.repeat) {
        autoMoveRef.current = !autoMoveRef.current;
        setStatus(
          autoMoveRef.current
            ? "Otomatik hareket açıldı."
            : "Otomatik hareket kapatıldı.",
        );
      }
      if (key === "w" && !event.repeat) sendAction({ type: "eject" });
      if (key === "e" && !ejectTimer)
        ejectTimer = window.setInterval(
          () => sendAction({ type: "eject" }),
          110,
        );
      if (key === "r" && !event.repeat) {
        if (rapidEjectTimer) {
          window.clearInterval(rapidEjectTimer);
          rapidEjectTimer = 0;
        } else if (macro) {
          sendAction({ type: "eject" });
          rapidEjectTimer = window.setInterval(
            () => sendAction({ type: "eject" }),
            75,
          );
        } else {
          sendAction({ type: "eject" });
        }
      }
      if (key === "a" && !event.repeat)
        sendAction({ type: "goldBoost", tier: "small" });
      if (key === "s" && !event.repeat)
        sendAction({ type: "goldBoost", tier: "large" });
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === "e" && ejectTimer) {
        window.clearInterval(ejectTimer);
        ejectTimer = 0;
      }
      // R is a toggle; releasing the key does not stop continuous ejection.
    };
    const onWindowBlur = () => {
      if (ejectTimer) {
        window.clearInterval(ejectTimer);
        ejectTimer = 0;
      }
      if (rapidEjectTimer) {
        window.clearInterval(rapidEjectTimer);
        rapidEjectTimer = 0;
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect)
        pointerRef.current = {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        };
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const wheelFactor = Math.exp(-event.deltaY * 0.0012);
      zoomTargetRef.current = Math.max(
        0.55,
        Math.min(1.85, zoomTargetRef.current * wheelFactor),
      );
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    canvasRef.current?.addEventListener("pointermove", onPointerMove);
    canvasRef.current?.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearInterval(countdownTimer);
      window.clearInterval(inputTimer);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      if (ejectTimer) window.clearInterval(ejectTimer);
      if (rapidEjectTimer) window.clearInterval(rapidEjectTimer);
      canvasRef.current?.removeEventListener("pointermove", onPointerMove);
      canvasRef.current?.removeEventListener("wheel", onWheel);
    };
  }, [
    joined,
    spectator,
    macro,
    fastChat,
    showChat,
    name,
    room,
    skinId,
    pauseMenuOpen,
    refreshSkins,
  ]);

  if (!joined && !autoStart) {
    return (
      <main className="agarz-lobby">
        <header className="agarz-lobby-header">
          <Link href="/" className="agarz-logo">
            <span>A</span>
            <strong>AGARZ</strong>
            <small>ARENA</small>
          </Link>
          <nav aria-label="Ana menü">
            <Link href="/bestplayers">Hall of Fame</Link>
            <Link href="/profile#clan-management">Clans</Link>
            <Link href="/skins">Skin Market</Link>
            <Link href="/replays">Replay</Link>
            <Link href="/?auth=login">Account</Link>
          </nav>
          <div className="agarz-header-actions">
            <button
              type="button"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? "Dark mode" : "White mode"}
            </button>
            <Link href="/?auth=login">Login</Link>
          </div>
        </header>

        <section className="agarz-lobby-main">
          <div className="agarz-lobby-title">
            <p className="agarz-eyebrow">REAL-TIME MULTIPLAYER CELL ARENA</p>
            <h1>Grow. Split. Survive.</h1>
            <p>Choose a room, set your player identity and join the arena.</p>
          </div>

          <div className="agarz-lobby-grid">
            <section className="agarz-lobby-panel agarz-play-panel">
              <div className="agarz-panel-heading">
                <h2>PLAY</h2>
                <span>FFA ROOMS</span>
              </div>
              <label htmlFor="game-name">Player name</label>
              <input
                id="game-name"
                maxLength={24}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter your nickname"
              />
              <div className="agarz-room-heading">
                <label>Choose room</label>
                <small>1 – 5</small>
              </div>
              <div className="agarz-room-grid">
                {["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"].map(
                  (roomId, index) => (
                    <button
                      key={roomId}
                      type="button"
                      className={room === roomId ? "selected" : ""}
                      onClick={() => setRoom(roomId)}
                    >
                      <strong>{index + 1}</strong>
                      <span>{roomId.toUpperCase()}</span>
                    </button>
                  ),
                )}
              </div>
              <label htmlFor="game-skin">Skin</label>
              <select
                id="game-skin"
                value={skinId}
                onChange={(event) => setSkinId(event.target.value)}
                disabled={skinLoading || !ownedSkins.length}
              >
                <option value="">Default cell</option>
                {ownedSkins
                  .filter((skin) => skin.moderationStatus === "approved")
                  .map((skin) => (
                    <option key={skin.id} value={skin.id}>
                      {skin.name}
                    </option>
                  ))}
              </select>
              <div className="agarz-lobby-inline-links">
                <Link href="/skins">Browse skins ↗</Link>
                <Link href="/?auth=login">My profile ↗</Link>
              </div>
              <div className="agarz-lobby-mode">
                <button
                  type="button"
                  className={mode === "player" ? "active" : ""}
                  onClick={() => setMode("player")}
                >
                  Play
                </button>
                <button
                  type="button"
                  className={mode === "observer" ? "active" : ""}
                  onClick={() => setMode("observer")}
                >
                  Observer
                </button>
                <Link href="/replays">Replay</Link>
              </div>
              <button
                className="agarz-play-button"
                type="button"
                onClick={() => void connect()}
                disabled={connected || (mode === "player" && !name.trim())}
              >
                {connected
                  ? "CONNECTING..."
                  : mode === "observer"
                    ? "WATCH ARENA"
                    : "PLAY NOW"}
              </button>
              <p className="connection-status" role="status">
                {status}
              </p>
            </section>

            <section className="agarz-lobby-side">
              <div className="agarz-lobby-panel">
                <div className="agarz-panel-heading">
                  <h2>TEAM</h2>
                  <span>12 HOUR CODE</span>
                </div>
                {teamInfo ? (
                  <>
                    <div className="agarz-team-code">
                      <span>YOUR TEAM CODE</span>
                      <strong>{teamInfo.code}</strong>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(teamInfo.code);
                          setStatus("Team code copied.");
                        }}
                      >
                        COPY
                      </button>
                    </div>
                    <p className="agarz-team-meta">
                      {teamInfo.memberCount}/8 members · expires{" "}
                      {new Date(teamInfo.expiresAt).toLocaleTimeString("tr-TR")}
                    </p>
                    <div className="agarz-team-members">
                      {teamInfo.members?.map((member) => (
                        <span key={member.userId}>{member.publicName}</span>
                      ))}
                    </div>
                    <button
                      className="agarz-outline-button"
                      type="button"
                      onClick={() => void leaveTeam()}
                      disabled={teamBusy}
                    >
                      Leave team
                    </button>
                  </>
                ) : (
                  <>
                    <p className="agarz-panel-copy">
                      Create a temporary team or join friends with a
                      six-character code. Team members appear yellow in the
                      arena.
                    </p>
                    <button
                      className="agarz-action-button"
                      type="button"
                      onClick={() => void createTeam()}
                      disabled={teamBusy}
                    >
                      CREATE TEAM
                    </button>
                    <form className="agarz-team-join" onSubmit={joinTeam}>
                      <input
                        aria-label="Team code"
                        value={teamCodeInput}
                        onChange={(event) =>
                          setTeamCodeInput(
                            event.target.value
                              .toUpperCase()
                              .replace(/[^A-HJ-NP-Z2-9]/g, "")
                              .slice(0, 6),
                          )
                        }
                        placeholder="TEAM CODE"
                        maxLength={6}
                      />
                      <button
                        type="submit"
                        disabled={teamBusy || teamCodeInput.length !== 6}
                      >
                        JOIN
                      </button>
                    </form>
                  </>
                )}
              </div>

              <div className="agarz-lobby-panel agarz-shortcuts-panel">
                <div className="agarz-panel-heading">
                  <h2>MENU</h2>
                  <span>MORE</span>
                </div>
                <Link href="/profile#clan-management">
                  Clan directory <span>↗</span>
                </Link>
                <Link href="/skins">
                  Gold & Skin market <span>↗</span>
                </Link>
                <Link href="/bestplayers">
                  Best players <span>↗</span>
                </Link>
                <Link href="/history">
                  Last records <span>↗</span>
                </Link>
                <Link href="/tournaments">
                  Tournaments <span>↗</span>
                </Link>
              </div>

              <div className="agarz-lobby-panel agarz-controls-panel">
                <div className="agarz-panel-heading">
                  <h2>SETTINGS</h2>
                  <button
                    type="button"
                    onClick={() => setShowSettings((value) => !value)}
                  >
                    {showSettings ? "CLOSE" : "OPEN"}
                  </button>
                </div>
                <div className="agarz-theme-switch">
                  <button
                    type="button"
                    className={theme === "light" ? "active" : ""}
                    onClick={() => setTheme("light")}
                  >
                    WHITE
                  </button>
                  <button
                    type="button"
                    className={theme === "dark" ? "active" : ""}
                    onClick={() => setTheme("dark")}
                  >
                    BLACK
                  </button>
                </div>
                {showSettings && (
                  <div className="agarz-control-list">
                    <span>
                      <kbd>SPACE</kbd> Split
                    </span>
                    <span>
                      <kbd>W</kbd> Eject one
                    </span>
                    <span>
                      <kbd>E</kbd> Eject continuously
                    </span>
                    <span>
                      <kbd>R</kbd> Fast eject
                    </span>
                    <span>
                      <kbd>A / S</kbd> Gold boost
                    </span>
                    <span>
                      <kbd>Z / X</kbd> Enable / disable macro mode
                    </span>
                    <span>
                      <kbd>T</kbd> Toggle automatic movement
                    </span>
                  </div>
                )}
              </div>
            </section>
          </div>
          <footer className="agarz-lobby-footer">
            <span>AGARZ REPLICA · Independent multiplayer project</span>
            <span>Choose a room and play responsibly.</span>
          </footer>
        </section>
      </main>
    );
  }

  return (
    <main
      className={[
        "game-screen",
        theme === "light" ? "theme-light" : "theme-dark",
        transparent ? "is-transparent" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <canvas ref={canvasRef} className="game-canvas" />
      <aside className="agarz-gold-widget" aria-label="Gold and FFA prize">
        {adminRole && (
          <span className="agarz-admin-role-label">
            {
              {
                owner: "ANA YÖNETİCİ",
                administrator: "YÖNETİCİ",
                moderator: "MODERATÖR",
                support: "DESTEK",
              }[adminRole]
            }
          </span>
        )}
        <strong>Gold: {goldBalance.toLocaleString("tr-TR")}</strong>
        <small>Ödül: {winnerRewardGold.toLocaleString("tr-TR")} Gold</small>
      </aside>
      <aside className="agarz-player-hud" aria-label="Oyuncu skor bilgileri">
        <strong>Skor: {score.toLocaleString("tr-TR")}</strong>
        <span>Maks.: {maxScore.toLocaleString("tr-TR")}</span>
        <span>Parçalar: {partsCount}/25</span>
      </aside>
      {matchNotice && (
        <aside className="agarz-match-notice" role="status">
          {matchNotice}
        </aside>
      )}
      <section className="agarz-ffa-center-hud" aria-live="polite">
        <strong>
          {room.toUpperCase()} [
          {remainingSeconds === null
            ? "--:--"
            : `${Math.floor(remainingSeconds / 60)
                .toString()
                .padStart(
                  2,
                  "0",
                )}:${(remainingSeconds % 60).toString().padStart(2, "0")}`}
          ]
        </strong>
        {(roomRecord?.recordTitle || roomRecord?.playerName) && (
          <span>{roomRecord.recordTitle || roomRecord.playerName}</span>
        )}
      </section>
      {announcement && (
        <aside className="agarz-announcement-banner" aria-live="polite">
          <strong>{announcement.title}</strong>
          <span>{announcement.message}</span>
        </aside>
      )}
      <aside className="agarz-ffa-stats" aria-label="Canlı oyun istatistikleri">
        <span>Ping: {pingMs === null ? "—" : pingMs + " ms"}</span>
        <span>FPS: {fps || "—"}</span>
        <span>Parça boyutu: {largestCellSize.toLocaleString("tr-TR")}</span>
        <span>Parça sayısı: {partsCount}</span>
        <span>Maksimum parça: 25</span>
        <span>Diken: {visibleVirusCount}</span>
        <span>İzleyici sayısı: {spectatorCount}</span>
      </aside>
      {showSettings && (
        <section className="agarz-game-settings">
          <strong>GAME SETTINGS</strong>
          <div className="agarz-theme-switch">
            <button
              type="button"
              className={theme === "light" ? "active" : ""}
              onClick={() => setTheme("light")}
            >
              WHITE
            </button>
            <button
              type="button"
              className={theme === "dark" ? "active" : ""}
              onClick={() => setTheme("dark")}
            >
              BLACK
            </button>
          </div>
          <button type="button" onClick={() => setShowSettings(false)}>
            Close
          </button>
        </section>
      )}

      <aside
        className="game-leaderboard agarz-leaderboard"
        style={{ display: showLeaderboard ? undefined : "none" }}
        aria-label="Canlı FFA oyuncu sıralaması"
      >
        <header className="agarz-rail-heading">
          <div>
            <small>AGARZ ARENA</small>
            <strong>CANLI SIRALAMA</strong>
          </div>
          <span>TOP 20</span>
        </header>
        {lastWinner?.playerName && (
          <section className="agarz-rail-winner">
            <small>SON MAÇIN KAZANANI</small>
            <strong>{lastWinner.playerName}</strong>
            <span>{lastWinner.score.toLocaleString("tr-TR")} skor</span>
          </section>
        )}
        <div className="agarz-live-ranking-divider" />
        <div className="agarz-rail-list">
          {activeLeaderboard.map((entry, index) => (
            <div className="agarz-last-winner-row" key={entry.id}>
              <i>{String(index + 1).padStart(2, "0")}</i>
              <span>{entry.name}</span>
              <b>{entry.score.toLocaleString("tr-TR")}</b>
            </div>
          ))}
          {!activeLeaderboard.length && (
            <p className="agarz-rail-empty">
              Oyuncular bağlandığında sıralama burada görünecek.
            </p>
          )}
        </div>
      </aside>

      <div
        className="agarz-arena-badges"
        style={{ display: showInfo ? undefined : "none" }}
      >
        {myTeamCode && <span className="team-badge">TEAM {myTeamCode}</span>}
        {myClanTag && <span className="clan-badge">CLAN {myClanTag}</span>}
      </div>

      {!spectator && !isAlive && (
        <div className="death-notice">Respawning...</div>
      )}

      <aside
        className={`game-chat agarz-game-chat ${transparent ? "is-transparent" : ""}`}
        style={{ display: showChat ? undefined : "none" }}
      >
        <header>
          <strong>SOHBET</strong>
          <button type="button" onClick={() => setChatOpen((value) => !value)}>
            {chatOpen ? "−" : "+"}
          </button>
        </header>
        {chatOpen && (
          <>
            <div className="agarz-chat-channel">
              <button
                type="button"
                className={chatChannel === "everyone" ? "active" : ""}
                onClick={() => setChatChannel("everyone")}
              >
                Everyone
              </button>
              <button
                type="button"
                className={chatChannel === "team" ? "active" : ""}
                disabled={!myTeamId}
                onClick={() => setChatChannel("team")}
              >
                Team
              </button>
              <button
                type="button"
                className={chatChannel === "clan" ? "active" : ""}
                disabled={!myClanTag}
                onClick={() => setChatChannel("clan")}
              >
                Clan
              </button>
            </div>
            <div
              className="game-chat-messages"
              ref={chatMessagesRef}
              aria-live="polite"
              aria-relevant="additions"
            >
              {chatMessages.slice(-30).map((item) => (
                <p key={item.id}>
                  <small>{item.channel.toUpperCase()}</small>
                  <b>
                    {item.channel === "clan" && item.clanTag
                      ? `[${item.clanTag}] `
                      : item.channel === "team"
                        ? "TEAM "
                        : ""}
                    {item.sender}
                    {showAccountNumber && item.membershipNumber
                      ? ` · #${item.membershipNumber}`
                      : ""}
                  </b>{" "}
                  {item.message}
                </p>
              ))}
            </div>
            {!spectator && (
              <form onSubmit={sendChat}>
                <input
                  ref={chatInputRef}
                  value={chatText}
                  onChange={(event) => setChatText(event.target.value)}
                  maxLength={200}
                  placeholder="Mesajını yaz..."
                />
                <button type="submit" disabled={!chatText.trim()}>
                  Gönder
                </button>
              </form>
            )}
          </>
        )}
      </aside>

      {pauseMenuOpen && (
        <div className="agarz-pause-menu-backdrop">
          <section
            className="agarz-pause-menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="agarz-pause-menu-title"
          >
            <header>
              <div>
                <p>AGARZ ARENA</p>
                <h2 id="agarz-pause-menu-title">Oyuncu ayarları</h2>
              </div>
              <button
                type="button"
                className="agarz-pause-menu-close"
                onClick={() => setPauseMenuOpen(false)}
                aria-label="Menüyü kapat"
              >
                ×
              </button>
            </header>

            <label htmlFor="agarz-pause-name">İsim</label>
            <input
              id="agarz-pause-name"
              value={menuName}
              maxLength={24}
              autoComplete="off"
              onChange={(event) => setMenuName(event.target.value)}
              placeholder="Oyuncu adın"
              disabled={menuBusy}
            />

            <label htmlFor="agarz-pause-skin">Skin Adı</label>
            <input
              id="agarz-pause-skin"
              list="agarz-pause-skin-options"
              value={menuSkinName}
              onChange={(event) => setMenuSkinName(event.target.value)}
              placeholder="Skin adını yaz (boş: skinsiz)"
              autoComplete="off"
              disabled={menuBusy || skinLoading}
            />
            <datalist id="agarz-pause-skin-options">
              {ownedSkins.map((skin) => (
                <option key={skin.id} value={skin.name} />
              ))}
            </datalist>

            <label htmlFor="agarz-pause-room">FFA</label>
            <select
              id="agarz-pause-room"
              value={menuRoom}
              onChange={(event) => setMenuRoom(event.target.value)}
              disabled={menuBusy}
            >
              {["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"].map((roomId) => (
                <option key={roomId} value={roomId}>
                  {roomId.toUpperCase()}
                </option>
              ))}
            </select>

            {menuNotice && (
              <p className="agarz-pause-menu-notice" role="status">
                {menuNotice}
              </p>
            )}

            <div className="agarz-pause-menu-actions">
              <button
                type="button"
                onClick={() => void submitInGameMenu("player")}
                disabled={menuBusy || !menuName.trim()}
              >
                {menuBusy ? "Uygulanıyor..." : "Oyna"}
              </button>
              <button
                type="button"
                onClick={() => void submitInGameMenu("observer")}
                disabled={menuBusy}
              >
                {menuBusy ? "Uygulanıyor..." : "İzle"}
              </button>
            </div>
            <button
              type="button"
              className="agarz-pause-menu-exit"
              onClick={() => onExit?.()}
              disabled={menuBusy}
            >
              Lobiye dön
            </button>
          </section>
        </div>
      )}

      {!spectator && reportTarget && (
        <div className="game-report-backdrop">
          <section
            className="game-report-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="game-report-title"
          >
            <button
              type="button"
              className="game-report-close"
              onClick={() => setReportTarget(null)}
              disabled={reportSending}
              aria-label="Close"
            >
              ×
            </button>
            <p className="entry-kicker">PLAYER SAFETY</p>
            <h2 id="game-report-title">Report {reportTarget.name}</h2>
            <form onSubmit={submitPlayerReport}>
              <label htmlFor="report-category">Category</label>
              <select
                id="report-category"
                value={reportCategory}
                onChange={(event) => setReportCategory(event.target.value)}
              >
                <option value="cheating">Cheating / manipulation</option>
                <option value="harassment">Harassment</option>
                <option value="inappropriate-name">Inappropriate name</option>
                <option value="bug">Bug</option>
                <option value="other">Other</option>
              </select>
              <label htmlFor="report-details">Details</label>
              <textarea
                id="report-details"
                minLength={10}
                maxLength={1800}
                required
                value={reportDetails}
                onChange={(event) => setReportDetails(event.target.value)}
                placeholder="Describe what happened."
              />
              <p className="game-report-notice" role="status">
                {reportNotice}
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  disabled={reportSending}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportSending || reportDetails.trim().length < 10}
                >
                  {reportSending ? "Sending..." : "Send report"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
