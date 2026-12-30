"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "@/lib/localized-link";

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
  connected?: boolean;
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
type PlayerAnnouncement = {
  id: string;
  title: string;
  message: string;
  subText?: string | null;
};
type Snapshot = {
  type: "snapshot";
  matchId?: string | null;
  lastWinner?: RoomHighlight | null;
  lastWinners?: RoomHighlight[];
  roomRecord?: RoomHighlight | null;
  remainingSeconds?: number;
  startsInSeconds?: number;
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
type MiniMapPoint = {
  id: string;
  x: number;
  y: number;
  kind: "self" | "team" | "clan";
};
type GameTheme = "light" | "dark";
type OwnedSkin = {
  id: string;
  name: string;
  imageUrl: string;
  moderationStatus: string;
};
type LobbyRoomStatus = {
  roomId: string;
  isTournamentRoom?: boolean;
  tournamentStatus?: string | null;
  remainingSeconds?: number | null;
  entryLockSeconds?: number | null;
  playerEntryOpen?: boolean | null;
  observerEntryOpen?: boolean | null;
};
type LobbyGameStatus = {
  availableRooms?: string[];
  roomStats?: LobbyRoomStatus[];
};
const fallbackLobbyRooms = [
  "ffa-1",
  "ffa-2",
  "ffa-3",
  "ffa-4",
  "ffa-5",
  "ffa-6",
  "safe-zone-1",
  "safe-zone-2",
  "tournament-1",
  "tournament-2",
];
type ReferencePlayCardFieldsProps = {
  name: string;
  onNameChange: (value: string) => void;
  skinName: string;
  onSkinNameChange: (value: string) => void;
  room: string;
  roomOptions: string[];
  onRoomChange: (value: string) => void;
  teamCode: string;
  onTeamCodeChange: (value: string) => void;
  skinOptions: Array<{ id: string; name: string }>;
  favoriteSkinIds: string[];
  onToggleSkinFavorite: () => void;
  skinLoading?: boolean;
  notice?: string;
  disabled?: boolean;
  playDisabled?: boolean;
  watchDisabled?: boolean;
  fieldsDisabled?: boolean;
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
  roomOptions,
  onRoomChange,
  teamCode,
  onTeamCodeChange,
  skinOptions,
  favoriteSkinIds,
  onToggleSkinFavorite,
  skinLoading = false,
  notice = "",
  disabled = false,
  playDisabled = disabled,
  watchDisabled = disabled,
  fieldsDisabled = false,
  onPlay,
  onWatch,
  skinListId,
}: ReferencePlayCardFieldsProps) {
  return (
    <form
      className="agarz-reference-entry-form"
      onSubmit={(event) => {
        event.preventDefault();
        onPlay();
      }}
    >
      {/* İsim %50 | Oyun modu %30 | F %20 */}
      <div className="agarz-reference-name-room-row">
        <input
          id="nick"
          className="agarz-reference-entry-input"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder="İsim"
          aria-label="Oyuncu adı"
          maxLength={15}
          autoComplete="off"
          disabled={fieldsDisabled}
        />

        <select
          id="gamemode"
          className="agarz-reference-entry-input"
          value={room}
          onChange={(event) => onRoomChange(event.target.value)}
          aria-label="Oyun modu"
          required
          disabled={fieldsDisabled}
        >
          {roomOptions.map((id) => (
            <option key={id} value={id}>
              {id.startsWith("safe-zone-")
                ? "Safe Zone " + id.slice("safe-zone-".length)
                : id.startsWith("tournament-")
                  ? "Turnuva " + id.slice("tournament-".length)
                  : id.toUpperCase()}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="agarz-reference-disabled-f"
          disabled
          aria-label="Favori isimler"
          title="Kullanım dışı"
        >
          F
        </button>
      </div>

      {/* Skin %80 | F %20 */}
      <div className="agarz-reference-skin-input-row">
        <input
          id="txtSkin"
          className="agarz-reference-entry-input"
          value={skinName}
          onChange={(event) => onSkinNameChange(event.target.value)}
          placeholder="Skin"
          aria-label="Skin"
          autoComplete="off"
          maxLength={45}
          disabled={fieldsDisabled || skinLoading}
        />

        <button
          type="button"
          className="agarz-reference-disabled-f"
          disabled
          aria-label="Favori skinler"
          title="Kullanım dışı"
        >
          F
        </button>
      </div>

      {/* Takım %50 | Skin galerisi %50 */}
      <div className="agarz-reference-team-gallery-row">
        <input
          id="myTeam"
          className="agarz-reference-entry-input"
          value={teamCode}
          onChange={(event) => onTeamCodeChange(event.target.value)}
          placeholder="Takım"
          aria-label="Takım kodu"
          autoComplete="off"
          maxLength={6}
          disabled={fieldsDisabled}
        />

        <Link href="/skins" className="agarz-reference-gallery-button">
          Skin Galerisi
        </Link>
      </div>

      {/* Oyna %100 */}
      <div className="agarz-reference-play-actions">
        <button
          id="playBtn"
          type="submit"
          className="primary"
          disabled={playDisabled || skinLoading}
        >
          Oyna
        </button>
      </div>

      {/* İzle %50 | Tekrar %50 */}
      <div className="agarz-reference-secondary-actions">
        <button
          id="spectateBtn"
          type="button"
          onClick={onWatch}
          disabled={watchDisabled || skinLoading}
        >
          İzle
        </button>

        <Link
          id="replayBtn"
          className="agarz-reference-replay-button"
          href="/replays"
        >
          Tekrar
        </Link>
      </div>
      {notice && (
        <p className="agarz-reference-notice" role="status">
          {notice}
        </p>
      )}
    </form>
  );
}
export type GamePreferences = {
  theme: GameTheme;
  showNames: boolean;
  showSkins: boolean;
  showChat: boolean;
  transparent: boolean;
  simple: boolean;
  macro: boolean;
  showInfo: boolean;
  showAccountNumber: boolean;
};
type GameClientProps = {
  initialName?: string;
  initialRoom?: string;
  initialMode?: "player" | "observer";
  initialTournamentGameId?: string | null;
  initialSkinId?: string | null;
  autoStart?: boolean;
  previewMode?: boolean;
  onExit?: (state: {
    name: string;
    room: string;
    skinId: string | null;
  }) => void;
  preferences?: GamePreferences;
  onPreferenceChange?: <K extends keyof GamePreferences>(
    key: K,
    value: GamePreferences[K],
  ) => void;
  mainMenuVisible?: boolean;
  menuContent?: ReactNode | null;
  onMainMenuToggle?: (
    open: boolean,
    state: { name: string; room: string; skinId: string | null },
  ) => void;
};

const WS_URL = process.env.NEXT_PUBLIC_GAME_WS_URL ?? "ws://localhost:4000";

function formatGameTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "--:--";
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const remainder = (totalSeconds % 60).toString().padStart(2, "0");
  return minutes + ":" + remainder;
}

function createLobbyPreviewSnapshot(): Snapshot {
  const colors = [
    "#f2c14e",
    "#61c9a8",
    "#e87979",
    "#8b9cf6",
    "#e5a3d7",
    "#83c5e8",
  ];

  const food: Food[] = Array.from({ length: 110 }, (_, index) => ({
    id: `lobby-food-${index}`,
    x: 3900 + ((index * 173) % 2200),
    y: 3850 + ((index * 293) % 2300),
    mass: 1 + (index % 4),
    color: colors[index % colors.length]!,
  }));

  const players: Player[] = [
    {
      id: "preview-nova",
      name: "NOVA",
      cells: [{ id: "nova-1", x: 4470, y: 4620, mass: 72 }],
    },
    {
      id: "preview-orbit",
      name: "ORBIT",
      cells: [
        { id: "orbit-1", x: 5520, y: 4600, mass: 58 },
        { id: "orbit-2", x: 5580, y: 4680, mass: 25 },
      ],
    },
    {
      id: "preview-agarz",
      name: "AGARZ",
      cells: [{ id: "agarz-1", x: 5100, y: 5420, mass: 95 }],
    },
    {
      id: "preview-echo",
      name: "ECHO",
      cells: [{ id: "echo-1", x: 4200, y: 5350, mass: 34 }],
    },
    {
      id: "preview-zen",
      name: "ZEN",
      cells: [{ id: "zen-1", x: 5850, y: 5550, mass: 48 }],
    },
  ];

  const viruses: Virus[] = [
    { id: "preview-virus-1", x: 4400, y: 5100, mass: 100 },
    { id: "preview-virus-2", x: 5800, y: 5000, mass: 100 },
    { id: "preview-virus-3", x: 5000, y: 4200, mass: 100 },
  ];

  return {
    type: "snapshot",
    tick: 0,
    players,
    food,
    viruses,
    world: { width: 10000, height: 10000 },
  };
}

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
  previewMode = false,
  preferences,
  onPreferenceChange,
  mainMenuVisible = false,
  menuContent = null,
  onMainMenuToggle,
  onExit,
}: GameClientProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const leaderboardRef = useRef<HTMLElement | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const connectingRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const intentionalCloseRef = useRef(false);
  const connectionGenerationRef = useRef(0);
  const roomSwitchTargetRef = useRef<string | null>(null);
  const serverErrorRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const sessionStorageKeyRef = useRef<string | null>(null);
  const connectFunctionRef = useRef<() => void>(() => undefined);
  const snapshotRef = useRef<Snapshot>(
    previewMode
      ? createLobbyPreviewSnapshot()
      : {
          type: "snapshot",
          tick: 0,
          players: [],
          food: [],
          viruses: [],
        },
  );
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
  const [lobbyRoomOptions, setLobbyRoomOptions] = useState<string[]>([
    ...fallbackLobbyRooms,
  ]);
  const [lobbyRoomStats, setLobbyRoomStats] = useState<LobbyRoomStatus[]>([]);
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
  const [startsInSeconds, setStartsInSeconds] = useState<number | null>(null);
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
  const [currentPlayerId, setCurrentPlayerId] = useState<Player["id"] | null>(
    null,
  );
  const [miniMapPoints, setMiniMapPoints] = useState<MiniMapPoint[]>([]);
  const [miniMapWorldSize, setMiniMapWorldSize] = useState({
    width: 10_000,
    height: 10_000,
  });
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
  const [theme, setTheme] = useState<GameTheme>(preferences?.theme ?? "light");
  const [showNames, setShowNames] = useState(preferences?.showNames ?? true);
  const [showSkins, setShowSkins] = useState(preferences?.showSkins ?? true);
  const [showChat, setShowChat] = useState(preferences?.showChat ?? true);
  const [menuOpen, setMenuOpen] = useState(mainMenuVisible);
  const [transparent, setTransparent] = useState(
    preferences?.transparent ?? false,
  );
  const [simple, setSimple] = useState(preferences?.simple ?? false);
  const [macro, setMacro] = useState(preferences?.macro ?? true);
  const [showInfo, setShowInfo] = useState(preferences?.showInfo ?? true);
  const [showAccountNumber, setShowAccountNumber] = useState(
    preferences?.showAccountNumber ?? false,
  );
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
  const [reportEvidenceUrl, setReportEvidenceUrl] = useState("");
  const [reportSending, setReportSending] = useState(false);
  const [reportNotice, setReportNotice] = useState("");

  const switchLiveRoom = useCallback(
    (nextRoom: string) => {
      if (
        !/^(?:(?:ffa|safe-zone)-[1-9]\\d{0,2}|tournament-[1-9]\\d*)$/.test(
          nextRoom,
        ) ||
        nextRoom === room
      ) {
        if (nextRoom === room) setMenuOpen(false);
        return;
      }
      roomSwitchTargetRef.current = nextRoom;
      connectionGenerationRef.current += 1;
      intentionalCloseRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      const previousSocket = socketRef.current;
      socketRef.current = null;
      connectingRef.current = false;
      if (previousSocket && previousSocket.readyState < WebSocket.CLOSING) {
        try {
          previousSocket.close(1000, "room-switch");
        } catch {
          // The next room obtains a fresh ticket below.
        }
      }
      setConnected(false);
      setJoined(false);
      setMenuOpen(false);
      onMainMenuToggle?.(false, {
        name,
        room: nextRoom,
        skinId: skinId || null,
      });
      setScore(0);
      setMaxScore(0);
      snapshotRef.current = {
        type: "snapshot",
        tick: 0,
        players: [],
        food: [],
        viruses: [],
      };
      setRoom(nextRoom);
    },
    [name, onMainMenuToggle, room, skinId],
  );
  useEffect(() => {
    const rail = leaderboardRef.current;
    if (!rail) return;

    // Canlı panelin blur ve arka planını kapat.
    rail.style.setProperty("background", "transparent", "important");
    rail.style.setProperty("background-color", "transparent", "important");
    rail.style.setProperty("background-image", "none", "important");
    rail.style.setProperty("backdrop-filter", "none", "important");
    rail.style.setProperty("-webkit-backdrop-filter", "none", "important");
    rail.style.setProperty("filter", "none", "important");
    rail.style.setProperty("box-shadow", "none", "important");
    rail.style.setProperty("border", "none", "important");

    // Son kazanan kutusunu kaldır.
    const winner = rail.querySelector<HTMLElement>(".agarz-rail-winner");

    if (winner) {
      winner.style.setProperty("background", "transparent", "important");
      winner.style.setProperty("border", "none", "important");
      winner.style.setProperty("box-shadow", "none", "important");
      winner.style.setProperty("border-radius", "0", "important");
    }

    // Son kazanan yazısının rengini sabitle.
    const winnerText = rail.querySelector<HTMLElement>(
      ".agarz-rail-winner strong",
    );

    if (winnerText) {
      winnerText.style.setProperty("color", "#fff12e", "important");
      winnerText.style.setProperty("text-shadow", "none", "important");
    }
  }, [lastWinner, activeLeaderboard]);
  useEffect(() => {
    setMenuOpen(mainMenuVisible);
  }, [mainMenuVisible]);

  useEffect(() => {
    if (!joined || initialRoom === room) return;
    if (
      !/^(?:(?:ffa|safe-zone)-[1-9]\d{0,2}|tournament-[1-9]\d*)$/.test(
        initialRoom,
      )
    )
      return;
    switchLiveRoom(initialRoom);
  }, [initialRoom, joined, room, switchLiveRoom]);

  useEffect(() => {
    const nextName = initialName.normalize("NFKC").trim().slice(0, 24);
    if (!joined || !nextName || nextName === name) return;
    if (!/^[\p{L}\p{N}_ .-]{1,24}$/u.test(nextName)) return;
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "rename", name: nextName }));
    setName(nextName);
    setStatus("Oyuncu adı değiştirildi.");
  }, [initialName, joined, name]);

  useEffect(() => {
    const nextSkinId = initialSkinId ?? "";
    if (!joined || nextSkinId === skinId) return;
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "skin", skinId: nextSkinId || null }));
    setSkinId(nextSkinId);
    setStatus("Skin değişikliği uygulandı.");
  }, [initialSkinId, joined, skinId]);

  const exitToLobby = useCallback(() => {
    if (intentionalCloseRef.current) return;
    connectionGenerationRef.current += 1;
    intentionalCloseRef.current = true;

    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    const socket = socketRef.current;
    if (socket && socket.readyState < WebSocket.CLOSING) {
      try {
        socket.close(1000, "leave");
      } catch {
        // The parent still returns to the lobby if the socket is already closed.
      }
    }

    if (onExit) {
      onExit({ name, room, skinId: skinId || null });
    } else {
      window.sessionStorage.removeItem("agarz-active-game");
      window.location.assign("/tr/");
    }
  }, [name, room, skinId, onExit]);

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
    const retryDelays = [500, 1_000, 2_000, 3_000, 5_000];
    const delay =
      retryDelays[
        Math.min(reconnectAttemptRef.current, retryDelays.length - 1)
      ]!;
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
    const connectionGeneration = connectionGenerationRef.current;
    if (socketRef.current && socketRef.current.readyState <= WebSocket.OPEN)
      return;
    connectingRef.current = true;
    serverErrorRef.current = null;
    let shouldRetry = true;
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
        if (
          ticketResponse.status >= 400 &&
          ticketResponse.status < 500 &&
          ticketResponse.status !== 408 &&
          ticketResponse.status !== 425 &&
          ticketResponse.status !== 429
        ) {
          shouldRetry = false;
        }
        throw new Error(problem?.error ?? "Oyun bileti alınamadı.");
      }
      const ticketData = (await ticketResponse.json()) as {
        ticket: string;
        gameServerUrl?: string;
        roomId?: string;
        sessionId?: string;
      };
      if (
        intentionalCloseRef.current ||
        connectionGeneration !== connectionGenerationRef.current
      ) {
        if (connectionGeneration === connectionGenerationRef.current)
          connectingRef.current = false;
        return;
      }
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
        setStatus("Sunucuya bağlanıldı, oyun bileti doğrulanıyor...");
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
          if (data.world?.width && data.world?.height)
            setMiniMapWorldSize(data.world);
          const myTeam = me?.teamId ?? null;
          const myClan =
            me?.clanTag?.normalize("NFKC").trim().toLowerCase() ?? null;
          setMiniMapPoints(
            (data.players ?? []).flatMap((current: Player) => {
              const kind =
                current.id === playerIdRef.current
                  ? "self"
                  : myTeam && current.teamId === myTeam
                    ? "team"
                    : myClan &&
                        current.clanTag
                          ?.normalize("NFKC")
                          .trim()
                          .toLowerCase() === myClan
                      ? "clan"
                      : null;
              if (!kind || !current.cells.length) return [];
              const position = current.cells.reduce(
                (sum, cell) => ({ x: sum.x + cell.x, y: sum.y + cell.y }),
                { x: 0, y: 0 },
              );
              return [
                {
                  id: current.id,
                  x: position.x / current.cells.length,
                  y: position.y / current.cells.length,
                  kind,
                },
              ];
            }),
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

          setCurrentPlayerId(me?.id ?? null);

          const latestWinner: RoomHighlight | null = data.lastWinner ?? null;
          setLastWinner(latestWinner);

          setActiveLeaderboard(
            (data.players ?? [])
              .filter(
                (current: Player) =>
                  current.connected !== false && current.cells.length > 0,
              )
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
              ),
          );
          setRoomRecord(data.roomRecord ?? null);
          setRemainingSeconds(
            typeof data.remainingSeconds === "number"
              ? Math.max(0, data.remainingSeconds)
              : null,
          );
          setStartsInSeconds(
            typeof data.startsInSeconds === "number"
              ? Math.max(0, data.startsInSeconds)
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
        } else if (data.type === "match:ended") {
          const winnerName =
            typeof data.winner === "string" ? data.winner : null;
          const rewardNote = data.rewardUnavailable
            ? " · Bonus Gold ödülü için veritabanı güncellemesi gerekli"
            : "";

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
        } else if (data.type === "rename:error") {
          setStatus(data.message ?? "Oyuncu adı değiştirilemedi.");
        } else if (data.type === "skin:success") {
          setSkinId(typeof data.skinId === "string" ? data.skinId : "");
          setStatus("Skin oyun içinde güncellendi.");
        } else if (data.type === "skin:error") {
          setStatus(data.message ?? "Skin değiştirilemedi.");
        } else if (data.type === "bonus-gold:balance") {
          setStatus(
            `FFA birincilik ödülü: +${Number(data.rewardAmount ?? 0).toLocaleString("tr-TR")} Bonus Gold`,
          );
        } else if (data.type === "gold:balance") {
          setGoldBalance(Number(data.balance ?? 0));
          setStatus(
            `+${data.massGain ?? 0} mass · ${Number(data.balance ?? 0).toLocaleString("tr-TR")} Gold`,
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
        } else if (data.type === "error") {
          const message =
            typeof data.message === "string"
              ? data.message.slice(0, 200)
              : "Oyun sunucusu bağlantıyı reddetti.";
          serverErrorRef.current = message;
          setStatus(message);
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
        const serverMessage = serverErrorRef.current;
        serverErrorRef.current = null;
        setStatus(
          event.reason === "leave"
            ? "Lobiye dönülüyor..."
            : (serverMessage ??
                (event.reason
                  ? `Sunucu bağlantıyı kapattı (kod ${event.code}): ${event.reason}`
                  : `Bağlantı kesildi (kod ${event.code}). Oturum korunuyor.`)),
        );
        if (
          event.reason !== "leave" &&
          event.code !== 1008 &&
          event.code !== 4003
        ) {
          scheduleReconnect();
        }
      });
      socket.addEventListener("error", () =>
        setStatus("Sunucuya ulaşılamıyor. Game server çalışıyor mu?"),
      );
    } catch (error) {
      if (connectionGeneration !== connectionGenerationRef.current) return;
      connectingRef.current = false;
      setConnected(false);
      setStatus(
        error instanceof Error
          ? error.message
          : "Oyuna bağlanırken bilinmeyen bir hata oluştu.",
      );
      if (shouldRetry) scheduleReconnect();
    }
  }, [mode, name, room, skinId, tournamentGameId, scheduleReconnect]);

  useEffect(() => {
    connectFunctionRef.current = () => {
      void connect();
    };
  }, [connect]);

  useEffect(() => {
    if (roomSwitchTargetRef.current !== room) return;
    roomSwitchTargetRef.current = null;
    intentionalCloseRef.current = false;
    reconnectAttemptRef.current = 0;
    setStatus(room.toUpperCase() + " odasına geçiliyor...");
    window.setTimeout(() => connectFunctionRef.current(), 0);
  }, [room]);

  useEffect(() => {
    if (!preferences) return;
    setTheme(preferences.theme);
    setShowNames(preferences.showNames);
    setShowSkins(preferences.showSkins);
    setShowChat(preferences.showChat);
    setChatOpen(preferences.showChat);
    setTransparent(preferences.transparent);
    setSimple(preferences.simple);
    setMacro(preferences.macro);
    setShowInfo(preferences.showInfo);
    setShowAccountNumber(preferences.showAccountNumber);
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
      } else {
        const savedGuestSkin =
          window.sessionStorage.getItem("agarz-guest-skin");
        const selectedSkinId =
          savedGuestSkin && /^[0-9a-f-]{36}$/i.test(savedGuestSkin)
            ? savedGuestSkin
            : (initialSkinId ?? "");
        setSkinId(selectedSkinId);
      }
    } catch {
      setOwnedSkins([]);
      const selectedSkinId = initialSkinId ?? "";
      setSkinId(selectedSkinId);
    } finally {
      setSkinLoading(false);
      setSkinReady(true);
    }
  }, [initialSkinId]);

  const refreshWallet = useCallback(async () => {
    try {
      const response = await fetch("/api/wallet", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (response.ok) {
        setGoldBalance(Number(data.balance?.gold ?? 0));
      }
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

  useEffect(() => {
    if (previewMode) return;
    let active = true;
    const refreshLobbyRooms = async () => {
      try {
        const response = await fetch("/api/game-status", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as LobbyGameStatus;
        if (!active) return;
        const stats = Array.isArray(data.roomStats) ? data.roomStats : [];
        const configuredRooms = stats
          .map((item) => item.roomId)
          .filter((roomId) =>
            /^(?:(?:ffa|safe-zone)-[1-9]\d{0,2}|tournament-[1-9]\d*)$/.test(
              roomId,
            ),
          );
        const availableRooms = Array.isArray(data.availableRooms)
          ? data.availableRooms
          : [];
        const nextRooms = [
          ...new Set([...configuredRooms, ...availableRooms]),
        ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        setLobbyRoomOptions(
          nextRooms.length ? nextRooms : [...fallbackLobbyRooms],
        );
        setLobbyRoomStats(stats);
      } catch {
        // Keep the built-in room list available if status polling is offline.
      }
    };
    void refreshLobbyRooms();
    const timer = window.setInterval(() => void refreshLobbyRooms(), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [previewMode]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryName = params.get("name");
    const queryRoom = params.get("room");
    const queryMode = params.get("mode");
    const queryTeam = params.get("team");
    const queryTournamentGame = params.get("tournamentGameId");
    if (queryName) setName(queryName.slice(0, 24));
    if (
      queryRoom &&
      /^(?:(?:ffa|safe-zone)-[1-9]\d{0,2}|tournament-[1-9]\d*)$/.test(queryRoom)
    )
      setRoom(queryRoom);
    if (queryMode === "observer" || queryMode === "player") setMode(queryMode);
    if (queryTeam) setTeamCodeInput(queryTeam.slice(0, 8).toUpperCase());
    if (queryTournamentGame && /^[0-9a-f-]{36}$/i.test(queryTournamentGame))
      setTournamentGameId(queryTournamentGame);
    if (!preferences) {
      const saved = window.localStorage.getItem("agarz-game-theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
    }
    if (!previewMode) {
      void refreshTeam();
      void refreshSkins();
      void refreshWallet();
      void refreshAdminRole();
    }
  }, [previewMode, refreshTeam, refreshSkins, refreshWallet, refreshAdminRole]);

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
          ...(snapshotRef.current.matchId
            ? {
                matchId: snapshotRef.current.matchId,
                roomId: room,
              }
            : {}),
          ...(reportEvidenceUrl.trim()
            ? { evidenceUrl: reportEvidenceUrl.trim() }
            : {}),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Rapor gönderilemedi.");
      setReportNotice("Raporun moderasyon ekibine iletildi.");
      setReportDetails("");
      setReportEvidenceUrl("");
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
    if (!joined && !previewMode) return;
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
          2.25,
          Math.min(8, Math.sqrt(food.mass) * 1.5),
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
            showInfo &&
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
          context.lineWidth = 6;
          context.strokeStyle = relationshipColor;
          context.stroke();
          context.fillStyle = theme === "light" ? "#17202b" : "#fff";
          context.textAlign = "center";
          context.font = `${Math.max(12, radius * 0.28)}px sans-serif`;
          if (showNames) {
            const clanLabel =
              showInfo && player.clanTag ? `[${player.clanTag}] ` : "";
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
          showInfo &&
          player.clanTag &&
          mapFocus.clanTag &&
          player.clanTag === mapFocus.clanTag,
        );
        const isEnemy = !isSelf && !isTeammate && !isClanmate;
        if (isEnemy) continue;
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
    previewMode,
    spectator,
    theme,
    myTeamId,
    myClanTag,
    showInfo,
    showNames,
    showSkins,
    showAccountNumber,
    simple,
    transparent,
  ]);

  useEffect(() => {
    if (!joined) return;
    // The room's countdown is server-authoritative; snapshots update it live.
    const sendInput = () => {
      const canvas = canvasRef.current;
      const socket = socketRef.current;
      if (
        menuOpen ||
        !canvas ||
        !socket ||
        socket.readyState !== WebSocket.OPEN
      )
        return;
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
    let goldMacroTimer = 0;
    let goldMacroIndex = 0;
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
      if (!event) return;
      const code = typeof event.code === "string" ? event.code : "";
      const fallbackKey = code.startsWith("Key")
        ? code.slice(3)
        : code.startsWith("Digit")
          ? code.slice(5)
          : code === "Space"
            ? " "
            : "";
      const key = String(event?.key ?? fallbackKey).toLowerCase();
      if (!key && !code) return;
      if (key === "escape" || code === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        if (ejectTimer) {
          window.clearInterval(ejectTimer);
          ejectTimer = 0;
        }
        if (rapidEjectTimer) {
          window.clearInterval(rapidEjectTimer);
          rapidEjectTimer = 0;
        }
        if (goldMacroTimer) {
          window.clearInterval(goldMacroTimer);
          goldMacroTimer = 0;
        }
        const nextMenuOpen = !menuOpen;
        setMenuOpen(nextMenuOpen);
        onMainMenuToggle?.(nextMenuOpen, {
          name,
          room,
          skinId: skinId || null,
        });
        return;
      }
      if (
        event.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)
      )
        return;
      if (menuOpen) return;
      if (spectator) {
        if (key === "1") followRank(0);
        if (key === "2") followRank(1);
        if (key === "q") followLast();
        return;
      }
      if (key === "enter" && showChat) {
        event.preventDefault();
        setChatOpen(true);
        window.requestAnimationFrame(() => chatInputRef.current?.focus());
        return;
      }
      if ((code === "Space" || key === " ") && !event.repeat) {
        event.preventDefault();
        sendAction({ type: "split" });
      }
      if (key === "z" && !event.repeat) {
        setMacro(true);
        setStatus("Makro modu açıldı.");
      }
      if (key === "x" && !event.repeat && !goldMacroTimer) {
        if (!macro) {
          setStatus("Gold makrosu Ayarlar bölümünden kapalı.");
          return;
        }
        const pattern = "SSSSSSSAASSASASASAS";
        goldMacroIndex = 0;
        const sendGoldMacro = () => {
          const command = pattern[goldMacroIndex % pattern.length];
          goldMacroIndex += 1;
          sendAction({
            type: "goldBoost",
            tier: command === "S" ? "large" : "small",
          });
        };
        sendGoldMacro();
        goldMacroTimer = window.setInterval(sendGoldMacro, 90);
        setStatus("Gold makrosu aktif · X tuşunu bırakınca durur.");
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
        } else {
          sendAction({ type: "eject" });
          rapidEjectTimer = window.setInterval(
            () => sendAction({ type: "eject" }),
            75,
          );
        }
      }
      if (key === "a" && !event.repeat)
        sendAction({ type: "goldBoost", tier: "small" });
      if (key === "s" && !event.repeat)
        sendAction({ type: "goldBoost", tier: "large" });
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!event) return;
      const code = typeof event.code === "string" ? event.code : "";
      const fallbackKey = code.startsWith("Key") ? code.slice(3) : "";
      const key = String(event?.key ?? fallbackKey).toLowerCase();
      if (!key && !code) return;
      if (key === "e" && ejectTimer) {
        window.clearInterval(ejectTimer);
        ejectTimer = 0;
      }
      if (key === "x" && goldMacroTimer) {
        window.clearInterval(goldMacroTimer);
        goldMacroTimer = 0;
        setStatus("Gold makrosu durduruldu.");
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
      if (goldMacroTimer) {
        window.clearInterval(goldMacroTimer);
        goldMacroTimer = 0;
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
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    canvasRef.current?.addEventListener("pointermove", onPointerMove);
    canvasRef.current?.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearInterval(inputTimer);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      if (ejectTimer) window.clearInterval(ejectTimer);
      if (rapidEjectTimer) window.clearInterval(rapidEjectTimer);
      if (goldMacroTimer) window.clearInterval(goldMacroTimer);
      canvasRef.current?.removeEventListener("pointermove", onPointerMove);
      canvasRef.current?.removeEventListener("wheel", onWheel);
    };
  }, [
    joined,
    spectator,
    macro,
    showChat,
    name,
    room,
    skinId,
    menuOpen,
    onMainMenuToggle,
  ]);

  const selectedLobbyTournament = lobbyRoomStats.find(
    (item) => item.roomId === room && item.isTournamentRoom,
  );
  const isStaticTournamentRoom = /^tournament-[1-9]\d*$/.test(room);
  const lobbyTournamentNotRunning =
    isStaticTournamentRoom &&
    selectedLobbyTournament?.tournamentStatus !== "running";
  const lobbyTournamentEntryLocked =
    isStaticTournamentRoom &&
    selectedLobbyTournament?.tournamentStatus === "running" &&
    mode === "player" &&
    selectedLobbyTournament.playerEntryOpen !== true;
  const lobbyTournamentUnavailable =
    isStaticTournamentRoom &&
    mode === "observer" &&
    selectedLobbyTournament?.observerEntryOpen !== true;

  if (!joined && !autoStart && !previewMode) {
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
                <span>GAME ROOMS</span>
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
                <label>Oda seç</label>
                <small>{lobbyRoomOptions.length} yapılandırılmış oda</small>
              </div>
              <div className="agarz-room-grid">
                {lobbyRoomOptions.map((roomId, index) => (
                  <button
                    key={roomId}
                    type="button"
                    className={room === roomId ? "selected" : ""}
                    onClick={() => setRoom(roomId)}
                  >
                    <strong>
                      {roomId.startsWith("tournament-")
                        ? "T"
                        : roomId.startsWith("safe-zone-")
                          ? "SZ"
                          : index + 1}
                    </strong>
                    <span>
                      {roomId.startsWith("safe-zone-")
                        ? "SAFE ZONE " + roomId.slice("safe-zone-".length)
                        : roomId.startsWith("tournament-")
                          ? "TURNUVA " + roomId.slice("tournament-".length)
                          : roomId.toUpperCase()}
                    </span>
                  </button>
                ))}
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
                disabled={
                  connected ||
                  (mode === "player" && !name.trim()) ||
                  lobbyTournamentNotRunning ||
                  lobbyTournamentEntryLocked ||
                  lobbyTournamentUnavailable
                }
              >
                {connected
                  ? "CONNECTING..."
                  : mode === "observer"
                    ? "WATCH ARENA"
                    : "PLAY NOW"}
              </button>
              <p className="connection-status" role="status">
                {lobbyTournamentNotRunning
                  ? "Bu turnuva odası admin tarafından başlatılmayı bekliyor."
                  : lobbyTournamentEntryLocked
                    ? "Turnuvanın son " +
                      (selectedLobbyTournament?.entryLockSeconds ?? 90) +
                      " saniyesinde yeni oyuncu girişi kapalı. İzleyici moduna geçebilirsin."
                    : lobbyTournamentUnavailable
                      ? "Bu turnuva odası şu anda izlemeye kapalı."
                      : status}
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
                      <kbd>R</kbd> Toggle continuous eject
                    </span>
                    <span>
                      <kbd>A / S</kbd> Gold boost
                    </span>
                    <span>
                      <kbd>X</kbd> Hold for Gold macro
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
        previewMode ? "is-preview" : "",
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
        <small>
          Galibiyet ödülü: {winnerRewardGold.toLocaleString("tr-TR")}
        </small>
        {showInfo && myClanTag && <small>Clan: {myClanTag}</small>}
      </aside>
      <aside className="agarz-player-hud" aria-label="Oyuncu skor bilgileri">
        <strong>Skor: {score.toLocaleString("tr-TR")}</strong>
        <span>Maks.: {maxScore.toLocaleString("tr-TR")}</span>
      </aside>
      {matchNotice && (
        <aside className="agarz-match-notice" role="status">
          {matchNotice}
        </aside>
      )}
      <section className="agarz-ffa-center-hud" aria-live="polite">
        <strong>
          {room.toUpperCase()} [
          {startsInSeconds && startsInSeconds > 0
            ? `Başlıyor ${startsInSeconds}s`
            : formatGameTime(remainingSeconds)}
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
          {announcement.subText && <small>{announcement.subText}</small>}
        </aside>
      )}
      <aside className="agarz-ffa-stats" aria-label="Canlı oyun istatistikleri">
        <span>Ping: {pingMs === null ? "—" : pingMs + " ms"}</span>
        <span>FPS: {fps || "—"}</span>
        <span>En büyük hücre: {largestCellSize.toLocaleString("tr-TR")}</span>
        <span>Parça: {partsCount}/25</span>
        <span>Diken: {visibleVirusCount}</span>
        <span>İzleyici sayısı: {spectatorCount}</span>
      </aside>
      {miniMapPoints.length > 0 && (
        <aside className="agarz-minimap" aria-label="Mini harita">
          <div className="agarz-minimap-field" aria-hidden="true">
            {miniMapPoints.map((point) => (
              <span
                key={point.id}
                className={
                  "agarz-minimap-dot is-" +
                  (point.kind === "clan" && !showInfo ? "team" : point.kind)
                }
                style={{
                  left: (point.x / miniMapWorldSize.width) * 100 + "%",
                  top: (point.y / miniMapWorldSize.height) * 100 + "%",
                }}
              />
            ))}
          </div>
        </aside>
      )}
      {showSettings && (
        <section className="agarz-game-settings">
          <strong>GAME SETTINGS</strong>
          <div className="agarz-theme-switch">
            <button
              type="button"
              className={theme === "light" ? "active" : ""}
              onClick={() => {
                setTheme("light");
                onPreferenceChange?.("theme", "light");
              }}
            >
              WHITE
            </button>
            <button
              type="button"
              className={theme === "dark" ? "active" : ""}
              onClick={() => {
                setTheme("dark");
                onPreferenceChange?.("theme", "dark");
              }}
            >
              BLACK
            </button>
          </div>
          <button type="button" onClick={() => setShowSettings(false)}>
            Close
          </button>
        </section>
      )}
      {/* Son kazanan */}
      <aside
        ref={leaderboardRef}
        className="game-leaderboard agarz-leaderboard"
        aria-label="Canlı FFA oyuncu sıralaması"
      >
        {lastWinner?.playerName && (
          <>
            <section className="agarz-rail-winner">
              <strong>{lastWinner.playerName}</strong>
            </section>
            <div className="agarz-live-ranking-divider" />
          </>
        )}
        <div className="agarz-rail-list">
          {activeLeaderboard.map((entry) => (
            <div className="agarz-last-winner-row" key={entry.id}>
              <span
                className={`agarz-live-player-name ${
                  entry.id === currentPlayerId ? "is-self" : ""
                }`}
              >
                {entry.name}
              </span>
            </div>
          ))}
          {!activeLeaderboard.length && (
            <p
              className="agarz-rail-empty"
              aria-label="Henüz sıralamada oyuncu yok"
            >
              —
            </p>
          )}
        </div>
      </aside>

      {showInfo && myTeamCode && (
        <div className="agarz-arena-badges">
          <span className="team-badge">TEAM {myTeamCode}</span>
        </div>
      )}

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
              <label htmlFor="report-evidence-url">
                Evidence link (optional)
              </label>
              <input
                id="report-evidence-url"
                type="url"
                maxLength={2048}
                value={reportEvidenceUrl}
                onChange={(event) => setReportEvidenceUrl(event.target.value)}
                placeholder="https://..."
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

      {menuOpen && menuContent && (
        <div
          className="agarz-live-menu-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Oyun menüsü"
        >
          <div className="agarz-live-menu-content">{menuContent}</div>
        </div>
      )}
    </main>
  );
}
