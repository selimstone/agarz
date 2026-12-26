"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Account = { id: string; email: string; publicName: string };
type AccountMode = "login" | "register" | "forgot";

export default function AccountClient() {
  const router = useRouter();
  const [mode, setMode] = useState<AccountMode>("login");
  const [account, setAccount] = useState<Account | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [publicName, setPublicName] = useState("");
  const [status, setStatus] = useState("Oturum kontrol ediliyor...");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedMode = params.get("mode");
    if (requestedMode === "register" || requestedMode === "forgot")
      setMode(requestedMode);
    const verified = params.get("verified");
    if (verified === "1")
      setStatus("E-posta adresin doğrulandı. Şimdi giriş yapabilirsin.");
    else if (verified === "0")
      setStatus(
        "Doğrulama bağlantısı geçersiz, süresi dolmuş veya daha önce kullanılmış.",
      );
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.user) {
          setAccount(data.user);
          setStatus("");
        } else if (!status) {
          setStatus("");
        }
      })
      .catch(() => {
        if (active) setStatus("Oturum bilgisi alınamadı.");
      });
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setStatus("");
    try {
      if (mode === "register" && password !== confirmPassword)
        throw new Error("Parolalar eşleşmiyor.");
      if (mode === "register" && !acceptedTerms)
        throw new Error("Kullanıcı sözleşmesini kabul etmelisin.");
      if (mode === "forgot") {
        const response = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
          cache: "no-store",
        });
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "İstek tamamlanamadı.");
        setStatus(
          data?.message ??
            "Eğer hesap mevcutsa sıfırlama bağlantısı e-postana gönderildi.",
        );
        return;
      }

      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { email, password, publicName };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "İşlem tamamlanamadı.");

      if (mode === "register" && data?.verificationRequired) {
        setPassword("");
        setConfirmPassword("");
        setAcceptedTerms(false);
        setMode("login");
        setStatus(
          data.message ??
            "Doğrulama bağlantısı e-posta adresine gönderildi. Gelen kutunu kontrol et.",
        );
        return;
      }
      setAccount(data.user);
      setPassword("");
      setStatus("Giriş başarılı. Oyun alanına yönlendiriliyorsun...");
      router.push("/play");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function resendVerification() {
    setLoading(true);
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Doğrulama e-postası gönderilemedi.");
      setStatus(
        data?.message ??
          "Eğer hesap doğrulanmayı bekliyorsa bağlantı yeniden gönderildi.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Doğrulama e-postası gönderilemedi.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    setLoading(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Oturum kapatılamadı.");
      setAccount(null);
      setStatus("Oturum kapatıldı.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Oturum kapatılamadı.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="account-shell agarz-account-shell">
      <header className="account-nav">
        <Link href="/" className="agarz-logo">
          <span>A</span>
          <strong>AGARZ</strong>
          <small>ACCOUNT</small>
        </Link>
        <nav>
          <Link href="/play">Arena</Link>
          <Link href="/clans">Clans</Link>
          <Link href="/teams">Teams</Link>
          <Link href="/market">Skin Market</Link>
          <Link href="/leaderboard">Hall of Fame</Link>
        </nav>
      </header>
      <section className="account-card agarz-account-card">
        <div className="account-mark">A</div>
        {account ? (
          <>
            <p className="account-kicker">VERIFIED PLAYER ACCOUNT</p>
            <h1>Hoş geldin, {account.publicName}</h1>
            <p className="account-subtitle">{account.email}</p>
            <div className="account-profile-links">
              <Link href="/profile">Oyuncu profilim</Link>
              <Link href="/history">Maç geçmişim</Link>
              <Link href="/market">Gold ve Skin Market</Link>
              <Link href="/clans">Klanlar ve takımlar</Link>
            </div>
            <div className="account-actions">
              <Link className="account-primary" href="/play">
                Oyuna devam et
              </Link>
              <button
                className="account-secondary"
                type="button"
                onClick={logout}
                disabled={loading}
              >
                Oturumu kapat
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="account-kicker">PLAYER ACCOUNT</p>
            <h1>
              {mode === "login"
                ? "Tekrar hoş geldin."
                : mode === "register"
                  ? "Arenaya katıl."
                  : "Parolanı yenile."}
            </h1>
            <p className="account-subtitle">
              {mode === "login"
                ? "Hesabına giriş yap ve oyun ilerlemeni koru."
                : mode === "register"
                  ? "Oyuncu profilini oluştur. Kayıt sonrası e-posta doğrulaması zorunludur."
                  : "E-posta adresini gir; parola sıfırlama bağlantısını göndereceğiz."}
            </p>
            {mode !== "forgot" && (
              <div className="account-tabs">
                <button
                  type="button"
                  className={mode === "login" ? "active" : ""}
                  onClick={() => {
                    setMode("login");
                    setStatus("");
                  }}
                >
                  Giriş yap
                </button>
                <button
                  type="button"
                  className={mode === "register" ? "active" : ""}
                  onClick={() => {
                    setMode("register");
                    setStatus("");
                  }}
                >
                  Kayıt ol
                </button>
              </div>
            )}
            <form onSubmit={submit} className="account-form">
              {mode === "register" && (
                <label>
                  Oyuncu adı
                  <input
                    value={publicName}
                    onChange={(event) => setPublicName(event.target.value)}
                    required
                    minLength={3}
                    maxLength={24}
                    autoComplete="nickname"
                    placeholder="Oyuncu adın"
                  />
                  <small>3–24 karakter; harf, rakam, alt çizgi ve tire.</small>
                </label>
              )}
              <label>
                E-posta
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  maxLength={320}
                  autoComplete="email"
                  placeholder="ornek@eposta.com"
                />
              </label>
              {mode !== "forgot" && (
                <label>
                  Parola
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={mode === "register" ? 10 : 1}
                    maxLength={128}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    placeholder={
                      mode === "register" ? "En az 10 karakter" : "Parolan"
                    }
                  />
                </label>
              )}
              {mode === "register" && (
                <>
                  <label>
                    Parola (tekrar)
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      required
                      minLength={10}
                      maxLength={128}
                      autoComplete="new-password"
                      placeholder="Parolanı tekrar gir"
                    />
                  </label>
                  <label className="account-terms-check">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(event) =>
                        setAcceptedTerms(event.target.checked)
                      }
                    />
                    <span>
                      <Link href="/terms" target="_blank">
                        Kullanıcı sözleşmesini
                      </Link>{" "}
                      okudum ve kabul ediyorum.
                    </span>
                  </label>
                </>
              )}
              <button
                className="account-primary"
                type="submit"
                disabled={loading}
              >
                {loading
                  ? "İşleniyor..."
                  : mode === "login"
                    ? "Giriş yap"
                    : mode === "register"
                      ? "Hesap oluştur"
                      : "Sıfırlama bağlantısı gönder"}
              </button>
            </form>
            {mode === "login" && (
              <div className="account-secondary-links">
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setStatus("");
                  }}
                >
                  Parolamı unuttum
                </button>
                <button
                  type="button"
                  onClick={() => void resendVerification()}
                  disabled={loading || !email.includes("@")}
                >
                  Doğrulama e-postasını yeniden gönder
                </button>
              </div>
            )}
            {mode === "forgot" && (
              <button
                type="button"
                className="account-link-button"
                onClick={() => {
                  setMode("login");
                  setStatus("");
                }}
              >
                Giriş ekranına dön
              </button>
            )}
          </>
        )}
        {status && (
          <p className="account-status" role="status">
            {status}
          </p>
        )}
        <p className="account-footnote">
          E-posta doğrulama ve parola sıfırlama bağlantıları tek kullanımlıktır
          ve süre sonunda geçersiz olur.
        </p>
      </section>
    </main>
  );
}
