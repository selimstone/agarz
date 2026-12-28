"use client";

import { useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";

type MessageKind = "error" | "success" | "";

export default function RegisterClient() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<MessageKind>("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setMessageKind("");

    if (password !== confirm) {
      setMessage("Girdiğin şifreler eşleşmiyor.");
      setMessageKind("error");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "Hesap oluşturulamadı.");
      }
      setMessage(
        data?.message ??
          "Hesabın oluşturuldu. Giriş yapmadan önce e-posta adresini doğrula.",
      );
      setMessageKind("success");
      setPassword("");
      setConfirm("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Kayıt başarısız.");
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="agarz-auth-page">
      <div className="agarz-auth-content">
        <header className="agarz-auth-heading">
          <h1 className="agarz-auth-title">Kayıt Ol</h1>
        </header>

        <section
          className="agarz-auth-panel"
          aria-label="AGARZ hesap kayıt formu"
        >
          <form className="agarz-auth-form" onSubmit={submit}>
            <label className="agarz-auth-field" htmlFor="register-email">
              <span className="agarz-auth-label">E-posta adresi</span>
              <input
                className="agarz-auth-input"
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="ornek@eposta.com"
                maxLength={320}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>

            <div className="agarz-auth-field">
              <label className="agarz-auth-label" htmlFor="register-password">
                Şifre
              </label>
              <div className="agarz-auth-password-wrap">
                <input
                  className="agarz-auth-input"
                  id="register-password"
                  name="password"
                  type={passwordVisible ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Şifreni oluştur"
                  minLength={10}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  className="agarz-auth-password-toggle"
                  type="button"
                  onClick={() => setPasswordVisible((visible) => !visible)}
                  aria-label={passwordVisible ? "Şifreyi gizle" : "Şifreyi göster"}
                  aria-pressed={passwordVisible}
                >
                  {passwordVisible ? "Gizle" : "Göster"}
                </button>
              </div>
              <p className="agarz-auth-help">
                Şifren en az 10, en fazla 128 karakter olmalıdır.
              </p>
            </div>

            <div className="agarz-auth-field">
              <label className="agarz-auth-label" htmlFor="register-confirm">
                Şifre tekrar
              </label>
              <div className="agarz-auth-password-wrap">
                <input
                  className="agarz-auth-input"
                  id="register-confirm"
                  name="confirm-password"
                  type={confirmVisible ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Şifreni tekrar gir"
                  minLength={10}
                  maxLength={128}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  required
                />
                <button
                  className="agarz-auth-password-toggle"
                  type="button"
                  onClick={() => setConfirmVisible((visible) => !visible)}
                  aria-label={
                    confirmVisible ? "Şifreyi gizle" : "Şifreyi göster"
                  }
                  aria-pressed={confirmVisible}
                >
                  {confirmVisible ? "Gizle" : "Göster"}
                </button>
              </div>
            </div>

            <button
              className="agarz-auth-submit"
              type="submit"
              disabled={busy}
            >
              {busy ? "Hesap oluşturuluyor..." : "Hesap oluştur"}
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
            Zaten hesabın var mı? <Link href="/account">Giriş yap</Link>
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
