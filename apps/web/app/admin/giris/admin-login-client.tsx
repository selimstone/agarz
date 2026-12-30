"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";

export default function AdminLoginClient() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const login = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
        cache: "no-store",
      });
      const loginData = await login.json().catch(() => null);
      if (!login.ok) throw new Error(loginData?.error ?? "Giriş bilgileri hatalı.");

      const check = await fetch("/api/admin/overview", { cache: "no-store" });
      const checkData = await check.json().catch(() => null);
      if (!check.ok) {
        await fetch("/api/auth/logout", { method: "POST" });
        throw new Error(checkData?.error ?? "Bu hesapta yönetici yetkisi bulunmuyor.");
      }
      router.replace("/tr/admin");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Giriş yapılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ac-login-page">
      <section className="ac-login-card" aria-labelledby="admin-login-title">
        <div className="ac-login-brand">
          <span className="ac-login-brand-mark">A</span>
          <span>
            <strong>AGARZ</strong>
            <small>CONTROL ROOM</small>
          </span>
        </div>

        <div className="ac-login-toolbar">
          <span><ShieldCheck size={13} /> GÜVENLİ YÖNETİCİ ERİŞİMİ</span>
          <span className="ac-login-lock"><LockKeyhole size={14} /> SSL KORUMALI</span>
        </div>

        <h1 id="admin-login-title">Yönetim paneline giriş</h1>
        <p>Devam etmek için yönetici hesabınla oturum aç.</p>

        <form onSubmit={submit}>
          <label>
            E-posta adresi
            <input
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="ornek@agarz.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={busy}
            />
          </label>
          <label>
            Şifre
            <span className="ac-login-password">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Şifreni gir"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                disabled={busy}
              />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"} disabled={busy}>
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>

          {message ? <p className="ac-login-alert" role="alert">{message}</p> : null}

          <button type="submit" disabled={busy}>
            {busy ? "Kontrol ediliyor…" : <>Güvenli giriş yap <ArrowRight size={16} /></>}
          </button>
        </form>

        <a className="ac-login-back" href="/tr">
          <ArrowLeft size={14} /> AGARZ ana sayfasına dön
        </a>
        <div className="ac-login-footnote">Bu alan yalnızca yetkilendirilmiş ekip üyeleri içindir.</div>
      </section>
    </main>
  );
}
