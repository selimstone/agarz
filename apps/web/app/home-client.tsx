"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import GameClient, { type GamePreferences } from "./play/game-client";

type Account = { id: string; email: string; publicName: string };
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
};

const defaultPreferences: GamePreferences = {
  theme: "dark",
  showNames: true,
  showSkins: true,
  showLeaderboard: true,
  showChat: true,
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
      .then((data) => {
        if (active && data?.user) setAccount(data.user);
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
      setLaunch({
        room: /^ffa-[1-5]$/.test(requestedRoom) ? requestedRoom : "ffa-1",
        mode: requestedMode,
        name: "",
        tournamentGameId,
      });
      window.history.replaceState({}, "", "/");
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
    setLaunch({ room, mode, name: account?.publicName ?? name.trim() });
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
        setAccount(data.user);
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
        autoStart
        onExit={() => setLaunch(null)}
        preferences={preferences}
      />
    );
  }

  return (
    <main className="agarz-lobby-v2">
      <header className="agarz-lobby-header-v2">
        <Link href="/" className="agarz-brand-v2" aria-label="AGARZ ana sayfa">
          <span className="agarz-brand-mark">A</span>
          <span>AGARZ</span>
          <small>FFA ARENA</small>
        </Link>
        <nav className="agarz-nav-v2" aria-label="Ana navigasyon">
          <Link href="/bestplayers">En iyi oyuncular</Link>
          <Link href="/history">Maç geçmişi</Link>
          <Link href="/howtoplay">Nasıl oynanır</Link>
          <Link href="/skins">Skin galerisi</Link>
        </nav>
        <div className="agarz-account-actions">
          {account ? (
            <>
              <Link href="/profile" className="agarz-account-chip">
                <span>{account.publicName.slice(0, 1).toUpperCase()}</span>
                {account.publicName}
              </Link>
              <button
                type="button"
                className="agarz-quiet-button"
                onClick={() => void logout()}
              >
                Çıkış
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="agarz-quiet-button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthNotice("");
                }}
              >
                Giriş yap
              </button>
              <button
                type="button"
                className="agarz-register-button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthNotice("");
                }}
              >
                Kayıt ol
              </button>
            </>
          )}
        </div>
      </header>

      <section className="agarz-lobby-grid">
        <aside className="agarz-lobby-left-v2">
          <div className="agarz-panel-heading">
            <div>
              <span className="agarz-eyebrow">CANLI ALTYAPI</span>
              <h2>FFA sunucuları</h2>
            </div>
            <button
              type="button"
              aria-label="Sunucu durumunu yenile"
              onClick={() => {
                setStatusLoading(true);
                void refreshStatus();
              }}
            >
              ↻
            </button>
          </div>
          <div
            className={
              "agarz-server-health " + (serverOnline ? "online" : "offline")
            }
          >
            <span className="agarz-health-dot" />
            <div>
              <strong>
                {statusLoading
                  ? "Kontrol ediliyor"
                  : serverOnline
                    ? "Sunucu çevrimiçi"
                    : "Sunucu çevrimdışı"}
              </strong>
              <small>
                {gameStatus?.ffaEnabled
                  ? "Yeni bağlantılara açık"
                  : "Yeni bağlantılar kapalı"}
              </small>
            </div>
          </div>
          <div className="agarz-room-list">
            {Array.from({ length: 5 }, (_, index) => {
              const id = "ffa-" + (index + 1);
              const stats = gameStatus?.roomStats.find(
                (item) => item.roomId === id,
              );
              const available =
                Boolean(gameStatus?.availableRooms.includes(id)) &&
                serverOnline &&
                gameStatus?.ffaEnabled;
              return (
                <button
                  type="button"
                  key={id}
                  className={
                    "agarz-room-row " + (room === id ? "selected" : "")
                  }
                  onClick={() => {
                    setRoom(id);
                    setNotice("");
                  }}
                  disabled={!available}
                >
                  <span className="agarz-room-indicator" />
                  <strong>{id.toUpperCase()}</strong>
                  <small>
                    {available
                      ? stats?.status === "active"
                        ? "Aktif oyun"
                        : "Hazır"
                      : "Kapalı"}
                  </small>
                  <b>{stats?.players ?? 0}</b>
                </button>
              );
            })}
          </div>
          <div className="agarz-server-summary">
            <div>
              <span>Oyuncu</span>
              <strong>{gameStatus?.players ?? "—"}</strong>
            </div>
            <div>
              <span>Aktif oda</span>
              <strong>{gameStatus?.rooms ?? "—"}</strong>
            </div>
            <div>
              <span>Seçili odadaki oyuncu</span>
              <strong>{selectedRoom?.players ?? 0}</strong>
            </div>
          </div>
          <div className="agarz-left-links">
            <Link href="/bestplayers">
              En iyi oyuncular <span>↗</span>
            </Link>
            <Link href="/skins">
              Skin galerisi <span>↗</span>
            </Link>
            <Link href="/profile">
              Sayfamı kontrol et <span>↗</span>
            </Link>
          </div>
          <p className="agarz-data-note">
            Durum ve oyuncu sayıları FFA sunucusunun canlı sağlık uç noktasından
            alınır.
          </p>
        </aside>

        <section className="agarz-play-area">
          <div className="agarz-play-card-v2">
            <div className="agarz-play-card-top">
              <span className="agarz-eyebrow">GERÇEK ZAMANLI ÇOK OYUNCULU</span>
              <span
                className={
                  "agarz-status-pill " + (gameDisabled ? "closed" : "open")
                }
              >
                <i /> {gameDisabled ? "BAĞLANTI KAPALI" : "ARENA HAZIR"}
              </span>
            </div>
            <div className="agarz-title-lockup">
              <span className="agarz-title-orb">A</span>
              <div>
                <h1>AGARZ</h1>
                <p>Grow. Split. Survive.</p>
              </div>
            </div>
            <label className="agarz-field-label" htmlFor="agarz-player-name">
              Oyuncu adı
            </label>
            <input
              id="agarz-player-name"
              className="agarz-input"
              value={account?.publicName ?? name}
              onChange={(event) => setName(event.target.value)}
              maxLength={24}
              placeholder={account ? "Hesap adın" : "Arenada görünecek ad"}
              disabled={Boolean(account)}
            />
            <label className="agarz-field-label" htmlFor="agarz-room-select">
              Oyun sunucusu
            </label>
            <select
              id="agarz-room-select"
              className="agarz-input"
              value={room}
              onChange={(event) => {
                setRoom(event.target.value);
                setNotice("");
              }}
            >
              {Array.from({ length: 5 }, (_, index) => {
                const id = "ffa-" + (index + 1);
                const active = Boolean(gameStatus?.availableRooms.includes(id));
                return (
                  <option key={id} value={id} disabled={!active}>
                    {id.toUpperCase()}
                    {active ? "" : " · Kapalı"}
                  </option>
                );
              })}
            </select>

            <div className="agarz-game-buttons">
              <button
                type="button"
                className="agarz-play-button"
                onClick={() => enterGame("player")}
                disabled={gameDisabled}
              >
                <span>▶</span> Oyna
              </button>
              <button
                type="button"
                className="agarz-watch-button"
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
              <p className="agarz-notice" role="status">
                {notice}
              </p>
            )}
            <p className="agarz-play-hint">
              Oyna ve İzle seçilen FFA odasına bu ekranın içinde bağlanır. Ayrı
              bir oyun sayfası açılmaz.
            </p>
            <div className="agarz-options-panel">
              <div className="agarz-options-heading">
                <div>
                  <span className="agarz-eyebrow">OYUN GÖRÜNÜMÜ</span>
                  <h3>Lobby seçenekleri</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!document.fullscreenElement)
                      void document.documentElement.requestFullscreen?.();
                    else void document.exitFullscreen?.();
                  }}
                >
                  Tam ekran ⛶
                </button>
              </div>
              <div className="agarz-option-grid">
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showSkins}
                    onChange={(event) =>
                      updatePreference("showSkins", event.target.checked)
                    }
                  />{" "}
                  Skinleri göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showNames}
                    onChange={(event) =>
                      updatePreference("showNames", event.target.checked)
                    }
                  />{" "}
                  Oyuncu isimlerini göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showLeaderboard}
                    onChange={(event) =>
                      updatePreference("showLeaderboard", event.target.checked)
                    }
                  />{" "}
                  Sıralamayı göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showChat}
                    onChange={(event) =>
                      updatePreference("showChat", event.target.checked)
                    }
                  />{" "}
                  Sohbeti göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.theme === "dark"}
                    onChange={(event) =>
                      updatePreference(
                        "theme",
                        event.target.checked ? "dark" : "light",
                      )
                    }
                  />{" "}
                  Koyu tema
                </label>
              </div>
              <p>
                Seçenekler bu tarayıcıda saklanır ve açılan FFA oyun arayüzüne
                uygulanır. Desteklenmeyen makro ve grafik seçenekleri
                gösterilmez.
              </p>
            </div>
            <div className="agarz-controls-note">
              <span>
                <kbd>SPACE</kbd> Bölün
              </span>
              <span>
                <kbd>W / E / R</kbd> Yem at
              </span>
              <span>
                <kbd>A / S</kbd> Gold güçlendirme
              </span>
              <span>
                <kbd>Mouse</kbd> Hareket
              </span>
            </div>
          </div>
        </section>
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
            <span className="agarz-eyebrow">AGARZ PLAYER ACCOUNT</span>
            <h2 id="agarz-auth-title">
              {authMode === "login"
                ? "Tekrar hoş geldin."
                : authMode === "register"
                  ? "Arenaya katıl."
                  : "Parolanı yenile."}
            </h2>
            <p>
              {authMode === "login"
                ? "Hesabına giriş yap; bu sayfada kalmaya devam et."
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
                className="agarz-play-button"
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
              <p className="agarz-notice" role="status">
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

      <footer className="agarz-footer-v2">
        <span>AGARZ · Bağımsız çok oyunculu hücre arenası</span>
        <span>© 2026 AGARZ</span>
      </footer>
    </main>
  );
}
