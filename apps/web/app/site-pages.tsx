"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";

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
    label: "FFA ONUR TABLOSU",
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
  version: string | null;
  content: string;
  publishedAt: string;
};
type HallPerson = {
  playerName: string;
  membershipNumber: number | null;
  score: number;
};

type HallRecord = {
  playerName: string;
  membershipNumber: number | null;
  score: number;
  skinUrl: string | null;
};

type HallEntry = {
  roomId: string;
  lastWinner: HallPerson | null;
  recordHolder: HallRecord | null;
  remainingSeconds: number | null;
};

type NameSearchResult = {
  name: string;
  available: boolean;
  reserved: boolean;
  ownedByMe: boolean;
  ownerMembershipNumber?: number | null;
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
  const [globalRecord, setGlobalRecord] = useState<HallRecord | null>(null);
  const [hallError, setHallError] = useState("");
  const [hallSyncedAt, setHallSyncedAt] = useState(0);
  const [countdownNow, setCountdownNow] = useState(0);

  useEffect(() => {
    if (kind !== "hall") return;
    let active = true;
    const loadHallState = async () => {
      try {
        const [hallResponse, statusResponse] = await Promise.all([
          fetch("/api/halloffame", { cache: "no-store" }),
          fetch("/api/game-status", { cache: "no-store" }),
        ]);
        const hallData = await hallResponse.json().catch(() => null);
        const statusData = await statusResponse.json().catch(() => null);
        if (!hallResponse.ok)
          throw new Error(hallData?.error ?? "Onur tablosu alınamadı.");
        if (!statusResponse.ok)
          throw new Error(statusData?.error ?? "Gerçek FFA süresi alınamadı.");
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
        if (active) {
          setHallRows(
            (hallData?.servers ?? []).map((row: HallEntry) => ({
              ...row,
              remainingSeconds: timers.get(row.roomId) ?? null,
            })),
          );
          setGlobalRecord(hallData?.globalRecord ?? null);
          setHallSyncedAt(Date.now());
          setCountdownNow(Date.now());
          setHallError("");
        }
      } catch (error) {
        if (active)
          setHallError(
            error instanceof Error ? error.message : "Onur tablosu alınamadı.",
          );
      }
    };
    void loadHallState();
    const refreshTimer = window.setInterval(() => void loadHallState(), 5_000);
    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, [kind]);

  useEffect(() => {
    if (kind !== "hall") return;
    const timer = window.setInterval(() => setCountdownNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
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
              ? "Bu isim kayıtlı değil. Satın almak için giriş yapıp kendi profil sayfanı kullan."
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

  return (
    <main
      className={
        "site-page" +
        (kind === "hall" ? " agarz-hall-page" : "") +
        (kind === "names" ? " agarz-name-search-page" : "") +
        (kind === "updates" ? " agarz-updates-page" : "")
      }
    >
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
                  placeholder="Oyuncu ismi..."
                />
                <button type="submit" disabled={nameBusy}>
                  {nameBusy ? "Aranıyor..." : "Ara"}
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
                        ? "Bu isim henüz kayıtlı değil."
                        : "İsim daha önce satın alınmış."}
                </p>
                {nameResult.available && (
                  <p className="site-muted">
                    İsim satın alma işlemi yalnızca kendi profil sayfandan
                    yapılabilir.
                  </p>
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
              Bu sayfa yalnızca isim sahipliğini sorgular. İsim satın alma
              işlemi yalnızca kendi profil sayfandan yapılabilir.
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
                  {update.version && (
                    <span className="site-update-version">
                      {update.version}
                    </span>
                  )}
                  <time>
                    {new Date(update.publishedAt).toLocaleDateString("tr-TR")}
                  </time>
                  <h2>{update.title}</h2>
                  <p>{update.content}</p>
                </article>
              ))}
            </div>
          </section>
        ) : kind === "hall" ? (
          <>
            <section className="agarz-global-record" aria-label="Genel rekor">
              <div className="agarz-global-record-copy">
                <h2 className="agarz-best-score-title">En iyi skor</h2>
                <strong className="agarz-global-score agarz-best-score-value">
                  {globalRecord
                    ? globalRecord.score.toLocaleString("tr-TR")
                    : "—"}
                </strong>
                {globalRecord &&
                  (globalRecord.membershipNumber ? (
                    <Link
                      className="agarz-global-record-holder-link"
                      href={"/home/" + globalRecord.membershipNumber}
                      title={"Rekor sahibi: " + globalRecord.playerName}
                      aria-label={"Rekor sahibi: " + globalRecord.playerName}
                    >
                      <strong className="agarz-global-record-holder">
                        {globalRecord.playerName}
                      </strong>
                    </Link>
                  ) : (
                    <strong className="agarz-global-record-holder">
                      {globalRecord.playerName}
                    </strong>
                  ))}
                {!globalRecord && (
                  <p className="agarz-record-identity">
                    Henüz genel oda rekoru kaydedilmedi.
                  </p>
                )}
              </div>
              <div className="agarz-global-skin-frame">
                {globalRecord?.skinUrl ? (
                  <img
                    src={globalRecord.skinUrl}
                    width={256}
                    height={256}
                    alt={globalRecord.playerName + " rekor skin'i"}
                  />
                ) : (
                  <div className="agarz-global-skin-placeholder">SKIN</div>
                )}
              </div>
            </section>

            <section className="agarz-hall-card" aria-label="FFA odaları">
              {hallError && (
                <p className="agarz-hall-error" role="alert">
                  {hallError}
                </p>
              )}
              <div className="agarz-hall-table-scroll">
                <table className="agarz-hall-table">
                  <thead>
                    <tr>
                      <th rowSpan={2}>FFA</th>
                      <th colSpan={2}>Son Kazanan</th>
                      <th colSpan={2}>En Yüksek Skor</th>
                      <th rowSpan={2}>Kalan Süre</th>
                    </tr>
                    <tr>
                      <th>Oyuncu</th>
                      <th>Skor</th>
                      <th>Oyuncu</th>
                      <th>Skor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hallRows.map((row) => {
                      const remaining =
                        row.remainingSeconds === null || hallSyncedAt === 0
                          ? null
                          : Math.max(
                              0,
                              row.remainingSeconds -
                                Math.floor(
                                  (countdownNow - hallSyncedAt) / 1_000,
                                ),
                            );
                      return (
                        <tr key={row.roomId}>
                          <td className="agarz-room-name" data-label="FFA">
                            {row.roomId.startsWith("safe-zone-")
                              ? "SAFE ZONE " +
                                row.roomId.slice("safe-zone-".length)
                              : row.roomId.toUpperCase()}
                          </td>
                          <td data-label="Son kazanan">
                            {row.lastWinner ? (
                              row.lastWinner.membershipNumber ? (
                                <Link
                                  href={
                                    "/home/" + row.lastWinner.membershipNumber
                                  }
                                  className="agarz-player-link"
                                >
                                  {row.lastWinner.playerName}
                                </Link>
                              ) : (
                                row.lastWinner.playerName
                              )
                            ) : (
                              <span className="agarz-no-record">
                                Henüz kazanan yok
                              </span>
                            )}
                          </td>
                          <td
                            className="agarz-score-cell"
                            data-label="Kazanırkenki skor"
                          >
                            {row.lastWinner
                              ? row.lastWinner.score.toLocaleString("tr-TR")
                              : "—"}
                          </td>
                          <td data-label="Rekor sahibi">
                            {row.recordHolder ? (
                              row.recordHolder.membershipNumber ? (
                                <Link
                                  href={
                                    "/home/" + row.recordHolder.membershipNumber
                                  }
                                  className="agarz-player-link"
                                >
                                  {row.recordHolder.playerName}
                                </Link>
                              ) : (
                                row.recordHolder.playerName
                              )
                            ) : (
                              <span className="agarz-no-record">
                                Henüz rekor yok
                              </span>
                            )}
                          </td>
                          <td
                            className="agarz-score-cell"
                            data-label="Rekor skoru"
                          >
                            {row.recordHolder
                              ? row.recordHolder.score.toLocaleString("tr-TR")
                              : "—"}
                          </td>
                          <td
                            className="agarz-time-cell"
                            data-label="Kalan süre"
                          >
                            {remaining === null
                              ? "—"
                              : String(Math.floor(remaining / 60)).padStart(
                                  2,
                                  "0",
                                ) +
                                ":" +
                                String(remaining % 60).padStart(2, "0")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!hallRows.length && !hallError && (
                <p className="agarz-hall-empty">Oda kayıtları yükleniyor...</p>
              )}
            </section>
          </>
        ) : (
          <section className="site-content-card">
            <div className="site-table-head">
              {(kind === "players"
                ? ["Sıra", "Oyuncu", "Galibiyet", "Profil"]
                : ["FFA", "Oyuncu", "Skor", "Tarih"]
              ).map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
            <div className="site-empty-state">
              <strong>Veri bağlantısı bekleniyor</strong>
              <p>
                Bu sayfanın arayüzü hazır. Canlı sıralama, galibiyet, skor ve
                tarih bilgileri veritabanı entegrasyonu aşamasında bağlanacak.
              </p>
            </div>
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
