"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";
import { useRouter } from "next/navigation";

export default function ResetPasswordClient() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState(
    "Parola sıfırlama bağlantısı kontrol ediliyor...",
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const value =
      new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(value);
    setStatus(
      value.length >= 32 ? "" : "Sıfırlama bağlantısı eksik veya geçersiz.",
    );
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) {
      setStatus("Parolalar eşleşmiyor.");
      return;
    }
    setLoading(true);
    setStatus("");
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Parola güncellenemedi.");
      setStatus("Parolan güncellendi. Güvenlik için yeniden giriş yapmalısın.");
      setPassword("");
      setConfirm("");
      window.setTimeout(() => router.push("/account"), 1_200);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Parola güncellenemedi.",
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
          <small>SECURITY</small>
        </Link>
        <nav>
          <Link href="/account">Account</Link>
          <Link href="/play">Arena</Link>
        </nav>
      </header>
      <section className="account-card agarz-account-card">
        <div className="account-mark">A</div>
        <p className="account-kicker">PASSWORD RECOVERY</p>
        <h1>Yeni parola belirle</h1>
        <p className="account-subtitle">
          Sıfırlama bağlantısı 30 dakika içinde ve yalnızca bir kez
          kullanılabilir.
        </p>
        <form className="account-form" onSubmit={submit}>
          <label>
            Yeni parola
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              required
              placeholder="En az 10 karakter"
            />
          </label>
          <label>
            Yeni parola tekrar
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              required
              placeholder="Parolanı tekrar gir"
            />
          </label>
          <button
            className="account-primary"
            type="submit"
            disabled={loading || token.length < 32}
          >
            {loading ? "Güncelleniyor..." : "Parolayı güncelle"}
          </button>
        </form>
        {status && (
          <p className="account-status" role="status">
            {status}
          </p>
        )}
        <Link className="account-link-button" href="/account">
          Giriş ekranına dön
        </Link>
      </section>
    </main>
  );
}
