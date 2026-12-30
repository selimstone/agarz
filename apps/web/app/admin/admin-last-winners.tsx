"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Trophy } from "lucide-react";
import { adminRoomLabel } from "@/lib/admin-display";
import "./admin-operations.css";

type Room = { roomId: string; playerName: string; source: "manual" | "match" | "empty"; score: number | null; endedAt: string | null; updatedAt: string | null };

export default function AdminLastWinners({ canEdit }: { canEdit: boolean }) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [expandedRoomId, setExpandedRoomId] = useState<string | null>(null);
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
      setMessage(adminRoomLabel(room.roomId) + " son kazanan adı güncellendi.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "İsim kaydedilemedi."); }
    finally { setBusy(""); }
  }

  return <main className="op-page">
    <header className="op-heading"><div><div className="op-eyebrow">AGARZ / YÖNETİM</div><h1>Onur Tablosu Yönetimi</h1><p>Yalnızca yapılandırılmış FFA ve Güvenli Alan odalarının son kazanan adları. Geçmiş maçlar burada listelenmez.</p></div>
      <button type="button" className="op-button secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> Yenile</button>
    </header>
    {message ? <div className="op-notice">{message}</div> : null}
    {error ? <div className="op-error">{error}</div> : null}
    {loading ? <div className="op-loading">Odalar yükleniyor…</div> : null}
    <section className="op-section op-room-list">
      <div className="op-section-head"><div><h2>Aktif oda listesi</h2><p>Bir odayı düzenlemek için yanındaki düğmeye bas.</p></div><span className="op-count">{rooms.length} oda</span></div>
      <div style={{ display: "grid", gap: 0, borderTop: "1px solid var(--ac-border, rgba(143, 160, 190, 0.18))" }}>
      {rooms.map((room) => <article key={room.roomId} style={{ minWidth: 0, padding: "9px 0", borderBottom: "1px solid var(--ac-border, rgba(143, 160, 190, 0.18))" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, minHeight: 34 }}>
          <strong style={{ color: "var(--ac-accent, #8ba5ff)", fontSize: 11 }}>{adminRoomLabel(room.roomId)}</strong>
          <span style={{ flex: "1 1 160px", minWidth: 0, overflow: "hidden", fontSize: 12, textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{room.playerName || "Henüz kazanan yok"}</span>
          <span className={"op-status " + (room.source === "manual" ? "warn" : room.source === "match" ? "good" : "neutral")}>{room.source === "manual" ? "Elle düzenlendi" : room.source === "match" ? "Son maç" : "Kayıt yok"}</span>
          {room.score !== null ? <small style={{ color: "var(--ac-muted, #99a5b9)", fontSize: 10, whiteSpace: "nowrap" }}>{room.score.toLocaleString("tr-TR")} puan</small> : null}
          {canEdit ? <button type="button" className="op-button secondary tiny" aria-expanded={expandedRoomId === room.roomId} onClick={() => setExpandedRoomId((current) => current === room.roomId ? null : room.roomId)}>{expandedRoomId === room.roomId ? "Kapat" : "Düzenle"}</button> : null}
        </div>
        {canEdit && expandedRoomId === room.roomId ? <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 10, maxWidth: 620, padding: "12px 0 3px 0" }}>
          <label style={{ flex: "1 1 220px" }}>Son kazanan görünen adı<input maxLength={24} value={drafts[room.roomId] ?? ""} placeholder="Oyuncu adı" onChange={(event) => setDrafts((current) => ({ ...current, [room.roomId]: event.target.value }))}/></label>
          <button type="button" className="op-button primary" disabled={busy === room.roomId || !(drafts[room.roomId] ?? "").trim() || (drafts[room.roomId] ?? "").trim() === room.playerName} onClick={() => void save(room)}>{busy === room.roomId ? "Kaydediliyor…" : "Kaydet"}</button>
        </div> : null}
      </article>)}
      </div>
      {!rooms.length && !loading ? <div className="op-empty"><Trophy size={18}/> Yapılandırılmış FFA veya Güvenli Alan odası bulunamadı.</div> : null}
    </section>
  </main>;
}
