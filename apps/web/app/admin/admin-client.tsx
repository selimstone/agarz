"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Ban, Crown, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";

type Overview = {
  stats: { users: number; activeBans: number; openReports: number };
  roles: string[];
  currentUser: { id: string; email: string; publicName: string };
  audit: Array<{ id: string; action: string; targetType: string; targetId: string | null; reason: string | null; createdAt: string }>;
};
type AdminUser = { id: string; email: string | null; status: string; publicName: string; createdAt: string; isBanned: boolean; isAdmin: boolean; roles: string[] };

export default function AdminClient() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [canModerate, setCanModerate] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Yönetim erişimi kontrol ediliyor...");
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [access, setAccess] = useState<"checking" | "allowed" | "denied" | "login">("checking");

  const loadOverview = useCallback(async () => {
    const response = await fetch("/api/admin/overview", { cache: "no-store" });
    const data = await response.json().catch(() => null);
    if (response.status === 401) {
      setAccess("login");
      setStatus("Admin panelini kullanmak için giriş yapmalısın.");
      return;
    }
    if (response.status === 403) {
      setAccess("denied");
      setStatus(data?.error ?? "Bu hesapta yönetici yetkisi bulunmuyor.");
      return;
    }
    if (!response.ok) throw new Error(data?.error ?? "Yönetim verileri alınamadı.");
    setOverview(data);
    setIsOwner((data.roles ?? []).includes("owner"));
    setAccess("allowed");
    setStatus("");
  }, []);

  const searchUsers = useCallback(async (term = query) => {
    setSearching(true);
    try {
      const response = await fetch(`/api/admin/users?q=${encodeURIComponent(term)}`, { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Kullanıcılar yüklenemedi.");
      setUsers(data.users ?? []);
      setCanModerate(Boolean(data.permissions?.canModerate));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Kullanıcılar yüklenemedi.");
    } finally {
      setSearching(false);
    }
  }, [query]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await loadOverview();
      await searchUsers("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Panel yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [loadOverview, searchUsers]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function changeRole(user: AdminUser, role: "administrator" | "moderator" | "support" | "auditor", action: "grant" | "revoke") {
    setStatus("Yönetici rolü güncelleniyor...");
    try {
      const response = await fetch("/api/admin/users/" + user.id + "/roles", {
        method: action === "grant" ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Rol güncellenemedi.");
      await loadOverview();
      await searchUsers();
      setStatus(action === "grant" ? user.publicName + " kullanıcısına " + role + " rolü verildi." : user.publicName + " kullanıcısından " + role + " rolü kaldırıldı.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Rol güncellenemedi.");
    }
  }
  async function moderate(user: AdminUser, action: "ban" | "unban") {
    let body: string | undefined;
    if (action === "ban") {
      body = window.prompt(`${user.publicName} için yasaklama gerekçesi:`)?.trim();
      if (!body) return;
    }
    setStatus("Moderasyon işlemi uygulanıyor...");
    try {
      const response = await fetch(`/api/admin/users/${user.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: action === "ban" ? JSON.stringify({ reason: body, durationHours: 24 }) : "{}",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "İşlem tamamlanamadı.");
      await loadOverview();
      await searchUsers();
      setStatus(action === "ban" ? "Oyuncuya 24 saatlik yasak uygulandı." : "Oyuncunun aktif yasakları kaldırıldı.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Moderasyon işlemi başarısız.");
    }
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <Link href="/" className="admin-brand"><span>A</span> AGARZ <small>CONTROL</small></Link>
        <div className="admin-top-actions">
          {overview && <span>{overview.currentUser.publicName} · {overview.roles.join(", ")}</span>}
          <button type="button" onClick={refresh} disabled={loading}><RefreshCw size={15} /> Yenile</button>
          <Link href="/">Siteye dön</Link>
        </div>
      </header>

      <section className="admin-content">
        <div className="admin-heading">
          <div><p className="admin-kicker">SYSTEM MANAGEMENT</p><h1>Yönetim paneli</h1><p>Oyuncu güvenliği, hesaplar ve moderasyon kayıtları.</p></div>
          <ShieldCheck size={34} />
        </div>

        {status && <div className={access === "denied" ? "admin-message denied" : "admin-message"} role="status">{status}</div>}
        {access === "login" && <Link className="admin-action-link" href="/account">Hesaba giriş yap →</Link>}
        {access === "denied" && <p className="admin-muted">Ana yönetici yetkisi ilk hesap oluşturulduktan sonra <code>pnpm admin:bootstrap</code> komutuyla verilir.</p>}

        {access === "allowed" && overview && (
          <>
            <div className="admin-stats">
              <article><Users /><span>Kayıtlı oyuncular</span><strong>{overview.stats.users}</strong></article>
              <article><Ban /><span>Aktif yasaklar</span><strong>{overview.stats.activeBans}</strong></article>
              <article><Activity /><span>Açık raporlar</span><strong>{overview.stats.openReports}</strong></article>
            </div>

            <section className="admin-section">
              <div className="admin-section-title"><div><h2>Oyuncu yönetimi</h2><p>Hesap ara ve moderasyon uygula.</p></div></div>
              <form className="admin-search" onSubmit={(event) => { event.preventDefault(); void searchUsers(); }}>
                <Search size={17} />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Oyuncu adı veya e-posta ara..." />
                <button type="submit" disabled={searching}>{searching ? "Aranıyor..." : "Ara"}</button>
              </form>
              <div className="admin-user-list">
                {users.map((user) => (
                  <article className="admin-user" key={user.id}>
                    <div className="admin-user-avatar">{user.publicName.slice(0, 1).toUpperCase()}</div>
                    <div className="admin-user-info"><strong>{user.publicName}</strong><span>{user.email ?? "E-posta yok"}</span><small>{new Date(user.createdAt).toLocaleDateString("tr-TR")}</small></div>
                    <div className="admin-user-state"><span>{user.status}</span>{user.isBanned && <b>YASAKLI</b>}{user.roles.map((role) => <small key={role}>{role}</small>)}</div>
                    {isOwner && user.id !== overview.currentUser.id && <div className="admin-role-controls">
                      <select aria-label={user.publicName + " için yönetici rolü"} id={"role-" + user.id} defaultValue="moderator">
                        <option value="administrator">Administrator</option><option value="moderator">Moderator</option><option value="support">Support</option><option value="auditor">Auditor</option>
                      </select>
                      <button type="button" onClick={() => {
                        const select = document.getElementById("role-" + user.id) as HTMLSelectElement | null;
                        if (select) void changeRole(user, select.value as "administrator" | "moderator" | "support" | "auditor", "grant");
                      }}>Rol ver</button>
                      {user.roles.filter((role) => role !== "owner").map((role) => <button key={role} type="button" onClick={() => void changeRole(user, role as "administrator" | "moderator" | "support" | "auditor", "revoke")}>{role} kaldır</button>)}
                    </div>}
                    {canModerate && user.id !== overview.currentUser.id && (!user.isAdmin || overview.roles.includes("owner")) && (user.isBanned
                      ? <button className="unban-button" type="button" onClick={() => void moderate(user, "unban")}>Yasağı kaldır</button>
                      : <button className="ban-button" type="button" onClick={() => void moderate(user, "ban")}>24 saat yasakla</button>)}
                  </article>
                ))}
                {!users.length && <p className="admin-empty">{searching ? "Kullanıcılar aranıyor..." : "Gösterilecek kullanıcı bulunamadı."}</p>}
              </div>
            </section>

            <section className="admin-section">
              <div className="admin-section-title"><div><h2>Yönetici işlem geçmişi</h2><p>Son kaydedilen hassas işlemler.</p></div><Crown size={18} /></div>
              <div className="admin-audit-list">
                {overview.audit.map((item) => <article key={item.id}><div><strong>{item.action}</strong><span>{item.targetType} · {item.targetId ?? "—"}</span>{item.reason && <small>{item.reason}</small>}</div><time>{new Date(item.createdAt).toLocaleString("tr-TR")}</time></article>)}
                {!overview.audit.length && <p className="admin-empty">Henüz yönetici işlemi kaydedilmedi.</p>}
              </div>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
