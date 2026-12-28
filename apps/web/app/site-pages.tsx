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
  const [hallLoaded, setHallLoaded] = useState(false);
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
          setHallLoaded(true);
        }
      } catch (error) {
        if (active) {
          setHallLoaded(true);
          setHallError(
            error instanceof Error ? error.message : "Onur tablosu alınamadı.",
          );
        }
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
        "site-page agarz-shared-redesign" +
        (kind === "hall" ? " agarz-hall-page" : "")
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
        {kind === "hall" ? (
          <section className="site-page-heading agarz-hall-hero">
            <div className="agarz-hall-hero-copy">
              <span>{page.label}</span>
              <h1>{page.title}</h1>
              <p>{page.subtitle}</p>
            </div>
            <div className="agarz-hall-hero-status">
              <span className="agarz-hall-live-chip">
                <i aria-hidden="true" />
                CANLI TAKİP
              </span>
              <span className="agarz-hall-refresh-copy">
                Veriler 5 saniyede bir yenilenir
              </span>
            </div>
          </section>
        ) : (
          <section className="site-page-heading">
            <span>{page.label}</span>
            <h1>{page.title}</h1>
            <p>{page.subtitle}</p>
          </section>
        )}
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
            <section className="agarz-global-record" aria-label="Genel FFA rekoru">
              <div className="agarz-global-record-topline">
                <span className="agarz-global-record-kicker">
                  <i aria-hidden="true" />
                  GLOBAL RECORD
                </span>
                <span className="agarz-global-record-scope">TÜM FFA ODALARI</span>
              </div>
              <div className="agarz-global-record-body">
                <div className="agarz-global-record-copy">
                  <span className="agarz-global-record-label">ARENA REKORU</span>
                  <strong className="agarz-global-score">
                    {globalRecord ? globalRecord.score.toLocaleString("tr-TR") : "—"}
                    <small>PUAN</small>
                  </strong>
                  {globalRecord &&
                    (globalRecord.membershipNumber ? (
                      <Link
                        className="agarz-global-record-holder-link"
                        href={"/home/" + globalRecord.membershipNumber}
                        title={"Rekor sahibi: " + globalRecord.playerName}
                        aria-label={"Rekor sahibi: " + globalRecord.playerName}
                      >
                        {globalRecord.playerName}
                      </Link>
                    ) : (
                      <strong className="agarz-global-record-holder">
                        {globalRecord.playerName}
                      </strong>
                    ))}
                  <p className="agarz-global-record-note">
                    {globalRecord
                      ? "Tüm FFA sunucularında kaydedilen en yüksek skor."
                      : "Henüz genel bir oda rekoru kaydedilmedi."}
                  </p>
                </div>
                <div className="agarz-global-record-visual" aria-hidden="true">
                  <span className="agarz-global-record-orbit" />
                  <div className="agarz-global-skin-frame">
                    {globalRecord?.skinUrl ? (
                      <img
                        src={globalRecord.skinUrl}
                        width={180}
                        height={180}
                        alt=""
                      />
                    ) : (
                      <span>AG</span>
                    )}
                  </div>
                  <span className="agarz-global-record-visual-caption">
                    01 <i /> GLOBAL
                  </span>
                </div>
              </div>
            </section>

            <section className="agarz-hall-board" aria-labelledby="agarz-hall-board-title">
              <div className="agarz-hall-section-heading">
                <div>
                  <span>LIVE SERVER OVERVIEW</span>
                  <h2 id="agarz-hall-board-title">Sunucu sıralaması</h2>
                  <p>Her arenanın son galibi, oda rekoru ve kalan tur süresi.</p>
                </div>
                <div className="agarz-hall-room-count" aria-label={hallRows.length + " oda"}>
                  <strong>{String(hallRows.length).padStart(2, "0")}</strong>
                  <span>ODA</span>
                </div>
              </div>

              {hallError && (
                <p className="agarz-hall-error" role="alert">
                  {hallError}
                </p>
              )}

              {hallRows.length > 0 && (
                <div className="agarz-hall-room-grid">
                  {hallRows.map((row, index) => {
                    const remaining =
                      row.remainingSeconds === null || hallSyncedAt === 0
                        ? null
                        : Math.max(
                            0,
                            row.remainingSeconds -
                              Math.floor((countdownNow - hallSyncedAt) / 1_000),
                          );
                    const roomName = row.roomId.startsWith("safe-zone-")
                      ? "SAFE ZONE " + row.roomId.slice("safe-zone-".length)
                      : row.roomId.toUpperCase();
                    const remainingLabel =
                      remaining === null
                        ? "--:--"
                        : String(Math.floor(remaining / 60)).padStart(2, "0") +
                          ":" +
                          String(remaining % 60).padStart(2, "0");

                    return (
                      <article className="agarz-hall-room-card" key={row.roomId}>
                        <div className="agarz-hall-room-heading">
                          <div className="agarz-hall-room-identity">
                            <span className="agarz-hall-room-index">
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <div>
                              <span>FFA SERVER</span>
                              <h3>{roomName}</h3>
                            </div>
                          </div>
                          <div className="agarz-hall-countdown">
                            <span>KALAN SÜRE</span>
                            <strong>{remainingLabel}</strong>
                          </div>
                        </div>

                        <div className="agarz-hall-room-data">
                          <div className="agarz-hall-room-stat">
                            <div className="agarz-hall-stat-label">
                              <i className="winner" aria-hidden="true" />
                              SON KAZANAN
                            </div>
                            <div className="agarz-hall-person">
                              <span className="agarz-hall-person-mark">
                                {row.lastWinner?.playerName?.slice(0, 1).toUpperCase() ?? "—"}
                              </span>
                              <div className="agarz-hall-person-copy">
                                {row.lastWinner ? (
                                  row.lastWinner.membershipNumber ? (
                                    <Link href={"/home/" + row.lastWinner.membershipNumber}>
                                      {row.lastWinner.playerName}
                                    </Link>
                                  ) : (
                                    <strong>{row.lastWinner.playerName}</strong>
                                  )
                                ) : (
                                  <strong className="agarz-hall-no-player">Henüz kazanan yok</strong>
                                )}
                                <small>Son tamamlanan maç</small>
                              </div>
                            </div>
                            <div className="agarz-hall-score-line">
                              <span>MAÇ SKORU</span>
                              <strong>
                                {row.lastWinner
                                  ? row.lastWinner.score.toLocaleString("tr-TR")
                                  : "—"}
                              </strong>
                            </div>
                          </div>

                          <div className="agarz-hall-room-stat record">
                            <div className="agarz-hall-stat-label">
                              <i className="record" aria-hidden="true" />
                              ODA REKORU
                            </div>
                            <div className="agarz-hall-person">
                              <span className="agarz-hall-person-mark">
                                {row.recordHolder?.playerName?.slice(0, 1).toUpperCase() ?? "—"}
                              </span>
                              <div className="agarz-hall-person-copy">
                                {row.recordHolder ? (
                                  row.recordHolder.membershipNumber ? (
                                    <Link href={"/home/" + row.recordHolder.membershipNumber}>
                                      {row.recordHolder.playerName}
                                    </Link>
                                  ) : (
                                    <strong>{row.recordHolder.playerName}</strong>
                                  )
                                ) : (
                                  <strong className="agarz-hall-no-player">Henüz rekor yok</strong>
                                )}
                                <small>En yüksek doğrulanmış skor</small>
                              </div>
                            </div>
                            <div className="agarz-hall-score-line">
                              <span>EN YÜKSEK SKOR</span>
                              <strong>
                                {row.recordHolder
                                  ? row.recordHolder.score.toLocaleString("tr-TR")
                                  : "—"}
                              </strong>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {!hallLoaded && (
                <div className="agarz-hall-state" role="status">
                  <span className="agarz-hall-spinner" />
                  <strong>Arenalar yükleniyor</strong>
                  <p>Sunucu kayıtları ve oyun süreleri eşleştiriliyor.</p>
                </div>
              )}

              {hallLoaded && hallRows.length === 0 && !hallError && (
                <div className="agarz-hall-state">
                  <strong>Şu anda gösterilecek oda yok</strong>
                  <p>Sunucu kayıtları geldiğinde burada görüntülenecek.</p>
                </div>
              )}

              <div className="agarz-hall-board-footer">
                <span><i aria-hidden="true" /> Otomatik güncelleme açık</span>
                <span>
                  {hallSyncedAt > 0
                    ? "Son senkronizasyon: " +
                      new Date(hallSyncedAt).toLocaleTimeString("tr-TR", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })
                    : "Sunucuyla bağlantı kuruluyor"}
                </span>
              </div>
            </section>
          </>        ) : (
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

            <section className="agarz-hall-card">
              {hallError && (
                <p className="agarz-hall-error" role="alert">
                  {hallError}
                </p>
              )}
              <div className="agarz-hall-table-scroll">
                <table className="agarz-hall-table">
                  <thead>
                    <tr>
                      <th aria-hidden="true" />
                      <th colSpan={2}>Son Kazanan</th>
                      <th aria-hidden="true" />
                      <th colSpan={2}>En yüksek skor</th>
                      <th>Kalan Süre</th>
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
                          <td className="agarz-room-name">
                            {row.roomId.startsWith("safe-zone-")
                              ? "SAFE ZONE " +
                                row.roomId.slice("safe-zone-".length)
                              : row.roomId.toUpperCase()}
                          </td>
                          <td>
                            {row.lastWinner ? (
                              row.lastWinner.membershipNumber ? (
                                <Link
                                  href={
                                    "/home/" + row.lastWinner.membershipNumber
                                  }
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
                          <td className="agarz-score-cell">
                            {row.lastWinner
                              ? row.lastWinner.score.toLocaleString("tr-TR")
                              : "—"}
                          </td>
                          <td aria-hidden="true" />
                          <td>
                            {row.recordHolder ? (
                              row.recordHolder.membershipNumber ? (
                                <Link
                                  href={
                                    "/home/" + row.recordHolder.membershipNumber
                                  }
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
                          <td className="agarz-score-cell">
                            {row.recordHolder
                              ? row.recordHolder.score.toLocaleString("tr-TR")
                              : "—"}
                          </td>
                          <td className="agarz-time-cell">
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
