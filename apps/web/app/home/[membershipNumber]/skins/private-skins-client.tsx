"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
type Skin = {
  id: string;
  name: string;
  imageUrl: string;
  visibility: string;
  moderationStatus: string;
  createdAt: string;
};
export default function PrivateSkinsClient({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const router = useRouter();
  const [skins, setSkins] = useState<Skin[]>([]);
  const [equipped, setEquipped] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const p = await fetch("/api/profile", { cache: "no-store" });
        if (p.status === 401) {
          router.replace("/?auth=login");
          return;
        }
        const pd = await p.json();
        if (!p.ok) throw new Error(pd.error);
        if (String(pd.profile.membershipNumber) !== membershipNumber) {
          router.replace("/home/" + membershipNumber);
          return;
        }
        const s = await fetch("/api/skins", { cache: "no-store" });
        const sd = await s.json();
        if (!s.ok) throw new Error(sd.error ?? "Skin listesi alınamadı");
        if (active) {
          setSkins(sd.skins ?? []);
          setEquipped(sd.equippedSkinId ?? null);
        }
      } catch (e) {
        if (active)
          setNotice(e instanceof Error ? e.message : "Skinler yüklenemedi");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [membershipNumber, router]);
  async function equip(skin: Skin) {
    setBusy(skin.id);
    try {
      const isOn = equipped === skin.id;
      const r = await fetch("/api/skins/" + skin.id + "/equip", {
        method: isOn ? "DELETE" : "PATCH",
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error ?? "Skin durumu değiştirilemedi");
      setEquipped(d.equippedSkinId ?? null);
      setNotice(isOn ? "Skin çıkarıldı." : skin.name + " kuşanıldı.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "İşlem başarısız");
    } finally {
      setBusy("");
    }
  }
  return (
    <main className="agarz-white-page">
      <header className="agarz-white-header">
        <Link href="/" className="agarz-white-brand">
          AGARZ
        </Link>
        <nav>
          <Link href={"/home/" + membershipNumber}>Profilim</Link>
          <Link href={"/home/" + membershipNumber + "/clans"}>Klanlarım</Link>
          <Link href="/skins">Genel Skin Galerisi</Link>
        </nav>
      </header>
      <section className="agarz-white-content">
        <div className="agarz-white-heading">
          <p>ÖZEL KOLEKSİYON</p>
          <h1>Skinlerim</h1>
          <span>
            Bu sayfayı yalnızca hesabınla görüntüleyebilir ve skinlerini
            yönetebilirsin.
          </span>
        </div>
        {notice && <p className="agarz-white-state">{notice}</p>}
        {loading && (
          <p className="agarz-white-state">Skinlerin yükleniyor...</p>
        )}
        <div className="agarz-public-skin-grid">
          {skins.map((s) => (
            <article key={s.id}>
              <div className="agarz-public-skin-image">
                <img src={s.imageUrl} alt={s.name} />
              </div>
              <strong>{s.name}</strong>
              <small>
                {s.moderationStatus === "approved"
                  ? "Onaylandı"
                  : s.moderationStatus === "pending"
                    ? "İncelemede"
                    : "Reddedildi"}
              </small>
              <button
                disabled={busy === s.id || s.moderationStatus !== "approved"}
                onClick={() => void equip(s)}
              >
                {busy === s.id
                  ? "İşleniyor..."
                  : equipped === s.id
                    ? "Skin'i çıkar"
                    : "Kuşan"}
              </button>
            </article>
          ))}
          {!loading && !skins.length && (
            <p className="agarz-white-state">
              Hesabına ait özel skin bulunmuyor.
            </p>
          )}
        </div>
      </section>
      <footer className="agarz-white-footer">
        <span>© 2026 AGARZ</span>
        <span>Kullanıcıya özel skin koleksiyonu</span>
      </footer>
    </main>
  );
}
