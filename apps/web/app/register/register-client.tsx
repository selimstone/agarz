"use client";

import { useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";

export default function RegisterClient() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) {
      setMessage("Şifreler eşleşmiyor.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Hesap oluşturulamadı.");
      setMessage(data?.message ?? "Hesabın oluşturuldu. E-postanı doğrula.");
      setPassword("");
      setConfirm("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Kayıt başarısız.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="pq6-account-page">
      <section className="pq6-account-card">
        <h1>Kayıt Ol</h1>
        <form onSubmit={submit}>
          <label>
            E-posta
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            Şifre
            <input
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <label>
            Şifre tekrar
            <input
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Hesap oluşturuluyor..." : "Hesap oluştur"}
          </button>
        </form>
        {message && <p role="status">{message}</p>}
        <Link href="/">Ana sayfaya dön</Link>
      </section>
    </main>
  );
}
