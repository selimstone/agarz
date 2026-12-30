"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Trophy } from "lucide-react";
import "./admin-operations.css";

type Room = { roomId: string; playerName: string; source: "manual" | "match" | "empty"; score: number | null; endedAt: string | null; updatedAt: string | null };

export default function AdminLastWinners({ canEdit }: { canEdit: boolean }) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/last-winners", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Son kazananlar alınamadı.");
      setRooms(data.rooms ?? []);
      setDrafts((current) => Object.fromEntries((data.rooms ?? []).map((room: Room) => [room.roomId, current[room.roomId] ?? room.playerName])));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Bağlantı kurulamadı.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function save(room: Room) {
    setBusy(room.roomId); setMessage(""); setError("");
    try {
      const response = await fetch("/api/admin/last-winners", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: room.roomId, playerName: (drafts[room.roomId] ?? "").trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "İsim kaydedilemedi.");
      setMessage(room.roomId.toUpperCase() + " son kazanan adı güncellendi.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "İsim kaydedilemedi."); }
    finally { setBusy(""); }
  }

  return <main className="op-page">
    <header className="op-heading"><div><div className="op-eyebrow">AGARZ / ADMINISTRATION</div><h1>Onur Tablosu Yönetimi</h1><p>Yalnızca yapılandırılmış FFA ve Safe Zone odalarının son kazanan adları. Geçmiş maçlar burada listelenmez.</p></div>
      <button type="button" className="op-button secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> Yenile</button>
    </header>
    {message ? <div className="op-notice">{message}</div> : null}
    {error ? <div className="op-error">{error}</div> : null}
    {loading ? <div className="op-loading">Odalar yükleniyor…</div> : null}
    <section className="op-section">
      <div className="op-section-head"><div><h2>Aktif oda listesi</h2><p>Manuel düzeltme oyundaki Last Winner alanı ve Onur Tablosu için ortak kaynak olarak kullanılır.</p></div><span className="op-count">{rooms.length} oda</span></div>
      {rooms.map((room) => <article className="op-card" key={room.roomId}>
        <div className="op-card-top"><div><div className="op-card-kicker">{room.roomId.toUpperCase()}</div><h3>{room.playerName || "Henüz kazanan yok"}</h3></div><span className={"op-status " + (room.source === "manual" ? "warn" : room.source === "match" ? "good" : "neutral")}>{room.source === "manual" ? "Yönetici düzeltmesi" : room.source === "match" ? "Son maç" : "Kayıt yok"}</span></div>
        {canEdit ? <div className="op-form-grid"><label>Son kazanan görünen adı<input maxLength={24} value={drafts[room.roomId] ?? ""} placeholder="Oyuncu adı" onChange={(event) => setDrafts((current) => ({ ...current, [room.roomId]: event.target.value }))}/></label></div> : null}
        <div className="op-actions">{canEdit ? <button type="button" className="op-button primary" disabled={busy === room.roomId || !(drafts[room.roomId] ?? "").trim() || (drafts[room.roomId] ?? "").trim() === room.playerName} onClick={() => void save(room)}>{busy === room.roomId ? "Kaydediliyor…" : "Son kazanan adını güncelle"}</button> : null}{room.score !== null ? <small>Son maç skoru: {room.score.toLocaleString("tr-TR")}</small> : null}</div>
      </article>)}
      {!rooms.length && !loading ? <div className="op-empty"><Trophy size={18}/> Yapılandırılmış FFA veya Safe Zone odası bulunamadı.</div> : null}
    </section>
  </main>;
}
