"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type PageKind =
  "hall" | "players" | "clans" | "records" | "how" | "updates" | "names";
type DemoItem = {
  id: string;
  sortOrder: number;
  payload: Record<string, unknown>;
  isTestData: boolean;
};
type NameMatch = {
  publicName: string;
  membershipNumber: number;
  profileCode: string;
  isPublic: boolean;
  profileUrl: string;
};

const navigation = [
  ["/", "Ana Sayfa"],
  ["/halloffame", "Onur Tablosu"],
  ["/bestplayers", "En İyi Oyuncular"],
  ["/bestclans", "En İyi Klanlar"],
  ["/lastrecords", "Son Rekorlar"],
  ["/lastupdates", "Son Güncellemeler"],
  ["/howtoplay", "Nasıl Oynanır"],
  ["/isimara", "İsim Ara"],
] as const;

const copy: Record<
  PageKind,
  { title: string; subtitle: string; label: string }
> = {
  hall: {
    title: "Onur Tablosu",
    subtitle:
      "FFA sunucularındaki son kazananlar, rekor sahipleri ve maç sayaçları.",
    label: "FFA SUNUCULARI",
  },
  players: {
    title: "En İyi Oyuncular",
    subtitle: "Galibiyet sayılarına göre örnek oyuncu sıralaması.",
    label: "OYUNCU SIRALAMASI",
  },
  clans: {
    title: "En İyi Klanlar",
    subtitle: "Toplam galibiyete göre örnek klan sıralaması.",
    label: "KLAN SIRALAMASI",
  },
  records: {
    title: "Son Rekorlar",
    subtitle: "FFA odalarında kaydedilen örnek en yüksek skorlar.",
    label: "REKOR GEÇMİŞİ",
  },
  how: {
    title: "Nasıl Oynanır?",
    subtitle: "Kontrolleri öğren, doğru zamanda bölün ve arenada hayatta kal.",
    label: "OYUN REHBERİ",
  },
  updates: {
    title: "Son Güncellemeler",
    subtitle: "Oyun ve web platformu için örnek sürüm notları.",
    label: "SÜRÜM NOTLARI",
  },
  names: {
    title: "İsim Ara",
    subtitle:
      "Bir oyuncu adının hesaplarda kayıtlı olup olmadığını kontrol et.",
    label: "İSİM SORGULAMA",
  },
};

function textValue(item: DemoItem, key: string): string {
  const value = item.payload[key];
  return typeof value === "string"
    ? value
    : value == null
      ? "—"
      : String(value);
}
function numberValue(item: DemoItem, key: string): number {
  const value = item.payload[key];
  return typeof value === "number" ? value : Number(value ?? 0);
}
function remaining(seconds: number): string {
  const safe = Math.max(0, seconds);
  return (
    Math.floor(safe / 60)
      .toString()
      .padStart(2, "0") +
    ":" +
    Math.floor(safe % 60)
      .toString()
      .padStart(2, "0")
  );
}

export default function SitePage({ kind }: { kind: PageKind }) {
  const page = copy[kind];
  const [items, setItems] = useState<DemoItem[]>([]);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState("");
  const [term, setTerm] = useState("");
  const [nameMatches, setNameMatches] = useState<NameMatch[]>([]);
  const [nameMessage, setNameMessage] = useState("");
  const [nameLoading, setNameLoading] = useState(false);

  useEffect(() => {
    if (kind === "how" || kind === "names") return;
    let active = true;
    setContentLoading(true);
    setContentError("");
    fetch("/api/site-content?page=" + encodeURIComponent(kind), {
      cache: "no-store",
    })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Sayfa içeriği alınamadı.");
        if (active) setItems(Array.isArray(data?.items) ? data.items : []);
      })
      .catch((error) => {
        if (active)
          setContentError(
            error instanceof Error ? error.message : "Sayfa içeriği alınamadı.",
          );
      })
      .finally(() => {
        if (active) setContentLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kind]);

  async function searchName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNameLoading(true);
    setNameMessage("");
    setNameMatches([]);
    try {
      const response = await fetch(
        "/api/name-search?name=" + encodeURIComponent(term.trim()),
        { cache: "no-store" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "İsim araması yapılamadı.");
      const matches = (data?.matches ?? []) as NameMatch[];
      setNameMatches(matches);
      setNameMessage(
        data?.exactMatch
          ? "Bu isim başka bir hesaba kayıtlı."
          : matches.length
            ? "Bu isim tam olarak kayıtlı görünmüyor; benzer hesap adları listeleniyor."
            : "Bu isimle eşleşen kayıtlı hesap bulunamadı. Kullanılabilirlik kayıt sırasında tekrar kontrol edilir.",
      );
    } catch (error) {
      setNameMessage(
        error instanceof Error ? error.message : "İsim araması yapılamadı.",
      );
    } finally {
      setNameLoading(false);
    }
  }

  return (
    <main className="site-page">
      <header className="site-header">
        <Link href="/" className="site-brand">
          AGARZ
        </Link>
        <nav aria-label="Ana gezinme">
          {navigation.slice(1).map(([href, label]) => (
            <Link href={href} key={href}>
              {label}
            </Link>
          ))}
        </nav>
        <Link className="site-account-link" href="/account">
          Giriş Yap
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
                "MOUSE",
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
                "W, E ve R tuşlarıyla oyun içi yem hareketlerini kullanın.",
              ],
              [
                "A / S",
                "Gold kullanın",
                "Yalnızca hesabınıza yönetici tarafından eklenen Gold ile oyun içi takviyeleri kullanın.",
              ],
              [
                "STRATEJİ",
                "Hayatta kalın",
                "Küçük hücreleri yiyin, büyük hücrelerden kaçının ve dikenleri dikkatli kullanın.",
              ],
              [
                "1 / Q / 2",
                "İzleme",
                "İzleme sırasında oyuncu ve kamera görünümleri arasında geçiş yapın.",
              ],
              ["Z / X", "Makro", "Makro kontrollerini açıp kapatın."],
              [
                "T",
                "Otomatik hareket",
                "Otomatik hareket özelliğini etkinleştirin veya durdurun.",
              ],
            ].map(([key, title, description]) => (
              <article key={key}>
                <kbd>{key}</kbd>
                <h2>{title}</h2>
                <p>{description}</p>
              </article>
            ))}
            <div className="site-info-note">
              Kontrol açıklamaları referans lobi ekranındaki tuşları temel alır.
              Oyun içi tuş davranışları oyun motoru testinde ayrıca
              doğrulanacaktır.
            </div>
          </section>
        ) : kind === "names" ? (
          <section className="site-content-card site-name-search">
            <form className="site-search-form" onSubmit={searchName}>
              <label htmlFor="name-search">Oyuncu adı</label>
              <div>
                <input
                  id="name-search"
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  minLength={3}
                  maxLength={24}
                  required
                  placeholder="Kontrol etmek istediğin ismi yaz"
                />
                <button type="submit" disabled={nameLoading}>
                  {nameLoading ? "Aranıyor..." : "İsim Ara"}
                </button>
              </div>
            </form>
            {nameMessage && (
              <p className="site-info-note" role="status">
                {nameMessage}
              </p>
            )}
            {nameMatches.length > 0 && (
              <div className="site-name-results">
                {nameMatches.map((match) => (
                  <article key={match.membershipNumber}>
                    <div>
                      <strong>{match.publicName}</strong>
                      <small>
                        Üye #{match.membershipNumber} ·{" "}
                        {match.isPublic ? "Açık profil" : "Gizli profil"}
                      </small>
                    </div>
                    <Link href={match.profileUrl}>Profili görüntüle ↗</Link>
                  </article>
                ))}
              </div>
            )}
            <p className="site-muted">
              Bu arama yalnızca hesapta kayıtlı oyuncu adlarını kontrol eder.
              Kullanıcılar arasında satış/gerçek para işlemi bulunmaz. İsim,
              kayıt sırasında yeniden doğrulanır.
            </p>
          </section>
        ) : contentLoading ? (
          <section className="site-content-card site-loading-state">
            İçerik yükleniyor…
          </section>
        ) : contentError ? (
          <section className="site-content-card">
            <p className="site-info-note">{contentError}</p>
          </section>
        ) : (
          <>
            <div className="site-demo-banner">
              <strong>TEST VERİSİ</strong>
              <span>
                Bu sayfadaki örnek kayıtlar gerçek oyuncu veya maç verisi
                değildir. Ayrı bir test tablosunda tutulur ve gerçek
                sıralamalara karışmaz.
              </span>
            </div>
            {kind === "hall" && (
              <section className="site-content-card">
                <div className="site-table-scroll">
                  <table className="site-data-table">
                    <thead>
                      <tr>
                        <th>Sunucu</th>
                        <th>Son kazanan</th>
                        <th>Rekor sahibi</th>
                        <th>Kalan süre</th>
                        <th>Durum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{textValue(item, "server")}</strong>
                          </td>
                          <td>{textValue(item, "lastWinner")}</td>
                          <td>{textValue(item, "recordHolder")}</td>
                          <td className="site-tabular">
                            {remaining(numberValue(item, "remainingSeconds"))}
                          </td>
                          <td>
                            <span className="site-status-test">
                              {textValue(item, "status")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {kind === "players" && (
              <section className="site-content-card">
                <div className="site-table-scroll">
                  <table className="site-data-table">
                    <thead>
                      <tr>
                        <th>Sıra</th>
                        <th>Oyuncu</th>
                        <th>Galibiyet</th>
                        <th>En iyi skor</th>
                        <th>Kazanma oranı</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <b>#{item.sortOrder}</b>
                          </td>
                          <td>
                            <strong>{textValue(item, "name")}</strong>
                            <small className="site-row-caption">
                              TEST OYUNCUSU
                            </small>
                          </td>
                          <td className="site-tabular">
                            {numberValue(item, "wins").toLocaleString("tr-TR")}
                          </td>
                          <td className="site-tabular">
                            {numberValue(item, "bestScore").toLocaleString(
                              "tr-TR",
                            )}
                          </td>
                          <td>%{numberValue(item, "winRate").toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {kind === "clans" && (
              <section className="site-content-card">
                <div className="site-table-scroll">
                  <table className="site-data-table">
                    <thead>
                      <tr>
                        <th>Sıra</th>
                        <th>Klan</th>
                        <th>Etiket</th>
                        <th>Galibiyet</th>
                        <th>Üye</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <b>#{item.sortOrder}</b>
                          </td>
                          <td>
                            <strong>{textValue(item, "name")}</strong>
                            <small className="site-row-caption">
                              TEST KLÂNI
                            </small>
                          </td>
                          <td>
                            <span className="site-clan-tag">
                              {textValue(item, "tag")}
                            </span>
                          </td>
                          <td className="site-tabular">
                            {numberValue(item, "wins").toLocaleString("tr-TR")}
                          </td>
                          <td>{numberValue(item, "members")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {kind === "records" && (
              <section className="site-record-grid">
                {items.map((item) => (
                  <article className="site-record-card" key={item.id}>
                    <div>
                      <span>{textValue(item, "server")}</span>
                      <small>TEST REKORU</small>
                    </div>
                    <h2>{textValue(item, "player")}</h2>
                    <strong>
                      {numberValue(item, "score").toLocaleString("tr-TR")}{" "}
                      <small>skor</small>
                    </strong>
                    <time>
                      {new Date(textValue(item, "occurredAt")).toLocaleString(
                        "tr-TR",
                      )}
                    </time>
                  </article>
                ))}
              </section>
            )}
            {kind === "updates" && (
              <section className="site-updates-list">
                {items.map((item) => (
                  <article
                    className="site-content-card site-update-card"
                    key={item.id}
                  >
                    <div className="site-update-meta">
                      <span>{textValue(item, "category")}</span>
                      <time>{textValue(item, "date")}</time>
                      <small>{textValue(item, "version")}</small>
                    </div>
                    <h2>{textValue(item, "title")}</h2>
                    <p>{textValue(item, "description")}</p>
                  </article>
                ))}
              </section>
            )}
            {!items.length && (
              <section className="site-content-card site-loading-state">
                Henüz içerik bulunmuyor. 0014_site_demo_content.sql migration
                dosyasını uygulayın.
              </section>
            )}
          </>
        )}

        <div className="site-page-links">
          {navigation.map(([href, label]) => (
            <Link href={href} key={href}>
              {label} ↗
            </Link>
          ))}
          <Link href="/register">Kayıt Ol ↗</Link>
          <Link href="/account">Giriş Yap ↗</Link>
        </div>
      </div>
      <footer className="site-footer">
        <span>© 2026 AGARZ</span>
        <span>Oyun ve topluluk platformu</span>
        <Link href="/account">Giriş / Kayıt</Link>
      </footer>
    </main>
  );
}
