"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import AdminServers from "./admin-servers";
import AdminSeo from "./admin-seo";
import { useAdminTheme } from "./admin-theme-provider";
import {
  Activity,
  Ban,
  ClipboardList,
  Crown,
  Flag,
  Gamepad2,
  History,
  LayoutDashboard,
  Megaphone,
  Moon,
  Palette,
  Sun,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

const ADMIN_ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  administrator: "Admin",
  moderator: "Moderator",
  support: "Support",
};

type Overview = {
  stats: {
    users: number;
    activeBans: number;
    openReports: number;
    activeUsers: number;
    uptimeMinutes: number | null;
    serverStatus: "online" | "degraded" | "offline" | null;
    activePlayers: number | null;
  };
  roles: string[];
  currentUser: { id: string; email: string; publicName: string };
  audit: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string | null;
    reason: string | null;
    createdAt: string;
  }>;
};
type AdminUser = {
  id: string;
  email: string | null;
  status: string;
  isTemporary: boolean;
  temporaryExpiresAt: string | null;
  publicName: string;
  membershipNumber: number;
  profileCode: string;
  isPublic: boolean;
  goldBalance: number;
  createdAt: string;
  isBanned: boolean;
  isAdmin: boolean;
  roles: string[];
};
type AdminReport = {
  id: string;
  targetUserId: string | null;
  category: string;
  details: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  reporterName: string;
  targetName: string | null;
  chatMuted: boolean;
  chatMuteExpiresAt: string | null;
  createdAt: string;
};
type AdminSkin = {
  id: string;
  name: string;
  imageUrl: string;
  priceGold: number;
  ownerName: string;
  createdAt: string;
};
type GameSettings = {
  maintenanceMode: boolean;
  chatEnabled: boolean;
  ffaEnabled: boolean;
  maxPlayersPerRoom: number;
  matchDurationMinutes: number;
};
type WalletHistoryEntry = {
  id: string;
  entryType: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  actorUserId: string | null;
  createdAt: string;
};
type BanRecord = {
  id: string;
  reason: string;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  state: "active" | "expired" | "revoked";
  actorName: string;
};

type AdminActivityEntry = {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  subjectUserId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: "success" | "failed";
  source: string | null;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export default function AdminClient({
  initialSection = "overview",
}: {
  initialSection?: string;
}) {
  const { theme, toggleTheme } = useAdminTheme();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [canResolveReports, setCanResolveReports] = useState(false);
  const [reportFilter, setReportFilter] = useState("open");
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);
  const [pendingSkins, setPendingSkins] = useState<AdminSkin[]>([]);
  const [canModerateSkins, setCanModerateSkins] = useState(false);
  const [canUploadCatalogSkins, setCanUploadCatalogSkins] = useState(false);
  const [catalogSkinUploading, setCatalogSkinUploading] = useState(false);
  const [skinBusyId, setSkinBusyId] = useState<string | null>(null);
  const [gameSettings, setGameSettings] = useState<GameSettings | null>(null);
  const [canEditSettings, setCanEditSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [canModerate, setCanModerate] = useState(false);
  const [canManageWallet, setCanManageWallet] = useState(false);
  const [goldTarget, setGoldTarget] = useState<AdminUser | null>(null);
  const [goldOperation, setGoldOperation] = useState<"credit" | "debit">(
    "credit",
  );
  const [goldAmount, setGoldAmount] = useState("100");
  const [goldReason, setGoldReason] = useState("Admin test wallet adjustment");
  const [goldSubmitting, setGoldSubmitting] = useState(false);
  const [goldHistory, setGoldHistory] = useState<WalletHistoryEntry[]>([]);
  const [goldBalance, setGoldBalance] = useState(0);
  const [goldHistoryLoading, setGoldHistoryLoading] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [roleBusyUserId, setRoleBusyUserId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Yönetim erişimi kontrol ediliyor...");
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [access, setAccess] = useState<
    "checking" | "allowed" | "denied" | "login"
  >("checking");
  const [banTarget, setBanTarget] = useState<AdminUser | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banMode, setBanMode] = useState<"hours" | "until" | "permanent">(
    "hours",
  );
  const [banHours, setBanHours] = useState("24");
  const [banUntil, setBanUntil] = useState("");
  const [banSubmitting, setBanSubmitting] = useState(false);
  const [banHistoryTarget, setBanHistoryTarget] = useState<AdminUser | null>(
    null,
  );
  const [banHistory, setBanHistory] = useState<BanRecord[]>([]);
  const [banHistoryLoading, setBanHistoryLoading] = useState(false);
  const [temporaryEmail, setTemporaryEmail] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [temporaryName, setTemporaryName] = useState("");
  const [temporaryHours, setTemporaryHours] = useState("24");
  const [creatingTemporary, setCreatingTemporary] = useState(false);
  const [activityEntries, setActivityEntries] = useState<AdminActivityEntry[]>(
    [],
  );
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityOffset, setActivityOffset] = useState(0);
  const [activityHasMore, setActivityHasMore] = useState(false);
  const activityLimit = 200;

  async function logoutAdmin() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      setStatus("Admin oturumu kapatılamadı. Lütfen tekrar dene.");
      return;
    }
    window.location.replace("/admin/giris");
  }

  async function createTemporaryAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingTemporary(true);
    setStatus("Geçici hesap oluşturuluyor...");
    try {
      const response = await fetch("/api/admin/users/temporary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: temporaryEmail,
          password: temporaryPassword,
          publicName: temporaryName,
          expiresInHours: Number(temporaryHours),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Geçici hesap oluşturulamadı.");
      setTemporaryEmail("");
      setTemporaryPassword("");
      setTemporaryName("");
      setTemporaryHours("24");
      setStatus(
        "Geçici hesap oluşturuldu. Son kullanma: " +
          new Date(data.user.temporaryExpiresAt).toLocaleString("tr-TR"),
      );
      await searchUsers("");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Geçici hesap oluşturulamadı.",
      );
    } finally {
      setCreatingTemporary(false);
    }
  }

  async function disableTemporaryAccount(user: AdminUser) {
    if (
      !window.confirm(
        user.publicName +
          " adlı geçici hesabı devre dışı bırakmak istiyor musun?",
      )
    )
      return;
    setStatus("Geçici hesap devre dışı bırakılıyor...");
    try {
      const response = await fetch("/api/admin/users/temporary/" + user.id, {
        method: "PATCH",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Hesap devre dışı bırakılamadı.");
      setStatus("Geçici hesap devre dışı bırakıldı.");
      await searchUsers();
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Hesap devre dışı bırakılamadı.",
      );
    }
  }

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
    if (!response.ok)
      throw new Error(data?.error ?? "Yönetim verileri alınamadı.");
    setOverview(data);
    setIsOwner((data.roles ?? []).includes("owner"));
    setAccess("allowed");
    setStatus("");
  }, []);

  const searchUsers = useCallback(
    async (term = query) => {
      setSearching(true);
      try {
        const response = await fetch(
          `/api/admin/users?q=${encodeURIComponent(term)}`,
          { cache: "no-store" },
        );
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "Kullanıcılar yüklenemedi.");
        setUsers(data.users ?? []);
        setCanModerate(Boolean(data.permissions?.canModerate));
        setCanManageWallet(Boolean(data.permissions?.canManageWallet));
      } catch (error) {
        setStatus(
          error instanceof Error ? error.message : "Kullanıcılar yüklenemedi.",
        );
      } finally {
        setSearching(false);
      }
    },
    [query],
  );

  const loadReports = useCallback(
    async (filter = reportFilter) => {
      const suffix =
        filter === "all" ? "" : `?status=${encodeURIComponent(filter)}`;
      const response = await fetch("/api/admin/reports" + suffix, {
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Rapor kuyruğu alınamadı.");
      setReports(data.reports ?? []);
      setCanResolveReports(Boolean(data.permissions?.canModerate));
    },
    [reportFilter],
  );

  const loadPendingSkins = useCallback(async () => {
    const response = await fetch("/api/admin/skins", { cache: "no-store" });
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(data?.error ?? "Skin onay kuyruğu alınamadı.");
    setPendingSkins(data.skins ?? []);
    setCanModerateSkins(Boolean(data.permissions?.canModerate));
    setCanUploadCatalogSkins(Boolean(data.permissions?.canUploadCatalog));
  }, []);

  const loadGameSettings = useCallback(async () => {
    const response = await fetch("/api/admin/settings", { cache: "no-store" });
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(data?.error ?? "Oyun ayarları alınamadı.");
    setGameSettings(data.settings);
    setCanEditSettings(Boolean(data.permissions?.canEdit));
  }, []);

  const loadActivity = useCallback(
    async (offset = activityOffset) => {
      setActivityLoading(true);
      try {
        const response = await fetch(
          `/api/admin/activity?limit=${activityLimit}&offset=${offset}`,
          { cache: "no-store" },
        );
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.error ?? "İşlem geçmişi alınamadı.");
        setActivityEntries(data.entries ?? []);
        setActivityHasMore(Boolean(data.hasMore));
        setActivityOffset(offset);
      } catch (error) {
        setStatus(
          error instanceof Error ? error.message : "İşlem geçmişi alınamadı.",
        );
      } finally {
        setActivityLoading(false);
      }
    },
    [activityLimit, activityOffset],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await loadOverview();
      if (initialSection === "users") await searchUsers("");
      if (initialSection === "reports") await loadReports();
      if (initialSection === "skins") await loadPendingSkins();
      if (initialSection === "settings") await loadGameSettings();
      if (initialSection === "audit") await loadActivity();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Panel yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [
    initialSection,
    loadActivity,
    loadGameSettings,
    loadOverview,
    loadPendingSkins,
    loadReports,
    searchUsers,
  ]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function updateReport(
    reportId: string,
    nextStatus: "reviewing" | "resolved" | "dismissed",
  ) {
    setReportBusyId(reportId);
    setStatus("Rapor durumu güncelleniyor...");
    try {
      const response = await fetch(`/api/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Rapor güncellenemedi.");
      await loadReports();
      setStatus(
        nextStatus === "reviewing"
          ? "Rapor incelemeye alındı."
          : nextStatus === "resolved"
            ? "Rapor çözüldü olarak işaretlendi."
            : "Rapor reddedildi.",
      );
      await loadOverview();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Rapor güncellenemedi.",
      );
    } finally {
      setReportBusyId(null);
    }
  }

  async function updateReportChatMute(report: AdminReport) {
    if (!report.targetUserId) return;
    let payload:
      | { action: "mute"; reason: string; durationHours: number }
      | { action: "unmute" };
    if (report.chatMuted) {
      payload = { action: "unmute" };
    } else {
      const reason = window.prompt(
        "Sohbet yasağı gerekçesi:",
        "Oyuncu bildirimi: " + report.category,
      );
      if (!reason || reason.trim().length < 5) {
        setStatus("Sohbet yasağı için en az 5 karakterlik gerekçe gerekli.");
        return;
      }
      const rawHours = window.prompt(
        "Sohbet yasağı süresi (1–720 saat):",
        "24",
      );
      if (rawHours === null) return;
      const durationHours = Number(rawHours);
      if (
        !Number.isInteger(durationHours) ||
        durationHours < 1 ||
        durationHours > 720
      ) {
        setStatus("Sohbet yasağı süresi 1–720 saat arasında olmalı.");
        return;
      }
      payload = { action: "mute", reason: reason.trim(), durationHours };
    }

    setReportBusyId(report.id);
    setStatus(
      report.chatMuted
        ? "Sohbet yasağı kaldırılıyor..."
        : "Sohbet yasağı uygulanıyor...",
    );
    try {
      const response = await fetch(
        "/api/admin/users/" + report.targetUserId + "/chat-mute",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Sohbet yasağı güncellenemedi.");
      await loadReports();
      setStatus(
        report.chatMuted
          ? "Oyuncunun sohbet yasağı kaldırıldı."
          : "Oyuncunun sohbeti " +
              new Date(data.expiresAt).toLocaleString("tr-TR") +
              " tarihine kadar yasaklandı.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Sohbet yasağı güncellenemedi.",
      );
    } finally {
      setReportBusyId(null);
    }
  }

  async function saveGameSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!gameSettings) return;
    setSavingSettings(true);
    setStatus("Oyun ayarları kaydediliyor...");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gameSettings),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Oyun ayarları kaydedilemedi.");
      setGameSettings(data.settings);
      setStatus(
        "Oyun ayarları kaydedildi. Oyun sunucusu yaklaşık 10 saniye içinde yeni değerleri alır.",
      );
      await loadOverview();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Oyun ayarları kaydedilemedi.",
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function uploadCatalogSkin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setCatalogSkinUploading(true);
    setStatus("Skin genel kataloğa yükleniyor...");
    try {
      const response = await fetch("/api/admin/skins/upload", {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Genel skin yüklenemedi.");
      form.reset();
      setStatus(data.skin?.message ?? "Skin genel kataloğa eklendi.");
      await loadPendingSkins();
      await loadOverview();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Genel skin yüklenemedi.",
      );
    } finally {
      setCatalogSkinUploading(false);
    }
  }

  async function moderateSkin(skin: AdminSkin, decision: "approve" | "reject") {
    setSkinBusyId(skin.id);
    setStatus(
      decision === "approve" ? "Skin yayınlanıyor..." : "Skin reddediliyor...",
    );
    try {
      const response = await fetch(`/api/admin/skins/${skin.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Skin moderasyonu başarısız.");
      await loadPendingSkins();
      await loadOverview();
      setStatus(
        decision === "approve"
          ? skin.name + " markette yayınlandı."
          : skin.name + " reddedildi.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Skin moderasyonu başarısız.",
      );
    } finally {
      setSkinBusyId(null);
    }
  }

  async function openBanHistory(user: AdminUser) {
    setBanHistoryTarget(user);
    setBanHistory([]);
    setBanHistoryLoading(true);
    try {
      const response = await fetch(`/api/admin/users/${user.id}/bans`, {
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Ban geçmişi alınamadı.");
      setBanHistory(data.bans ?? []);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Ban geçmişi alınamadı.",
      );
    } finally {
      setBanHistoryLoading(false);
    }
  }

  async function changeProfileCode(user: AdminUser) {
    const profileCode = window.prompt(
      "Yeni profil kodu (1–32 harf, rakam veya tire):",
      user.profileCode,
    );
    if (!profileCode || profileCode === user.profileCode) return;
    const reason = window.prompt(
      "Değişiklik gerekçesi (en az 5 karakter):",
      "Yönetici profil kodu düzenlemesi",
    );
    if (!reason || reason.trim().length < 5) {
      setStatus("Profil kodu değişikliği için gerekçe gerekli.");
      return;
    }
    setStatus("Profil kodu güncelleniyor...");
    try {
      const response = await fetch(`/api/admin/users/${user.id}/profile-code`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileCode: profileCode.trim(),
          reason: reason.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Profil kodu değiştirilemedi.");
      setStatus(
        `${user.publicName} profil bağlantısı /home/${data.profileCode} olarak güncellendi. Üyelik numarası #${data.membershipNumber} değişmedi.`,
      );
      await searchUsers();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Profil kodu değiştirilemedi.",
      );
    }
  }

  async function submitGoldAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!goldTarget) return;
    setGoldSubmitting(true);
    setStatus("Gold bakiyesi güncelleniyor...");
    try {
      const response = await fetch(`/api/admin/users/${goldTarget.id}/wallet`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operation: goldOperation,
          amount: Number(goldAmount),
          reason: goldReason.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Gold bakiyesi güncellenemedi.");
      setStatus(
        `${data.publicName} hesabının yeni bakiyesi: ${Number(data.balance).toLocaleString("tr-TR")} Gold.`,
      );
      setGoldTarget(null);
      await loadOverview();
      await searchUsers("");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Gold bakiyesi güncellenemedi.",
      );
    } finally {
      setGoldSubmitting(false);
    }
  }

  async function changeRole(
    user: AdminUser,
    role: "administrator" | "moderator" | "support",
    action: "grant" | "revoke",
  ) {
    if (roleBusyUserId) return;
    setRoleBusyUserId(user.id);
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
      setStatus(
        action === "grant"
          ? user.publicName +
              " kullanıcısına " +
              ADMIN_ROLE_LABELS[role] +
              " rolü verildi."
          : user.publicName +
              " kullanıcısından " +
              ADMIN_ROLE_LABELS[role] +
              " rolü kaldırıldı.",
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Rol güncellenemedi.");
    } finally {
      setRoleBusyUserId(null);
    }
  }
  async function moderate(user: AdminUser, action: "ban" | "unban") {
    if (action === "ban") {
      setBanTarget(user);
      setBanReason("");
      setBanMode("hours");
      setBanHours("24");
      setBanUntil("");
      return;
    }
    setStatus("Moderasyon işlemi uygulanıyor...");
    try {
      const response = await fetch(`/api/admin/users/${user.id}/unban`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "İşlem tamamlanamadı.");
      await loadOverview();
      await searchUsers();
      setStatus("Oyuncunun aktif yasakları kaldırıldı.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Moderasyon işlemi başarısız.",
      );
    }
  }

  async function submitBan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!banTarget) return;
    setBanSubmitting(true);
    setStatus("Ban işlemi uygulanıyor...");
    try {
      const choice =
        banMode === "permanent"
          ? { permanent: true }
          : banMode === "until"
            ? { expiresAt: new Date(banUntil).toISOString() }
            : { durationHours: Number(banHours) };
      const response = await fetch(`/api/admin/users/${banTarget.id}/ban`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: banReason, ...choice }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Ban işlemi tamamlanamadı.");
      const targetName = banTarget.publicName;
      setBanTarget(null);
      await loadOverview();
      await searchUsers();
      setStatus(`${targetName} için ban başarıyla kaydedildi.`);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Ban işlemi başarısız.",
      );
    } finally {
      setBanSubmitting(false);
    }
  }

  return (
    <main className="admin-shell" data-page={initialSection}>
      <header className="admin-topbar">
        <Link href="/" className="admin-brand">
          <span>A</span> AGARZ <small>CONTROL</small>
        </Link>
        <div className="admin-top-actions">
          {overview && (
            <span>
              {overview.currentUser.publicName} ·{" "}
              {overview.roles
                .map((role) => ADMIN_ROLE_LABELS[role] ?? role)
                .join(", ")}
            </span>
          )}
          <button
            type="button"
            className="admin-theme-toggle"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"
            }
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            {theme === "dark" ? "Açık tema" : "Koyu tema"}
          </button>
          <button type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={15} /> Yenile
          </button>
          <Link href="/">Siteye dön</Link>
          <button type="button" onClick={() => void logoutAdmin()}>
            Çıkış yap
          </button>
        </div>
      </header>

      <div className="admin-layout">
        <aside className="admin-sidebar">
          <span className="admin-sidebar-label">WORKSPACE</span>
          <Link className="admin-nav-link" href="/admin#overview">
            <LayoutDashboard size={17} />
            <span>Genel Bakış</span>
          </Link>
          {isOwner && (
            <Link className="admin-nav-link" href="/admin/servers">
              <Server size={17} />
              <span>Sunucular</span>
            </Link>
          )}
          {isOwner && (
            <Link className="admin-nav-link" href="/admin/system">
              <Gamepad2 size={17} />
              <span>FFA System</span>
            </Link>
          )}
          <span className="admin-sidebar-label admin-sidebar-group-label">
            PLAYER OPERATIONS
          </span>
          {(isOwner ||
            overview?.roles.some((role) =>
              ["administrator", "moderator"].includes(role),
            )) && (
            <Link className="admin-nav-link" href="/admin/users">
              <Users size={17} />
              <span>Kullanıcılar</span>
            </Link>
          )}
          {(isOwner ||
            overview?.roles.some((role) =>
              ["administrator", "moderator", "support"].includes(role),
            )) && (
            <Link className="admin-nav-link" href="/admin/reports">
              <Flag size={17} />
              <span>Raporlar</span>
            </Link>
          )}
          {(isOwner ||
            overview?.roles.some((role) =>
              ["administrator", "moderator"].includes(role),
            )) && (
            <Link className="admin-nav-link" href="/admin/skins">
              <Palette size={17} />
              <span>Skinler</span>
            </Link>
          )}
          <span className="admin-sidebar-label admin-sidebar-group-label">
            SYSTEM
          </span>
          {isOwner && (
            <Link className="admin-nav-link" href="/admin/seo">
              <Search size={17} />
              <span>SEO Yönetimi</span>
            </Link>
          )}
          {isOwner && (
            <Link className="admin-nav-link" href="/admin/settings">
              <Settings size={17} />
              <span>Sistem Ayarları</span>
            </Link>
          )}
          {isOwner && (
            <Link className="admin-nav-link" href="/admin/audit">
              <ClipboardList size={17} />
              <span>İşlem Geçmişi</span>
            </Link>
          )}
          {(isOwner || overview?.roles.includes("administrator")) && (
            <Link className="admin-nav-link" href="/admin/lastupdates">
              <History size={17} />
              <span>Son Güncellemeler</span>
            </Link>
          )}
          {(isOwner || overview?.roles.includes("administrator")) && (
            <Link className="admin-nav-link" href="/admin/announcements">
              <Megaphone size={17} />
              <span>Oyuncu Duyuruları</span>
            </Link>
          )}
          <div className="admin-sidebar-bottom">
            <span>Güvenli yönetim alanı</span>
            <small>Yetki kontrolü sunucu tarafında</small>
          </div>
        </aside>
        <section className="admin-content">
          <div className="admin-heading">
            <div>
              <p className="admin-kicker">SYSTEM MANAGEMENT</p>
              <h1>
                {{
                  overview: "Yönetim merkezi",
                  users: "Kullanıcı yönetimi",
                  reports: "Oyuncu raporları",
                  skins: "Skin onay kuyruğu",
                  settings: "Oyun ve sunucu ayarları",
                  audit: "İşlem geçmişi",
                  servers: "Sunucu yönetimi",
                  seo: "SEO yönetimi",
                }[initialSection] ?? "Yönetim paneli"}
              </h1>
              <p>
                {{
                  overview:
                    "AGARZ operasyonlarını, oyuncuları ve oyun altyapısını tek yerden yönetin.",
                  users:
                    "Hesapları, rolleri, Gold bakiyelerini ve oyuncu güvenliğini yönetin.",
                  reports:
                    "Oyuncu bildirimlerini inceleyin ve moderasyon kararlarını takip edin.",
                  skins:
                    "Oyuncu skinlerini doğrulayın, onaylayın veya reddedin.",
                  settings:
                    "Oyun kurallarını ve küresel FFA seçeneklerini kontrol edin.",
                  audit:
                    "Hesap ve yönetici işlemlerini denetlenebilir biçimde inceleyin.",
                  servers:
                    "Canlı sunucu örneklerini ve oda sağlığını takip edin.",
                  seo: "Sayfa meta verilerini ve arama görünürlüğünü yönetin.",
                }[initialSection] ??
                  "Oyuncu güvenliği, hesaplar ve moderasyon kayıtları."}
              </p>
            </div>
            <ShieldCheck size={34} />
          </div>

          {status && (
            <div
              className={
                access === "denied" ? "admin-message denied" : "admin-message"
              }
              role="status"
            >
              {status}
            </div>
          )}
          {access === "login" && (
            <Link className="admin-action-link" href="/?auth=login">
              Hesaba giriş yap →
            </Link>
          )}
          {access === "denied" && (
            <p className="admin-muted">
              Ana yönetici yetkisi ilk hesap oluşturulduktan sonra{" "}
              <code>pnpm admin:bootstrap</code> komutuyla verilir.
            </p>
          )}

          {access === "allowed" && overview && (
            <>
              <div className="admin-stats" id="overview">
                {isOwner && (
                  <>
                    <article>
                      <Activity />
                      <span>Genel sistem durumu</span>
                      <strong
                        className={
                          "admin-overview-state " +
                          (overview.stats.serverStatus ?? "offline")
                        }
                      >
                        {overview.stats.serverStatus === "online"
                          ? "Çevrimiçi"
                          : overview.stats.serverStatus === "degraded"
                            ? "Sorunlu"
                            : "Çevrimdışı"}
                      </strong>
                    </article>
                  </>
                )}
                <article>
                  <Users />
                  <span>Aktif kullanıcılar · son 5 dk.</span>
                  <strong>{overview.stats.activeUsers}</strong>
                </article>
                {isOwner && (
                  <>
                    <article>
                      <Activity />
                      <span>Sunucu çalışma süresi</span>
                      <strong>
                        {overview.stats.uptimeMinutes === null
                          ? "Bilinmiyor"
                          : overview.stats.uptimeMinutes.toLocaleString(
                              "tr-TR",
                            ) + " dakika"}
                      </strong>
                    </article>
                    <article>
                      <Users />
                      <span>Oyundaki aktif oyuncular</span>
                      <strong>{overview.stats.activePlayers ?? "—"}</strong>
                    </article>
                  </>
                )}
              </div>

              {initialSection === "overview" && (
                <section className="admin-dashboard-overview">
                  <div className="admin-dashboard-intro">
                    <div>
                      <p className="admin-kicker">OPERATIONS OVERVIEW</p>
                      <h2>Yönetim merkezi</h2>
                      <p>
                        Oyuncu hesaplarını, moderasyonu ve sunucu durumunu tek
                        yerden yönetin.
                      </p>
                    </div>
                    <span className="admin-dashboard-live">
                      <i />
                      {overview.stats.serverStatus === "online"
                        ? "Sistem çevrimiçi"
                        : overview.stats.serverStatus === "degraded"
                          ? "Sistem kontrol edilmeli"
                          : "Sunucu çevrimdışı"}
                    </span>
                  </div>
                  <div className="admin-dashboard-cards">
                    <Link href="/admin/users" className="admin-dashboard-card">
                      <span className="admin-dashboard-icon">
                        <Users size={20} />
                      </span>
                      <span className="admin-dashboard-copy">
                        <small>ACCOUNTS</small>
                        <strong>Kullanıcı yönetimi</strong>
                        <em>
                          Hesapları, rolleri ve oyuncu durumlarını yönetin.
                        </em>
                      </span>
                      <b>{overview.stats.users.toLocaleString("tr-TR")}</b>
                    </Link>
                    <Link
                      href="/admin/reports"
                      className="admin-dashboard-card"
                    >
                      <span className="admin-dashboard-icon">
                        <Flag size={20} />
                      </span>
                      <span className="admin-dashboard-copy">
                        <small>MODERATION</small>
                        <strong>Rapor kuyruğu</strong>
                        <em>İnceleme bekleyen oyuncu bildirimlerini açın.</em>
                      </span>
                      <b>
                        {overview.stats.openReports.toLocaleString("tr-TR")}
                      </b>
                    </Link>
                    <Link href="/admin/users" className="admin-dashboard-card">
                      <span className="admin-dashboard-icon">
                        <ShieldCheck size={20} />
                      </span>
                      <span className="admin-dashboard-copy">
                        <small>SAFETY</small>
                        <strong>Aktif yaptırımlar</strong>
                        <em>Yürürlükteki oyuncu yasaklarını görüntüleyin.</em>
                      </span>
                      <b>{overview.stats.activeBans.toLocaleString("tr-TR")}</b>
                    </Link>
                    {isOwner && (
                      <Link
                        href="/admin/servers"
                        className="admin-dashboard-card"
                      >
                        <span className="admin-dashboard-icon">
                          <Server size={20} />
                        </span>
                        <span className="admin-dashboard-copy">
                          <small>INFRASTRUCTURE</small>
                          <strong>Sunucu yönetimi</strong>
                          <em>
                            Sunucu sağlığını ve çalışma metriklerini inceleyin.
                          </em>
                        </span>
                        <b>OPEN</b>
                      </Link>
                    )}
                    {isOwner && (
                      <Link
                        href="/admin/settings"
                        className="admin-dashboard-card"
                      >
                        <span className="admin-dashboard-icon">
                          <Settings size={20} />
                        </span>
                        <span className="admin-dashboard-copy">
                          <small>CONFIGURATION</small>
                          <strong>Oyun ayarları</strong>
                          <em>
                            Oyun kurallarını ve sistem seçeneklerini düzenleyin.
                          </em>
                        </span>
                        <b>OPEN</b>
                      </Link>
                    )}
                  </div>
                </section>
              )}

              {initialSection === "servers" && <AdminServers />}
              {initialSection === "seo" && <AdminSeo canEdit={isOwner} />}

              {initialSection === "users" && (
                <section className="admin-section" id="users">
                  <div className="admin-section-title">
                    <div>
                      <h2>Oyuncu yönetimi</h2>
                      <p>Hesap ara ve moderasyon uygula.</p>
                    </div>
                  </div>
                  <form
                    className="admin-search"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void searchUsers();
                    }}
                  >
                    <Search size={17} />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Oyuncu adı veya e-posta ara..."
                    />
                    <button type="submit" disabled={searching}>
                      {searching ? "Aranıyor..." : "Ara"}
                    </button>
                  </form>
                  {isOwner && (
                    <form
                      className="admin-temporary-account-form"
                      onSubmit={(event) => void createTemporaryAccount(event)}
                    >
                      <div>
                        <h3>Geçici hesap oluştur</h3>
                        <p>
                          Hesap belirtilen süre sonunda otomatik olarak giriş
                          yapamaz.
                        </p>
                      </div>
                      <label>
                        Oyuncu adı
                        <input
                          value={temporaryName}
                          onChange={(event) =>
                            setTemporaryName(event.target.value)
                          }
                          minLength={3}
                          maxLength={24}
                          required
                        />
                      </label>
                      <label>
                        E-posta
                        <input
                          type="email"
                          value={temporaryEmail}
                          onChange={(event) =>
                            setTemporaryEmail(event.target.value)
                          }
                          required
                        />
                      </label>
                      <label>
                        İlk parola
                        <input
                          type="password"
                          value={temporaryPassword}
                          onChange={(event) =>
                            setTemporaryPassword(event.target.value)
                          }
                          minLength={10}
                          maxLength={128}
                          required
                        />
                      </label>
                      <label>
                        Geçerlilik (saat)
                        <input
                          type="number"
                          min={1}
                          max={2160}
                          value={temporaryHours}
                          onChange={(event) =>
                            setTemporaryHours(event.target.value)
                          }
                          required
                        />
                      </label>
                      <button type="submit" disabled={creatingTemporary}>
                        {creatingTemporary
                          ? "Oluşturuluyor..."
                          : "Geçici hesap oluştur"}
                      </button>
                    </form>
                  )}
                  <div className="admin-user-list">
                    {users.map((user) => (
                      <article className="admin-user" key={user.id}>
                        <div className="admin-user-avatar">
                          {user.publicName.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="admin-user-info">
                          <strong>{user.publicName}</strong>
                          <span>{user.email ?? "E-posta yok"}</span>
                          <small>
                            {new Date(user.createdAt).toLocaleDateString(
                              "tr-TR",
                            )}
                          </small>
                          {user.isTemporary && (
                            <small>
                              Geçici · Son:{" "}
                              {user.temporaryExpiresAt
                                ? new Date(
                                    user.temporaryExpiresAt,
                                  ).toLocaleString("tr-TR")
                                : "Süre tanımsız"}
                            </small>
                          )}
                        </div>
                        <div className="admin-user-state">
                          <span>
                            {user.status === "active"
                              ? "AKTİF"
                              : user.status === "suspended"
                                ? "ASKIYA ALINDI"
                                : user.status === "deleted"
                                  ? "SİLİNDİ"
                                  : user.status}
                          </span>
                          {user.isBanned && <b>YASAKLI</b>}
                          {user.roles.map((role) => (
                            <small key={role}>
                              {ADMIN_ROLE_LABELS[role] ?? role}
                            </small>
                          ))}
                        </div>
                        {isOwner && user.id !== overview.currentUser.id && (
                          <div className="admin-role-controls">
                            <select
                              aria-label={
                                user.publicName + " için yönetici rolü"
                              }
                              id={"role-" + user.id}
                              defaultValue={
                                (
                                  [
                                    "administrator",
                                    "moderator",
                                    "support",
                                  ] as const
                                ).find((role) => !user.roles.includes(role)) ??
                                ""
                              }
                              disabled={
                                roleBusyUserId === user.id ||
                                user.roles.length >= 3
                              }
                            >
                              {(
                                [
                                  "administrator",
                                  "moderator",
                                  "support",
                                ] as const
                              )
                                .filter((role) => !user.roles.includes(role))
                                .map((role) => (
                                  <option key={role} value={role}>
                                    {ADMIN_ROLE_LABELS[role]}
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              disabled={
                                roleBusyUserId === user.id ||
                                !(
                                  [
                                    "administrator",
                                    "moderator",
                                    "support",
                                  ] as const
                                ).some((role) => !user.roles.includes(role))
                              }
                              onClick={() => {
                                const select = document.getElementById(
                                  "role-" + user.id,
                                ) as HTMLSelectElement | null;
                                if (
                                  select?.value &&
                                  [
                                    "administrator",
                                    "moderator",
                                    "support",
                                  ].includes(select.value)
                                )
                                  void changeRole(
                                    user,
                                    select.value as
                                      "administrator" | "moderator" | "support",
                                    "grant",
                                  );
                              }}
                            >
                              {roleBusyUserId === user.id
                                ? "Kaydediliyor..."
                                : "Rol ver"}
                            </button>
                            {user.roles
                              .filter((role) => role !== "owner")
                              .map((role) => (
                                <button
                                  key={role}
                                  type="button"
                                  onClick={() =>
                                    void changeRole(
                                      user,
                                      role as
                                        | "administrator"
                                        | "moderator"
                                        | "support",
                                      "revoke",
                                    )
                                  }
                                >
                                  {ADMIN_ROLE_LABELS[role] ?? role} kaldır
                                </button>
                              ))}
                          </div>
                        )}
                        <button
                          className="ban-history-button"
                          type="button"
                          onClick={() => void openBanHistory(user)}
                        >
                          Ban geçmişi
                        </button>
                        {user.isTemporary &&
                          user.status === "active" &&
                          isOwner && (
                            <button
                              className="ban-button"
                              type="button"
                              onClick={() => void disableTemporaryAccount(user)}
                            >
                              Geçici hesabı kapat
                            </button>
                          )}
                        {canManageWallet && (!user.isAdmin || isOwner) && (
                          <button
                            className="gold-adjust-button"
                            type="button"
                            onClick={() => {
                              setGoldTarget(user);
                              setGoldOperation("credit");
                              setGoldAmount("100");
                              setGoldReason("Yönetici Gold düzenlemesi");
                              setGoldBalance(user.goldBalance);
                              setGoldHistory([]);
                              if (isOwner) {
                                setGoldHistoryLoading(true);
                                void fetch(
                                  "/api/admin/users/" + user.id + "/wallet",
                                  { cache: "no-store" },
                                )
                                  .then(async (response) => {
                                    const data = await response
                                      .json()
                                      .catch(() => null);
                                    if (!response.ok)
                                      throw new Error(
                                        data?.error ??
                                          "Gold geçmişi alınamadı.",
                                      );
                                    setGoldBalance(
                                      Number(
                                        data.balance?.gold ?? user.goldBalance,
                                      ),
                                    );
                                    setGoldHistory(data.history ?? []);
                                  })
                                  .catch((error) =>
                                    setStatus(
                                      error instanceof Error
                                        ? error.message
                                        : "Gold geçmişi alınamadı.",
                                    ),
                                  )
                                  .finally(() => setGoldHistoryLoading(false));
                              } else {
                                setGoldHistoryLoading(false);
                              }
                            }}
                          >
                            Gold düzenle
                          </button>
                        )}
                        {canModerate &&
                          user.id !== overview.currentUser.id &&
                          (!user.isAdmin || overview.roles.includes("owner")) &&
                          (user.isBanned ? (
                            <button
                              className="unban-button"
                              type="button"
                              onClick={() => void moderate(user, "unban")}
                            >
                              Yasağı kaldır
                            </button>
                          ) : (
                            <button
                              className="ban-button"
                              type="button"
                              onClick={() => void moderate(user, "ban")}
                            >
                              24 saat yasakla
                            </button>
                          ))}
                      </article>
                    ))}
                    {!users.length && (
                      <p className="admin-empty">
                        {searching
                          ? "Kullanıcılar aranıyor..."
                          : "Gösterilecek kullanıcı bulunamadı."}
                      </p>
                    )}
                  </div>
                </section>
              )}
              {initialSection === "reports" && (
                <section className="admin-section" id="reports">
                  <div className="admin-section-title">
                    <div>
                      <h2>Oyuncu raporları</h2>
                      <p>
                        Raporları incele, değerlendirmeye al veya sonuçlandır.
                      </p>
                    </div>
                    <select
                      className="admin-report-filter"
                      aria-label="Rapor filtresi"
                      value={reportFilter}
                      onChange={(event) => {
                        setReportFilter(event.target.value);
                        void loadReports(event.target.value);
                      }}
                    >
                      <option value="open">Açık</option>
                      <option value="reviewing">İnceleniyor</option>
                      <option value="resolved">Çözüldü</option>
                      <option value="dismissed">Reddedildi</option>
                      <option value="all">Tümü</option>
                    </select>
                  </div>
                  <div className="admin-report-list">
                    {reports.map((report) => (
                      <article className="admin-report" key={report.id}>
                        <div className="admin-report-main">
                          <div className="admin-report-meta">
                            <strong>{report.category}</strong>
                            <span>
                              {report.status === "open"
                                ? "Açık"
                                : report.status === "reviewing"
                                  ? "İnceleniyor"
                                  : report.status === "resolved"
                                    ? "Çözüldü"
                                    : "Reddedildi"}
                            </span>
                            <time>
                              {new Date(report.createdAt).toLocaleString(
                                "tr-TR",
                              )}
                            </time>
                          </div>
                          <p>{report.details}</p>
                          <small>
                            Bildiren: {report.reporterName}
                            {report.targetName
                              ? " · Hedef: " + report.targetName
                              : ""}
                          </small>
                          {report.chatMuted && (
                            <small>
                              Sohbet yasağı aktif · Bitiş:{" "}
                              {report.chatMuteExpiresAt
                                ? new Date(
                                    report.chatMuteExpiresAt,
                                  ).toLocaleString("tr-TR")
                                : "Süresiz"}
                            </small>
                          )}
                        </div>
                        {(canResolveReports ||
                          Boolean(report.targetUserId)) && (
                          <div className="admin-report-actions">
                            {report.targetUserId && (
                              <button
                                type="button"
                                disabled={reportBusyId === report.id}
                                onClick={() =>
                                  void updateReportChatMute(report)
                                }
                              >
                                {report.chatMuted
                                  ? "Sohbet yasağını kaldır"
                                  : "Sohbeti yasakla"}
                              </button>
                            )}
                            {canResolveReports &&
                              report.status !== "resolved" &&
                              report.status !== "dismissed" && (
                                <>
                                  {report.status === "open" && (
                                    <button
                                      type="button"
                                      disabled={reportBusyId === report.id}
                                      onClick={() =>
                                        void updateReport(
                                          report.id,
                                          "reviewing",
                                        )
                                      }
                                    >
                                      İncelemeye al
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={reportBusyId === report.id}
                                    onClick={() =>
                                      void updateReport(report.id, "resolved")
                                    }
                                  >
                                    Çözüldü
                                  </button>
                                  <button
                                    type="button"
                                    disabled={reportBusyId === report.id}
                                    onClick={() =>
                                      void updateReport(report.id, "dismissed")
                                    }
                                  >
                                    Reddet
                                  </button>
                                </>
                              )}
                          </div>
                        )}
                      </article>
                    ))}
                    {!reports.length && (
                      <p className="admin-empty">
                        Bu filtrede rapor bulunmuyor.
                      </p>
                    )}
                  </div>
                  {!canResolveReports && (
                    <p className="admin-muted">
                      Support rolü bildirimleri görüntüleyebilir ve hedef
                      oyuncunun sohbet yasağını yönetebilir; rapor durumunu
                      değiştiremez.
                    </p>
                  )}
                </section>
              )}
              {initialSection === "skins" && (
                <section className="admin-section" id="skins">
                  {canUploadCatalogSkins && (
                    <form
                      className="admin-catalog-skin-upload"
                      onSubmit={(event) => void uploadCatalogSkin(event)}
                    >
                      <div>
                        <h2>Genel skin yükle</h2>
                        <p>
                          Buraya yüklenen skinler onaylı genel katalogda
                          yayınlanır; hiçbir kullanıcının kişisel skin listesine
                          eklenmez.
                        </p>
                      </div>
                      <label>
                        Skin adı
                        <input
                          name="name"
                          minLength={2}
                          maxLength={48}
                          required
                        />
                      </label>
                      <label>
                        Görsel dosyası
                        <input
                          name="skin"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          required
                        />
                      </label>
                      <button type="submit" disabled={catalogSkinUploading}>
                        {catalogSkinUploading
                          ? "Yükleniyor..."
                          : "Genel kataloğa yükle"}
                      </button>
                    </form>
                  )}
                  <div className="admin-section-title">
                    <div>
                      <h2>Skin onay kuyruğu</h2>
                      <p>Market ilanlarını incele ve yayınla veya reddet.</p>
                    </div>
                    <span className="admin-pending-count">
                      {pendingSkins.length} bekliyor
                    </span>
                  </div>
                  <div className="admin-skin-queue">
                    {pendingSkins.map((skin) => (
                      <article className="admin-skin-row" key={skin.id}>
                        <img
                          src={skin.imageUrl}
                          alt={skin.name}
                          loading="lazy"
                        />
                        <div>
                          <strong>{skin.name}</strong>
                          <span>
                            Gönderen: {skin.ownerName} ·{" "}
                            {skin.priceGold.toLocaleString("tr-TR")} Gold
                          </span>
                          <small>
                            {new Date(skin.createdAt).toLocaleString("tr-TR")}
                          </small>
                        </div>
                        {canModerateSkins && (
                          <div className="admin-skin-actions">
                            <button
                              type="button"
                              disabled={skinBusyId === skin.id}
                              onClick={() => void moderateSkin(skin, "approve")}
                            >
                              Onayla
                            </button>
                            <button
                              type="button"
                              disabled={skinBusyId === skin.id}
                              onClick={() => void moderateSkin(skin, "reject")}
                            >
                              Reddet
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                    {!pendingSkins.length && (
                      <p className="admin-empty">
                        Bekleyen skin ilanı bulunmuyor.
                      </p>
                    )}
                  </div>
                  {!canModerateSkins && (
                    <p className="admin-muted">
                      Salt okunur rol: skin ilanlarını görüntüleyebilirsin.
                    </p>
                  )}
                </section>
              )}
              {initialSection === "settings" && (
                <section className="admin-section" id="settings">
                  <div className="admin-section-title">
                    <div>
                      <h2>Oyun ve sunucu ayarları</h2>
                      <p>
                        Canlı oyun sunucusu bu değerleri yaklaşık 10 saniyede
                        bir yeniler.
                      </p>
                    </div>
                  </div>
                  {gameSettings && (
                    <form
                      className="admin-settings-form"
                      onSubmit={saveGameSettings}
                    >
                      <label className="admin-setting-toggle">
                        <span>
                          <strong>Bakım modu</strong>
                          <small>
                            Etkinleşirse yeni oyuncular geçici olarak odaya
                            alınmaz.
                          </small>
                        </span>
                        <input
                          type="checkbox"
                          checked={gameSettings.maintenanceMode}
                          onChange={(event) =>
                            setGameSettings({
                              ...gameSettings,
                              maintenanceMode: event.target.checked,
                            })
                          }
                          disabled={!canEditSettings}
                        />
                      </label>
                      <label className="admin-setting-toggle">
                        <span>
                          <strong>FFA sunucusu</strong>
                          <small>
                            Kapatıldığında sunucu çalışmaya devam eder ancak
                            yeni oyuncu ve izleyici bağlantılarını reddeder.
                          </small>
                        </span>
                        <input
                          type="checkbox"
                          checked={gameSettings.ffaEnabled}
                          onChange={(event) =>
                            setGameSettings({
                              ...gameSettings,
                              ffaEnabled: event.target.checked,
                            })
                          }
                          disabled={!canEditSettings}
                        />
                      </label>
                      <label className="admin-setting-toggle">
                        <span>
                          <strong>Oyun içi sohbet</strong>
                          <small>
                            Oda içi tüm sohbet kanallarını açar veya kapatır.
                          </small>
                        </span>
                        <input
                          type="checkbox"
                          checked={gameSettings.chatEnabled}
                          onChange={(event) =>
                            setGameSettings({
                              ...gameSettings,
                              chatEnabled: event.target.checked,
                            })
                          }
                          disabled={!canEditSettings}
                        />
                      </label>
                      <label>
                        <span>Maksimum oda oyuncusu</span>
                        <input
                          type="number"
                          min="2"
                          max="100"
                          value={gameSettings.maxPlayersPerRoom}
                          onChange={(event) =>
                            setGameSettings({
                              ...gameSettings,
                              maxPlayersPerRoom: Number(event.target.value),
                            })
                          }
                          disabled={!canEditSettings}
                        />
                      </label>
                      <label>
                        <span>Maç süresi (dakika)</span>
                        <input
                          type="number"
                          min="5"
                          max="120"
                          value={gameSettings.matchDurationMinutes}
                          onChange={(event) =>
                            setGameSettings({
                              ...gameSettings,
                              matchDurationMinutes: Number(event.target.value),
                            })
                          }
                          disabled={!canEditSettings}
                        />
                      </label>
                      {canEditSettings ? (
                        <button type="submit" disabled={savingSettings}>
                          {savingSettings
                            ? "Kaydediliyor..."
                            : "Ayarları kaydet"}
                        </button>
                      ) : (
                        <p className="admin-muted">
                          Salt okunur rol: bu ayarları yalnızca Owner veya
                          Administrator değiştirebilir.
                        </p>
                      )}
                    </form>
                  )}
                </section>
              )}
              {initialSection === "audit" && (
                <section className="admin-section" id="audit">
                  {initialSection === "audit" && (
                    <div className="admin-account-activity">
                      <div className="admin-section-title">
                        <div>
                          <h2>Tüm hesap işlem geçmişi</h2>
                          <p>
                            {activityOffset + 1}–
                            {activityOffset + activityEntries.length} kayıt
                            gösteriliyor. Kayıtlar salt okunurdur.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void loadActivity()}
                          disabled={activityLoading}
                        >
                          {activityLoading ? "Yükleniyor..." : "Yenile"}
                        </button>
                      </div>
                      <div className="admin-activity-pagination">
                        <button
                          type="button"
                          disabled={activityLoading || activityOffset === 0}
                          onClick={() =>
                            void loadActivity(
                              Math.max(0, activityOffset - activityLimit),
                            )
                          }
                        >
                          Önceki
                        </button>
                        <span>
                          {activityLoading
                            ? "Yükleniyor..."
                            : "Sayfa " + (activityOffset / activityLimit + 1)}
                        </span>
                        <button
                          type="button"
                          disabled={activityLoading || !activityHasMore}
                          onClick={() =>
                            void loadActivity(activityOffset + activityLimit)
                          }
                        >
                          Sonraki
                        </button>
                      </div>
                      <div className="admin-audit-list">
                        {activityEntries.map((entry) => (
                          <article key={entry.id}>
                            <div>
                              <strong>{formatAuditAction(entry.action)}</strong>
                              <span>
                                {entry.actorName ??
                                  entry.actorEmail ??
                                  entry.actorUserId ??
                                  "Silinmiş hesap"}
                                {" → "}
                                {entry.targetType ?? "Hesap"}
                                {entry.targetId ? " · " + entry.targetId : ""}
                              </span>
                              <small>
                                {entry.outcome === "success"
                                  ? "Başarılı"
                                  : "Başarısız"}
                                {entry.source ? " · " + entry.source : ""}
                                {entry.subjectUserId
                                  ? " · Hesap: " + entry.subjectUserId
                                  : ""}
                              </small>
                              {(entry.beforeState || entry.afterState) && (
                                <details>
                                  <summary>Önce / sonra</summary>
                                  {entry.beforeState && (
                                    <pre>
                                      Önce:{" "}
                                      {JSON.stringify(
                                        entry.beforeState,
                                        null,
                                        2,
                                      )}
                                    </pre>
                                  )}
                                  {entry.afterState && (
                                    <pre>
                                      Sonra:{" "}
                                      {JSON.stringify(
                                        entry.afterState,
                                        null,
                                        2,
                                      )}
                                    </pre>
                                  )}
                                  {Object.keys(entry.metadata ?? {}).length >
                                    0 && (
                                    <pre>
                                      Ek bilgiler:{" "}
                                      {JSON.stringify(entry.metadata, null, 2)}
                                    </pre>
                                  )}
                                </details>
                              )}
                            </div>
                            <time>
                              {new Date(entry.createdAt).toLocaleString(
                                "tr-TR",
                              )}
                            </time>
                          </article>
                        ))}
                        {!activityLoading && activityEntries.length === 0 && (
                          <p className="admin-empty">
                            Henüz hesap işlem kaydı bulunmuyor.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  {isOwner && (
                    <>
                      <div className="admin-section-title">
                        <div>
                          <h2>Yönetici işlem geçmişi</h2>
                          <p>Son kaydedilen hassas işlemler.</p>
                        </div>
                        <Crown size={18} />
                      </div>
                      <div className="admin-audit-list">
                        {overview.audit.map((item) => (
                          <article key={item.id}>
                            <div>
                              <strong>{formatAuditAction(item.action)}</strong>
                              <span>
                                {item.targetType} · {item.targetId ?? "—"}
                              </span>
                              {item.reason && <small>{item.reason}</small>}
                            </div>
                            <time>
                              {new Date(item.createdAt).toLocaleString("tr-TR")}
                            </time>
                          </article>
                        ))}
                        {!overview.audit.length && (
                          <p className="admin-empty">
                            Henüz yönetici işlemi kaydedilmedi.
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </section>
              )}
            </>
          )}
          {banHistoryTarget && (
            <div
              className="ban-modal-backdrop"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget)
                  setBanHistoryTarget(null);
              }}
            >
              <section
                className="ban-modal ban-history-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="ban-history-title"
              >
                <div className="ban-modal-heading">
                  <div>
                    <p className="admin-kicker">MODERATION HISTORY</p>
                    <h2 id="ban-history-title">
                      {banHistoryTarget.publicName} · Ban geçmişi
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBanHistoryTarget(null)}
                    aria-label="Kapat"
                  >
                    ×
                  </button>
                </div>
                {banHistoryLoading ? (
                  <p className="admin-muted">Ban geçmişi yükleniyor...</p>
                ) : (
                  <div className="ban-history-list">
                    {banHistory.map((item) => (
                      <article key={item.id}>
                        <div className="ban-history-meta">
                          <strong>
                            {item.state === "active"
                              ? "Aktif"
                              : item.state === "expired"
                                ? "Süresi doldu"
                                : "Kaldırıldı"}
                          </strong>
                          <time>
                            {new Date(item.createdAt).toLocaleString("tr-TR")}
                          </time>
                        </div>
                        <p>{item.reason}</p>
                        <small>
                          İşlemi yapan: {item.actorName} ·{" "}
                          {item.expiresAt
                            ? "Bitiş: " +
                              new Date(item.expiresAt).toLocaleString("tr-TR")
                            : "Süresiz"}
                          {item.revokedAt
                            ? " · Kaldırılma: " +
                              new Date(item.revokedAt).toLocaleString("tr-TR")
                            : ""}
                        </small>
                      </article>
                    ))}
                    {!banHistory.length && (
                      <p className="admin-empty">
                        Bu hesap için ban geçmişi bulunmuyor.
                      </p>
                    )}
                  </div>
                )}
              </section>
            </div>
          )}
          {goldTarget && (
            <div
              className="ban-modal-backdrop"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !goldSubmitting)
                  setGoldTarget(null);
              }}
            >
              <section
                className="ban-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="gold-modal-title"
              >
                <div className="ban-modal-heading">
                  <div>
                    <p className="admin-kicker">WALLET MANAGEMENT</p>
                    <h2 id="gold-modal-title">
                      {goldTarget.publicName} · Gold bakiyesi
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGoldTarget(null)}
                    disabled={goldSubmitting}
                    aria-label="Kapat"
                  >
                    ×
                  </button>
                </div>
                <div className="admin-gold-history">
                  <strong>
                    Mevcut bakiye: {goldBalance.toLocaleString("tr-TR")} Gold
                  </strong>
                  {isOwner && (
                    <>
                      <span>
                        {goldHistoryLoading
                          ? "Geçmiş yükleniyor..."
                          : "Son cüzdan işlemleri"}
                      </span>
                      {goldHistory.slice(0, 8).map((entry) => (
                        <small key={entry.id}>
                          {new Date(entry.createdAt).toLocaleString("tr-TR")} ·{" "}
                          {entry.reason} ·{" "}
                          {entry.entryType === "debit" ? "−" : "+"}
                          {entry.amount.toLocaleString("tr-TR")} G
                        </small>
                      ))}
                      {!goldHistoryLoading && !goldHistory.length && (
                        <small>Henüz işlem kaydı yok.</small>
                      )}
                    </>
                  )}
                </div>
                <form onSubmit={submitGoldAdjustment}>
                  <label>
                    İşlem
                    <select
                      value={goldOperation}
                      onChange={(event) =>
                        setGoldOperation(
                          event.target.value as typeof goldOperation,
                        )
                      }
                    >
                      <option value="credit">Gold ekle</option>
                      {(isOwner ||
                        overview?.roles.includes("administrator")) && (
                        <option value="debit">Gold düş</option>
                      )}
                    </select>
                  </label>
                  <label>
                    Tutar
                    <input
                      type="number"
                      min="1"
                      max="1000000"
                      step="1"
                      value={goldAmount}
                      onChange={(event) => setGoldAmount(event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Denetim gerekçesi
                    <textarea
                      value={goldReason}
                      onChange={(event) => setGoldReason(event.target.value)}
                      minLength={5}
                      maxLength={240}
                      required
                    />
                  </label>
                  <p className="ban-permanent-note">
                    Her işlem cüzdan ledger kaydına ve yönetici denetim
                    geçmişine yazılır.
                  </p>
                  <div className="ban-modal-actions">
                    <button
                      type="button"
                      onClick={() => setGoldTarget(null)}
                      disabled={goldSubmitting}
                    >
                      Vazgeç
                    </button>
                    <button
                      type="submit"
                      disabled={
                        goldSubmitting ||
                        !Number.isInteger(Number(goldAmount)) ||
                        Number(goldAmount) < 1 ||
                        Number(goldAmount) > 1_000_000 ||
                        goldReason.trim().length < 5
                      }
                    >
                      {goldSubmitting
                        ? "Kaydediliyor..."
                        : "Gold işlemini uygula"}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
          {banTarget && (
            <div
              className="ban-modal-backdrop"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !banSubmitting)
                  setBanTarget(null);
              }}
            >
              <section
                className="ban-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="ban-modal-title"
              >
                <div className="ban-modal-heading">
                  <div>
                    <p className="admin-kicker">MODERATION</p>
                    <h2 id="ban-modal-title">
                      {banTarget.publicName} hesabını yasakla
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBanTarget(null)}
                    disabled={banSubmitting}
                    aria-label="Kapat"
                  >
                    ×
                  </button>
                </div>
                <form onSubmit={submitBan}>
                  <label>
                    Ban nedeni
                    <textarea
                      value={banReason}
                      onChange={(event) => setBanReason(event.target.value)}
                      minLength={5}
                      maxLength={500}
                      required
                      placeholder="Yasaklama nedenini açıkça yaz..."
                    />
                  </label>
                  <label>
                    Ban türü
                    <select
                      value={banMode}
                      onChange={(event) =>
                        setBanMode(event.target.value as typeof banMode)
                      }
                    >
                      <option value="hours">Saat bazlı süre</option>
                      <option value="until">Tarih ve saat belirle</option>
                      <option value="permanent">Süresiz ban</option>
                    </select>
                  </label>
                  {banMode === "hours" && (
                    <label>
                      Süre (saat)
                      <input
                        type="number"
                        min="1"
                        max="8760"
                        value={banHours}
                        onChange={(event) => setBanHours(event.target.value)}
                        required
                      />
                    </label>
                  )}
                  {banMode === "until" && (
                    <label>
                      Bitiş tarihi ve saati
                      <input
                        type="datetime-local"
                        value={banUntil}
                        onChange={(event) => setBanUntil(event.target.value)}
                        min={new Date(Date.now() + 60_000)
                          .toISOString()
                          .slice(0, 16)}
                        required
                      />
                    </label>
                  )}
                  {banMode === "permanent" && (
                    <p className="ban-permanent-note">
                      Bu hesap, yönetici yasağı kaldırana kadar oyuna
                      erişemeyecek.
                    </p>
                  )}
                  <div className="ban-modal-actions">
                    <button
                      type="button"
                      onClick={() => setBanTarget(null)}
                      disabled={banSubmitting}
                    >
                      Vazgeç
                    </button>
                    <button
                      type="submit"
                      disabled={
                        banSubmitting ||
                        banReason.trim().length < 5 ||
                        (banMode === "until" && !banUntil)
                      }
                    >
                      {banSubmitting ? "Uygulanıyor..." : "Banı onayla"}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  "admin.admin.role.grant": "Yönetici rolü verildi",
  "admin.admin.role.revoke": "Yönetici rolü kaldırıldı",
  "admin.settings.updated": "Oyun ayarları güncellendi",
  "admin.settings.seo_updated": "SEO ayarları güncellendi",
  "admin.skin.approved": "Skin onaylandı",
  "admin.skin.rejected": "Skin reddedildi",
  "admin.skin.catalog.upload": "Kataloğa skin yüklendi",
  "admin.game.announcement.created": "Oyun duyurusu oluşturuldu",
  "admin.game.announcement.updated": "Oyun duyurusu güncellendi",
  "admin.game.announcement.deleted": "Oyun duyurusu silindi",
  "admin.game.match.admin_ended": "FFA maçı yönetici tarafından bitirildi",
};
function formatAuditAction(action: string) {
  const normalized = action.trim().toLowerCase().replace(/\\s+/g, ".");
  if (AUDIT_ACTION_LABELS[normalized]) return AUDIT_ACTION_LABELS[normalized];
  const readable = normalized
    .replace(/^admin\\./, "")
    .replace(/[._-]+/g, " ")
    .trim();
  return readable
    ? readable.charAt(0).toLocaleUpperCase("tr-TR") + readable.slice(1)
    : "Yönetici işlemi";
}
