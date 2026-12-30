"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";
import GameClient, {
  ReferencePlayCardFields,
  type GamePreferences,
} from "./play/game-client";
import PlayerNotifications from "./player-notifications";

type Account = {
  id: string;
  email: string;
  publicName: string;
  membershipNumber?: number;
};
type RoomStatus = {
  roomId: string;
  status: "active" | "idle" | "disabled";
  players: number;
  observers: number;
  remainingSeconds?: number | null;
  isTournamentRoom?: boolean;
  tournamentStatus?: "inactive" | "running" | "closed" | "completed" | null;
  entryLockSeconds?: number | null;
  playerEntryOpen?: boolean | null;
  observerEntryOpen?: boolean | null;
};
type GameStatus = {
  status: "online" | "degraded" | "offline";
  ffaEnabled: boolean;
  players: number | null;
  rooms: number | null;
  uptimeSeconds: number | null;
  availableRooms: string[];
  roomStats: RoomStatus[];
  checkedAt: string;
  message?: string;
};
type Launch = {
  room: string;
  mode: "player" | "observer";
  name: string;
  tournamentGameId?: string | null;
  skinId?: string | null;
};
type AvailableSkin = {
  id: string;
  name: string;
  moderationStatus: string;
};

const defaultRoomOptions = [
  "ffa-1",
  "ffa-2",
  "ffa-3",
  "ffa-4",
  "ffa-5",
  "ffa-6",
  "safe-zone-1",
  "safe-zone-2",
];
const defaultPreferences: GamePreferences = {
  theme: "light",
  showNames: true,
  showSkins: true,
  showChat: true,
  transparent: false,
  simple: false,
  macro: true,
  showInfo: true,
  showAccountNumber: false,
};

export default function HomePage() {
  const [name, setName] = useState("");
  const [room, setRoom] = useState("ffa-1");
  const [skinName, setSkinName] = useState("");
  const [teamCode, setTeamCode] = useState("");
  const [favoriteSkinIds, setFavoriteSkinIds] = useState<string[]>([]);
  const [availableSkins, setAvailableSkins] = useState<AvailableSkin[]>([]);
  const [skinLoading, setSkinLoading] = useState(false);
  const [equippedSkinId, setEquippedSkinId] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [gameStatus, setGameStatus] = useState<GameStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [launch, setLaunch] = useState<Launch | null>(null);
  const [mainPageVisible, setMainPageVisible] = useState(false);
  const [tournamentGameId, setTournamentGameId] = useState<string | null>(null);
  const [preferences, setPreferences] =
    useState<GamePreferences>(defaultPreferences);
  const [authMode, setAuthMode] = useState<
    "login" | "register" | "forgot" | null
  >(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [publicName, setPublicName] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(
        `agarz-skin-favorites:${account?.id ?? "guest"}`,
      );
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      setFavoriteSkinIds(
        Array.isArray(parsed)
          ? parsed.filter((id): id is string => typeof id === "string")
          : [],
      );
    } catch {
      setFavoriteSkinIds([]);
    }
  }, [account?.id]);

  useEffect(() => {
    if (!sessionReady) return;
    let active = true;
    setSkinLoading(true);
    void (async () => {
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
        const publicSkins: AvailableSkin[] = (galleryData?.skins ?? []).map(
          (skin: { id: string; name: string }) => ({
            id: skin.id,
            name: skin.name,
            moderationStatus: "approved",
          }),
        );
        const ownedSkins: AvailableSkin[] = (accountData?.skins ?? [])
          .filter(
            (skin: AvailableSkin & { isActive?: boolean }) =>
              skin.moderationStatus === "approved" && skin.isActive !== false,
          )
          .map((skin: AvailableSkin) => ({
            id: skin.id,
            name: skin.name,
            moderationStatus: skin.moderationStatus,
          }));
        const unique = new Map<string, AvailableSkin>();
        for (const skin of [...publicSkins, ...ownedSkins])
          unique.set(skin.id, skin);
        const nextSkins = [...unique.values()];
        const guestSkinId = window.sessionStorage.getItem("agarz-guest-skin");
        const selectedId = accountResponse?.ok
          ? (accountData?.equippedSkinId ?? null)
          : guestSkinId && /^[0-9a-f-]{36}$/i.test(guestSkinId)
            ? guestSkinId
            : null;

        if (!active) return;
        setAvailableSkins(nextSkins);
        setEquippedSkinId(selectedId);
        const selectedSkin = nextSkins.find((skin) => skin.id === selectedId);
        if (selectedSkin) {
          setSkinName((current) => current.trim() || selectedSkin.name);
        }
      } catch {
        if (active) setAvailableSkins([]);
      } finally {
        if (active) setSkinLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [account?.id, sessionReady]);

  const refreshStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/game-status", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Sunucu durumu alınamadı.");
      setGameStatus(data);
    } catch (error) {
      setGameStatus({
        status: "offline",
        ffaEnabled: false,
        players: null,
        rooms: null,
        uptimeSeconds: null,
        availableRooms: [],
        roomStats: [],
        checkedAt: new Date().toISOString(),
        message:
          error instanceof Error
            ? error.message
            : "Oyun sunucusuna ulaşılamıyor.",
      });
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const bootstrapSession = async () => {
      try {
        const currentUrl = new URL(window.location.href);
        if (currentUrl.searchParams.get("__agarz_auth_context") === "1") {
          window.sessionStorage.setItem("agarz-auth-explicit-choice", "1");
          currentUrl.searchParams.delete("__agarz_auth_context");
          window.history.replaceState(
            window.history.state,
            "",
            currentUrl.pathname + currentUrl.search + currentUrl.hash,
          );
        }

        const initialized =
          window.sessionStorage.getItem("agarz-auth-explicit-choice") === "1";

        if (initialized) {
          const response = await fetch("/api/auth/me", { cache: "no-store" });
          const data = response.ok
            ? await response.json().catch(() => null)
            : null;
          if (active && data?.user) await syncAccount(data.user);
        } else {
          const response = await fetch("/api/auth/logout", {
            method: "POST",
            cache: "no-store",
          });
          if (response.ok) {
            window.sessionStorage.setItem("agarz-auth-explicit-choice", "1");
          }
        }
      } catch {
        // Keep the lobby available as a guest if session initialization fails.
      } finally {
        if (active) setSessionReady(true);
      }
    };

    void bootstrapSession();

    const params = new URLSearchParams(window.location.search);
    const requestedAuth = params.get("auth");
    if (requestedAuth === "login") {
      setAuthMode("login");
      window.history.replaceState({}, "", "/");
    } else if (requestedAuth === "register") {
      window.location.replace("/tr/register");
    } else if (requestedAuth === "forgot") {
      window.location.replace("/tr/resetpass");
    }
    const requestedTournamentGameId = params.get("tournamentGameId");
    if (
      requestedTournamentGameId &&
      /^[0-9a-f-]{36}$/i.test(requestedTournamentGameId)
    ) {
      const requestedRoom = params.get("room") ?? "ffa-1";
      if (/^(?:ffa-[1-6]|safe-zone-[1-2])$/.test(requestedRoom))
        setRoom(requestedRoom);
      setTournamentGameId(requestedTournamentGameId);
      setNotice("Turnuva maçı hazır. Katılmak için Oyna veya İzle seç.");
      window.history.replaceState({}, "", "/");
    }

    // Visiting the lobby must never resume a previous game automatically.
    window.sessionStorage.removeItem("agarz-active-game");
    const verified = params.get("verified");
    if (verified === "1")
      setNotice("E-posta adresin doğrulandı. Artık giriş yapabilirsin.");
    if (verified === "0")
      setNotice("E-posta doğrulama bağlantısı geçersiz veya süresi dolmuş.");

    try {
      const saved = window.localStorage.getItem("agarz-lobby-preferences");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<GamePreferences>;
        setPreferences({
          theme: parsed.theme === "dark" ? "dark" : "light",
          showNames:
            typeof parsed.showNames === "boolean"
              ? parsed.showNames
              : defaultPreferences.showNames,
          showSkins:
            typeof parsed.showSkins === "boolean"
              ? parsed.showSkins
              : defaultPreferences.showSkins,
          showChat:
            typeof parsed.showChat === "boolean"
              ? parsed.showChat
              : defaultPreferences.showChat,
          transparent:
            typeof parsed.transparent === "boolean"
              ? parsed.transparent
              : defaultPreferences.transparent,
          simple:
            typeof parsed.simple === "boolean"
              ? parsed.simple
              : defaultPreferences.simple,
          macro:
            typeof parsed.macro === "boolean"
              ? parsed.macro
              : defaultPreferences.macro,
          showInfo:
            typeof parsed.showInfo === "boolean"
              ? parsed.showInfo
              : defaultPreferences.showInfo,
          showAccountNumber:
            typeof parsed.showAccountNumber === "boolean"
              ? parsed.showAccountNumber
              : defaultPreferences.showAccountNumber,
        });
      }
    } catch {
      setPreferences(defaultPreferences);
    }
    void refreshStatus();
    const timer = window.setInterval(() => void refreshStatus(), 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [refreshStatus]);

  function updatePreference<K extends keyof GamePreferences>(
    key: K,
    value: GamePreferences[K],
  ) {
    setPreferences((current) => {
      const next = {
        ...current,
        [key]: value,
      };
      window.localStorage.setItem(
        "agarz-lobby-preferences",
        JSON.stringify(next),
      );
      return next;
    });
  }

  function toggleFavoriteSkin() {
    const selectedSkin = availableSkins.find(
      (skin) =>
        skin.name.normalize("NFKC").trim().toLowerCase() ===
        skinName.normalize("NFKC").trim().toLowerCase(),
    );
    if (!selectedSkin) {
      setNotice("Favorilere eklemek için önce galeriden bir skin seç.");
      return;
    }
    const next = favoriteSkinIds.includes(selectedSkin.id)
      ? favoriteSkinIds.filter((id) => id !== selectedSkin.id)
      : [...favoriteSkinIds, selectedSkin.id];
    window.localStorage.setItem(
      `agarz-skin-favorites:${account?.id ?? "guest"}`,
      JSON.stringify(next),
    );
    setFavoriteSkinIds(next);
    setNotice("");
  }

  function canJoin(mode: "player" | "observer") {
    if (!gameStatus || gameStatus.status !== "online") {
      setNotice(
        "Oyun sunucusu şu anda çevrimdışı. Lütfen daha sonra tekrar dene.",
      );
      return false;
    }
    if (/^tournament-[1-9]\d*$/.test(room)) {
      const tournamentRoom = gameStatus.roomStats.find(
        (item) => item.roomId === room,
      );
      if (
        !tournamentRoom ||
        tournamentRoom.tournamentStatus !== "running" ||
        tournamentRoom.remainingSeconds === null ||
        tournamentRoom.remainingSeconds === undefined ||
        tournamentRoom.remainingSeconds <= 0
      ) {
        setNotice("Bu turnuva odası henüz başlatılmadı veya süresi doldu.");
        return false;
      }
      if (mode === "player" && tournamentRoom.playerEntryOpen !== true) {
        setNotice(
          "Turnuvanın son " +
            (tournamentRoom.entryLockSeconds ?? 90) +
            " saniyesinde yeni oyuncu girişi kapalı. İzleyici olarak katılabilirsin.",
        );
        return false;
      }
      if (mode === "observer" && tournamentRoom.observerEntryOpen !== true) {
        setNotice("Bu turnuva odası şu anda izlemeye kapalı.");
        return false;
      }
      setNotice("");
      return true;
    }
    if (!gameStatus.ffaEnabled) {
      setNotice("FFA sunucusu yönetim tarafından geçici olarak kapatılmış.");
      return false;
    }
    if (!gameStatus.availableRooms.includes(room)) {
      setNotice(room.toUpperCase() + " şu anda kullanılamıyor.");
      return false;
    }
    setNotice("");
    return true;
  }

  async function enterGame(mode: "player" | "observer") {
    if (!sessionReady || !canJoin(mode)) return;
    const nextName = (
      name.trim() ||
      account?.publicName.slice(0, 15) ||
      "Guest"
    ).normalize("NFKC");
    if (nextName.length > 15 || !/^[\p{L}\p{N}_ .-]+$/u.test(nextName)) {
      setNotice(
        "Oyuncu adı 1–15 karakter olmalı; yalnızca harf, rakam, boşluk, nokta, tire ve alt çizgi kullanabilirsin.",
      );
      return;
    }

    const requestedTeamCode = teamCode.trim().toUpperCase();
    if (mode === "player" && requestedTeamCode) {
      if (!account) {
        setNotice(
          "Takım koduyla katılmak için önce hesabına giriş yapmalısın.",
        );
        return;
      }
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(requestedTeamCode)) {
        setNotice("Takım kodu 6 karakter olmalı.");
        return;
      }
    }

    const requestedSkinName = skinName.trim();
    const selectedSkin = requestedSkinName
      ? availableSkins.find(
          (skin) =>
            skin.name.normalize("NFKC").trim().toLowerCase() ===
            requestedSkinName.normalize("NFKC").toLowerCase(),
        )
      : undefined;
    if (requestedSkinName && !selectedSkin) {
      setNotice(
        "Bu isimde kullanılabilir bir skin bulunamadı. Skin adını galeride göründüğü şekilde yaz.",
      );
      return;
    }

    const selectedSkinId = selectedSkin?.id ?? null;
    try {
      if (account && selectedSkinId !== equippedSkinId) {
        if (selectedSkinId) {
          const response = await fetch(
            "/api/skins/" + selectedSkinId + "/equip",
            { method: "PATCH" },
          );
          const data = await response.json().catch(() => null);
          if (!response.ok)
            throw new Error(data?.error ?? "Skin seçimi kaydedilemedi.");
        } else if (equippedSkinId) {
          const response = await fetch(
            "/api/skins/" + equippedSkinId + "/equip",
            { method: "DELETE" },
          );
          const data = await response.json().catch(() => null);
          if (!response.ok)
            throw new Error(data?.error ?? "Skin seçimi kaldırılamadı.");
        }
        setEquippedSkinId(selectedSkinId);
      } else if (!account) {
        if (selectedSkinId) {
          window.sessionStorage.setItem("agarz-guest-skin", selectedSkinId);
        } else {
          window.sessionStorage.removeItem("agarz-guest-skin");
        }
        setEquippedSkinId(selectedSkinId);
      }
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Skin seçimi kaydedilemedi.",
      );
      return;
    }

    if (mode === "player" && requestedTeamCode) {
      try {
        const teamResponse = await fetch("/api/teams/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: requestedTeamCode }),
        });
        const teamData = await teamResponse.json().catch(() => null);
        if (!teamResponse.ok)
          throw new Error(teamData?.error ?? "Takıma katılınamadı.");
      } catch (error) {
        setNotice(
          error instanceof Error ? error.message : "Takıma katılınamadı.",
        );
        return;
      }
    }

    const nextLaunch: Launch = {
      room,
      mode,
      name: nextName,
      ...(selectedSkinId ? { skinId: selectedSkinId } : {}),
      ...(tournamentGameId ? { tournamentGameId } : {}),
    };
    setName(nextName);
    setMainPageVisible(false);
    setLaunch(nextLaunch);
  }

  async function syncAccount(user: Account) {
    try {
      const response = await fetch("/api/profile", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      setAccount({
        ...user,
        ...(response.ok && data?.profile?.membershipNumber
          ? { membershipNumber: data.profile.membershipNumber }
          : {}),
      });
      setName(
        (response.ok && data?.profile?.publicName
          ? data.profile.publicName
          : user.publicName
        ).slice(0, 15),
      );
    } catch {
      setAccount(user);
      setName(user.publicName.slice(0, 15));
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionReady) return;
    setAuthBusy(true);
    setAuthNotice("");
    try {
      if (authMode === "forgot") {
        const response = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
          cache: "no-store",
        });
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Parola sıfırlama isteği başarısız.");
        setAuthNotice(
          data?.message ??
            "Hesap bulunuyorsa parola sıfırlama bağlantısı gönderildi.",
        );
      } else if (authMode === "register") {
        if (password !== confirmPassword)
          throw new Error("Parolalar eşleşmiyor.");
        if (password.length < 10)
          throw new Error("Parola en az 10 karakter olmalı.");
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, publicName }),
          cache: "no-store",
        });
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Kayıt oluşturulamadı.");
        setAuthNotice(
          data?.message ?? "Hesabın oluşturuldu. E-posta adresini doğrula.",
        );
        setAuthMode("login");
        setPassword("");
        setConfirmPassword("");
      } else {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
          cache: "no-store",
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error ?? "Giriş yapılamadı.");
        window.sessionStorage.setItem("agarz-auth-explicit-choice", "1");
        await syncAccount(data.user);
        setPassword("");
        setAuthMode(null);
        setAuthNotice("");
      }
    } catch (error) {
      setAuthNotice(
        error instanceof Error ? error.message : "İşlem tamamlanamadı.",
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (response.ok) setAccount(null);
  }

  async function loginInline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionReady) return;
    setAuthBusy(true);
    setAuthNotice("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Giriş yapılamadı.");
      window.sessionStorage.setItem("agarz-auth-explicit-choice", "1");
      await syncAccount(data.user);
      setPassword("");
      setAuthNotice("");
    } catch (error) {
      setAuthNotice(
        error instanceof Error ? error.message : "Giriş yapılamadı.",
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement)
        await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      setNotice(
        "Tam ekran bu tarayıcı tarafından desteklenmiyor veya izin verilmedi.",
      );
    }
  }

  const serverOnline = gameStatus?.status === "online";
  const isTournamentRoom = /^tournament-[1-9]\d*$/.test(room);
  const selectedTournamentRoom = gameStatus?.roomStats.find(
    (item) => item.roomId === room,
  );
  const ordinaryRoomUnavailable =
    !gameStatus?.ffaEnabled || !gameStatus?.availableRooms.includes(room);
  const playDisabled =
    !serverOnline ||
    !sessionReady ||
    (isTournamentRoom
      ? selectedTournamentRoom?.tournamentStatus !== "running" ||
        selectedTournamentRoom?.playerEntryOpen !== true
      : ordinaryRoomUnavailable);
  const watchDisabled =
    !serverOnline ||
    !sessionReady ||
    (isTournamentRoom
      ? selectedTournamentRoom?.tournamentStatus !== "running" ||
        selectedTournamentRoom?.observerEntryOpen !== true
      : ordinaryRoomUnavailable);
  const roomOptions =
    gameStatus &&
    (gameStatus.availableRooms.length || gameStatus.roomStats.length)
      ? [
          ...new Set([
            ...gameStatus.availableRooms,
            ...gameStatus.roomStats
              .map((item) => item.roomId)
              .filter((roomId) =>
                /^(?:(?:ffa|safe-zone)-[1-9]\d{0,2}|tournament-[1-9]\d*)$/.test(
                  roomId,
                ),
              ),
          ]),
        ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      : defaultRoomOptions;
  const roomEntryNotice =
    isTournamentRoom && selectedTournamentRoom?.tournamentStatus !== "running"
      ? "Bu turnuva odası admin tarafından başlatılmayı bekliyor."
      : isTournamentRoom &&
          selectedTournamentRoom?.playerEntryOpen === false &&
          selectedTournamentRoom?.observerEntryOpen === true
        ? "Turnuvanın son " +
          (selectedTournamentRoom.entryLockSeconds ?? 90) +
          " saniyesinde yeni oyuncu girişi kapalı; izleyici olarak katılabilirsin."
        : "";

  const handleGameExit = useCallback(
    (gameState: { name: string; room: string; skinId: string | null }) => {
      window.sessionStorage.removeItem("agarz-active-game");
      setName(gameState.name.slice(0, 15));
      setRoom(gameState.room);
      const selectedSkin = availableSkins.find(
        (skin) => skin.id === gameState.skinId,
      );
      setSkinName(selectedSkin?.name ?? "");
      setEquippedSkinId(gameState.skinId);
      setMainPageVisible(false);
      setLaunch(null);
    },
    [availableSkins],
  );

  const handleGameMenuToggle = useCallback(
    (
      open: boolean,
      gameState: { name: string; room: string; skinId: string | null },
    ) => {
      if (open) {
        setName(gameState.name.slice(0, 15));
        setRoom(gameState.room);
        const selectedSkin = availableSkins.find(
          (skin) => skin.id === gameState.skinId,
        );
        setSkinName(selectedSkin?.name ?? "");
        setEquippedSkinId(gameState.skinId);
      }
      setMainPageVisible(open);
    },
    [availableSkins],
  );

  const lobbyPage = (
    <main className="agarz-reference-lobby">
      <header className="agarz-reference-header">
        <Link href="/" className="agarz-reference-brand">
          AGARZ
        </Link>
        <div className="agarz-reference-header-status">
          <i className={serverOnline ? "online" : "offline"} />
          {statusLoading
            ? "Sunucu kontrol ediliyor"
            : serverOnline
              ? "FFA sunucuları çevrimiçi"
              : "FFA sunucularına ulaşılamıyor"}
        </div>
        <div className="agarz-reference-header-account">
          {!account && (
            <>
              <button type="button" onClick={() => setAuthMode("login")}>
                Giriş
              </button>
              <Link href="/register">Kayıt ol</Link>
            </>
          )}
        </div>
      </header>

      <PlayerNotifications
        key={account?.id ?? "guest"}
        userId={sessionReady ? account?.id ?? null : null}
      />

      <section className="agarz-reference-stage">
        <div className="agarz-reference-grid">
          <div className="agarz-reference-left">
            <nav className="agarz-reference-menu" aria-label="Ana menü">
              <Link href="/tr/halloffame">Onur Tablosu</Link>
              <Link href="/tr/bestplayers">En İyi Oyuncular</Link>
              <Link href="/tr/bestclans">En İyi Klanlar</Link>
              <Link href="/tr/lastrecords">Son Rekorlar</Link>
              <Link href="/tr/howtoplay">Nasıl Oynanır</Link>
              <Link href="/tr/lastupdates">Son Güncellemeler</Link>
              <Link href="/tr/isimara">İsim Ara</Link>
              {account ? <Link href="/tr/my-reports">Raporlarım</Link> : null}
            </nav>

            <section className="agarz-reference-login">
              {account ? (
                <div className="agarz-reference-login-links agarz-account-menu-actions">
                  <Link
                    href={
                      account.membershipNumber
                        ? "/home/" + account.membershipNumber
                        : "/profile"
                    }
                  >
                    Sayfam
                  </Link>
                  <button type="button" onClick={() => void logout()}>
                    Çıkış yap
                  </button>
                </div>
              ) : (
                <>
                  <div className="agarz-reference-login-links">
                    <Link href="/register">Kayıt Ol</Link>
                    <Link href="/resetpass">Şifremi Unuttum</Link>
                  </div>
                  <h2>Kullanıcı Girişi</h2>
                  <form onSubmit={loginInline}>
                    <label>
                      E-posta
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Parola
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                    </label>
                    <button
                      className="agarz-reference-login-button"
                      type="submit"
                      disabled={authBusy}
                    >
                      {authBusy ? "Giriş yapılıyor..." : "Giriş yap"}
                    </button>
                  </form>
                  {authNotice && (
                    <p role="status" className="agarz-reference-inline-notice">
                      {authNotice}
                    </p>
                  )}
                </>
              )}
            </section>
          </div>

          <section className="agarz-reference-play-card">
            <ReferencePlayCardFields
              name={name}
              onNameChange={(value) => {
                setName(value.slice(0, 15));
                setNotice("");
              }}
              skinName={skinName}
              onSkinNameChange={(value) => {
                setSkinName(value.slice(0, 45));
                setNotice("");
              }}
              room={room}
              roomOptions={roomOptions}
              onRoomChange={(nextRoom) => {
                setRoom(nextRoom);
                setNotice("");
              }}
              teamCode={teamCode}
              onTeamCodeChange={(value) => {
                setTeamCode(
                  value
                    .toUpperCase()
                    .replace(/[^A-HJ-NP-Z2-9]/g, "")
                    .slice(0, 6),
                );
                setNotice("");
              }}
              skinOptions={availableSkins}
              favoriteSkinIds={favoriteSkinIds}
              onToggleSkinFavorite={toggleFavoriteSkin}
              skinLoading={skinLoading}
              notice={notice || roomEntryNotice}
              playDisabled={playDisabled}
              watchDisabled={watchDisabled}
              onPlay={() => void enterGame("player")}
              onWatch={() => void enterGame("observer")}
              skinListId="agarz-home-skin-options"
            />

            <section className="agarz-reference-settings">
              <div className="agarz-reference-settings-title">
                <div>
                  <h2>Ayarlar</h2>
                </div>
              </div>
              <div className="agarz-reference-options">
                <label>
                  <input
                    type="checkbox"
                    onChange={(e) => void toggleFullscreen()}
                  />{" "}
                  Tam Ekran
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showSkins}
                    onChange={(e) =>
                      updatePreference("showSkins", e.target.checked)
                    }
                  />{" "}
                  Skin Göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showNames}
                    onChange={(e) =>
                      updatePreference("showNames", e.target.checked)
                    }
                  />{" "}
                  İsim Göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.theme === "dark"}
                    onChange={(e) =>
                      updatePreference(
                        "theme",
                        e.target.checked ? "dark" : "light",
                      )
                    }
                  />{" "}
                  Karanlık Tema
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.transparent}
                    onChange={(e) =>
                      updatePreference("transparent", e.target.checked)
                    }
                  />{" "}
                  Saydam Zemin
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.simple}
                    onChange={(e) =>
                      updatePreference("simple", e.target.checked)
                    }
                  />{" "}
                  Izgarayı Gizle
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.macro}
                    onChange={(e) =>
                      updatePreference("macro", e.target.checked)
                    }
                  />{" "}
                  X Gold Makrosu
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showInfo}
                    onChange={(e) =>
                      updatePreference("showInfo", e.target.checked)
                    }
                  />{" "}
                  Bilgileri Göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!preferences.showChat}
                    onChange={(e) =>
                      updatePreference("showChat", !e.target.checked)
                    }
                  />{" "}
                  Sohbet Gizle
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showAccountNumber}
                    onChange={(e) =>
                      updatePreference("showAccountNumber", e.target.checked)
                    }
                  />{" "}
                  Sohbette Hesap No Göster
                </label>
              </div>
              <div className="agarz-reference-controls-help">
                <span>
                  <b>Mouse</b> ile hareket ettirin,
                  <br />
                  <b>Space</b> tuşuna basıp bölünün,
                  <br />
                  <b>W, E, R</b> tuşlarına basıp yem atın,
                  <br />
                  <b>A, S</b> tuşlarına basıp gold harcayarak büyüyün,
                  <br />
                  <b>1, Q, 2</b> tuşlarına basarak izlemeyi değiştirin.
                  <br />
                  <b>Z, X</b> makro tuşları
                  <br />
                </span>
              </div>
            </section>
          </section>
        </div>
      </section>

      {authMode && (
        <div
          className="agarz-auth-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAuthMode(null);
          }}
        >
          <section
            className="agarz-auth-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="agarz-auth-title"
          >
            <button
              className="agarz-auth-close"
              type="button"
              onClick={() => setAuthMode(null)}
              aria-label="Kapat"
            >
              ×
            </button>
            <span className="agarz-eyebrow">AGARZ OYUNCU HESABI</span>
            <h2 id="agarz-auth-title">
              {authMode === "login"
                ? "Tekrar hoş geldin."
                : authMode === "register"
                  ? "Arenaya katıl."
                  : "Parolanı yenile."}
            </h2>
            <p>
              {authMode === "login"
                ? "Hesabına giriş yap."
                : authMode === "register"
                  ? "Yeni oyuncu hesabını oluştur. E-posta doğrulaması gereklidir."
                  : "Parola sıfırlama bağlantısını e-posta adresine iste."}
            </p>
            <form onSubmit={submitAuth}>
              {authMode === "register" && (
                <label>
                  Oyuncu adı
                  <input
                    value={publicName}
                    onChange={(event) => setPublicName(event.target.value)}
                    minLength={3}
                    maxLength={24}
                    required
                  />
                </label>
              )}
              <label>
                E-posta
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
              {authMode !== "forgot" && (
                <label>
                  Parola
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={authMode === "register" ? 10 : 1}
                    required
                  />
                </label>
              )}
              {authMode === "register" && (
                <label>
                  Parolayı tekrar gir
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    minLength={10}
                    required
                  />
                </label>
              )}
              <button
                className="agarz-reference-login-button"
                type="submit"
                disabled={authBusy}
              >
                {authBusy
                  ? "İşleniyor..."
                  : authMode === "login"
                    ? "Giriş yap"
                    : authMode === "register"
                      ? "Hesap oluştur"
                      : "Sıfırlama bağlantısı gönder"}
              </button>
            </form>
            {authNotice && (
              <p className="agarz-reference-inline-notice" role="status">
                {authNotice}
              </p>
            )}
            <button
              type="button"
              className="agarz-auth-switch"
              onClick={() => {
                setAuthMode(authMode === "login" ? "register" : "login");
                setAuthNotice("");
              }}
            >
              {authMode === "login"
                ? "Hesabın yok mu? Kayıt ol"
                : "Giriş ekranına dön"}
            </button>
            {authMode === "login" && (
              <button
                type="button"
                className="agarz-auth-switch"
                onClick={() => {
                  setAuthMode("forgot");
                  setAuthNotice("");
                }}
              >
                Parolamı unuttum
              </button>
            )}
          </section>
        </div>
      )}

      <footer className="agarz-reference-footer">
        <span>AGARZ · FFA ARENA</span>
        <span>© 2026 AGARZ</span>
      </footer>
    </main>
  );

  if (launch) {
    return (
      <>
        <GameClient
          key={launch.mode}
          initialName={launch.name}
          initialRoom={launch.room}
          initialMode={launch.mode}
          initialTournamentGameId={launch.tournamentGameId ?? null}
          initialSkinId={launch.skinId ?? null}
          autoStart
          mainMenuVisible={mainPageVisible}
          onMainMenuToggle={handleGameMenuToggle}
          onExit={handleGameExit}
          preferences={preferences}
          onPreferenceChange={updatePreference}
          menuContent={mainPageVisible ? lobbyPage : null}
        />
      </>
    );
  }

  return (
    <GameClient
      key="home-lobby-preview"
      previewMode
      initialName={name}
      initialRoom={room}
      autoStart={false}
      mainMenuVisible
      preferences={preferences}
      onPreferenceChange={updatePreference}
      menuContent={lobbyPage}
    />
  );
}
