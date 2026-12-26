"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const siteLinks = [
  ["/halloffame", "Onur Tablosu"],
  ["/bestplayers", "En İyi Oyuncular"],
  ["/bestclans", "En İyi Klanlar"],
  ["/lastrecords", "Son Rekorlar"],
  ["/howtoplay", "Nasıl Oynanır"],
  ["/lastupdates", "Son Güncellemeler"],
  ["/isimara", "İsim Ara"],
  ["/market", "Skin Galerisi"],
  ["/account", "Hesabım"],
] as const;

export default function HomePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [room, setRoom] = useState("ffa-3");
  const [teamCode, setTeamCode] = useState("");
  const [skin, setSkin] = useState("");
  const [notice, setNotice] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginNotice, setLoginNotice] = useState("");
  const [signedInUser, setSignedInUser] = useState<{
    publicName: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active && data?.user) setSignedInUser(data.user);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginNotice("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Giriş yapılamadı.");
      setSignedInUser(data.user);
      setLoginPassword("");
      setLoginNotice(
        "Giriş başarılı. Ana sayfada kalıyorsun; oyuna Oyna butonuyla girebilirsin.",
      );
    } catch (error) {
      setLoginNotice(
        error instanceof Error ? error.message : "Giriş yapılamadı.",
      );
    } finally {
      setLoginBusy(false);
    }
  }

  function launch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams({ room, mode: "player" });
    if (name.trim()) params.set("name", name.trim().slice(0, 24));
    if (teamCode.trim()) params.set("team", teamCode.trim().toUpperCase());
    if (skin.trim()) params.set("skin", skin.trim().slice(0, 48));
    router.push("/play?" + params.toString());
  }

  return (
    <main className="lobby-page">
      <div className="lobby-topline">
        <Link href="/" className="lobby-wordmark" aria-label="AGARZ ana sayfa">
          AGARZ
        </Link>
        <span className="lobby-live">
          <i /> AGARZ · ÇOK OYUNCULU TARAYICI OYUNU
        </span>
        <Link href="#lobby-login" className="lobby-account">
          {signedInUser ? signedInUser.publicName : "Giriş Yap"}
        </Link>
      </div>

      <div className="lobby-layout">
        <aside className="lobby-left">
          <section className="lobby-stat">
            <strong>Skor: 0</strong>
            <strong>Mass: 0</strong>
            <strong>Parçalar: 0/0</strong>
            <div className="lobby-minimap">
              <span />
            </div>
            <small>5, 5 paylaş</small>
          </section>
          <section className="lobby-reward">
            <span>Ödül</span>
            <b>0</b>
          </section>
          <section className="lobby-side-links">
            {siteLinks.slice(0, 7).map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </section>
          <section className="lobby-login-box" id="lobby-login">
            <div>
              <Link href="/register">Kayıt Ol</Link>
              <Link href="/resetpass">Şifre Değiştir</Link>
            </div>
            {signedInUser ? (
              <div className="lobby-signed-in">
                <strong>Hoş geldin, {signedInUser.publicName}</strong>
                <Link href="/profile">Profilim</Link>
                <Link href="/account">Hesap ayarları</Link>
                <Link href="/play" className="lobby-login-button">
                  Oyuna gir
                </Link>
              </div>
            ) : (
              <>
                <strong>Kullanıcı Girişi</strong>
                <form onSubmit={login}>
                  <label>
                    E-posta
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(event) => setLoginEmail(event.target.value)}
                      required
                      placeholder="ornek@eposta.com"
                    />
                  </label>
                  <label>
                    Parola
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(event) => setLoginPassword(event.target.value)}
                      required
                      placeholder="Parolan"
                    />
                  </label>
                  <button
                    className="lobby-login-button"
                    type="submit"
                    disabled={loginBusy}
                  >
                    {loginBusy ? "Giriş yapılıyor..." : "Giriş"}
                  </button>
                </form>
                {loginNotice && <small role="status">{loginNotice}</small>}
              </>
            )}
          </section>
        </aside>

        <section className="lobby-center">
          <div className="lobby-room-status">FFA-3 [60:00]</div>
          <form className="lobby-play-card" onSubmit={launch}>
            <div className="lobby-logo">AGARZ</div>
            <div className="lobby-field-row">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={24}
                placeholder="İsim"
                aria-label="Oyuncu ismi"
              />
              <select
                value={room}
                onChange={(event) => setRoom(event.target.value)}
                aria-label="Sunucu"
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <option key={index} value={`ffa-${index + 1}`}>
                    FFA-{index + 1}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="lobby-short-button"
                onClick={() => setName("")}
              >
                F
              </button>
            </div>
            <div className="lobby-field-row">
              <input
                value={skin}
                onChange={(event) => setSkin(event.target.value)}
                maxLength={48}
                placeholder="Skin (isteğe bağlı)"
                aria-label="Skin"
              />
              <button
                type="button"
                className="lobby-short-button"
                onClick={() =>
                  setNotice(
                    "Skin seçimi hesap ve skin galerisi bağlantısı tamamlandığında etkinleşecek.",
                  )
                }
              >
                F
              </button>
            </div>
            <div className="lobby-field-row">
              <input
                value={teamCode}
                onChange={(event) =>
                  setTeamCode(
                    event.target.value
                      .toUpperCase()
                      .replace(/[^A-HJ-NP-Z2-9]/g, "")
                      .slice(0, 6),
                  )
                }
                maxLength={6}
                placeholder="Takım kodu"
                aria-label="Takım kodu"
              />
              <Link href="/market" className="lobby-gallery-button">
                Skin Galerisi
              </Link>
            </div>
            <button className="lobby-play-button" type="submit">
              Oyna
            </button>
            <div className="lobby-secondary-actions">
              <button
                type="button"
                onClick={() =>
                  router.push("/play?room=" + room + "&mode=observer")
                }
              >
                İzle
              </button>
              <Link href="/replays">Tekrar</Link>
            </div>
            <div className="lobby-options">
              {[
                "Skin Göster",
                "İsim Göster",
                "Karanlık",
                "Saydam",
                "Skor Göster",
                "Basit Yeşil",
                "Makro",
                "Etrafı Göster",
                "Bilgileri göster",
                "Sohbet gizle",
                "Kenar",
                "Klan",
                "Hızlı",
                "Sohbette hesap noy(u) göster",
                "Tam Ekran",
                "GL",
              ].map((item, index) => (
                <label key={item}>
                  <input
                    type="checkbox"
                    defaultChecked={[
                      0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 13,
                    ].includes(index)}
                  />
                  {item}
                </label>
              ))}
            </div>
            <div className="lobby-languages">
              <button type="button">🇹🇷</button>
              <button type="button">🇬🇧</button>
              <button type="button">🇪🇸</button>
              <button type="button">🇩🇪</button>
              <button type="button">🇷🇺</button>
            </div>
            <p className="lobby-instructions">
              <b>Mouse</b> ile hareket ettirin,
              <br />
              <b>Space</b> tuşuna basıp bölünün,
              <br />
              <b>W, E, R</b> tuşlarına basıp yem atın,
              <br />
              <b>A, S</b> tuşlarına basıp Gold harcayarak büyüyün,
              <br />
              <b>1, Q, 2</b> tuşlarına basarak izlemeyi değiştirin.
            </p>
            <small className="lobby-legal">
              AGARZ · OYUN VE TOPLULUK PLATFORMU
            </small>
            {notice && (
              <p className="lobby-notice" role="status">
                {notice}
              </p>
            )}
          </form>
        </section>

        <aside className="lobby-right">
          <div className="lobby-announcement">
            Discord için tıklayınız:{" "}
            <a href="https://discord.com" target="_blank" rel="noreferrer">
              AgarZ Discord
            </a>
          </div>
          <div className="lobby-announcement">
            Sorunlarınızı yazmak için tıklayınız:{" "}
            <Link href="/account">Destek</Link>
          </div>
          <a
            className="lobby-whatsapp"
            href="https://wa.me/"
            target="_blank"
            rel="noreferrer"
          >
            ◉ &nbsp; İletişim
          </a>
          <div className="lobby-quick-links">
            {siteLinks.slice(7).map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </div>
          <div className="lobby-server-stats">
            <b>Ping: --</b>
            <b>FPS: --</b>
            <br />
            Parça boyutu: 0<br />
            Parça sayısı: 0<br />
            Diken: 0<br />
            Oyuncu sayısı: --
            <br />
            İzleyici sayısı: 0
          </div>
        </aside>
      </div>
      <div className="lobby-chatbar">
        <span>🗑</span>
        <input
          placeholder="Yazmak için enter tuşuna basın!"
          aria-label="Sohbet"
          disabled
        />
        <span>?</span>
        <span>☻</span>
        <b>Şikayet Et</b>
      </div>
    </main>
  );
}
