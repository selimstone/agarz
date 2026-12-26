"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Users } from "lucide-react";

type Clan = {
  id: string;
  name: string;
  tag: string;
  ownerUserId: string;
  ownerName: string;
  createdAt: string;
  memberCount: number;
};
export default function AdminClans() {
  const [clans, setClans] = useState<Clan[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/admin/clans", { cache: "no-store" });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error ?? "Klanlar alınamadı.");
      setClans(d.clans ?? []);
      setMessage("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Klanlar alınamadı.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function edit(clan: Clan) {
    const name = window.prompt("Yeni klan adı:", clan.name);
    if (!name) return;
    const tag = window.prompt("Yeni klan etiketi:", clan.tag);
    if (!tag) return;
    try {
      const r = await fetch("/api/admin/clans/" + clan.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, tag }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error ?? "Klan güncellenemedi.");
      setMessage("Klan bilgileri güncellendi.");
      await refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Klan güncellenemedi.");
    }
  }
  async function disband(clan: Clan) {
    if (
      !window.confirm(
        clan.name +
          " klanını kapatmak istediğine emin misin? Üyelikler kaldırılır.",
      )
    )
      return;
    try {
      const r = await fetch("/api/admin/clans/" + clan.id, {
        method: "DELETE",
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error ?? "Klan kapatılamadı.");
      setMessage(clan.name + " klanı kapatıldı ve işlem kaydedildi.");
      await refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Klan kapatılamadı.");
    }
  }
  return (
    <section className="admin-section" id="clans">
      <div className="admin-section-title">
        <div>
          <h2>Klan yönetimi</h2>
          <p>Klanları görüntüle, adını/etiketini değiştir veya kapat.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={14} /> Yenile
        </button>
      </div>
      {message && <p className="admin-message">{message}</p>}
      {clans.map((clan) => (
        <article className="admin-clan-row" key={clan.id}>
          <div className="admin-clan-icon">
            <Users size={18} />
          </div>
          <div className="admin-clan-info">
            <strong>
              {clan.name} <small>[{clan.tag}]</small>
            </strong>
            <span>
              Lider: {clan.ownerName} · {clan.memberCount} üye
            </span>
            <small>
              Oluşturulma:{" "}
              {new Date(clan.createdAt).toLocaleDateString("tr-TR")}
            </small>
          </div>
          <button type="button" onClick={() => void edit(clan)}>
            Düzenle
          </button>
          <button type="button" onClick={() => void disband(clan)}>
            Kapat
          </button>
        </article>
      ))}
      {!clans.length && !loading && (
        <p className="admin-empty">Kayıtlı klan bulunmuyor.</p>
      )}
    </section>
  );
}
