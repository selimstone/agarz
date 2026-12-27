"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginClient() {
  const router = useRouter();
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
        throw new Error(loginData?.error ?? "Giriş bilgileri hatalı.");
      }
      const check = await fetch("/api/admin/overview", { cache: "no-store" });
      const checkData = await check.json().catch(() => null);
      if (!check.ok) {
        await fetch("/api/auth/logout", { method: "POST" });
        throw new Error(
          checkData?.error ?? "Bu hesapta yönetici yetkisi bulunmuyor.",
        );
      }
      router.replace("/admin");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Giriş yapılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ac-login-page">
      <section className="ac-login-card">
        <h1>Yönetici Girişi</h1>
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
            {busy ? "Giriş yapılıyor..." : "Giriş yap"}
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
