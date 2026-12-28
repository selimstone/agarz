"use client";

import Link from "@/lib/localized-link";

type ProfileStatusPageProps = {
  kind: "private" | "not-found";
};

export default function ProfileStatusPage({ kind }: ProfileStatusPageProps) {
  const isPrivate = kind === "private";

  function goBack() {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.assign("/");
    }
  }

  return (
    <main className="agarz-profile-status-page">
      <header className="agarz-profile-status-header">
        <Link
          className="agarz-profile-status-brand"
          href="/"
          aria-label="AGARZ ana sayfa"
        >
          <span className="agarz-profile-status-brand-mark" aria-hidden="true">
            A
          </span>
          <span>AGARZ</span>
        </Link>
      </header>

      <section className="agarz-profile-status-main">
        <div
          className="agarz-profile-status-card"
          aria-labelledby="agarz-profile-status-title"
        >
          <div className="agarz-profile-status-icon" aria-hidden="true">
            {isPrivate ? (
              <svg viewBox="0 0 24 24">
                <rect x="4" y="10" width="16" height="11" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                <path d="M12 14v3" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24">
                <circle cx="10.8" cy="10.8" r="6.8" />
                <path d="m16 16 4.5 4.5" />
                <path d="M8.5 8.5 13 13M13 8.5 8.5 13" />
              </svg>
            )}
          </div>
          <p className="agarz-profile-status-eyebrow">
            {isPrivate ? "OYUNCU PROFİLİ" : "404 · OYUNCU PROFİLİ"}
          </p>
          <h1 id="agarz-profile-status-title">
            {isPrivate
              ? "Bu oyuncunun profili gizlenmiştir."
              : "Böyle bir oyuncu bulunamadı."}
          </h1>
          <p className="agarz-profile-status-description">
            {isPrivate
              ? "Oyuncu, profil bilgilerinin diğer kullanıcılar tarafından görüntülenmesini kapatmıştır."
              : "Girdiğin oyuncu ID'si hatalı olabilir veya bu oyuncuya ait bir profil bulunmuyor."}
          </p>
          <div className="agarz-profile-status-actions">
            <button
              className="agarz-profile-status-button"
              type="button"
              onClick={goBack}
            >
              Geri dön
            </button>
            <Link className="agarz-profile-status-button is-primary" href="/">
              Ana sayfaya dön
            </Link>
          </div>
        </div>
      </section>

      <footer className="agarz-profile-status-footer">AGARZ</footer>
    </main>
  );
}
