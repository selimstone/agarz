"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Account = { id: string; email: string; publicName: string };

export default function AccountClient() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [account, setAccount] = useState<Account | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [publicName, setPublicName] = useState("");
  const [status, setStatus] = useState("Oturum kontrol ediliyor...");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!active) return;
        if (data?.user) {
          setAccount(data.user);
          setStatus("");
        } else {
          setStatus("");
        }
      })
      .catch(() => {
        if (active) setStatus("Oturum bilgisi alınamadı.");
      });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setStatus("");
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = mode === "login"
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
      setAccount(data.user);
      setPassword("");
      setStatus("Giriş başarılı. Oyun alanına yönlendiriliyorsun...");
      router.push("/play");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.");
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
      setStatus(error instanceof Error ? error.message : "Oturum kapatılamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="account-shell">
      <Link href="/" className="account-back">← AGARZ REPLICA</Link>
      <section className="account-card">
        <div className="account-mark">A</div>
        {account ? (
          <>
            <p className="account-kicker">HESAP</p>
            <h1>Hoş geldin, {account.publicName}</h1>
            <p className="account-subtitle">{account.email}</p>
            <div className="account-actions">
              <Link className="account-primary" href="/play">Oyuna devam et</Link>
              <button className="account-secondary" type="button" onClick={logout} disabled={loading}>Oturumu kapat</button>
            </div>
          </>
        ) : (
          <>
            <p className="account-kicker">OYUNCU HESABI</p>
            <h1>{mode === "login" ? "Tekrar hoş geldin." : "Arenaya katıl."}</h1>
            <p className="account-subtitle">Hesabınla giriş yap veya yeni bir oyuncu profili oluştur.</p>
            <div className="account-tabs">
              <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setStatus(""); }}>Giriş yap</button>
              <button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setStatus(""); }}>Kayıt ol</button>
            </div>
            <form onSubmit={submit} className="account-form">
              {mode === "register" && (
                <label>Oyuncu adı
                  <input value={publicName} onChange={(event) => setPublicName(event.target.value)} required minLength={3} maxLength={24} pattern="[A-Za-z0-9_\-]+" autoComplete="nickname" placeholder="Oyuncu adın" />
                  <small>3–24 karakter; harf, rakam, alt çizgi ve tire.</small>
                </label>
              )}
              <label>E-posta
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={320} autoComplete="email" placeholder="ornek@eposta.com" />
              </label>
              <label>Parola
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === "register" ? 10 : 1} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register" ? "En az 10 karakter" : "Parolan"} />
              </label>
              <button className="account-primary" type="submit" disabled={loading}>{loading ? "İşleniyor..." : mode === "login" ? "Giriş yap" : "Hesap oluştur"}</button>
            </form>
          </>
        )}
        {status && <p className="account-status" role="status">{status}</p>}
        <p className="account-footnote">Erken erişim hesap sistemi. E-posta doğrulaması henüz etkin değil.</p>
      </section>
    </main>
  );
}
