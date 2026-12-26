import ResetPassClient from "./resetpass-client";
import { isAuthEmailConfigured } from "@/lib/auth-email";

export default function ResetPassPage() {
  const enabled =
    isAuthEmailConfigured() && Boolean(process.env.NEXT_PUBLIC_APP_URL);
  if (!enabled) {
    return (
      <main className="pq6-account-page">
        <section className="pq6-account-card">
          <h1>Şifre Sıfırlama</h1>
          <p>
            Şifre sıfırlama özelliği, bağlantı entegrasyonu tamamlandığında
            kullanıma açılacaktır.
          </p>
        </section>
      </main>
    );
  }
  return <ResetPassClient />;
}
