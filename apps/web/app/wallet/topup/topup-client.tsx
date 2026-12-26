"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type GoldPackage = {
  id: string;
  name: string;
  gold: number;
  price: string;
  currency: string;
};

export default function GoldTopupClient() {
  const [packages, setPackages] = useState<GoldPackage[]>([]);
  const [selectedPackage, setSelectedPackage] = useState("");
  const [paymentConfigured, setPaymentConfigured] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [identityNumber, setIdentityNumber] = useState("");
  const [gsmNumber, setGsmNumber] = useState("+90");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("Gold paketleri yükleniyor...");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/wallet/packages", {
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Paketler alınamadı.");
      setPackages(data.packages ?? []);
      setPaymentConfigured(Boolean(data.paymentConfigured));
      setSelectedPackage((current) => current || data.packages?.[0]?.id || "");
      setMessage(
        data.packages?.length
          ? ""
          : "Henüz Gold paketi fiyatlandırılmamış. Yönetici GOLD_PACKAGES_JSON yapılandırmasını eklemeli.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Gold paketleri alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function startCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("Güvenli ödeme sayfası hazırlanıyor...");
    try {
      const response = await fetch("/api/payments/iyzico/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bundleId: selectedPackage,
          firstName,
          lastName,
          identityNumber,
          gsmNumber,
          address,
          city,
          ...(zipCode.trim() ? { zipCode: zipCode.trim() } : {}),
        }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Ödeme oturumu başlatılamadı.");
      if (
        typeof data.paymentPageUrl !== "string" ||
        !data.paymentPageUrl.startsWith("https://")
      ) {
        throw new Error("iyzico güvenli ödeme adresi geçersiz.");
      }
      window.location.assign(data.paymentPageUrl);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ödeme başlatılamadı.",
      );
      setSubmitting(false);
    }
  }

  const selected = packages.find((item) => item.id === selectedPackage);

  return (
    <main className="agarz-topup">
      <header className="account-nav">
        <Link href="/" className="agarz-logo">
          <span>A</span>
          <strong>AGARZ</strong>
          <small>GOLD WALLET</small>
        </Link>
        <nav>
          <Link href="/profile">Profile</Link>
          <Link href="/market">Skin Market</Link>
          <Link href="/play">Arena</Link>
        </nav>
      </header>
      <section className="topup-layout">
        <div className="topup-intro">
          <p className="agarz-eyebrow">SECURE CHECKOUT · IYZICO</p>
          <h1>Gold yükle</h1>
          <p>
            Ödeme, iyzico’nun barındırılan güvenli Checkout Form sayfasında
            tamamlanır. Kart verileri AGARZ sunucusunda işlenmez veya saklanmaz.
          </p>
          <div className="topup-safety">
            <strong>Güvenli ödeme</strong>
            <span>
              Ödeme tamamlandığında Gold yalnızca iyzico sunucu doğrulaması ve
              fraud onayı sonrası cüzdanına eklenir.
            </span>
          </div>
          <Link href="/market">Gold ile skin satın al ↗</Link>
        </div>
        <section className="topup-card">
          <h2>Gold paketini seç</h2>
          {packages.length > 0 && (
            <form onSubmit={startCheckout}>
              <div className="topup-packages">
                {packages.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={selectedPackage === item.id ? "active" : ""}
                    onClick={() => setSelectedPackage(item.id)}
                  >
                    <strong>{item.gold.toLocaleString("tr-TR")} G</strong>
                    <span>{item.name}</span>
                    <b>{item.price} ₺</b>
                  </button>
                ))}
              </div>
              <div className="topup-total">
                <span>Seçilen paket</span>
                <strong>
                  {selected?.gold.toLocaleString("tr-TR") ?? 0} Gold ·{" "}
                  {selected?.price ?? "—"} ₺
                </strong>
              </div>
              <div className="topup-form-grid">
                <label>
                  Ad
                  <input
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    minLength={2}
                    maxLength={80}
                    required
                  />
                </label>
                <label>
                  Soyad
                  <input
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    minLength={2}
                    maxLength={80}
                    required
                  />
                </label>
                <label>
                  T.C. kimlik numarası
                  <input
                    inputMode="numeric"
                    value={identityNumber}
                    onChange={(event) =>
                      setIdentityNumber(
                        event.target.value.replace(/\D/g, "").slice(0, 11),
                      )
                    }
                    pattern="[0-9]{11}"
                    minLength={11}
                    maxLength={11}
                    required
                  />
                </label>
                <label>
                  Telefon (+90)
                  <input
                    inputMode="tel"
                    value={gsmNumber}
                    onChange={(event) =>
                      setGsmNumber(
                        event.target.value.replace(/[^0-9+]/g, "").slice(0, 13),
                      )
                    }
                    pattern="\+90[0-9]{10}"
                    maxLength={13}
                    required
                  />
                </label>
                <label className="topup-full">
                  Fatura adresi
                  <textarea
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    minLength={10}
                    maxLength={500}
                    required
                    rows={3}
                  />
                </label>
                <label>
                  Şehir
                  <input
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    minLength={2}
                    maxLength={80}
                    required
                  />
                </label>
                <label>
                  Posta kodu
                  <input
                    value={zipCode}
                    onChange={(event) => setZipCode(event.target.value)}
                    maxLength={16}
                  />
                </label>
              </div>
              <p className="topup-privacy">
                Kimlik ve fatura alanları ödeme başlatmak için iyzico’ya
                iletilir; AGARZ tarafından ödeme kaydına yazılmaz. Gold dijital
                içeriktir.
              </p>
              <button
                className="topup-pay-button"
                type="submit"
                disabled={submitting || loading || !paymentConfigured}
              >
                {submitting
                  ? "Yönlendiriliyor..."
                  : "iyzico ile güvenli ödemeye geç"}
              </button>
              {!paymentConfigured && (
                <p className="topup-config-warning">
                  Ödeme sağlayıcı erişimi henüz yapılandırılmadı. Gerçek ödeme
                  başlatılmayacak.
                </p>
              )}
            </form>
          )}
          {message && (
            <p className="topup-message" role="status">
              {message}
            </p>
          )}
          {loading && (
            <button type="button" onClick={() => void refresh()}>
              Yenile
            </button>
          )}
        </section>
      </section>
      <footer className="market-footer">
        AGARZ REPLICA · Gold wallet · Payment processed by iyzico
      </footer>
    </main>
  );
}
