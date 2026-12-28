"use client";

import { useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";

type MessageKind = "error" | "success" | "";

export default function ResetPassClient() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<MessageKind>("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setMessageKind("");

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "Sıfırlama bağlantısı gönderilemedi.");
      }
      setMessage(
        data?.message ??
          "Eğer doğrulanmış hesap bu e-postaya bağlıysa sıfırlama bağlantısı gönderildi.",
      );
      setMessageKind("success");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Sıfırlama bağlantısı gönderilemedi.",
      );
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="agarz-auth-page">
      <div className="agarz-auth-content">
        <header className="agarz-auth-heading">
          <h1 className="agarz-auth-title">Şifre Sıfırla</h1>
        </header>

        <section
          className="agarz-auth-panel"
          aria-label="AGARZ şifre sıfırlama formu"
        >
          <form className="agarz-auth-form" onSubmit={submit}>
            <label className="agarz-auth-field" htmlFor="reset-email">
              <span className="agarz-auth-label">E-posta adresi</span>
              <input
                className="agarz-auth-input"
                id="reset-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="ornek@eposta.com"
                maxLength={320}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <p className="agarz-auth-help">
                Hesabına kayıtlı e-posta adresini gir.
              </p>
            </label>

            <button
              className="agarz-auth-submit"
              type="submit"
              disabled={busy}
            >
              {busy ? "Gönderiliyor..." : "Sıfırlama bağlantısı gönder"}
            </button>

            {message && (
              <p
                className={`agarz-auth-status is-${messageKind}`}
                role="status"
                aria-live="polite"
              >
                {message}
              </p>
            )}
          </form>

          <hr className="agarz-auth-divider" />

          <p className="agarz-auth-prompt">
            Şifreni hatırladın mı? <Link href="/account">Giriş yap</Link>
          </p>
        </section>

        <p className="agarz-auth-home-wrap">
          <Link className="agarz-auth-home-link" href="/">
            Ana sayfaya dön
          </Link>
        </p>
      </div>
    </main>
  );
}
