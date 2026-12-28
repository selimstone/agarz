"use client";

import { useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";

export default function ResetPassClient() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Bağlantı gönderilemedi.");
      setMessage(data?.message ?? "Sıfırlama bağlantısı gönderildi.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "İşlem başarısız.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="pq6-account-page">
      <section className="pq6-account-card">
        <h1>Şifre Sıfırlama</h1>
        <form onSubmit={submit}>
          <label>
            Kayıtlı e-posta adresi
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Gönderiliyor..." : "Şifre sıfırlama bağlantısı gönder"}
          </button>
        </form>
        {message && <p role="status">{message}</p>}
        <Link href="/">Ana sayfaya dön</Link>
      </section>
    </main>
  );
}
