"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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
      if (!login.ok)
        throw new Error(loginData?.error ?? "Admin girişi başarısız.");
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
    <main className="pq6-account-page">
      <section className="pq6-account-card admin-login-card">
        <div className="admin-login-toolbar">
          <span>AGARZ CONTROL</span>
          <button
            type="button"
            className="admin-theme-toggle"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"
            }
          >
            {theme === "dark" ? "☀ Açık tema" : "◐ Koyu tema"}
          </button>
        </div>
        <h1>Admin Girişi</h1>
        <p>Yönetim paneline yalnızca yetkili hesaplar erişebilir.</p>
        <form onSubmit={submit}>
          <label>
            E-posta
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            Şifre
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Kontrol ediliyor..." : "Admin olarak giriş yap"}
          </button>
        </form>
        {message && <p role="alert">{message}</p>}
      </section>
    </main>
  );
}
