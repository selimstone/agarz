"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { useAdminTheme } from "../admin-theme-provider";

export default function AdminLoginClient() {
  const router = useRouter();
  const { theme, toggleTheme } = useAdminTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
        body: JSON.stringify({ email, password }),
        cache: "no-store",
      });
      const loginData = await login.json().catch(() => null);
      if (!login.ok) {
        throw new Error(loginData?.error ?? "Admin girişi başarısız.");
      }
      const check = await fetch("/api/admin/overview", { cache: "no-store" });
      const checkData = await check.json().catch(() => null);
      if (!check.ok) {
        await fetch("/api/auth/logout", { method: "POST" });
        throw new Error(
          checkData?.error ?? "Bu hesapta admin yetkisi bulunmuyor.",
        );
      }
      router.replace("/admin");
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Admin girişi başarısız.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ac-login-page">
      <section className="ac-login-card">
        <div className="ac-login-toolbar">
          <span>AGARZ · CONTROL ROOM ACCESS</span>
          <button type="button" onClick={toggleTheme}>
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            {theme === "dark" ? "Açık tema" : "Koyu tema"}
          </button>
        </div>
        <div className="ac-login-brand">
          <span className="ac-login-brand-mark">A</span>
          <span>
            <strong>AGARZ</strong>
            <small>ADMINISTRATION</small>
          </span>
        </div>
        <h1>Yönetici girişi</h1>
        <p>
          Bu alan yalnızca yetkilendirilmiş AGARZ hesaplarına açıktır. Girişin
          ardından rolün doğrulanır.
        </p>
        <form onSubmit={submit}>
          <label>
            E-posta adresi
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="admin@example.com"
              required
            />
          </label>
          <label>
            Parola
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Parolanı gir"
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Yetki doğrulanıyor..." : "Güvenli giriş yap"}
          </button>
        </form>
        {message && (
          <p className="ac-login-alert" role="alert">
            {message}
          </p>
        )}
      </section>
    </main>
  );
}
