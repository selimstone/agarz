"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Listing = {
  id: string;
  name: string;
  imageUrl: string;
  priceGold: number;
  ownerUserId: string;
  sellerName: string;
  createdAt: string;
};
type OwnedSkin = {
  id: string;
  name: string;
  imageUrl: string;
  visibility: string;
  moderationStatus: string;
  priceGold: number;
  createdAt: string;
};
type LedgerEntry = {
  id: string;
  currency: string;
  entryType: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
};

export default function MarketClient() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [owned, setOwned] = useState<OwnedSkin[]>([]);
  const [equippedSkinId, setEquippedSkinId] = useState<string | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [gold, setGold] = useState(0);
  const [bonusGold, setBonusGold] = useState(0);
  const [name, setName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [priceGold, setPriceGold] = useState("100");
  const [message, setMessage] = useState("Market yükleniyor...");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [canManageCatalog, setCanManageCatalog] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [marketResponse, walletResponse, skinsResponse] = await Promise.all(
        [
          fetch("/api/market/skins", { cache: "no-store" }),
          fetch("/api/wallet", { cache: "no-store" }),
          fetch("/api/skins", { cache: "no-store" }),
        ],
      );
      if (walletResponse.status === 401 || skinsResponse.status === 401) {
        setSignedIn(false);
        setListings([]);
        setOwned([]);
        setLedger([]);
        setMessage("Skin galerisi ve envanterin için hesabına giriş yap.");
        return;
      }
      const [marketData, walletData, skinsData] = await Promise.all([
        marketResponse.json().catch(() => null),
        walletResponse.json().catch(() => null),
        skinsResponse.json().catch(() => null),
      ]);
      if (!marketResponse.ok)
        throw new Error(marketData?.error ?? "Market yüklenemedi.");
      if (!walletResponse.ok)
        throw new Error(walletData?.error ?? "Cüzdan yüklenemedi.");
      if (!skinsResponse.ok)
        throw new Error(skinsData?.error ?? "Skin listen yüklenemedi.");
      setSignedIn(true);
      setListings(marketData.listings ?? []);
      setGold(walletData.balance?.gold ?? 0);
      setBonusGold(walletData.balance?.bonusGold ?? 0);
      setLedger(walletData.ledger ?? []);
      setOwned(skinsData.skins ?? []);
      setCanManageCatalog(Boolean(skinsData.canManageCatalog));
      setEquippedSkinId(skinsData.equippedSkinId ?? null);
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Market bilgileri alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submitListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("Skin moderasyon kuyruğuna gönderiliyor...");
    try {
      const response = await fetch("/api/skins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, imageUrl, priceGold: Number(priceGold) }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Skin listelenemedi.");
      setName("");
      setImageUrl("");
      setPriceGold("100");
      setMessage(
        "Skin incelemeye gönderildi. Onaylandığında markette listelenecek.",
      );
      await refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Skin gönderilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleEquip(skin: OwnedSkin) {
    setBusyId(skin.id);
    try {
      const response = await fetch(
        equippedSkinId === skin.id
          ? `/api/skins/${skin.id}/equip`
          : `/api/skins/${skin.id}/equip`,
        { method: equippedSkinId === skin.id ? "DELETE" : "PATCH" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Skin durumu güncellenemedi.");
      setEquippedSkinId(data.equippedSkinId ?? null);
      setMessage(
        data.equippedSkinId
          ? skin.name + " kuşanıldı. Arenaya yeniden bağlandığında görünür."
          : "Skin çıkarıldı.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Skin durumu güncellenemedi.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function purchase(listing: Listing) {
    setBusyId(listing.id);
    setMessage(listing.name + " satın alınıyor...");
    try {
      const response = await fetch(`/api/market/skins/${listing.id}/purchase`, {
        method: "POST",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Satın alma başarısız.");
      setMessage(
        `${data.skinName} satın alındı. Yeni bakiyen: ${data.balance.toLocaleString("tr-TR")} Gold.`,
      );
      await refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Satın alma başarısız.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="market-shell">
      <header className="market-topbar">
        <Link href="/" className="market-brand">
          <span>A</span> AGARZ <small>MARKET</small>
        </Link>
        <nav>
          <Link href="/play">Arena</Link>
          <Link href="/teams">Teams</Link>
          <Link href="/account">Hesap</Link>
          <Link href="/">Ana sayfa</Link>
        </nav>
      </header>
      <section className="market-hero">
        <p className="market-kicker">PLAYER ECONOMY</p>
        <h1>Skin Market</h1>
        <p>
          Topluluk tasarımlarını keşfet, Gold ile satın al ve kendi tasarımını
          incelemeye gönder.
        </p>
        <div className="market-hero-links">
          <span>Gold yalnızca yöneticiler tarafından eklenir</span>
          <Link href="/profile">Oyuncu profili ↗</Link>
        </div>
        {signedIn && (
          <div className="market-wallet">
            <span>
              Gold bakiyesi <strong>{gold.toLocaleString("tr-TR")}</strong>
            </span>
            <span>
              Bonus Gold <strong>{bonusGold.toLocaleString("tr-TR")}</strong>
            </span>
          </div>
        )}
      </section>
      {message && (
        <p className="market-message" role="status">
          {message}
          {!signedIn && <Link href="/account">Giriş yap →</Link>}
        </p>
      )}
      {signedIn && (
        <>
          <section className="market-listings">
            <div className="market-section-heading">
              <div>
                <h2>Öne çıkan skinler</h2>
                <p>
                  Yalnızca moderasyon tarafından onaylanan ilanlar gösterilir.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={loading}
              >
                Yenile
              </button>
            </div>
            <div className="market-grid">
              {listings.map((item) => (
                <article className="market-card" key={item.id}>
                  <img src={item.imageUrl} alt={item.name} loading="lazy" />
                  <div className="market-card-body">
                    <div>
                      <h3>{item.name}</h3>
                      <span>Resmî AGARZ kataloğu</span>
                    </div>
                    <strong>{item.priceGold.toLocaleString("tr-TR")} G</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => void purchase(item)}
                    disabled={busyId === item.id || loading}
                  >
                    {busyId === item.id ? "İşleniyor..." : "Gold ile edin"}
                  </button>
                </article>
              ))}
              {!listings.length && !loading && (
                <p className="market-empty">
                  Henüz onaylanmış ilan bulunmuyor. Kendi skinini
                  listeleyebilirsin.
                </p>
              )}
            </div>
          </section>
          <section className="market-lower">
            <div className="market-panel">
              <h2>Resmî skin kataloğu</h2>
              <p>
                Görsel adresi HTTPS olmalı. Her ilan moderasyon incelemesine
                alınır.
              </p>
              {canManageCatalog && (
                <form onSubmit={submitListing}>
                  <label htmlFor="skin-name">Skin adı</label>
                  <input
                    id="skin-name"
                    minLength={2}
                    maxLength={48}
                    required
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Örn. Neon Orbit"
                  />
                  <label htmlFor="skin-image">HTTPS görsel URL</label>
                  <input
                    id="skin-image"
                    type="url"
                    required
                    value={imageUrl}
                    onChange={(event) => setImageUrl(event.target.value)}
                    placeholder="https://..."
                  />
                  <label htmlFor="skin-price">Gold bedeli</label>
                  <input
                    id="skin-price"
                    type="number"
                    min="1"
                    max="1000000"
                    required
                    value={priceGold}
                    onChange={(event) => setPriceGold(event.target.value)}
                  />
                  <button type="submit" disabled={saving}>
                    {saving ? "Kaydediliyor..." : "Kataloğa gönder"}
                  </button>
                </form>
              )}
              <div className="market-owned">
                <h3>Skin envanterim</h3>
                {owned.map((skin) => (
                  <div key={skin.id}>
                    <span>
                      {skin.name}
                      <small>
                        {skin.moderationStatus === "pending"
                          ? "İncelemede"
                          : skin.moderationStatus === "approved"
                            ? "Onaylandı"
                            : "Reddedildi"}{" "}
                        · {skin.priceGold} G
                      </small>
                    </span>
                    {skin.moderationStatus === "approved" && (
                      <button
                        type="button"
                        onClick={() => void toggleEquip(skin)}
                        disabled={busyId === skin.id}
                      >
                        {equippedSkinId === skin.id
                          ? "Kuşanıldı · Çıkar"
                          : "Kuşan"}
                      </button>
                    )}
                  </div>
                ))}
                {!owned.length && <small>Henüz skin listen yok.</small>}
              </div>
            </div>
            <div className="market-panel">
              <h2>Cüzdan hareketleri</h2>
              <p>Gold giriş ve çıkışlarının son 30 kaydı.</p>
              <div className="market-ledger">
                {ledger.map((entry) => (
                  <div key={entry.id}>
                    <div>
                      <strong>{entry.reason}</strong>
                      <small>
                        {new Date(entry.createdAt).toLocaleString("tr-TR")}
                      </small>
                    </div>
                    <b
                      className={
                        entry.entryType === "debit" ? "negative" : "positive"
                      }
                    >
                      {entry.entryType === "debit" ? "−" : "+"}
                      {entry.amount.toLocaleString("tr-TR")} G
                    </b>
                  </div>
                ))}
                {!ledger.length && <p>Henüz cüzdan hareketi yok.</p>}
              </div>
            </div>
          </section>
        </>
      )}
      <footer className="market-footer">
        AGARZ · Oyun içi skin galerisi · Gerçek para ödemesi bulunmaz.
      </footer>
    </main>
  );
}
