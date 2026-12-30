"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "@/lib/localized-link";
import { usePathname } from "next/navigation";
import AdminControlCenter from "./admin-control-center";
import AdminOperationsCenter from "./admin-operations-center";
import AdminSettingsWorkspace from "./settings/admin-settings-workspace";
import AdminAnnouncementsClient from "./announcements/admin-announcements-client";
import AdminUpdatesClient from "./lastupdates/admin-updates-client";
import AdminSeo from "./admin-seo";
import AdminServers from "./admin-servers";
import AdminAnalytics from "./admin-analytics";
import AdminSystemClient from "./system/admin-system-client";
import TournamentRoomManager from "./tournament-room-manager";
import AdminLastWinners from "./admin-last-winners";
import SkinLibraryClient from "./skins/library/skin-library-client";
import {
  Activity,
  Award,
  Bell,
  ChevronRight,
  ClipboardList,
  Flag,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Megaphone,
  Moon,
  Palette,
  RefreshCw,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useAdminTheme } from "./admin-theme-provider";

type Overview = {
  currentUser: { id: string; email: string; publicName: string };
  roles: string[];
  stats: {
    serverStatus: "online" | "degraded" | "offline" | null;
    activeUsers: number;
    openReports: number;
  };
};

type Item = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: string[];
};

const ALL = ["owner", "administrator", "moderator", "support"];
const MODERATION = ["owner", "administrator", "moderator"];
const CONTENT = ["owner", "administrator"];
const OWNER = ["owner"];

const NAVIGATION: Array<{ label: string; items: Item[] }> = [
  {
    label: "ÇALIŞMA ALANI",
    items: [
      {
        href: "/admin",
        label: "Genel Bakış",
        icon: LayoutDashboard,
        roles: MODERATION,
      },
    ],
  },
  {
    label: "OYUNCULAR",
    items: [
      {
        href: "/admin/users",
        label: "Kullanıcılar",
        icon: Users,
        roles: MODERATION,
      },
      {
        href: "/admin/reports",
        label: "Rapor Merkezi",
        icon: Flag,
        roles: ALL,
      },
      {
        href: "/admin/skins",
        label: "Skin Moderasyonu",
        icon: Palette,
        roles: MODERATION,
      },
      {
        href: "/admin/skins/library",
        label: "Yüklenmiş Skinler",
        icon: Palette,
        roles: CONTENT,
      },
    ],
  },
  {
    label: "OYUN YÖNETİMİ",
    items: [
      {
        href: "/admin/operations",
        label: "FFA Kontrol Merkezi",
        icon: Activity,
        roles: OWNER,
      },
      {
        href: "/admin/tournament-rooms",
        label: "Turnuva Odaları",
        icon: Trophy,
        roles: OWNER,
      },
      {
        href: "/admin/servers",
        label: "Sunucu Sağlığı",
        icon: Server,
        roles: OWNER,
      },
      {
        href: "/admin/analytics",
        label: "Oyun Analitiği",
        icon: Activity,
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
        icon: Bell,
        roles: CONTENT,
      },
      { href: "/admin/seo", label: "SEO Yönetimi", icon: Search, roles: OWNER },
    ],
  },
  {
    label: "DENETİM",
    items: [
      {
        href: "/admin/last-winners",
        label: "Onur Tablosu Yönetimi",
        icon: Trophy,
        roles: OWNER,
      },
      {
        href: "/admin/records",
        label: "Rekor İnceleme",
        icon: Award,
        roles: OWNER,
      },
      {
        href: "/admin/alerts",
        label: "Sistem Uyarıları",
        icon: Bell,
        roles: OWNER,
      },
      {
        href: "/admin/security",
        label: "Yönetici Güvenliği",
        icon: ShieldCheck,
        roles: OWNER,
      },
      {
        href: "/admin/audit",
        label: "İşlem Kayıtları",
        icon: ClipboardList,
        roles: OWNER,
      },
    ],
  },
];

const PAGE_NAMES: Record<string, string> = {
  "/admin": "Genel Bakış",
  "/admin/users": "Kullanıcılar",
  "/admin/reports": "Rapor Merkezi",
  "/admin/skins": "Skin Moderasyonu",
  "/admin/skins/library": "Yüklenmiş Skinler",
  "/admin/servers": "Sunucu Sağlığı",
  "/admin/operations": "FFA Kontrol Merkezi",
  "/admin/analytics": "Oyun Analitiği",
  "/admin/records": "Rekor İnceleme",
  "/admin/last-winners": "Onur Tablosu Yönetimi",
  "/admin/alerts": "Sistem Uyarıları",
  "/admin/security": "Yönetici Güvenliği",
  "/admin/tournament-rooms": "Turnuva Odaları",
  "/admin/settings": "Oyun Ayarları",
  "/admin/announcements": "Duyurular",
  "/admin/lastupdates": "Güncellemeler",
  "/admin/seo": "SEO Yönetimi",
  "/admin/audit": "İşlem Kayıtları",
};

function roleLabel(role: string) {
  return (
    {
      owner: "Ana yönetici",
      administrator: "Yönetici",
      moderator: "Moderatör",
      support: "Destek",
    }[role] ?? role
  );
}

export default function AdminWorkspaceShell({
  children,
}: {
  children: ReactNode;
}) {
  const rawPathname = usePathname();
  const pathname = rawPathname.startsWith("/tr/")
    ? rawPathname.slice(3)
    : rawPathname === "/tr"
      ? "/"
      : rawPathname;
  const [selectedPath, setSelectedPath] = useState(pathname);
  const { theme, toggleTheme } = useAdminTheme();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const overviewRequestInFlight = useRef(false);

  const isLogin = pathname === "/admin/giris";

  const loadOverview = useCallback(async () => {
    if (isLogin || overviewRequestInFlight.current) return;
    overviewRequestInFlight.current = true;
    setRefreshing(true);
    try {
      const response = await fetch("/api/admin/overview", {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "Yönetim oturumu doğrulanamadı.");
      }
      setOverview(data as Overview);
      setNotice("");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Yönetim oturumu doğrulanamadı.",
      );
    } finally {
      overviewRequestInFlight.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, [isLogin]);

  useEffect(() => {
    if (isLogin) return;
    void loadOverview();
    const timer = window.setInterval(() => void loadOverview(), 15_000);
    return () => window.clearInterval(timer);
  }, [isLogin, loadOverview, pathname]);

  useEffect(() => {
    setNavigationOpen(false);
    setSelectedPath(pathname);
  }, [pathname]);

  async function logout() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Oturum kapatılamadı.");
      window.location.assign("/tr/admin/giris");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Oturum kapatılamadı.",
      );
      setRefreshing(false);
    }
  }

  if (isLogin) return <>{children}</>;

  const roles = overview?.roles ?? [];
  const visibleGroups = NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      item.roles.some((role) => roles.includes(role)),
    ),
  })).filter((group) => group.items.length > 0);
  const activeName = PAGE_NAMES[selectedPath] ?? "Yönetim Merkezi";
  const serverStatus = overview?.stats.serverStatus;
  const statusText = !overview
    ? loading
      ? "Oturum doğrulanıyor"
      : "Yönetim verisi bekleniyor"
    : serverStatus === null
      ? "Sistem erişimi doğrulandı"
      : serverStatus === "online"
        ? "Oyun sunucusu çevrimiçi"
        : "Server aktif değil. FFA'lar çalışmıyor.";

  return (
    <div className="ac-app-shell">
      <header className="ac-topbar">
        <Link
          href={roles.includes("support") ? "/admin/reports" : "/admin"}
          className="ac-brand"
          onClick={() =>
            setSelectedPath(
              roles.includes("support") ? "/admin/reports" : "/admin",
            )
          }
        >
          <span className="ac-brand-mark">A</span>
          <span className="ac-brand-word">
            <strong>AGARZ</strong>
            <small>CONTROL ROOM</small>
          </span>
        </Link>

        <div className="ac-topbar-center">
          <span className="ac-topbar-context">YÖNETİM</span>
          <ChevronRight size={14} />
          <strong>{activeName}</strong>
        </div>

        <div className="ac-topbar-actions">
          <div className={"ac-top-status " + (serverStatus ?? "restricted")}>
            <i />
            <span>{statusText}</span>
          </div>
          <span className="ac-top-user">
            <b>
              {overview?.currentUser.publicName ??
                (loading ? "Kontrol ediliyor" : "Yönetici")}
            </b>
            <small>{roles.map(roleLabel).join(" · ")}</small>
          </span>
          <button
            className="ac-top-icon ac-mobile-menu"
            type="button"
            onClick={() => setNavigationOpen((value) => !value)}
            aria-label={navigationOpen ? "Menüyü kapat" : "Menüyü aç"}
          >
            {navigationOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <button
            className="ac-top-icon"
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"
            }
            title={theme === "dark" ? "Açık tema" : "Koyu tema"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            className="ac-top-icon"
            type="button"
            onClick={() => void loadOverview()}
            disabled={refreshing}
            aria-label="Verileri yenile"
            title="Verileri yenile"
          >
            <RefreshCw size={16} className={refreshing ? "ac-spin" : ""} />
          </button>
          <Link href="/" className="ac-top-site">
            Siteyi aç <ChevronRight size={14} />
          </Link>
          <button
            className="ac-top-logout"
            type="button"
            onClick={() => void logout()}
            disabled={refreshing}
          >
            <LogOut size={15} />
            <span>Çıkış</span>
          </button>
        </div>
      </header>

      <div className="ac-workspace">
        <button
          className={"ac-nav-scrim" + (navigationOpen ? " is-open" : "")}
          type="button"
          aria-label="Menüyü kapat"
          onClick={() => setNavigationOpen(false)}
          tabIndex={navigationOpen ? 0 : -1}
        />
        <aside className={"ac-sidebar" + (navigationOpen ? " is-open" : "")}>
          <div className="ac-sidebar-profile">
            <span className="ac-sidebar-avatar">
              {(overview?.currentUser.publicName ?? "A")
                .slice(0, 1)
                .toLocaleUpperCase("tr-TR")}
            </span>
            <div>
              <strong>
                {overview?.currentUser.publicName ?? "Yönetici hesabı"}
              </strong>
              <small>GÜVENLİ OTURUM</small>
            </div>
            <span className="ac-online-dot" />
          </div>

          <nav className="ac-navigation" aria-label="Yönetim navigasyonu">
            {visibleGroups.map((group) => (
              <div className="ac-nav-group" key={group.label}>
                <span className="ac-nav-group-label">{group.label}</span>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = selectedPath === item.href;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      className={"ac-nav-link" + (active ? " is-active" : "")}
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        setSelectedPath(item.href);
                        setNavigationOpen(false);
                      }}
                    >
                      <Icon size={17} />
                      <span>{item.label}</span>
                      {active && <i />}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="ac-sidebar-footer">
            <span>
              <ShieldCheck size={16} />
            </span>
            <div>
              <strong>Yetki koruması aktif</strong>
              <small>İşlemler sunucu tarafında doğrulanır.</small>
            </div>
          </div>
        </aside>

        <div className="ac-main-column">
          {notice && (
            <div className="ac-shell-notice" role="status">
              <Shield size={15} />
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice("")}
                aria-label="Bildirimi kapat"
              >
                <X size={15} />
              </button>
            </div>
          )}
          <div className="ac-route-content">
            {selectedPath === "/admin" ? (
              <AdminControlCenter section="overview" />
            ) : selectedPath === "/admin/users" ? (
              <AdminControlCenter section="users" />
            ) : selectedPath === "/admin/reports" ? (
              <AdminControlCenter section="reports" />
            ) : selectedPath === "/admin/skins" ? (
              <AdminControlCenter section="skins" />
            ) : selectedPath === "/admin/audit" ? (
              <AdminControlCenter section="audit" />
            ) : selectedPath === "/admin/settings" ? (
              <AdminSettingsWorkspace />
            ) : selectedPath === "/admin/operations" ? (
              <AdminSystemClient />
            ) : selectedPath === "/admin/analytics" ? (
              <AdminAnalytics />
            ) : selectedPath === "/admin/last-winners" ? (
              <AdminLastWinners />
            ) : selectedPath === "/admin/records" ? (
              <AdminOperationsCenter key={selectedPath} initialTab="records" showTabs={false} />
            ) : selectedPath === "/admin/alerts" ? (
              <AdminOperationsCenter key={selectedPath} initialTab="alerts" showTabs={false} />
            ) : selectedPath === "/admin/security" ? (
              <AdminOperationsCenter key={selectedPath} initialTab="security" showTabs={false} />
            ) : selectedPath === "/admin/tournament-rooms" ? (
              <TournamentRoomManager />
            ) : selectedPath === "/admin/servers" ? (
              <AdminServers />
            ) : selectedPath === "/admin/announcements" ? (
              <AdminAnnouncementsClient />
            ) : selectedPath === "/admin/lastupdates" ? (
              <AdminUpdatesClient />
            ) : selectedPath === "/admin/seo" ? (
              <AdminSeo canEdit={roles.includes("owner")} />
            ) : selectedPath === "/admin/skins/library" ? (
              <SkinLibraryClient />
            ) : (
              children
            )}
          </div>
          <footer className="ac-footer">
            <span>AGARZ CONTROL ROOM</span>
            <span>© {new Date().getFullYear()} · Yetkili erişim</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
