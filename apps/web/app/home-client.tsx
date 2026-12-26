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

  async function submitInlineLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthNotice("");
    try {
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
      setAuthNotice("");
    } catch (error) {
      setAuthNotice(
        error instanceof Error ? error.message : "Giriş yapılamadı.",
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
    <main className="agarz-reference-shell">
      <header className="agarz-reference-header">
        <Link href="/" className="agarz-reference-brand">
          <span>A</span> AGARZ
        </Link>
        <nav>
          <Link href="/bestplayers">En İyi Oyuncular</Link>
          <Link href="/history">Son Rekorlar</Link>
          <Link href="/howtoplay">Nasıl Oynanır</Link>
          <Link href="/skins">Skin Galerisi</Link>
        </nav>
        <div className="agarz-reference-account">
          {account ? (
            <>
              <Link href="/profile">{account.publicName}</Link>
              <button type="button" onClick={() => void logout()}>
                Çıkış
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthNotice("");
                }}
              >
                Giriş yap
              </button>
              <button
                type="button"
                className="primary"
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

      <div className="agarz-reference-layout">
        <aside className="agarz-reference-left">
          <nav className="agarz-reference-menu" aria-label="Site menüsü">
            <Link href="/halloffame">Onur Tablosu</Link>
            <Link href="/bestplayers">En İyi Oyuncular</Link>
            <Link href="/bestclans">En İyi Klanlar</Link>
            <Link href="/history">Son Rekorlar</Link>
            <Link href="/howtoplay">Nasıl Oynanır</Link>
            <Link href="/lastupdates">Son Güncellemeler</Link>
            <Link href="/skins">Skin Galerisi</Link>
            <Link href="/isimara">İsim Ara</Link>
          </nav>

          <section className="agarz-reference-login">
            {account ? (
              <>
                <h2>Hoş geldin, {account.publicName}</h2>
                <Link href="/profile" className="agarz-reference-login-link">
                  Profilimi aç
                </Link>
                <button type="button" onClick={() => void logout()}>
                  Çıkış yap
                </button>
              </>
            ) : (
              <>
                <div className="agarz-reference-login-tabs">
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
                <h2>Kullanıcı Giriş</h2>
                <form onSubmit={submitInlineLogin}>
                  <label>
                    E-posta
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Parola
                    <input
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                    />
                  </label>
                  <button type="submit" disabled={authBusy}>
                    {authBusy ? "Giriş yapılıyor..." : "Giriş"}
                  </button>
                </form>
                {authNotice && <p role="status">{authNotice}</p>}
              </>
            )}
          </section>
        </aside>

        <section className="agarz-reference-center">
          <div className="agarz-reference-play-card">
            <div className="agarz-reference-logo" aria-label="AGARZ">
              AGARZ
            </div>
            <p className="agarz-reference-kicker">ÇOK OYUNCULU FFA ARENASI</p>
            <label className="agarz-reference-field">
              <span>İsim</span>
              <input
                value={account?.publicName ?? name}
                onChange={(event) => setName(event.target.value)}
                maxLength={24}
                placeholder="Oyuncu adın"
                disabled={Boolean(account)}
              />
            </label>
            <div className="agarz-reference-room-row">
              <label className="agarz-reference-field">
                <span>Sunucu</span>
                <select
                  value={room}
                  onChange={(event) => {
                    setRoom(event.target.value);
                    setNotice("");
                  }}
                >
                  {Array.from({ length: 5 }, (_, index) => {
                    const id = "ffa-" + (index + 1);
                    const active = Boolean(
                      gameStatus?.availableRooms.includes(id),
                    );
                    return (
                      <option key={id} value={id} disabled={!active}>
                        {id.toUpperCase()}
                        {active ? "" : " · Kapalı"}
                      </option>
                    );
                  })}
                </select>
              </label>
              <Link href="/skins" className="agarz-reference-skin-link">
                Skin Galerisi
              </Link>
            </div>
            <div className="agarz-reference-server-status">
              <span
                className={
                  serverOnline && gameStatus?.ffaEnabled ? "online" : "offline"
                }
              />
              {statusLoading
                ? "Sunucu durumu kontrol ediliyor"
                : serverOnline && gameStatus?.ffaEnabled
                  ? "FFA sunucuları çevrimiçi"
                  : "FFA sunucusu şu anda kullanılamıyor"}
              {selectedRoom ? (
                <small>
                  {selectedRoom.players} oyuncu · {selectedRoom.observers}{" "}
                  izleyici
                </small>
              ) : null}
            </div>

            <button
              type="button"
              className="agarz-reference-play"
              onClick={() => enterGame("player")}
              disabled={gameDisabled}
            >
              Oyna
            </button>
            <div className="agarz-reference-secondary-actions">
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
              <button
                type="button"
                onClick={() => {
                  setName("");
                  setNotice("");
                }}
              >
                Tekrar
              </button>
            </div>
            {notice && (
              <p className="agarz-reference-notice" role="status">
                {notice}
              </p>
            )}

            <section className="agarz-reference-settings">
              <h2>Ayarlar</h2>
              <div className="agarz-reference-settings-grid">
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showSkins}
                    onChange={(event) =>
                      updatePreference("showSkins", event.target.checked)
                    }
                  />{" "}
                  Skin Göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showNames}
                    onChange={(event) =>
                      updatePreference("showNames", event.target.checked)
                    }
                  />{" "}
                  İsim Göster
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
                  Karanlık
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showLeaderboard}
                    onChange={(event) =>
                      updatePreference("showLeaderboard", event.target.checked)
                    }
                  />{" "}
                  Skor Göster
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={preferences.showChat}
                    onChange={(event) =>
                      updatePreference("showChat", event.target.checked)
                    }
                  />{" "}
                  Sohbet Göster
                </label>
              </div>
              <div className="agarz-reference-extra-settings">
                <span>
                  Saydam, basit, yeşil, makro, etrafı göster, bilgiler, kenar,
                  klan ve hızlı sohbet seçenekleri bu istemcide henüz
                  desteklenmiyor.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!document.fullscreenElement)
                      void document.documentElement.requestFullscreen?.();
                    else void document.exitFullscreen?.();
                  }}
                >
                  Tam Ekran
                </button>
              </div>
            </section>

            <div className="agarz-reference-help">
              <p>
                <b>Fare</b> ile hareket edin.
              </p>
              <p>
                <b>Space</b> ile bölünün · <b>W / E / R</b> ile yem atın.
              </p>
              <p>
                <b>R</b> sürekli hızlı yemi açar/kapatır · <b>A / S</b> Gold
                takviyesi kullanır.
              </p>
              <p>
                İzlerken <b>1</b>, <b>2</b> ve <b>Q</b> tuşlarıyla oyuncu
                odağını değiştirin.
              </p>
              <Link href="/howtoplay">Tüm oyun kontrolleri →</Link>
            </div>
          </div>
        </section>
      </div>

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

      <footer className="agarz-reference-footer">
        <span>© 2026 AGARZ</span>
        <span>Çok oyunculu tarayıcı oyunu</span>
        <Link href="/howtoplay">Nasıl Oynanır</Link>
      </footer>
    </main>
  );
}
