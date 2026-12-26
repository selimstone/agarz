"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type PageKind = "hall" | "players" | "records" | "how" | "updates" | "names";

const navigation = [
  ["/", "Ana Sayfa"],
  ["/halloffame", "Onur Tablosu"],
  ["/bestplayers", "En İyi Oyuncular"],
  ["/lastrecords", "Son Rekorlar"],
  ["/howtoplay", "Nasıl Oynanır"],
  ["/lastupdates", "Son Güncellemeler"],
  ["/isimara", "İsim Ara"],
] as const;

const copy: Record<
  PageKind,
  { title: string; subtitle: string; label: string }
> = {
  hall: {
    title: "Onur Tablosu",
    subtitle:
      "FFA sunucularındaki son kazananlar, rekor sahipleri ve maç süreleri.",
    label: "SUNUCU DURUMU",
  },
  players: {
    title: "En İyi Oyuncular",
    subtitle: "Galibiyet sayılarına göre sıralanan oyuncular.",
    label: "OYUNCU SIRALAMASI",
  },
  records: {
    title: "Son Rekorlar",
    subtitle: "FFA odalarında kaydedilen en yüksek skorlar.",
    label: "KAYITLI REKORLAR",
  },
  how: {
    title: "Nasıl Oynanır?",
    subtitle: "Kontrolleri öğren, doğru zamanda bölün ve arenada hayatta kal.",
    label: "OYUN REHBERİ",
  },
  updates: {
    title: "Son Güncellemeler",
    subtitle: "Oyun ve topluluk platformundaki yenilikler.",
    label: "GÜNCELLEME GEÇMİŞİ",
  },
  names: {
    title: "İsim Ara",
    subtitle: "Bir oyuncu adının kayıtlı olup olmadığını kontrol et.",
    label: "İSİM SORGULAMA",
  },
};

type SiteUpdate = {
  id: string;
  title: string;
  content: string;
  publishedAt: string;
};
type HallEntry = {
  roomId: string;
  lastWinner: { playerName: string; membershipNumber: number | null } | null;
  recordHolder: {
    name: string;
    membershipNumber: number | null;
    score: number;
    avatarUrl: string | null;
  } | null;
  remainingSeconds: number | null;
};

type NameSearchResult = {
  name: string;
  available: boolean;
  reserved: boolean;
  ownedByMe: boolean;
  ownerMembershipNumber?: number | null;
  priceGold: number;
};

export default function SitePage({ kind }: { kind: PageKind }) {
  const page = copy[kind];
  const [term, setTerm] = useState("");
  const [message, setMessage] = useState("");
  const [nameResult, setNameResult] = useState<NameSearchResult | null>(null);
  const [nameBusy, setNameBusy] = useState(false);
  const [updates, setUpdates] = useState<SiteUpdate[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [updatesError, setUpdatesError] = useState("");
  const [hallRows, setHallRows] = useState<HallEntry[]>([]);
  const [hallLoading, setHallLoading] = useState(false);
  const [hallError, setHallError] = useState("");

  useEffect(() => {
    if (kind !== "hall") return;
    let active = true;
    setHallLoading(true);
    Promise.all([
      fetch("/api/halloffame", { cache: "no-store" }),
      fetch("/api/game-status", { cache: "no-store" }),
    ])
      .then(async ([hallResponse, statusResponse]) => {
        const hallData = await hallResponse.json().catch(() => null);
        const statusData = await statusResponse.json().catch(() => null);
        if (!hallResponse.ok)
          throw new Error(hallData?.error ?? "Onur tablosu alınamadı.");
        const timers = new Map<string, number>(
          (statusData?.roomStats ?? [])
            .filter(
              (room: { roomId?: string; remainingSeconds?: number | null }) =>
                typeof room.roomId === "string" &&
                typeof room.remainingSeconds === "number",
            )
            .map((room: { roomId: string; remainingSeconds: number }) => [
              room.roomId,
              room.remainingSeconds,
            ]),
        );
        if (active)
          setHallRows(
            (hallData?.servers ?? []).map((row: HallEntry) => ({
              ...row,
              remainingSeconds: timers.get(row.roomId) ?? null,
            })),
          );
      })
      .catch((error) => {
        if (active)
          setHallError(
            error instanceof Error ? error.message : "Onur tablosu alınamadı.",
          );
      })
      .finally(() => {
        if (active) setHallLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kind]);

  useEffect(() => {
    if (kind !== "updates") return;
    let active = true;
    const loadUpdates = async () => {
      try {
        const response = await fetch("/api/updates", { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Güncellemeler alınamadı.");
        if (active) {
          setUpdates(data.updates ?? []);
          setUpdatesError("");
        }
      } catch (error) {
        if (active)
          setUpdatesError(
            error instanceof Error ? error.message : "Güncellemeler alınamadı.",
          );
      } finally {
        if (active) setUpdatesLoading(false);
      }
    };
    setUpdatesLoading(true);
    void loadUpdates();
    const refreshTimer = window.setInterval(() => void loadUpdates(), 30_000);
    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, [kind]);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requestedName = term.trim().normalize("NFKC");
    if (requestedName.length < 3) {
      setMessage("Arama için en az 3 karakter gir.");
      setNameResult(null);
      return;
    }
    setNameBusy(true);
    setMessage("");
    try {
      const response = await fetch(
        "/api/names?q=" + encodeURIComponent(requestedName),
        { cache: "no-store" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "İsim sorgulanamadı.");
      setNameResult(data as NameSearchResult);
      setMessage(
        data.ownedByMe
          ? "Bu isim zaten hesabına ait."
          : data.reserved
            ? "Bu isim sistem tarafından korunuyor."
            : data.available
              ? "Bu isim kayıtlı değil. Kaydetmek için profilinizden isim sahipliği işlemini gerçekleştirebilirsiniz."
              : "Bu isim başka bir oyuncuya ait.",
      );
    } catch (error) {
      setNameResult(null);
      setMessage(
        error instanceof Error ? error.message : "İsim sorgulanamadı.",
      );
    } finally {
      setNameBusy(false);
    }
  }

  async function purchaseName() {
    if (!nameResult?.available) return;
    setNameBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/names", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nameResult.name }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "İsim satın alınamadı.");
      setNameResult({ ...nameResult, available: false, ownedByMe: true });
      setMessage(nameResult.name + " artık hesabına ait. Profilinde etkin.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "İsim satın alınamadı.",
      );
    } finally {
      setNameBusy(false);
    }
  }
  return (
    <main className="site-page">
      <header className="site-header">
        <Link href="/" className="site-brand">
          AGARZ
        </Link>
        <nav>
          {navigation.slice(1, 6).map(([href, label]) => (
            <Link href={href} key={href}>
              {label}
            </Link>
          ))}
        </nav>
        <Link className="site-account-link" href="/?auth=login">
          Hesap
        </Link>
      </header>
      <div className="site-page-inner">
        <div className="site-breadcrumb">
          <Link href="/">Ana Sayfa</Link>
          <span>/</span>
          {page.title}
        </div>
        <section className="site-page-heading">
          <span>{page.label}</span>
          <h1>{page.title}</h1>
          <p>{page.subtitle}</p>
        </section>
        {kind === "how" ? (
          <section className="site-guide-grid">
            {[
              [
                "01",
                "Hareket",
                "Farenizi hareket ettirerek hücrenizi yönlendirin.",
              ],
              [
                "SPACE",
                "Bölün",
                "Space tuşuna basarak hücrenizi parçalara ayırın.",
              ],
              [
                "W / E / R",
                "Yem atın",
                "W, E ve R tuşlarıyla oyun içi yem atma hareketlerini kullanın.",
              ],
              [
                "A / S",
                "Gold kullanın",
                "Oyun içi Gold bakiyenizle A ve S tuşlarından skor takviyesi kullanın.",
              ],
              [
                "STRATEJİ",
                "Hayatta kalın",
                "Küçük hücreleri yiyin, büyük hücrelerden kaçın ve dikenleri dikkatli kullanın.",
              ],
              [
                "1 / Q / 2",
                "İzleme modu",
                "İzleme sırasında farklı oyuncu ve kamera görünümleri arasında geçiş yapın.",
              ],
            ].map(([key, title, description]) => (
              <article key={key}>
                <kbd>{key}</kbd>
                <h2>{title}</h2>
                <p>{description}</p>
              </article>
            ))}
            <div className="site-info-note">
              E, basılı tutulduğunda sürekli yem atar; R daha hızlı aralıklarla
              atım yapar. A ve S Gold karşılığında kütle takviyesi kullanır.
            </div>
          </section>
        ) : kind === "names" ? (
          <section className="site-content-card">
            <form className="site-search-form" onSubmit={search}>
              <label htmlFor="name-search">Oyuncu adı</label>
              <div>
                <input
                  id="name-search"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  maxLength={24}
                  placeholder="Kontrol etmek istediğin ismi yaz"
                />
                <button type="submit" disabled={nameBusy}>
                  {nameBusy ? "Sorgulanıyor..." : "İsim Ara"}
                </button>
              </div>
            </form>
            {message && (
              <p className="site-info-note" role="status">
                {message}
              </p>
            )}
            {nameResult && (
              <div className="site-info-note">
                <strong>{nameResult.name}</strong>
                <p>
                  {nameResult.ownedByMe
                    ? "Bu isim hesabına kayıtlı."
                    : nameResult.reserved
                      ? "Sistem tarafından ayrılmış isim."
                      : nameResult.available
                        ? "Satın alma bedeli: " +
                          nameResult.priceGold.toLocaleString("tr-TR") +
                          " Gold"
                        : "İsim daha önce satın alınmış."}
                </p>
                {nameResult.available && (
                  <button
                    type="button"
                    onClick={() => void purchaseName()}
                    disabled={nameBusy}
                  >
                    {nameBusy ? "İşleniyor..." : "Gold ile satın al"}
                  </button>
                )}
                {nameResult.ownerMembershipNumber && !nameResult.reserved && (
                  <p>
                    <Link href={"/home/" + nameResult.ownerMembershipNumber}>
                      Sahibinin profiline git
                    </Link>
                  </p>
                )}
                {nameResult.available && (
                  <p className="site-muted">
                    Kaydetmek için profilinden isim sahipliği işlemini
                    kullanabilirsin.
                  </p>
                )}
              </div>
            )}
            <p className="site-muted">
              Satın alınan isimler hesabınla kalıcı olarak eşleştirilir ve FFA
              sunucularında da sahiplik kontrolünden geçirilir.
            </p>
          </section>
        ) : kind === "updates" ? (
          <section className="site-content-card">
            {updatesLoading && (
              <p className="site-info-note">Güncellemeler yükleniyor...</p>
            )}
            {updatesError && (
              <p className="site-info-note" role="alert">
                {updatesError}
              </p>
            )}
            {!updatesLoading && !updatesError && updates.length === 0 && (
              <p className="site-info-note">
                Henüz yayınlanmış güncelleme bulunmuyor.
              </p>
            )}
            <div className="pq6-update-list">
              {updates.map((update) => (
                <article className="site-update" key={update.id}>
                  <time>
                    {new Date(update.publishedAt).toLocaleDateString("tr-TR")}
                  </time>
                  <h2>{update.title}</h2>
                  <p>{update.content}</p>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <section className="site-content-card">
            <div className="site-table-head">
              {(kind === "hall"
                ? ["FFA", "Son Kazanan", "Rekor Sahibi", "Kalan Süre"]
                : kind === "players"
                  ? ["Sıra", "Oyuncu", "Galibiyet", "Profil"]
                  : ["FFA", "Oyuncu", "Skor", "Tarih"]
              ).map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
            {kind === "hall" ? (
              <div className="site-server-rows">
                {hallLoading && (
                  <p className="site-info-note">
                    Sunucu kayıtları yükleniyor...
                  </p>
                )}
                {hallError && (
                  <p className="site-info-note" role="alert">
                    {hallError}
                  </p>
                )}
                {hallRows.map((row) => (
                  <div className="site-server-row" key={row.roomId}>
                    <strong>{row.roomId.toUpperCase()}</strong>
                    <span>
                      {row.lastWinner ? (
                        row.lastWinner.membershipNumber ? (
                          <Link
                            href={"/home/" + row.lastWinner.membershipNumber}
                          >
                            {row.lastWinner.playerName}
                          </Link>
                        ) : (
                          row.lastWinner.playerName
                        )
                      ) : (
                        "—"
                      )}
                    </span>
                    <span>
                      {row.recordHolder ? (
                        row.recordHolder.membershipNumber ? (
                          <Link
                            href={"/home/" + row.recordHolder.membershipNumber}
                          >
                            {row.recordHolder.name}
                          </Link>
                        ) : (
                          row.recordHolder.name
                        )
                      ) : (
                        "—"
                      )}
                    </span>
                    <span>
                      {row.remainingSeconds === null
                        ? "—"
                        : String(
                            Math.floor(row.remainingSeconds / 60),
                          ).padStart(2, "0") +
                          ":" +
                          String(row.remainingSeconds % 60).padStart(2, "0")}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="site-empty-state">
                <strong>Veri bağlantısı bekleniyor</strong>
                <p>
                  Bu sayfanın arayüzü hazır. Canlı sıralama, galibiyet, skor ve
                  tarih bilgileri veritabanı entegrasyonu aşamasında bağlanacak.
                </p>
              </div>
            )}
          </section>
        )}
        <div className="site-page-links">
          {navigation.map(([href, label]) => (
            <Link href={href} key={href}>
              {label} ↗
            </Link>
          ))}
        </div>
      </div>
      <footer className="site-footer">
        <span>© 2026 AGARZ</span>
        <span>Oyun ve topluluk platformu</span>
        <Link href="/?auth=login">Giriş / Kayıt</Link>
      </footer>
    </main>
  );
}
