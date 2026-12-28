"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";
import { useRouter } from "next/navigation";

type MessageKind = "error" | "success" | "";

export default function ResetPasswordClient() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [status, setStatus] = useState(
    "Sıfırlama bağlantısı kontrol ediliyor...",
  );
  const [statusKind, setStatusKind] = useState<MessageKind>("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const value =
      new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(value);
    if (value.length < 32) {
      setStatus("Sıfırlama bağlantısı eksik veya geçersiz.");
      setStatusKind("error");
    } else {
      setStatus("");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    setStatusKind("");

    if (password !== confirm) {
      setStatus("Girdiğin şifreler eşleşmiyor.");
      setStatusKind("error");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "Şifre güncellenemedi.");
      }
      setStatus(
        data?.message ?? "Şifren güncellendi. Güvenlik için yeniden giriş yap.",
      );
      setStatusKind("success");
      setPassword("");
      setConfirm("");
      window.setTimeout(() => router.push("/account"), 1_200);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Şifre güncellenemedi.",
      );
      setStatusKind("error");
    } finally {
      setLoading(false);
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
          aria-label="AGARZ yeni şifre formu"
        >
          <form className="agarz-auth-form" onSubmit={submit}>
            <div className="agarz-auth-field">
              <label className="agarz-auth-label" htmlFor="reset-new-password">
                Yeni şifre
              </label>
              <div className="agarz-auth-password-wrap">
                <input
                  className="agarz-auth-input"
                  id="reset-new-password"
                  type={passwordVisible ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={10}
                  maxLength={128}
                  autoComplete="new-password"
                  placeholder="En az 10 karakter"
                  required
                  disabled={token.length < 32 || loading}
                />
                <button
                  className="agarz-auth-password-toggle"
                  type="button"
                  onClick={() => setPasswordVisible((visible) => !visible)}
                  aria-label={
                    passwordVisible ? "Şifreyi gizle" : "Şifreyi göster"
                  }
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
              <label
                className="agarz-auth-label"
                htmlFor="reset-confirm-password"
              >
                Yeni şifre tekrar
              </label>
              <div className="agarz-auth-password-wrap">
                <input
                  className="agarz-auth-input"
                  id="reset-confirm-password"
                  type={confirmVisible ? "text" : "password"}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  minLength={10}
                  maxLength={128}
                  autoComplete="new-password"
                  placeholder="Şifreni tekrar gir"
                  required
                  disabled={token.length < 32 || loading}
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
              disabled={loading || token.length < 32}
            >
              {loading ? "Güncelleniyor..." : "Şifreyi güncelle"}
            </button>
          </form>

          {status && (
            <p
              className={`agarz-auth-status ${statusKind ? `is-${statusKind}` : ""}`}
              role="status"
              aria-live="polite"
            >
              {status}
            </p>
          )}

          <hr className="agarz-auth-divider" />

          <p className="agarz-auth-prompt">
            <Link href="/account">Giriş ekranına dön</Link>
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
