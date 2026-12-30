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
      const login = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
        cache: "no-store",
      });
      const loginData = await login.json().catch(() => null);
      if (!login.ok) {
        throw new Error(loginData?.error ?? "Giriş bilgileri hatalı.");
      }

      const check = await fetch("/api/admin/overview", {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const checkData = await check.json().catch(() => null);

      if (!check.ok) {
        await fetch("/api/admin/auth/logout", { method: "POST" });
        throw new Error(
          checkData?.error ?? "Bu hesapta yönetici yetkisi bulunmuyor.",
        );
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
        <h1 id="admin-login-title">Giriş</h1>

        <form onSubmit={submit}>
          <label>
            E-posta
            <input
              type="email"
              name="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={busy}
            />
          </label>

          <label>
            Şifre
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              disabled={busy}
            />
          </label>

          {message ? (
            <p className="ac-login-alert" role="alert">
              {message}
            </p>
          ) : null}

          <button type="submit" disabled={busy}>
            {busy ? "Giriş yapılıyor..." : "Giriş"}
          </button>
        </form>
      </section>
    </main>
  );
}
