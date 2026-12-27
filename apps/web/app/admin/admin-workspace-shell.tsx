"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ClipboardList,
  Flag,
  Gamepad2,
  History,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Moon,
  Palette,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useAdminTheme } from "./admin-theme-provider";

type AdminOverview = {
  currentUser: { id: string; email: string; publicName: string };
  roles: string[];
  stats: {
    serverStatus: "online" | "degraded" | "offline" | null;
    activeUsers: number;
    openReports: number;
  };
};

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: string[];
};

const OWNER = ["owner"];
const STAFF = ["owner", "administrator", "moderator"];
const CONTENT = ["owner", "administrator"];
const ALL_STAFF = ["owner", "administrator", "moderator", "support"];

const PAGE_TITLES: Record<string, string> = {
  "/admin": "Genel Bakış",
  "/admin/users": "Kullanıcı Yönetimi",
  "/admin/reports": "Oyuncu Raporları",
  "/admin/skins": "Skin Moderasyonu",
  "/admin/servers": "Sunucu Durumu",
  "/admin/system": "FFA Sistem Yönetimi",
  "/admin/announcements": "Oyuncu Duyuruları",
  "/admin/lastupdates": "Son Güncellemeler",
  "/admin/settings": "Oyun Ayarları",
  "/admin/seo": "SEO Yönetimi",
  "/admin/audit": "İşlem Geçmişi",
};

function canSee(roles: string[], allowed?: string[]) {
  return !allowed || roles.some((role) => allowed.includes(role));
}

export default function AdminWorkspaceShell({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useAdminTheme();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isLoginPage = pathname === "/admin/giris";

  const refresh = useCallback(async () => {
    if (isLoginPage) return;
    setRefreshing(true);
    try {
      const response = await fetch("/api/admin/overview", {
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "Yönetim bilgileri alınamadı.");
      }
      setOverview(data as AdminOverview);
      setNotice("");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Yönetim bilgileri alınamadı.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isLoginPage]);

  useEffect(() => {
    if (isLoginPage) return;
    let active = true;
    const load = async () => {
      await refresh();
      if (!active) return;
    };
    void load();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isLoginPage, refresh, pathname]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  async function logout() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Çıkış işlemi tamamlanamadı.");
      window.location.assign("/admin/giris");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Çıkış işlemi tamamlanamadı.",
      );
    }
  }

  if (isLoginPage) return <>{children}</>;

  const roles = overview?.roles ?? [];
  const groups: Array<{ label: string; items: NavItem[] }> = [
    {
      label: "GENEL",
      items: [
        {
          href: "/admin",
          label: "Genel Bakış",
          icon: LayoutDashboard,
          roles: ALL_STAFF,
        },
      ],
    },
    {
      label: "OYUNCU YÖNETİMİ",
      items: [
        {
          href: "/admin/users",
          label: "Kullanıcılar",
          icon: Users,
          roles: STAFF,
        },
        {
          href: "/admin/reports",
          label: "Raporlar",
          icon: Flag,
          roles: ALL_STAFF,
        },
        {
          href: "/admin/skins",
          label: "Skin Onayı",
          icon: Palette,
          roles: STAFF,
        },
      ],
    },
    {
      label: "OYUN & ALTYAPI",
      items: [
        {
          href: "/admin/servers",
          label: "Sunucular",
          icon: Server,
          roles: OWNER,
        },
        {
          href: "/admin/system",
          label: "FFA Kontrolü",
          icon: Gamepad2,
          roles: OWNER,
        },
        {
          href: "/admin/settings",
          label: "Oyun Ayarları",
          icon: Settings,
          roles: OWNER,
        },
      ],
    },
    {
      label: "İÇERİK",
      items: [
        {
          href: "/admin/announcements",
          label: "Duyurular",
          icon: Megaphone,
          roles: CONTENT,
        },
        {
          href: "/admin/lastupdates",
          label: "Güncellemeler",
          icon: History,
          roles: CONTENT,
        },
        { href: "/admin/seo", label: "SEO", icon: Search, roles: OWNER },
      ],
    },
    {
      label: "GÜVENLİK",
      items: [
        {
          href: "/admin/audit",
          label: "İşlem Geçmişi",
          icon: ClipboardList,
          roles: OWNER,
        },
      ],
    },
  ];

  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canSee(roles, item.roles)),
    }))
    .filter((group) => group.items.length > 0);
  const serverStatus = overview?.stats.serverStatus ?? "offline";
  const pageTitle = PAGE_TITLES[pathname] ?? "Yönetim Paneli";

  return (
    <div className="admin-workspace-shell">
      <header className="admin-workspace-topbar">
        <div className="admin-workspace-brand">
          <span className="admin-workspace-brand-mark">A</span>
          <span>
            <strong>AGARZ</strong>
            <small>CONTROL CENTER</small>
          </span>
        </div>

        <div className="admin-workspace-topbar-right">
          <div className={"admin-workspace-health " + serverStatus}>
            <i />
            <span>
              {serverStatus === "online"
                ? "Oyun sunucusu çevrimiçi"
                : serverStatus === "degraded"
                  ? "Sunucu bağlantısı sorunlu"
                  : "Sunucu çevrimdışı"}
            </span>
          </div>
          <span className="admin-workspace-user">
            {overview?.currentUser.publicName ??
              (loading ? "Kontrol ediliyor" : "Yönetici")}
            {roles.length > 0 && (
              <small>
                {roles.map((role) => role.toUpperCase()).join(" · ")}
              </small>
            )}
          </span>
          <button
            type="button"
            className="admin-workspace-icon-button admin-mobile-nav-toggle"
            onClick={() => setMobileNavOpen((open) => !open)}
            aria-label={mobileNavOpen ? "Menüyü kapat" : "Menüyü aç"}
            aria-expanded={mobileNavOpen}
          >
            {mobileNavOpen ? <X size={18} /> : <Activity size={18} />}
          </button>
          <button
            type="button"
            className="admin-workspace-icon-button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"
            }
            title={theme === "dark" ? "Açık tema" : "Koyu tema"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            type="button"
            className="admin-workspace-icon-button"
            onClick={() => void refresh()}
            disabled={refreshing}
            aria-label="Panel verilerini yenile"
            title="Yenile"
          >
            <RefreshCw size={17} className={refreshing ? "is-spinning" : ""} />
          </button>
          <Link className="admin-workspace-site-link" href="/">
            Siteye dön
          </Link>
          <button
            type="button"
            className="admin-workspace-logout"
            onClick={() => void logout()}
          >
            <LogOut size={15} />
            Çıkış
          </button>
        </div>
      </header>

      <div className="admin-workspace-layout">
        <button
          type="button"
          className={
            "admin-workspace-scrim" + (mobileNavOpen ? " is-open" : "")
          }
          onClick={() => setMobileNavOpen(false)}
          aria-label="Menüyü kapat"
          tabIndex={mobileNavOpen ? 0 : -1}
        />
        <aside
          className={
            "admin-workspace-sidebar" + (mobileNavOpen ? " is-open" : "")
          }
        >
          <div className="admin-workspace-sidebar-heading">
            <span>WORKSPACE</span>
            <strong>Yönetim Alanı</strong>
          </div>
          <nav aria-label="Admin menüsü">
            {visibleGroups.map((group) => (
              <div className="admin-workspace-nav-group" key={group.label}>
                <span className="admin-workspace-nav-label">{group.label}</span>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname === item.href ||
                        pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={
                        "admin-workspace-nav-link" +
                        (active ? " is-active" : "")
                      }
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileNavOpen(false)}
                    >
                      <Icon size={17} />
                      <span>{item.label}</span>
                      {active && <i />}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="admin-workspace-sidebar-footer">
            <span className="admin-workspace-secure-icon">
              <ShieldCheck size={16} />
            </span>
            <div>
              <strong>Güvenli erişim</strong>
              <small>Yetkiler sunucu tarafında doğrulanır.</small>
            </div>
          </div>
        </aside>

        <div className="admin-workspace-main">
          <div className="admin-workspace-mobile-title">
            <span>AGARZ CONTROL</span>
            <strong>{pageTitle}</strong>
          </div>
          {notice && (
            <div className="admin-workspace-notice" role="status">
              {notice}
              <button
                type="button"
                onClick={() => setNotice("")}
                aria-label="Bildirimi kapat"
              >
                ×
              </button>
            </div>
          )}
          <div className="admin-workspace-page">{children}</div>
          <footer className="admin-workspace-footer">
            <span>AGARZ CONTROL CENTER</span>
            <span>© {new Date().getFullYear()} · Yetki kontrollü yönetim</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
