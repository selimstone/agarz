"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import GameClient, { type GamePreferences } from "./play/game-client";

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

const defaultPreferences: GamePreferences = {
  theme: "dark",
  showNames: true,
  showSkins: true,
  showLeaderboard: true,
  showChat: true,
  transparent: false,
  simple: false,
  green: false,
  macro: true,
  showAround: false,
  showInfo: true,
  showBorder: true,
  showClan: true,
  fastChat: true,
  showAccountNumber: false,
};

export default function HomePage() {
  const [name, setName] = useState("");
  const [room, setRoom] = useState("ffa-1");
  const [account, setAccount] = useState<Account | null>(null);
  const [gameStatus, setGameStatus] = useState<GameStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [launch, setLaunch] = useState<Launch | null>(null);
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
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => (response.ok ? response.json() : null))
      .then(async (data) => {
        if (active && data?.user) await syncAccount(data.user);
      })
      .catch(() => undefined);

    const params = new URLSearchParams(window.location.search);
    const requestedAuth = params.get("auth");
    if (
      requestedAuth === "login" ||
      requestedAuth === "register" ||
      requestedAuth === "forgot"
    ) {
      setAuthMode(requestedAuth);
      window.history.replaceState({}, "", "/");
    }
    const tournamentGameId = params.get("tournamentGameId");
    if (tournamentGameId) {
      const requestedRoom = params.get("room") ?? "ffa-1";
      const requestedMode =
        params.get("mode") === "observer" ? "observer" : "player";
      if (/^ffa-[1-5]$/.test(requestedRoom)) setRoom(requestedRoom);
      const tournamentLaunch: Launch = {
        room: /^ffa-[1-5]$/.test(requestedRoom) ? requestedRoom : "ffa-1",
        mode: requestedMode,
        name: "",
        tournamentGameId,
      };
      setLaunch(tournamentLaunch);
      window.sessionStorage.setItem(
        "agarz-active-game",
        JSON.stringify(tournamentLaunch),
      );
      window.history.replaceState({}, "", "/");
    } else {
      try {
        const rawLaunch = window.sessionStorage.getItem("agarz-active-game");
        if (rawLaunch) {
          const savedLaunch = JSON.parse(rawLaunch) as Launch;
          if (
            /^ffa-[1-5]$/.test(savedLaunch.room) &&
            (savedLaunch.mode === "player" ||
              savedLaunch.mode === "observer") &&
            typeof savedLaunch.name === "string" &&
            (savedLaunch.skinId === undefined ||
              savedLaunch.skinId === null ||
              (typeof savedLaunch.skinId === "string" &&
                /^[0-9a-f-]{36}$/i.test(savedLaunch.skinId)))
          ) {
            setLaunch(savedLaunch);
          } else {
            window.sessionStorage.removeItem("agarz-active-game");
          }
        }
      } catch {
        window.sessionStorage.removeItem("agarz-active-game");
      }
    }
    const verified = params.get("verified");
    if (verified === "1")
      setNotice("E-posta adresin doğrulandı. Artık giriş yapabilirsin.");
    if (verified === "0")
      setNotice("E-posta doğrulama bağlantısı geçersiz veya süresi dolmuş.");

    try {
      const saved = window.localStorage.getItem("agarz-lobby-preferences");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<GamePreferences>;
        setPreferences({ ...defaultPreferences, ...parsed });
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
      const next = { ...current, [key]: value };
      window.localStorage.setItem(
        "agarz-lobby-preferences",
        JSON.stringify(next),
      );
      return next;
    });
  }

  function canJoin(mode: "player" | "observer") {
    if (!gameStatus || gameStatus.status !== "online") {
      setNotice(
        "FFA sunucusu şu anda çevrimdışı. Lütfen daha sonra tekrar dene.",
      );
      return false;
    }
    if (!gameStatus.ffaEnabled) {
      setNotice("FFA sunucusu yönetim tarafından geçici olarak kapatılmış.");
      return false;
    }
    if (!gameStatus.availableRooms.includes(room)) {
      setNotice(room.toUpperCase() + " şu anda kullanılamıyor.");
      return false;
    }
    if (mode === "observer") {
      const selected = gameStatus.roomStats.find(
        (item) => item.roomId === room,
      );
      if (!selected || selected.status !== "active" || selected.players < 1) {
        setNotice("Bu odada izlenebilecek aktif bir oyun bulunmuyor.");
        return false;
      }
    }
    setNotice("");
    return true;
  }

  function enterGame(mode: "player" | "observer") {
    if (!canJoin(mode)) return;
    const guestSkinId = account
      ? null
      : window.sessionStorage.getItem("agarz-guest-skin");
    const nextLaunch: Launch = {
      room,
      mode,
      name: account?.publicName ?? name.trim(),
      ...(guestSkinId && /^[0-9a-f-]{36}$/i.test(guestSkinId)
        ? { skinId: guestSkinId }
        : {}),
    };
    window.sessionStorage.setItem(
      "agarz-active-game",
      JSON.stringify(nextLaunch),
    );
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
    } catch {
      setAccount(user);
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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

  const selectedRoom = gameStatus?.roomStats.find(
    (item) => item.roomId === room,
  );
  const serverOnline = gameStatus?.status === "online";
  const selectedRoomAvailable = Boolean(
    gameStatus?.availableRooms.includes(room),
  );
  const gameDisabled =
    !serverOnline || !gameStatus?.ffaEnabled || !selectedRoomAvailable;

  if (launch) {
    return (
      <GameClient
        key={launch.room + ":" + launch.mode}
        initialName={launch.name}
        initialRoom={launch.room}
        initialMode={launch.mode}
        initialTournamentGameId={launch.tournamentGameId ?? null}
        initialSkinId={launch.skinId ?? null}
        autoStart
        onExit={() => {
          window.sessionStorage.removeItem("agarz-active-game");
          setLaunch(null);
        }}
        preferences={preferences}
      />
    );
  }

  return (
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
          {account ? (
            <>
              <Link
                href={
                  account.membershipNumber
                    ? "/home/" + account.membershipNumber
                    : "/profile"
                }
                className="agarz-reference-account-name"
              >
                {account.publicName}
              </Link>
              <button type="button" onClick={() => void logout()}>
                Çıkış yap
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setAuthMode("login")}>
                Giriş
              </button>
              <button type="button" onClick={() => setAuthMode("register")}>
                Kayıt ol
              </button>
            </>
          )}
        </div>
      </header>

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
              <Link href="/tr/isimara">İsim Ara / Satın Al</Link>
              <Link href="/skins">Skin Galerisi</Link>
            </nav>

            <section className="agarz-reference-login">
              {account ? (
                <>
                  <div className="agarz-reference-login-links">
                    <Link href={"/home/" + (account.membershipNumber ?? 1)}>
                      Profilim
                    </Link>
                    <Link
                      href={
                        account.membershipNumber
                          ? "/home/" + account.membershipNumber + "/skins"
                          : "/skins"
                      }
                    >
                      Özel Skinlerim
                    </Link>
                  </div>
                  <h2>Hesabın açık</h2>
                  <p className="agarz-reference-signed-in">
                    {account.publicName}
                  </p>
                  <Link
                    className="agarz-reference-login-button"
                    href={"/home/" + (account.membershipNumber ?? 1)}
                  >
                    Profiline Git
                  </Link>
                </>
              ) : (
                <>
                  <div className="agarz-reference-login-links">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("register");
                        setAuthNotice("");
                      }}
                    >
                      Kayıt Ol
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("forgot");
                        setAuthNotice("");
                      }}
                    >
                      Şifre Değiştir
                    </button>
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
                      {authBusy ? "Giriş yapılıyor..." : "Giriş"}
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
            <div className="agarz-reference-logo">AGARZ</div>
            <p className="agarz-reference-tagline">ÇOK OYUNCULU FFA ARENASI</p>

            <label className="agarz-reference-field">
              <span>Oyuncu Adı</span>
              <input
                value={account?.publicName ?? name}
                onChange={(event) => setName(event.target.value)}
                maxLength={24}
                placeholder="Oyuncu adını yaz"
                disabled={Boolean(account)}
              />
            </label>

            <label className="agarz-reference-field">
              <span>FFA Sunucusu</span>
              <select
                value={room}
                onChange={(event) => {
                  setRoom(event.target.value);
                  setNotice("");
                }}
              >
                {Array.from({ length: 5 }, (_, index) => {
                  const id = "ffa-" + (index + 1);
                  const available = Boolean(
                    gameStatus?.availableRooms.includes(id),
                  );
                  const stats = gameStatus?.roomStats.find(
                    (item) => item.roomId === id,
                  );
                  return (
                    <option key={id} value={id} disabled={!available}>
                      {id.toUpperCase()} ·{" "}
                      {available ? (stats?.players ?? 0) + " oyuncu" : "Kapalı"}
                    </option>
                  );
                })}
              </select>
            </label>

            <div className="agarz-reference-skin-row">
              <span>
                {preferences.showSkins
                  ? "Skin kullanımı açık"
                  : "Skin görünümü kapalı"}
              </span>
              <Link
                href={
                  account
                    ? "/home/" + (account.membershipNumber ?? 1) + "/skins"
                    : "/skins"
                }
              >
                Skin Galerisi
              </Link>
            </div>

            <div className="agarz-reference-selected-room">
              <span>{room.toUpperCase()} DURUMU</span>
              <strong>
                {selectedRoom?.status === "active"
                  ? "Aktif oyun"
                  : gameDisabled
                    ? "Bağlantı kapalı"
                    : "Oyuncu bekleniyor"}
              </strong>
              <small>
                {selectedRoom?.players ?? 0} oyuncu ·{" "}
                {selectedRoom?.observers ?? 0} izleyici
              </small>
            </div>

            <div className="agarz-reference-play-actions">
              <button
                type="button"
                className="primary"
                onClick={() => enterGame("player")}
                disabled={gameDisabled}
              >
                Oyna
              </button>
              <button
                type="button"
                onClick={() => enterGame("observer")}
                disabled={
                  gameDisabled ||
                  !selectedRoom ||
                  selectedRoom.status !== "active" ||
                  selectedRoom.players < 1
                }
              >
                İzle
              </button>
            </div>
            {notice && (
              <p className="agarz-reference-notice" role="status">
                {notice}
              </p>
            )}

            <section className="agarz-reference-settings">
              <div className="agarz-reference-settings-title">
                <div>
                  <span>OYUN SEÇENEKLERİ</span>
                  <h2>Ayarlar</h2>
                </div>
                <button type="button" onClick={() => void toggleFullscreen()}>
                  Tam Ekran ⛶
                </button>
              </div>
              <div className="agarz-reference-options">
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
                  Karanlık
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.transparent}
                    onChange={(e) =>
                      updatePreference("transparent", e.target.checked)
                    }
                  />{" "}
                  Saydam
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showLeaderboard}
                    onChange={(e) =>
                      updatePreference("showLeaderboard", e.target.checked)
                    }
                  />{" "}
                  Skor Göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.simple}
                    onChange={(e) =>
                      updatePreference("simple", e.target.checked)
                    }
                  />{" "}
                  Basit
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.green}
                    onChange={(e) =>
                      updatePreference("green", e.target.checked)
                    }
                  />{" "}
                  Yeşil
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.macro}
                    onChange={(e) =>
                      updatePreference("macro", e.target.checked)
                    }
                  />{" "}
                  Makro (R)
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showAround}
                    onChange={(e) =>
                      updatePreference("showAround", e.target.checked)
                    }
                  />{" "}
                  Etrafı Göster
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
                    checked={preferences.showBorder}
                    onChange={(e) =>
                      updatePreference("showBorder", e.target.checked)
                    }
                  />{" "}
                  Kenar
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showClan}
                    onChange={(e) =>
                      updatePreference("showClan", e.target.checked)
                    }
                  />{" "}
                  Klan
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.fastChat}
                    onChange={(e) =>
                      updatePreference("fastChat", e.target.checked)
                    }
                  />{" "}
                  Hızlı Sohbet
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
            </section>

            <section className="agarz-reference-guide">
              <h2>Kısa Bilgi</h2>
              <p>
                Farenizle hareket edin, doğru zamanda bölünün ve yemlerle
                rakibinizi geçmeye çalışın.
              </p>
              <div>
                <span>
                  <kbd>SPACE</kbd> Bölün
                </span>
                <span>
                  <kbd>W / E / R</kbd> Yem at
                </span>
                <span>
                  <kbd>A / S</kbd> Gold takviyesi
                </span>
                <span>
                  <kbd>1 / 2 / Q</kbd> İzleyici odağı
                </span>
              </div>
              <Link href="/howtoplay">Nasıl oynanır? →</Link>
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
}
