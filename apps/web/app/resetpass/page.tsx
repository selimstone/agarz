import Link from "@/lib/localized-link";
import ResetPassClient from "./resetpass-client";
import { isAuthEmailConfigured } from "@/lib/auth-email";

export default function ResetPassPage() {
  const enabled =
    isAuthEmailConfigured() && Boolean(process.env.NEXT_PUBLIC_APP_URL);

  if (!enabled) {
    return (
      <main className="agarz-auth-page">
        <div className="agarz-auth-content">
          <header className="agarz-auth-heading">
            <h1 className="agarz-auth-title">Şifre Sıfırla</h1>
          </header>
          <section className="agarz-auth-panel">
            <p className="agarz-auth-status is-error" role="status">
              Şifre sıfırlama e-posta servisi şu anda yapılandırılmamış.
            </p>
            <p className="agarz-auth-prompt">
              <Link href="/account">Giriş ekranına dön</Link>
            </p>
          </section>
        </div>
      </main>
    );
  }

  return <ResetPassClient />;
}
