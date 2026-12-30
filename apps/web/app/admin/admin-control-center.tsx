"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";
import {
  Activity,
  ArrowUpRight,
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flag,
  History,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";

type Section =
  "overview" | "users" | "reports" | "skins" | "audit";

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
    actorName: string | null;
    actorEmail: string | null;
    actorMembershipNumber: number | null;
    targetName: string | null;
    targetEmail: string | null;
    targetMembershipNumber: number | null;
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
  goldBalance: number | null;
  createdAt: string;
  isBanned: boolean;
  isAdmin: boolean;
  roles: string[];
};

type ChatEvidenceMessage = {
  senderUserId: string | null;
  senderMembershipNumber: number | null;
  senderName: string;
  message: string;
  sentAt: string;
};

type AdminReport = {
  id: string;
  reporterUserId: string;
  targetUserId: string | null;
  category: string;
  details: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  reporterName: string;
  reporterMembershipNumber: number | null;
  targetName: string | null;
  targetMembershipNumber: number | null;
  targetGoldBalance: number | null;
  activityHistory: Array<{
    action: string;
    actorName: string;
    actorMembershipNumber: number | null;
    reason: string | null;
    createdAt: string;
  }>;
  goldPenaltyRefund: {
    amount: number;
    balanceBefore: number;
    balanceAfter: number;
    reason: string;
    createdAt: string;
    actorUserId: string;
  } | null;
  goldPenalty: {
    amount: number;
    balanceBefore: number;
    balanceAfter: number;
    reason: string;
    createdAt: string;
    actorUserId: string;
  } | null;
  evidenceSnapshot: {
    timezone: string;
    localDate: string;
    availability: string;
    messageCount: number;
    truncated: boolean;
    note: string | null;
    privacyScope: string;
    channels: {
      general: ChatEvidenceMessage[];
      team: ChatEvidenceMessage[];
      clan: ChatEvidenceMessage[];
    };
  } | null;
  evidenceCapturedAt: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  resolvedByMembershipNumber: number | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  reviewedByMembershipNumber: number | null;
  closedWithoutReview: boolean;
  closeReason: string | null;
  closeNote: string | null;
  chatMuted: boolean;
  chatMuteExpiresAt: string | null;
  createdAt: string;
  duplicateCount: number;
  ageSeconds: number;
  resolutionSeconds: number | null;
  matchId: string | null;
  roomId: string | null;
  evidenceUrl: string | null;
  appeal: { message: string; createdAt: string } | null;
  workflow: {
    assignedToUserId: string | null;
    assignedToName: string | null;
    priority: "low" | "normal" | "high" | "urgent";
    internalNote: string | null;
  };
  targetHistory: Array<{
    id: string;
    category: string;
    status: string;
    details: string;
    createdAt: string;
  }>;
};
type AdminReportAssignee = {
  id: string;
  publicName: string | null;
  email: string;
  roles: string[];
};

type PendingSkin = {
  id: string;
  name: string;
  imageUrl: string;
  visibility: string;
  moderationStatus: string;
  priceGold: number;
  ownerUserId: string;
  createdAt: string;
  ownerName: string | null;
};

type ActivityEntry = {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  actorMembershipNumber: number | null;
  subjectUserId: string | null;
  subjectName: string | null;
  subjectEmail: string | null;
  subjectMembershipNumber: number | null;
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

type BanRecord = {
  id: string;
  reason: string;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  state: "active" | "expired" | "revoked";
  actorName: string;
};

type WalletEntry = {
  id: string;
  entryType: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  actorUserId: string | null;
  createdAt: string;
};

type WalletResponse = {
  balance: { gold: number; bonusGold: number };
  history: WalletEntry[];
};

type UserModal =
  | { kind: "ban"; user: AdminUser }
  | { kind: "profile"; user: AdminUser }
  | { kind: "gold"; user: AdminUser }
  | { kind: "wallet"; user: AdminUser }
  | { kind: "bans"; user: AdminUser }
  | { kind: "chat"; report: AdminReport }
  | null;

const sectionCopy: Record<
  Section,
  { title: string; eyebrow: string; text: string }
> = {
  overview: {
    title: "Yönetim merkezi",
    eyebrow: "GENEL BAKIŞ",
    text: "AGARZ operasyonlarını, oyuncu güvenliğini ve oyun sağlığını tek ekrandan takip et.",
  },
  users: {
    title: "Kullanıcı yönetimi",
    eyebrow: "OYUNCU HESAPLARI",
    text: "Oyuncu hesaplarını ara, erişim ve profil bilgilerini yönet, hesap işlemlerini denetle.",
  },
  reports: {
    title: "Rapor merkezi",
    eyebrow: "GÜVEN VE MODERASYON",
    text: "Oyuncu bildirimlerini sırayla incele ve gerekli moderasyon işlemlerini uygula.",
  },
  skins: {
    title: "Skin moderasyonu",
    eyebrow: "TOPLULUK İÇERİĞİ",
    text: "Oyuncuların gönderdiği skinleri görsel olarak incele ve yayın kararını ver.",
  },
  audit: {
    title: "İşlem kayıtları",
    eyebrow: "DENETİM MERKEZİ",
    text: "Hesap hareketlerini ve yönetici işlemlerini tarih, aktör ve sonuç bilgileriyle incele.",
  },
};

const roleLabels: Record<string, string> = {
  owner: "Ana yönetici",
  administrator: "Yönetici",
  moderator: "Moderatör",
  support: "Destek",
};

const reportLabels: Record<AdminReport["status"], string> = {
  open: "Açık",
  reviewing: "İnceleniyor",
  resolved: "Çözüldü",
  dismissed: "Kapatıldı",
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = (await response.json().catch(() => null)) as
    (T & { error?: string }) | null;
  if (!response.ok) {
    throw new Error(
      data && typeof data.error === "string"
        ? data.error
        : "İşlem tamamlanamadı. Lütfen tekrar dene.",
    );
  }
  return data as T;
}

function json(method: "POST" | "PATCH" | "DELETE", body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

function date(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString("tr-TR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Europe/Istanbul",
      });
}

function number(value: number | null | undefined) {
  return typeof value === "number" ? value.toLocaleString("tr-TR") : "—";
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.slice(0, 1).toLocaleUpperCase("tr-TR"))
    .join("");
}

const adminRolePower: Record<string, number> = {
  owner: 4,
  administrator: 3,
  moderator: 1,
  support: 2,
};

function canManageUser(actorRoles: string[], targetRoles: string[]) {
  const actorPower = Math.max(
    0,
    ...actorRoles.map((role) => adminRolePower[role] ?? 0),
  );
  const targetPower = Math.max(
    0,
    ...targetRoles.map((role) => adminRolePower[role] ?? 0),
  );
  return actorPower > targetPower;
}

function actionLabel(action: string) {
  const labels: Record<string, string> = {
    "user.ban": "Kullanıcı yasaklandı",
    "user.unban": "Kullanıcı yasağı kaldırıldı",
    "user.chat_muted": "Kullanıcının sohbeti susturuldu",
    "user.chat_unmuted": "Kullanıcının sohbet yasağı kaldırıldı",
    "wallet.gold_adjusted": "Gold bakiyesi düzenlendi",
    "admin.role.grant": "Yönetici rolü verildi",
    "admin.role.revoke": "Yönetici rolü kaldırıldı",
    "report.status_changed": "Şikâyet durumu değiştirildi",
    "report.resolved": "Şikâyet çözüldü",
    "report.closed": "Şikâyet kapatıldı",
    "report.closed_unreviewed": "Şikâyet incelenmeden kapatıldı",
    "report.closed_no_violation": "Kural ihlali bulunmadığı için kapatıldı",
    "report.evidence.reviewed": "Şikâyet delilleri incelendi",
    "gold.penalty.applied": "Gold cezası uygulandı",
    "gold.penalty.refunded": "Gold cezası iade edildi",
    "notification.created": "Oyuncuya bildirim oluşturuldu",
    "skin.approved": "Skin onaylandı",
    "skin.rejected": "Skin reddedildi",
    "skin.catalog.upload": "Skin kataloğa yüklendi",
    "skin.catalog.renamed": "Skin adı değiştirildi",
    "skin.catalog.price_updated": "Skin satış fiyatı güncellendi",
    "skin.catalog.deactivated": "Skin geçici olarak kaldırıldı",
    "skin.catalog.activated": "Skin yeniden etkinleştirildi",
    "skin.catalog.deleted": "Skin kalıcı olarak silindi",
    "game announcement created": "Duyuru oluşturuldu",
    "admin role grant": "Admin rolü verildi",
    "game.announcement.created": "Duyuru oluşturuldu",
    "game.announcement.updated": "Duyuru güncellendi",
    "game.announcement.deleted": "Duyuru silindi",
    "game.ffa.settings.updated": "FFA oda ayarları güncellendi",
    "game.global_settings.updated": "Genel oyun ayarları güncellendi",
    "settings.game_updated": "Oyun ayarları güncellendi",
    "member.profile_code_changed": "Profil bağlantı kodu değiştirildi",
    "member.profile_and_membership_updated":
      "Profil kodu ve üyelik numarası değiştirildi",
    "admin.member.profile_and_membership_updated":
      "Profil kodu ve üyelik numarası değiştirildi",
    "member.membership_number_updated": "Hesap numarası değiştirildi",
    "admin.member.membership_number_updated": "Hesap numarası değiştirildi",
    "auth.login": "Hesaba giriş yapıldı",
    "auth.logout": "Hesaptan çıkış yapıldı",
    "account.create": "Hesap oluşturuldu",
    "wallet.gold.credit": "Gold eklendi",
    "wallet.gold.debit": "Gold harcandı",
    "admin.game.ffa.settings.updated": "FFA oda ayarları güncellendi",
    "admin.game.global_settings.updated": "Genel oyun ayarları güncellendi",
    "admin.game.announcement.created": "Oyun duyurusu oluşturuldu",
    "admin.game.announcement.updated": "Oyun duyurusu güncellendi",
    "admin.game.announcement.deleted": "Oyun duyurusu silindi",
    "admin.admin.role.grant": "Yönetici rolü verildi",
    "admin.admin.role.revoke": "Yönetici rolü kaldırıldı",
    "admin.game.score.adjusted": "Oyuncu skoru yönetici tarafından düzenlendi",
    "admin.game.gold.adjusted":
      "Oyuncunun Gold bakiyesi yönetici tarafından düzenlendi",
    "admin.game.match.admin_ended": "Maç yönetici tarafından bitirildi",
    "admin.game.match.admin_started": "Maç yönetici tarafından başlatıldı",
    "admin.settings.seo_updated": "SEO ayarları güncellendi",
    "admin.member.profile_code_changed": "Profil bağlantı kodu değiştirildi",
    "admin.wallet.gold_adjusted":
      "Gold bakiyesi yönetici tarafından düzenlendi",
    "admin.temporary_account.create": "Geçici test hesabı oluşturuldu",
    "admin.temporary_account.disable": "Geçici hesap kapatıldı",
    "temporary_account.disable": "Geçici hesap kapatıldı",
    "skin.rename": "Skin adı değiştirildi",
    "skin.delete": "Skin silindi",
    "skin.equip": "Skin kuşanıldı",
    "skin.unequip": "Skin çıkarıldı",
    "skin.purchase": "Skin satın alındı",
    "skin.upload": "Skin yüklendi",
    "profile.update": "Profil bilgileri güncellendi",
    "profile.avatar.update": "Profil fotoğrafı güncellendi",
    "profile.avatar.remove": "Profil fotoğrafı kaldırıldı",
    "record.title.update": "Rekor başlığı güncellendi",
    "record.review_updated": "Eski rekor inceleme işlemi",
    "record.owner_transferred": "Rekor sahipliği devredildi",
    "record.hall_of_fame_name_updated": "Rekor adı güncellendi",
    "game.last_winner_name.updated": "Son kazanan adı düzeltildi",
    "game.tournament_room.created": "Turnuva odası oluşturuldu",
    "game.tournament_room.updated": "Turnuva odası ayarları güncellendi",
    "game.tournament_room.started": "Turnuva odası başlatıldı",
    "game.tournament_room.closed": "Turnuva odası kapatıldı",
    "game.tournament_room.deleted": "Turnuva odası silindi",
    "admin.session.terminated": "Yönetici oturumu sonlandırıldı",
    "admin.alert.resolved": "Sistem uyarısı çözüldü",
    "admin.alert.reopened": "Sistem uyarısı yeniden açıldı",
    "admin.report.workflow_updated": "Rapor iş akışı güncellendi",
    "admin.record.review_updated": "Rekor incelemesi güncellendi",
    "name.purchase": "Oyuncu adı satın alındı",
    "name.activate": "Oyuncu adı etkinleştirildi",
    "name.delete": "Kayıtlı oyuncu adı silindi",
    muted: "Sohbet susturuldu",
    unmuted: "Sohbet susturması kaldırıldı",
    "report.create": "Şikâyet oluşturuldu",
    "team.create": "Takım oluşturuldu",
    "team.join": "Takıma katılındı",
    "team.leave": "Takımdan ayrılındı",
    "clan.create": "Klan oluşturuldu",
    "clan.update": "Klan bilgileri güncellendi",
    "clan.updated": "Klan yönetim ayarları güncellendi",
    "clan.disband": "Klan dağıtıldı",
    "clan.disbanded": "Klan yönetici tarafından dağıtıldı",
    "clan.image.update": "Klan görseli güncellendi",
    "clan.join_request": "Klana katılım isteği gönderildi",
    "clan.join.accept": "Klan katılım isteği kabul edildi",
    "clan.join.reject": "Klan katılım isteği reddedildi",
    "clan.join.cancel": "Klan katılım isteği iptal edildi",
    "clan.invitation.send": "Klan daveti gönderildi",
    "clan.invitation.accept": "Klan daveti kabul edildi",
    "clan.invitation.reject": "Klan daveti reddedildi",
    "clan.member.role.update": "Klan üyesinin rolü güncellendi",
    "clan.member.remove": "Oyuncu klandan çıkarıldı",
    "clan.leadership.transfer": "Klan liderliği devredildi",
    "settings.seo_updated": "SEO ayarları güncellendi",
  };
  // admin_audit_log events are mirrored as "admin." + action in the
  // account activity stream. Also keep compatibility with older unprefixed rows.
  const normalizedAction = action.startsWith("admin.")
    ? action.slice("admin.".length)
    : action;
  if (labels[action] || labels[normalizedAction])
    return labels[action] ?? labels[normalizedAction]!;
  const words: Record<string, string> = {
    admin: "Yönetici", user: "Kullanıcı", player: "Oyuncu", game: "Oyun",
    profile: "Profil", record: "Rekor", tournament: "Turnuva", room: "Oda",
    announcement: "Duyuru", report: "Rapor", wallet: "Cüzdan", gold: "Gold",
    skin: "Skin", clan: "Klan", team: "Takım", member: "Üye", role: "Rol",
    session: "Oturum", account: "Hesap", match: "Maç", settings: "Ayarlar",
    create: "oluşturuldu", created: "oluşturuldu", update: "güncellendi",
    updated: "güncellendi", edit: "düzenlendi", edited: "düzenlendi",
    delete: "silindi", deleted: "silindi", remove: "kaldırıldı",
    removed: "kaldırıldı", grant: "yetkisi verildi", revoke: "yetkisi kaldırıldı",
    approved: "onaylandı", rejected: "reddedildi", activated: "etkinleştirildi",
    deactivated: "devre dışı bırakıldı", started: "başlatıldı", start: "başlatıldı",
    ended: "sonlandırıldı", closed: "kapatıldı", joined: "katıldı",
    join: "katıldı", leave: "ayrıldı", transferred: "devredildi",
    transfer: "devredildi", adjusted: "düzenlendi", changed: "değiştirildi",
    changed_status: "durumu değiştirildi", login: "giriş yaptı",
    logout: "çıkış yaptı", failed: "başarısız", purchase: "satın alındı",
    purchased: "satın alındı", upload: "yüklendi", uploaded: "yüklendi",
    rename: "yeniden adlandırıldı", renamed: "yeniden adlandırıldı",
  };
  const humanized = action
    .replace(/^admin\./, "")
    .split(/[._\s-]+/)
    .filter(Boolean)
    .map((part) => words[part] ?? part)
    .join(" ");
  return humanized ? "İşlem: " + humanized : "Sistem işlemi kaydedildi";
}

const auditTargetLabels: Record<string, string> = {
  user: "Kullanıcı hesabı",
  player: "Oyuncu",
  match: "Maç",
  game_system: "Oyun sistemi",
  player_profile: "Oyuncu profili",
  player_record: "Oyuncu rekoru",
  skin: "Skin",
  report: "Rapor",
  clan: "Klan",
  session: "Oturum",
  settings: "Ayarlar",
  account: "Hesap",
  wallet: "Cüzdan",
  team: "Takım",
  tournament: "Turnuva",
  announcement: "Duyuru",
  name: "Oyuncu adı",
  profile: "Profil",
  admin_audit_log: "Yönetici işlem kaydı",
};

const auditSourceLabels: Record<string, string> = {
  admin_audit_log: "Yönetici işlem kayıtları",
  admin_system: "Oyun yönetimi",
  admin_users: "Kullanıcı yönetimi",
  admin_settings: "Yönetim ayarları",
  game_system: "Oyun sistemi",
  session: "Oturum",
  home_profile: "Oyuncu profili",
  profile: "Oyuncu profili",
  wallet: "Gold cüzdanı",
  game_server: "Oyun sunucusu",
  website: "Web sitesi",
  web_login: "Giriş ekranı",
  web_logout: "Çıkış işlemi",
  web_register: "Kayıt ekranı",
  clan_management: "Klan yönetimi",
  admin_catalog: "Yönetici skin kataloğu",
  report_api: "Rapor sistemi",
  private_skins: "Özel skin yönetimi",
  user_upload: "Kullanıcı yüklemesi",
  team_api: "Takım sistemi",
  official_catalog: "Resmî skin mağazası",
  official_skin_catalog: "Resmî skin kataloğu",
};

const auditValueLabels: Record<string, string> = {
  "all-ffa-rooms": "Tüm FFA ve Safe Zone odaları",
  admin_audit_log: "Yönetici işlem kayıtları",
  game_system: "Oyun sistemi",
  session: "Oturum",
  game: "Oyun ayarları",
  success: "Başarılı",
  failed: "Başarısız",
  credit: "Gold ekleme",
  debit: "Gold düşme",
  adjustment: "Düzenleme",
  bonus_gold: "Bonus Gold",
  gold: "Gold",
  enabled: "Etkin",
  disabled: "Devre dışı",
  active: "Etkin",
  inactive: "Etkin değil",
  open: "Açık",
  closed: "Kapalı",
  reviewing: "İnceleniyor",
  resolved: "Çözüldü",
  dismissed: "Kapatıldı",
  wrong_report: "Yanlışlıkla oluşturulmuş şikâyet",
  no_violation: "Kural ihlali bulunmadı",
  insufficient_evidence: "Yetersiz delil",
  duplicate: "Mükerrer şikâyet",
  other: "Diğer",
  accepted: "Kabul edildi",
  rejected: "Reddedildi",
  cancelled: "İptal edildi",
  leader: "Lider",
  officer: "Yetkili",
  member: "Üye",
  public: "Herkese açık",
  private: "Gizli",
  approved: "Onaylandı",
  pending: "Beklemede",
  owner: "Ana yönetici",
  administrator: "Yönetici",
  moderator: "Moderatör",
  support: "Destek",
};

const auditFieldLabels: Record<string, string> = {
  roomId: "Oyun modu",
  gold: "Gold bakiyesi",
  bonusGold: "Bonus Gold bakiyesi",
  goldDelta: "Gold değişimi",
  score: "Skor",
  scoreDelta: "Skor değişimi",
  amount: "Miktar",
  operation: "İşlem türü",
  source: "İşlem kaynağı",
  role: "Yetki",
  status: "Durum",
  reason: "Gerekçe",
  closeReason: "Kapatılma gerekçesi",
  closeNote: "Kapatılma açıklaması",
  closedWithoutReview: "İncelemeden kapatıldı",
  reviewed: "İncelendi",
  targetMembershipNumber: "Hedef oyuncu kodu",
  notificationId: "Bildirim numarası",
  reviewedByUserId: "İnceleyen yetkili hesabı",
  resolvedByUserId: "Sonuçlandıran yetkili hesabı",
  targetUserId: "Hedef oyuncu hesabı",
  evidenceMessageCount: "Delil mesaj sayısı",
  evidenceLocalDate: "Delil tarihi",
  balanceBefore: "Önceki Gold bakiyesi",
  balanceAfter: "Sonraki Gold bakiyesi",
  profileCode: "Profil kodu",
  membershipNumber: "Hesap numarası",
  publicName: "Oyuncu adı",
  recordTitle: "Rekor ismi",
  enabled: "Etkin",
  durationMinutes: "Maç süresi (dakika)",
  maxPlayers: "Maksimum oyuncu",
  startingMass: "Başlangıç kütlesi",
  winnerRewardGold: "Birincilik Gold ödülü",
  safeZoneCount: "Safe Zone sayısı",
  userId: "Kullanıcı kimliği",
  actorUserId: "İşlemi yapan hesap kimliği",
  targetType: "Hedef türü",
  targetId: "Hedef kimliği",
  matchId: "Maç kimliği",
  skinId: "Skin kimliği",
  skinName: "Skin adı",
  clanId: "Klan kimliği",
  clanName: "Klan adı",
  tag: "Klan etiketi",
  email: "E-posta",
  createdAt: "Oluşturulma tarihi",
  updatedAt: "Güncellenme tarihi",
  expiresAt: "Bitiş tarihi",
  currency: "Para birimi",
  entryType: "Kayıt türü",
  action: "İşlem",
  maintenanceMode: "Bakım modu",
  chatEnabled: "Sohbet etkin",
  ffaEnabled: "FFA etkin",
  maxPlayersPerRoom: "Oda oyuncu limiti",
  matchDurationMinutes: "Maç süresi (dakika)",
  foodTargetCount: "Hedef yem sayısı",
  virusTargetCount: "Hedef virüs sayısı",
  goldBoostSmallCost: "Küçük Gold takviyesi maliyeti",
  goldBoostSmallMass: "Küçük Gold takviyesi kütlesi",
  goldBoostLargeCost: "Büyük Gold takviyesi maliyeti",
  goldBoostLargeMass: "Büyük Gold takviyesi kütlesi",
  safeZoneEnabled: "Safe Zone etkin",
  safeZoneStartDelaySeconds: "Safe Zone başlangıç gecikmesi (saniye)",
  safeZoneShrinkIntervalSeconds: "Safe Zone daralma aralığı (saniye)",
  safeZoneShrinkFactor: "Safe Zone daralma oranı",
  safeZoneMinimumRadius: "Safe Zone en küçük yarıçapı",
  safeZoneDamagePerSecond: "Saniyelik Safe Zone hasarı",
  isPublic: "Profil herkese açık",
  isTemporary: "Geçici hesap",
  temporaryExpiresAt: "Geçici hesap bitişi",
  title: "Başlık",
  message: "Mesaj",
  subText: "Alt metin",
  description: "Açıklama",
  visibility: "Görünürlük",
  moderationStatus: "Onay durumu",
  priceGold: "Gold fiyatı",
  imageUrl: "Görsel adresi",
  recordDisplayName: "Rekor görünen adı",
  bio: "Hakkında",
  clanNumber: "Klan numarası",
  clanTag: "Klan etiketi",
  subjectUserId: "İşlem yapılan hesap kimliği",
  beforeState: "Önceki bilgiler",
  afterState: "Güncel bilgiler",
  metadata: "Ek bilgiler",
};

function auditTargetLabel(value: string | null) {
  if (!value) return "";
  return auditTargetLabels[value] ?? "Diğer hedef";
}

function auditSourceLabel(value: string | null) {
  if (!value) return "";
  return auditSourceLabels[value] ?? "Diğer sistem kaynağı";
}

function auditTargetIdLabel(value: string | null) {
  if (!value) return "";
  return auditValueLabels[value] ?? value;
}

function localizeAuditData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(localizeAuditData);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        auditFieldLabels[key] ?? key.replace(/([A-Z])/g, " $1"),
        localizeAuditData(entry),
      ]),
    );
  }
  if (typeof value === "string") {
    if (/^ffa-[1-9]\\d{0,2}$/.test(value)) return value.toUpperCase();
    const safeZone = value.match(/^safe-zone-([1-9]\\d{0,2})$/);
    if (safeZone) return "Safe Zone " + safeZone[1];
    return auditValueLabels[value] ?? value;
  }
  return value;
}

function auditJson(value: unknown) {
  return JSON.stringify(localizeAuditData(value), null, 2);
}

export default function AdminControlCenter({ section }: { section: Section }) {
  const copy = sectionCopy[section];
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userQuery, setUserQuery] = useState("");
  const [canModerateUsers, setCanModerateUsers] = useState(false);
  const [canManageWallet, setCanManageWallet] = useState(false);
  const [temporaryOpen, setTemporaryOpen] = useState(false);
  const [temporaryEmail, setTemporaryEmail] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [temporaryName, setTemporaryName] = useState("");
  const [temporaryHours, setTemporaryHours] = useState("24");

  const [reports, setReports] = useState<AdminReport[]>([]);
  const [reportFilter, setReportFilter] = useState("active");
  const [canResolveReports, setCanResolveReports] = useState(false);
  const [canApplyGoldPenalty, setCanApplyGoldPenalty] = useState(false);
  const [currentReportAdmin, setCurrentReportAdmin] = useState<{
    publicName: string | null;
    membershipNumber: number | null;
  } | null>(null);
  const [reportAssignees, setReportAssignees] = useState<AdminReportAssignee[]>([]);
  const [reportWorkflowDrafts, setReportWorkflowDrafts] = useState<
    Record<
      string,
      { assignedToUserId: string; priority: string; internalNote: string }
    >
  >({});

  const [skins, setSkins] = useState<PendingSkin[]>([]);
  const [canModerateSkins, setCanModerateSkins] = useState(false);
  const [canUploadCatalogSkins, setCanUploadCatalogSkins] = useState(false);



  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [activityOffset, setActivityOffset] = useState(0);
  const [activityHasMore, setActivityHasMore] = useState(false);

  const [modal, setModal] = useState<UserModal>(null);
  const [roleSelection, setRoleSelection] = useState("moderator");
  const [banReason, setBanReason] = useState("");
  const [banMode, setBanMode] = useState<"hours" | "until" | "permanent">(
    "hours",
  );
  const [banHours, setBanHours] = useState("24");
  const [banUntil, setBanUntil] = useState("");
  const [membershipNumber, setMembershipNumber] = useState("");
  const [profileReason, setProfileReason] = useState("");
  const [goldOperation, setGoldOperation] = useState<"credit" | "debit">(
    "credit",
  );
  const [goldAmount, setGoldAmount] = useState("100");
  const [goldReason, setGoldReason] = useState("");
  const [banHistory, setBanHistory] = useState<BanRecord[]>([]);
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [chatReason, setChatReason] = useState("");
  const [chatHours, setChatHours] = useState("24");

  const isOwner = overview?.roles.includes("owner") ?? false;
  const canCreateTemporary =
    overview?.roles.some(
      (role) => role === "owner" || role === "administrator",
    ) ?? false;

  const loadOverview = useCallback(async () => {
    const data = await api<Overview>("/api/admin/overview");
    setOverview(data);
  }, []);

  const loadUsers = useCallback(async (term: string) => {
    const data = await api<{
      users: AdminUser[];
      permissions?: { canModerate?: boolean; canManageWallet?: boolean };
    }>("/api/admin/users?q=" + encodeURIComponent(term));
    setUsers(data.users ?? []);
    setCanModerateUsers(Boolean(data.permissions?.canModerate));
    setCanManageWallet(Boolean(data.permissions?.canManageWallet));
  }, []);

  const loadReports = useCallback(async (filter: string) => {
    const suffix =
      filter === "all" ? "" : "?status=" + encodeURIComponent(filter);
    const data = await api<{
      reports: AdminReport[];
      assignees: AdminReportAssignee[];
      permissions?: { canModerate?: boolean; canApplyGoldPenalty?: boolean };
      currentAdmin?: { publicName: string | null; membershipNumber: number | null };
    }>("/api/admin/reports" + suffix);
    setReports(data.reports ?? []);
    setReportAssignees(data.assignees ?? []);
    setReportWorkflowDrafts((current) => {
      const next = { ...current };
      for (const report of data.reports ?? []) {
        next[report.id] ??= {
          assignedToUserId: report.workflow.assignedToUserId ?? "",
          priority: report.workflow.priority ?? "normal",
          internalNote: report.workflow.internalNote ?? "",
        };
      }
      return next;
    });
    setCanResolveReports(Boolean(data.permissions?.canModerate));
    setCanApplyGoldPenalty(Boolean(data.permissions?.canApplyGoldPenalty));
    setCurrentReportAdmin(data.currentAdmin ?? null);
  }, []);

  const loadSkins = useCallback(async () => {
    const data = await api<{
      skins: PendingSkin[];
      permissions?: { canModerate?: boolean; canUploadCatalog?: boolean };
    }>("/api/admin/skins");
    setSkins(data.skins ?? []);
    setCanModerateSkins(Boolean(data.permissions?.canModerate));
    setCanUploadCatalogSkins(Boolean(data.permissions?.canUploadCatalog));
  }, []);

  const loadActivity = useCallback(
    async (offset = activityOffset) => {
      const data = await api<{
        entries: ActivityEntry[];
        hasMore: boolean;
        offset: number;
      }>("/api/admin/activity?limit=50&offset=" + offset);
      setActivity(data.entries ?? []);
      setActivityHasMore(Boolean(data.hasMore));
      setActivityOffset(data.offset ?? offset);
    },
    [activityOffset],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (section === "overview") {
        await loadOverview();
      } else if (section === "users") {
        await loadOverview();
        await loadUsers(userQuery);
      } else if (section === "reports") {
        await loadOverview();
        await loadReports(reportFilter);
      } else if (section === "skins") {
        await loadOverview();
        await loadSkins();
      } else if (section === "audit") {
        await loadOverview();
        await loadActivity(0);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Veriler alınamadı.");
    } finally {
      setLoading(false);
    }
  }, [
    section,
    userQuery,
    reportFilter,
    loadOverview,
    loadUsers,
    loadReports,
    loadSkins,
    loadActivity,
  ]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function setResult(message: string) {
    setNotice(message);
    setError("");
  }

  async function runAction(key: string, action: () => Promise<void>) {
    setBusy(key);
    setNotice("");
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "İşlem başarısız.");
    } finally {
      setBusy("");
    }
  }

  async function createTemporary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction("temporary", async () => {
      const data = await api<{ user: { temporaryExpiresAt: string } }>(
        "/api/admin/users/temporary",
        json("POST", {
          email: temporaryEmail,
          password: temporaryPassword,
          publicName: temporaryName,
          expiresInHours: Number(temporaryHours),
        }),
      );
      setTemporaryEmail("");
      setTemporaryPassword("");
      setTemporaryName("");
      setTemporaryHours("24");
      setResult(
        "Geçici hesap oluşturuldu. Bitiş: " +
          date(data.user.temporaryExpiresAt),
      );
      await loadUsers(userQuery);
    });
  }

  async function disableTemporary(user: AdminUser) {
    if (!window.confirm(user.publicName + " adlı geçici hesap kapatılsın mı?"))
      return;
    await runAction("temporary:" + user.id, async () => {
      await api("/api/admin/users/temporary/" + user.id, { method: "PATCH" });
      setResult("Geçici hesap devre dışı bırakıldı.");
      await loadUsers(userQuery);
    });
  }

  async function changeRole(user: AdminUser, role: string, grant: boolean) {
    await runAction("role:" + user.id, async () => {
      await api(
        "/api/admin/users/" + user.id + "/roles",
        json(grant ? "POST" : "DELETE", { role }),
      );
      setResult(
        grant
          ? roleLabels[role] + " rolü verildi."
          : roleLabels[role] + " rolü kaldırıldı.",
      );
      await loadUsers(userQuery);
      await loadOverview();
    });
  }

  async function submitBan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || modal.kind !== "ban") return;
    const user = modal.user;
    const choice =
      banMode === "permanent"
        ? { permanent: true }
        : banMode === "hours"
          ? { durationHours: Number(banHours) }
          : { expiresAt: new Date(banUntil).toISOString() };
    await runAction("ban:" + user.id, async () => {
      await api(
        "/api/admin/users/" + user.id + "/ban",
        json("POST", {
          reason: banReason,
          ...choice,
        }),
      );
      setModal(null);
      setBanReason("");
      setResult(user.publicName + " için yasaklama kaydedildi.");
      await loadUsers(userQuery);
      await loadOverview();
    });
  }

  async function unban(user: AdminUser) {
    if (
      !window.confirm(
        user.publicName + " adlı oyuncunun aktif yasağı kaldırılsın mı?",
      )
    )
      return;
    await runAction("unban:" + user.id, async () => {
      await api("/api/admin/users/" + user.id + "/unban", json("POST", {}));
      setResult("Aktif yasaklar kaldırıldı.");
      await loadUsers(userQuery);
      await loadOverview();
    });
  }

  async function submitProfileCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || modal.kind !== "profile") return;
    const user = modal.user;
    await runAction("profile:" + user.id, async () => {
      const data = await api<{ membershipNumber: number }>(
        "/api/admin/users/" + user.id + "/profile-code",
        json("PATCH", {
          membershipNumber: Number(membershipNumber),
          reason: profileReason,
        }),
      );
      setModal(null);
      setResult(
        "Hesap numarası ve profil adresi /home/" +
          number(data.membershipNumber) +
          " olarak güncellendi.",
      );
      await loadUsers(userQuery);
    });
  }

  async function submitGold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || modal.kind !== "gold") return;
    const user = modal.user;
    await runAction("gold:" + user.id, async () => {
      const data = await api<{ balance: number }>(
        "/api/admin/users/" + user.id + "/wallet",
        json("PATCH", {
          operation: goldOperation,
          amount: Number(goldAmount),
          reason: goldReason,
        }),
      );
      setModal(null);
      setResult(
        "Gold bakiyesi güncellendi. Yeni bakiye: " + number(data.balance),
      );
      await loadUsers(userQuery);
    });
  }

  async function submitChatMute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || modal.kind !== "chat") return;
    const { report } = modal;
    if (!report.targetUserId) return;
    await runAction("chat:" + report.id, async () => {
      await api(
        "/api/admin/users/" + report.targetUserId + "/chat-mute",
        json("PATCH", {
          action: report.chatMuted ? "unmute" : "mute",
          ...(!report.chatMuted
            ? { reason: chatReason, durationHours: Number(chatHours) }
            : {}),
        }),
      );
      setModal(null);
      setChatReason("");
      setResult(
        report.chatMuted
          ? "Sohbet yasağı kaldırıldı."
          : "Sohbet yasağı uygulandı.",
      );
      await loadReports(reportFilter);
    });
  }

  async function openBanHistory(user: AdminUser) {
    await runAction("history:" + user.id, async () => {
      const data = await api<{ bans: BanRecord[] }>(
        "/api/admin/users/" + user.id + "/bans",
      );
      setBanHistory(data.bans ?? []);
      setModal({ kind: "bans", user });
    });
  }

  async function openWallet(user: AdminUser) {
    await runAction("wallet-history:" + user.id, async () => {
      const data = await api<WalletResponse>(
        "/api/admin/users/" + user.id + "/wallet",
      );
      setWallet(data);
      setModal({ kind: "wallet", user });
    });
  }

  async function updateReport(
    report: AdminReport,
    status: AdminReport["status"],
  ) {
    await runAction("report:" + report.id, async () => {
      await api("/api/admin/reports/" + report.id, json("PATCH", { status }));
      setResult(status === "resolved" ? "Şikâyet çözüldü." : "Şikâyet incelemeye alındı.");
      await loadReports(reportFilter);
      await loadOverview();
    });
  }

  async function closeReport(
    report: AdminReport,
    reviewed: boolean,
    closeReason: string,
    closeNote: string,
  ) {
    await runAction("report:" + report.id, async () => {
      await api(
        "/api/admin/reports/" + report.id,
        json("PATCH", {
          status: "dismissed",
          reviewed,
          closeReason,
          closeNote: closeNote.trim() || undefined,
        }),
      );
      setResult(
        reviewed
          ? "Şikâyet gerekçesiyle kapatıldı."
          : "Şikâyet incelenmeden kapatıldı ve gerekçesi kaydedildi.",
      );
      await loadReports(reportFilter);
      await loadOverview();
      await loadActivity(0);
    });
  }

  async function applyReportGoldPenalty(
    report: AdminReport,
    amount: number,
    reason: string,
  ) {
    if (
      !window.confirm(
        (report.targetMembershipNumber
          ? "Oyuncu #" + report.targetMembershipNumber
          : "Hedef oyuncu") +
          " hesabından " + number(amount) + " Gold kesilsin mi? Bu şikâyette ikinci kez ceza uygulanamaz.",
      )
    ) return;
    await runAction("report-penalty:" + report.id, async () => {
      await api(
        "/api/admin/reports/" + report.id + "/gold-penalty",
        json("POST", { amount, reason }),
      );
      setResult(number(amount) + " Gold cezası uygulandı ve oyuncuya bildirim gönderildi.");
      await loadReports(reportFilter);
      await loadActivity(0);
      await loadOverview();
    });
  }

  async function refundReportGoldPenalty(
    report: AdminReport,
    reason: string,
  ) {
    if (
      !window.confirm(
        "Bu şikâyet kapsamında kesilen " +
          number(report.goldPenalty?.amount ?? 0) +
          " Gold oyuncuya iade edilsin mi? Eski ceza kaydı silinmeyecek.",
      )
    ) return;
    await runAction("report-refund:" + report.id, async () => {
      await api(
        "/api/admin/reports/" + report.id + "/gold-penalty/refund",
        json("POST", { reason }),
      );
      setResult("Gold cezası iade edildi; düzeltme ve oyuncu bildirimi kaydedildi.");
      await loadReports(reportFilter);
      await loadActivity(0);
      await loadOverview();
    });
  }

  async function recordEvidenceReview(report: AdminReport) {
    await runAction("report-evidence:" + report.id, async () => {
      await api(
        "/api/admin/reports/" + report.id + "/evidence-reviewed",
        json("POST", {}),
      );
      setResult("Şikâyet delillerinin incelendiği kaydedildi.");
      await loadReports(reportFilter);
    });
  }

  async function updateReportWorkflow(report: AdminReport) {
    const draft = reportWorkflowDrafts[report.id] ?? {
      assignedToUserId: report.workflow.assignedToUserId ?? "",
      priority: report.workflow.priority ?? "normal",
      internalNote: report.workflow.internalNote ?? "",
    };
    await runAction("report-workflow:" + report.id, async () => {
      await api(
        "/api/admin/reports/" + report.id + "/workflow",
        json("PATCH", {
          assignedToUserId: draft.assignedToUserId || null,
          priority: draft.priority,
          internalNote: draft.internalNote.trim() || null,
        }),
      );
      setResult("Rapor ataması, önceliği ve iç notu kaydedildi.");
      await loadReports(reportFilter);
    });
  }

  async function moderateSkin(
    skin: PendingSkin,
    decision: "approve" | "reject",
  ) {
    const verb = decision === "approve" ? "onaylansın" : "reddedilsin";
    if (!window.confirm(skin.name + " adlı skin " + verb + " mı?")) return;
    await runAction("skin:" + skin.id, async () => {
      await api("/api/admin/skins/" + skin.id, json("PATCH", { decision }));
      setResult(
        decision === "approve" ? "Skin yayınlandı." : "Skin reddedildi.",
      );
      await loadSkins();
    });
  }

  async function uploadCatalogSkin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    await runAction("skin-upload", async () => {
      const response = await fetch("/api/admin/skins/upload", {
        method: "POST",
        body: new FormData(form),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        skin?: { message?: string };
      } | null;
      if (!response.ok) throw new Error(data?.error ?? "Skin yüklenemedi.");
      form.reset();
      setResult(data?.skin?.message ?? "Skin kataloğa eklendi.");
      await loadSkins();
    });
  }

  async function searchUsers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction("search", async () => loadUsers(userQuery));
  }

  const header = (
    <div className="ac-page-heading">
      <div>
        <span className="ac-eyebrow">{copy.eyebrow}</span>
        <h1>{copy.title}</h1>
        <p>{copy.text}</p>
      </div>
      <button
        className="ac-button ac-button-secondary"
        type="button"
        onClick={() => void refresh()}
        disabled={loading || Boolean(busy)}
      >
        <RefreshCw size={15} className={loading ? "ac-spin" : ""} />
        Yenile
      </button>
    </div>
  );

  return (
    <main className="ac-page">
      {header}
      {(notice || error) && (
        <div
          className={"ac-feedback " + (error ? "is-error" : "is-success")}
          role="status"
        >
          {error ? <Shield size={16} /> : <Check size={16} />}
          <span>{error || notice}</span>
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
            }}
            aria-label="Bildirimi kapat"
          >
            <X size={15} />
          </button>
        </div>
      )}
      {loading ? (
        <div className="ac-loading">
          <span className="ac-loader" />
          <strong>Yönetim verileri yükleniyor</strong>
          <p>Yetkili veriler güvenli API bağlantısından alınıyor.</p>
        </div>
      ) : (
        <>
          {section === "overview" && <OverviewSection overview={overview} />}
          {section === "users" && (
            <UsersSection
              actorRoles={overview?.roles ?? []}
              users={users}
              query={userQuery}
              setQuery={setUserQuery}
              onSearch={searchUsers}
              owner={isOwner}
              canManageRoles={isOwner || (overview?.roles.includes("administrator") ?? false)}
              canCreateTemporary={canCreateTemporary}
              canModerate={canModerateUsers}
              canManageWallet={canManageWallet}
              busy={busy}
              temporaryOpen={temporaryOpen}
              setTemporaryOpen={setTemporaryOpen}
              temporaryEmail={temporaryEmail}
              setTemporaryEmail={setTemporaryEmail}
              temporaryPassword={temporaryPassword}
              setTemporaryPassword={setTemporaryPassword}
              temporaryName={temporaryName}
              setTemporaryName={setTemporaryName}
              temporaryHours={temporaryHours}
              setTemporaryHours={setTemporaryHours}
              onCreateTemporary={createTemporary}
              onDisableTemporary={disableTemporary}
              onRoleChange={changeRole}
              onOpenModal={(nextModal) => {
                if (nextModal?.kind === "profile") {
                  setMembershipNumber(String(nextModal.user.membershipNumber));
                  setProfileReason("");
                }
                setModal(nextModal);
              }}
              onUnban={unban}
              onBanHistory={openBanHistory}
              onWalletHistory={openWallet}
            />
          )}
          {section === "reports" && (
            <ReportsSection
              reports={reports}
              filter={reportFilter}
              setFilter={setReportFilter}
              canResolve={canResolveReports}
              canApplyGoldPenalty={canApplyGoldPenalty}
              currentAdmin={currentReportAdmin}
              busy={busy}
              onStatus={updateReport}
              onClose={closeReport}
              onGoldPenalty={applyReportGoldPenalty}
              onGoldPenaltyRefund={refundReportGoldPenalty}
              onEvidenceViewed={recordEvidenceReview}
              onChat={(report) => setModal({ kind: "chat", report })}
              assignees={reportAssignees}
              workflowDrafts={reportWorkflowDrafts}
              setWorkflowDrafts={setReportWorkflowDrafts}
              onWorkflowSave={updateReportWorkflow}
            />
          )}
          {section === "skins" && (
            <SkinsSection
              skins={skins}
              canModerate={canModerateSkins}
              canUpload={canUploadCatalogSkins}
              busy={busy}
              onModerate={moderateSkin}
              onUpload={uploadCatalogSkin}
            />
          )}
          {section === "audit" && (
            <AuditSection
              entries={activity}
              overview={overview}
              offset={activityOffset}
              hasMore={activityHasMore}
              onPage={(next) =>
                void runAction("audit", () => loadActivity(next))
              }
            />
          )}
        </>
      )}
      {modal && (
        <UserActionModal
          modal={modal}
          busy={busy}
          banReason={banReason}
          setBanReason={setBanReason}
          banMode={banMode}
          setBanMode={setBanMode}
          banHours={banHours}
          setBanHours={setBanHours}
          banUntil={banUntil}
          setBanUntil={setBanUntil}
          membershipNumber={membershipNumber}
          setMembershipNumber={setMembershipNumber}
          profileReason={profileReason}
          setProfileReason={setProfileReason}
          goldOperation={goldOperation}
          setGoldOperation={setGoldOperation}
          goldAmount={goldAmount}
          setGoldAmount={setGoldAmount}
          goldReason={goldReason}
          setGoldReason={setGoldReason}
          banHistory={banHistory}
          wallet={wallet}
          chatReason={chatReason}
          setChatReason={setChatReason}
          chatHours={chatHours}
          setChatHours={setChatHours}
          onClose={() => setModal(null)}
          onBan={submitBan}
          onProfile={submitProfileCode}
          onGold={submitGold}
          onChat={submitChatMute}
        />
      )}
    </main>
  );
}

function OverviewSection({ overview }: { overview: Overview | null }) {
  if (!overview) {
    return (
      <div className="ac-empty-state">
        <strong>Yönetim verisi bulunamadı</strong>
      </div>
    );
  }
  const cards = [
    {
      label: "Toplam hesap",
      value: overview.stats.users,
      icon: Users,
      tone: "blue",
    },
    {
      label: "Son 5 dk. aktif",
      value: overview.stats.activeUsers,
      icon: Activity,
      tone: "green",
    },
    {
      label: "Açık rapor",
      value: overview.stats.openReports,
      icon: Flag,
      tone: "amber",
    },
    {
      label: "Aktif ban",
      value: overview.stats.activeBans,
      icon: Ban,
      tone: "red",
    },
  ];
  const links = [
    {
      href: "/admin/users",
      title: "Kullanıcılar",
      copy: "Hesaplar, roller ve Gold bakiyesi",
      icon: Users,
      roles: ["owner", "administrator", "moderator"],
    },
    {
      href: "/admin/reports",
      title: "Rapor merkezi",
      copy: "Şikâyetleri incele ve karara bağla",
      icon: Flag,
      roles: ["owner", "administrator", "moderator", "support"],
    },
    {
      href: "/admin/skins",
      title: "Skin moderasyonu",
      copy: "Bekleyen skinleri onayla veya reddet",
      icon: Sparkles,
      roles: ["owner", "administrator", "moderator"],
    },
    {
      href: "/admin/system",
      title: "FFA kontrolü",
      copy: "Oda ayarları ve canlı oyun yönetimi",
      icon: ShieldCheck,
      roles: ["owner"],
    },
    {
      href: "/admin/servers",
      title: "Sunucular",
      copy: "Health, oda ve oyuncu durumları",
      icon: Activity,
      roles: ["owner"],
    },
    {
      href: "/admin/audit",
      title: "İşlem kayıtları",
      copy: "Hesap ve yönetici hareketleri",
      icon: History,
      roles: ["owner"],
    },
  ].filter((item) => item.roles.some((role) => overview.roles.includes(role)));
  const status = overview.stats.serverStatus;
  return (
    <div className="ac-stack">
      <section className="ac-overview-hero">
        <div className="ac-overview-hero-copy">
          <span className="ac-eyebrow">AGARZ OPERASYON</span>
          <h2>Her şey kontrol altında.</h2>
          <p>
            Oyuncu hareketleri, moderasyon kuyruğu ve oyun altyapısı için güncel
            yönetim görünümü.
          </p>
        </div>
        <div className="ac-system-status">
          <span className={"ac-status-orb " + (status ?? "restricted")} />
          <div>
            <strong>
              {status === null
                ? "Sunucu metrikleri sınırlı"
                : status === "online"
                  ? "Oyun sunucusu çevrimiçi"
                  : status === "degraded"
                    ? "Sunucu kontrol edilmeli"
                    : "Sunucu çevrimdışı"}
            </strong>
            <small>
              {overview.stats.activePlayers === null
                ? "Canlı oyuncu metriği yok"
                : number(overview.stats.activePlayers) + " canlı oyuncu"}
            </small>
          </div>
        </div>
      </section>

      <div className="ac-stat-grid">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article className="ac-stat-card" key={card.label}>
              <span className={"ac-stat-icon " + card.tone}>
                <Icon size={18} />
              </span>
              <div>
                <small>{card.label}</small>
                <strong>{number(card.value)}</strong>
              </div>
              <i />
            </article>
          );
        })}
      </div>

      <section className="ac-section-block">
        <div className="ac-section-heading">
          <div>
            <span className="ac-eyebrow">HIZLI ERİŞİM</span>
            <h2>Yönetim alanları</h2>
          </div>
          <span className="ac-count">{links.length} alan</span>
        </div>
        <div className="ac-quick-grid">
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <Link href={item.href} className="ac-quick-link" key={item.href}>
                <span className="ac-quick-icon">
                  <Icon size={19} />
                </span>
                <span className="ac-quick-copy">
                  <strong>{item.title}</strong>
                  <small>{item.copy}</small>
                </span>
                <ArrowUpRight size={16} />
              </Link>
            );
          })}
        </div>
      </section>

      <section className="ac-overview-bottom">
        <article className="ac-info-panel">
          <div className="ac-section-heading">
            <div>
              <span className="ac-eyebrow">OTURUM</span>
              <h2>Yönetici hesabı</h2>
            </div>
            <ShieldCheck size={19} />
          </div>
          <strong>{overview.currentUser.publicName}</strong>
          <p>{overview.currentUser.email}</p>
          <div className="ac-role-list">
            {overview.roles.map((role) => (
              <span className="ac-role-chip" key={role}>
                {roleLabels[role] ?? role}
              </span>
            ))}
          </div>
        </article>
        <article className="ac-info-panel ac-runtime-panel">
          <div className="ac-section-heading">
            <div>
              <span className="ac-eyebrow">ÇALIŞMA SÜRESİ</span>
              <h2>Sunucu bilgisi</h2>
            </div>
            <Activity size={19} />
          </div>
          <strong>
            {overview.stats.uptimeMinutes === null
              ? "—"
              : number(overview.stats.uptimeMinutes) + " dk"}
          </strong>
          <p>
            Health endpoint üzerinden alınan çalışma süresi. Bu metrik yalnızca
            yetkili rollerde görünür.
          </p>
        </article>
      </section>
    </div>
  );
}

function UsersSection(props: {
  actorRoles: string[];
  users: AdminUser[];
  query: string;
  setQuery: (value: string) => void;
  onSearch: (event: FormEvent<HTMLFormElement>) => void;
  owner: boolean;
  canManageRoles: boolean;
  canCreateTemporary: boolean;
  canModerate: boolean;
  canManageWallet: boolean;
  busy: string;
  temporaryOpen: boolean;
  setTemporaryOpen: (value: boolean) => void;
  temporaryEmail: string;
  setTemporaryEmail: (value: string) => void;
  temporaryPassword: string;
  setTemporaryPassword: (value: string) => void;
  temporaryName: string;
  setTemporaryName: (value: string) => void;
  temporaryHours: string;
  setTemporaryHours: (value: string) => void;
  onCreateTemporary: (event: FormEvent<HTMLFormElement>) => void;
  onDisableTemporary: (user: AdminUser) => void;
  onRoleChange: (user: AdminUser, role: string, grant: boolean) => void;
  onOpenModal: (modal: UserModal) => void;
  onUnban: (user: AdminUser) => void;
  onBanHistory: (user: AdminUser) => void;
  onWalletHistory: (user: AdminUser) => void;
}) {
  const [roleChoices, setRoleChoices] = useState<Record<string, string>>({});
  return (
    <div className="ac-stack">
      {props.canCreateTemporary && (
        <section className="ac-panel ac-temporary-panel">
          <div className="ac-panel-heading">
            <div>
              <span className="ac-eyebrow">YÖNETİCİ ARAÇLARI</span>
              <h2>Geçici hesap</h2>
              <p>
                Sınırlı süreyle kullanılacak test veya destek hesabı oluştur.
              </p>
            </div>
            <button
              type="button"
              className="ac-button ac-button-secondary"
              onClick={() => props.setTemporaryOpen(!props.temporaryOpen)}
            >
              <UserPlus size={16} />{" "}
              {props.temporaryOpen ? "Formu kapat" : "Hesap oluştur"}
            </button>
          </div>
          {props.temporaryOpen && (
            <form className="ac-form-grid" onSubmit={props.onCreateTemporary}>
              <label>
                E-posta
                <input
                  type="email"
                  value={props.temporaryEmail}
                  onChange={(event) =>
                    props.setTemporaryEmail(event.target.value)
                  }
                  required
                />
              </label>
              <label>
                Geçici parola
                <input
                  type="password"
                  minLength={10}
                  maxLength={128}
                  value={props.temporaryPassword}
                  onChange={(event) =>
                    props.setTemporaryPassword(event.target.value)
                  }
                  required
                />
              </label>
              <label>
                Oyuncu adı
                <input
                  value={props.temporaryName}
                  onChange={(event) =>
                    props.setTemporaryName(event.target.value)
                  }
                  minLength={3}
                  maxLength={24}

                  required
                />
              </label>
              <label>
                Geçerlilik süresi (saat)
                <input
                  type="number"
                  min="1"
                  max="2160"
                  value={props.temporaryHours}
                  onChange={(event) =>
                    props.setTemporaryHours(event.target.value)
                  }
                  required
                />
              </label>
              <div className="ac-form-actions">
                <button
                  className="ac-button ac-button-primary"
                  type="submit"
                  disabled={props.busy === "temporary"}
                >
                  {props.busy === "temporary"
                    ? "Oluşturuluyor..."
                    : "Geçici hesabı oluştur"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">HESAP DİZİNİ</span>
            <h2>
              Oyuncular{" "}
              <span className="ac-inline-count">{props.users.length}</span>
            </h2>
            <p>
              İsim veya e-posta ile ara. Son oluşturulan 50 hesap listelenir.
            </p>
          </div>
        </div>
        <form className="ac-search-form" onSubmit={props.onSearch}>
          <Search size={18} />
          <input
            value={props.query}
            onChange={(event) => props.setQuery(event.target.value)}
            placeholder="Oyuncu adı veya e-posta..."
          />
          <button
            type="submit"
            className="ac-button ac-button-primary"
            disabled={props.busy === "search"}
          >
            {props.busy === "search" ? "Aranıyor..." : "Ara"}
          </button>
        </form>
        <div className="ac-user-list">
          {props.users.map((user) => (
            <article className="ac-user-row" key={user.id}>
              <div className="ac-user-avatar">{initials(user.publicName)}</div>
              <div className="ac-user-main">
                <div className="ac-user-name-line">
                  <strong>{user.publicName}</strong>
                  <span
                    className={
                      "ac-state-pill " +
                      (user.isBanned
                        ? "is-danger"
                        : user.status === "active"
                          ? "is-good"
                          : "is-muted")
                    }
                  >
                    {user.isBanned
                      ? "Yasaklı"
                      : user.status === "active"
                        ? "Aktif"
                        : "Askıda"}
                  </span>
                  {user.isTemporary && (
                    <span className="ac-state-pill is-warning">Geçici</span>
                  )}
                </div>
                <p>
                  {user.email ?? "E-posta yok"} <span>·</span> Üye #
                  {number(user.membershipNumber)} <span>·</span>{" "}
                  {number(user.goldBalance)} Gold
                </p>
                <div className="ac-role-list">
                  {user.roles.length ? (
                    user.roles.map((role) => (
                      <span className="ac-role-chip" key={role}>
                        {roleLabels[role] ?? role}
                        {props.canManageRoles && canManageUser(props.actorRoles, user.roles) && (
                          <button
                            type="button"
                            title="Rolü kaldır"
                            disabled={props.busy === "role:" + user.id}
                            onClick={() =>
                              props.onRoleChange(user, role, false)
                            }
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))
                  ) : (
                    <span className="ac-role-empty">Standart oyuncu</span>
                  )}
                  {props.canManageRoles && canManageUser(props.actorRoles, user.roles) && (
                    <span className="ac-role-add">
                      <select
                        aria-label={user.publicName + " rol ekle"}
                        value={roleChoices[user.id] ?? ""}
                        onChange={(event) =>
                          setRoleChoices((current) => ({
                            ...current,
                            [user.id]: event.target.value,
                          }))
                        }
                      >
                        <option value="">Rol ekle…</option>
                        {props.owner && <option value="administrator">Yönetici</option>}
                        <option value="moderator">Moderatör</option>
                        <option value="support">Destek</option>
                      </select>
                      <button
                        type="button"
                        disabled={
                          !roleChoices[user.id] ||
                          props.busy === "role:" + user.id
                        }
                        onClick={() => {
                          const role = roleChoices[user.id];
                          if (role) props.onRoleChange(user, role, true);
                        }}
                      >
                        Ekle
                      </button>
                    </span>
                  )}
                </div>
              </div>
              <div className="ac-user-actions">
                {props.canModerate &&
                  canManageUser(props.actorRoles, user.roles) &&
                  (user.isBanned ? (
                    <button
                      className="ac-button ac-button-quiet"
                      type="button"
                      disabled={props.busy === "unban:" + user.id}
                      onClick={() => props.onUnban(user)}
                    >
                      Yasağı kaldır
                    </button>
                  ) : (
                    <button
                      className="ac-button ac-button-quiet"
                      type="button"
                      onClick={() => props.onOpenModal({ kind: "ban", user })}
                    >
                      Yasakla
                    </button>
                  ))}
                {props.canManageWallet && (
                  <button
                    className="ac-button ac-button-quiet"
                    type="button"
                    onClick={() => props.onOpenModal({ kind: "gold", user })}
                  >
                    <Coins size={14} /> Gold
                  </button>
                )}
                {(props.owner ||
                  props.actorRoles.includes("administrator")) && (
                  <button
                    className="ac-button ac-button-icon"
                    title="Gold işlem geçmişi"
                    type="button"
                    onClick={() => props.onWalletHistory(user)}
                  >
                    <History size={15} />
                  </button>
                )}
                <button
                  className="ac-button ac-button-icon"
                  title="Ban geçmişi"
                  type="button"
                  onClick={() => props.onBanHistory(user)}
                >
                  <History size={15} />
                </button>
                {!user.roles.includes("owner") &&
                  (props.owner ||
                    props.actorRoles.includes("administrator")) && (
                    <button
                      className="ac-button ac-button-icon"
                      title="Hesap numarasını ve profil adresini düzenle"
                      type="button"
                      onClick={() => {
                        props.onOpenModal({ kind: "profile", user });
                      }}
                    >
                      <ArrowUpRight size={15} />
                    </button>
                  )}
                {user.isTemporary && props.canCreateTemporary && (
                  <button
                    className="ac-button ac-button-icon is-danger"
                    title="Geçici hesabı kapat"
                    type="button"
                    disabled={props.busy === "temporary:" + user.id}
                    onClick={() => props.onDisableTemporary(user)}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </article>
          ))}
          {!props.users.length && (
            <div className="ac-empty-state">
              <Users size={25} />
              <strong>Oyuncu bulunamadı</strong>
              <p>Arama kriterini değiştirerek yeniden deneyebilirsin.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ReportsSection(props: {
  reports: AdminReport[];
  filter: string;
  setFilter: (value: string) => void;
  canResolve: boolean;
  canApplyGoldPenalty: boolean;
  currentAdmin: { publicName: string | null; membershipNumber: number | null } | null;
  busy: string;
  onStatus: (report: AdminReport, status: AdminReport["status"]) => void;
  onClose: (report: AdminReport, reviewed: boolean, reason: string, note: string) => void;
  onGoldPenalty: (report: AdminReport, amount: number, reason: string) => void;
  onGoldPenaltyRefund: (report: AdminReport, reason: string) => void;
  onEvidenceViewed: (report: AdminReport) => void;
  onChat: (report: AdminReport) => void;
  assignees: AdminReportAssignee[];
  workflowDrafts: Record<
    string,
    { assignedToUserId: string; priority: string; internalNote: string }
  >;
  setWorkflowDrafts: (
    updater: (
      current: Record<
        string,
        { assignedToUserId: string; priority: string; internalNote: string }
      >,
    ) => Record<
      string,
      { assignedToUserId: string; priority: string; internalNote: string }
    >,
  ) => void;
  onWorkflowSave: (report: AdminReport) => void;
}) {
  const [closingReportId, setClosingReportId] = useState("");
  const [closeReviewed, setCloseReviewed] = useState(true);
  const [closeReason, setCloseReason] = useState("no_violation");
  const [closeNote, setCloseNote] = useState("");

  return (
    <section className="ac-panel">
      <div className="ac-panel-heading">
        <div>
          <span className="ac-eyebrow">MODERASYON KUYRUĞU</span>
          <h2>
            Oyuncu bildirimleri{" "}
            <span className="ac-inline-count">{props.reports.length}</span>
          </h2>
          <p>Atama, tekrar analizi, iç not, kanıt ve çözüm süresi aynı rapor kaydında tutulur.</p>
        </div>
        <label className="ac-filter-label">
          Durum
          <select
            value={props.filter}
            onChange={(event) => props.setFilter(event.target.value)}
          >
            <option value="active">Aktif şikâyetler</option>
            <option value="open">Bekliyor</option>
            <option value="reviewing">İnceleniyor</option>
            <option value="resolved">Çözüldü</option>
            <option value="dismissed">Kapatıldı</option>
            <option value="all">Tüm geçmiş</option>
          </select>
        </label>
      </div>
      <div className="ac-report-list">
        {props.reports.map((report) => {
          const draft = props.workflowDrafts[report.id] ?? {
            assignedToUserId: report.workflow.assignedToUserId ?? "",
            priority: report.workflow.priority ?? "normal",
            internalNote: report.workflow.internalNote ?? "",
          };
          return (
            <article className="ac-report-card" key={report.id}>
              <div className="ac-report-leading">
                <span className="ac-report-icon">
                  <Flag size={17} />
                </span>
              </div>
              <div className="ac-report-main">
                <div className="ac-report-meta">
                  <strong>{report.category}</strong>
                  <span
                    className={
                      "ac-state-pill " +
                      (report.status === "open"
                        ? "is-warning"
                        : report.status === "resolved"
                          ? "is-good"
                          : report.status === "dismissed"
                            ? "is-muted"
                            : "is-info")
                    }
                  >
                    {reportLabels[report.status]}
                  </span>
                  <time>{date(report.createdAt)}</time>
                </div>
                <p>{report.details}</p>
                <small>
                  Şikâyet: <b>#REPORT-{report.id.slice(0, 8).toUpperCase()}</b>
                  {" · "}Bildiren: <b>{report.reporterMembershipNumber ?? report.reporterName}</b>
                  {report.targetMembershipNumber !== null
                    ? " · Hedef: " + report.targetMembershipNumber
                    : ""}
                </small>
                {report.evidenceSnapshot ? (
                  <div className="ac-report-history">
                    <strong>
                      Sohbet delilleri · {report.evidenceSnapshot.localDate ?? "Tarih bilgisi yok"}
                    </strong>
                    <small>
                      {report.evidenceSnapshot.messageCount ?? 0} mesaj ·
                      {report.evidenceCapturedAt ? " " + date(report.evidenceCapturedAt) + " tarihinde donduruldu" : ""}
                    </small>
                    {report.evidenceSnapshot.note ? (
                      <small>{report.evidenceSnapshot.note}</small>
                    ) : !report.evidenceSnapshot.localDate ? (
                      <small>Bu eski rapor oluşturulduğunda sohbet delili snapshot altyapısı yoktu.</small>
                    ) : null}
                    {report.evidenceSnapshot.privacyScope ? (
                      <small>{report.evidenceSnapshot.privacyScope}</small>
                    ) : null}
                    {report.evidenceSnapshot.truncated ? (
                      <small>Bu rapora en yeni 1.000 mesaj eklendi; daha eski mesajlar sınır nedeniyle snapshot dışında kaldı.</small>
                    ) : null}
                    {(["general", "team", "clan"] as const).map((channel) => {
                      const messages = report.evidenceSnapshot?.channels?.[channel] ?? [];
                      const title = channel === "general"
                        ? "Genel Sohbet"
                        : channel === "team"
                          ? "Team Sohbeti"
                          : "Clan Sohbeti";
                      return (
                        <details
                          key={channel}
                          onToggle={(event) => {
                            if (event.currentTarget.open) props.onEvidenceViewed(report);
                          }}
                        >
                          <summary>{title} · {messages.length} mesaj</summary>
                          {messages.length ? messages.map((message, index) => {
                            const senderRole = message.senderUserId === report.reporterUserId
                              ? "Şikâyet eden"
                              : message.senderUserId === report.targetUserId
                                ? "Şikâyet edilen"
                                : "Diğer oyuncu";
                            return (
                              <article key={channel + "-" + index}>
                                <small>
                                  {senderRole} · Oyuncu {message.senderMembershipNumber ?? message.senderName}
                                  {" · "}{date(message.sentAt)}
                                </small>
                                <p>{message.message}</p>
                              </article>
                            );
                          }) : <small>Bu kanalda kayıtlı delil bulunamadı.</small>}
                        </details>
                      );
                    })}
                  </div>
                ) : (
                  <div className="ac-report-history">
                    <strong>Sohbet delili bulunmuyor</strong>
                    <small>Bu şikâyet oluşturulurken sohbet snapshot altyapısı mevcut değildi.</small>
                  </div>
                )}
                {report.closedWithoutReview || report.closeReason ? (
                  <div className="ac-report-history">
                    <strong>Kapatılma bilgisi</strong>
                    <small>
                      {report.closedWithoutReview ? "İncelenmeden kapatıldı" : "İncelendikten sonra kapatıldı"}
                      {report.closeReason ? " · " + ({
                        wrong_report: "Yanlışlıkla oluşturulmuş şikâyet",
                        no_violation: "Kural ihlali bulunmadı",
                        insufficient_evidence: "Yetersiz delil",
                        duplicate: "Mükerrer şikâyet",
                        other: "Diğer",
                      }[report.closeReason] ?? report.closeReason) : ""}
                    </small>
                    {report.closeNote ? <small>{report.closeNote}</small> : null}
                    {report.resolvedByMembershipNumber || report.resolvedByName ? (
                      <small>
                        İşlemi yapan: {report.resolvedByMembershipNumber ?? report.resolvedByName}
                        {report.resolvedAt ? " · " + date(report.resolvedAt) : ""}
                      </small>
                    ) : null}
                    {report.reviewedByMembershipNumber || report.reviewedByName ? (
                      <small>
                        İnceleyen yetkili: {report.reviewedByMembershipNumber ?? report.reviewedByName}
                        {report.reviewedAt ? " · " + date(report.reviewedAt) : ""}
                      </small>
                    ) : report.reviewedAt ? (
                      <small>İnceleme: {date(report.reviewedAt)}</small>
                    ) : null}
                  </div>
                ) : null}
                {report.activityHistory?.length ? (
                  <div className="ac-report-history">
                    <strong>Şikâyet işlem geçmişi</strong>
                    {report.activityHistory.map((event, index) => (
                      <small key={report.id + "-event-" + index}>
                        {actionLabel(event.action)}
                        {" · "}{event.actorName}
                        {event.actorMembershipNumber
                          ? " (#" + number(event.actorMembershipNumber) + ")"
                          : ""}
                        {" · "}{date(event.createdAt)}
                        {event.reason ? " · " + event.reason : ""}
                      </small>
                    ))}
                  </div>
                ) : null}
                {report.goldPenalty ? (
                  <div className="ac-report-history">
                    <strong>Gold cezası uygulandı</strong>
                    <small>
                      {number(report.goldPenalty.amount)} Gold ·
                      Önceki bakiye: {number(report.goldPenalty.balanceBefore)} ·
                      Yeni bakiye: {number(report.goldPenalty.balanceAfter)}
                    </small>
                    <small>Gerekçe: {report.goldPenalty.reason}</small>
                    <small>İşlem tarihi: {date(report.goldPenalty.createdAt)}</small>
                  </div>
                ) : null}
                {report.goldPenaltyRefund ? (
                  <div className="ac-report-history">
                    <strong>Gold cezası iade edildi</strong>
                    <small>
                      {number(report.goldPenaltyRefund.amount)} Gold ·
                      Önceki bakiye: {number(report.goldPenaltyRefund.balanceBefore)} ·
                      Yeni bakiye: {number(report.goldPenaltyRefund.balanceAfter)}
                    </small>
                    <small>İade gerekçesi: {report.goldPenaltyRefund.reason}</small>
                    <small>İade tarihi: {date(report.goldPenaltyRefund.createdAt)}</small>
                  </div>
                ) : null}
                {props.canApplyGoldPenalty &&
                  report.goldPenalty &&
                  !report.goldPenaltyRefund ? (
                    <ReportPenaltyRefundForm
                      currentAdmin={props.currentAdmin}
                      busy={props.busy === "report-refund:" + report.id}
                      onSubmit={(reason) => props.onGoldPenaltyRefund(report, reason)}
                    />
                  ) : null}
                {props.canApplyGoldPenalty &&
                  report.targetUserId &&
                  !report.goldPenalty &&
                  !report.reviewedAt &&
                  report.status !== "resolved" &&
                  report.status !== "dismissed" ? (
                    <small>Gold cezası uygulamadan önce sohbet delillerini açıp incelemelisin.</small>
                  ) : null}
                {props.canApplyGoldPenalty &&
                  report.targetUserId &&
                  report.reviewedAt &&
                  !report.goldPenalty &&
                  report.status !== "resolved" &&
                  report.status !== "dismissed" ? (
                    <ReportPenaltyForm
                      report={report}
                      currentAdmin={props.currentAdmin}
                      busy={props.busy === "report-penalty:" + report.id}
                      onSubmit={(amount, reason) => props.onGoldPenalty(report, amount, reason)}
                    />
                  ) : null}
                <small>
                  Bildiren: <b>{report.reporterName}</b>
                  {report.targetName
                    ? " · Hedef: " + report.targetName
                    : " · Hedef oyuncu yok"}
                </small>
                <small>
                  {report.duplicateCount > 1
                    ? "Aynı oyuncu/kategori için " + report.duplicateCount + " rapor var"
                    : "Tekil rapor"}
                  {" · "}
                  {report.resolutionSeconds !== null
                    ? "Çözüm süresi: " + Math.round(report.resolutionSeconds / 60) + " dk"
                    : "Bekleme: " + Math.round(report.ageSeconds / 60) + " dk"}
                  {" · "}
                  Öncelik: {draft.priority}
                </small>
                {report.workflow.assignedToName ? (
                  <small>Atanan: {report.workflow.assignedToName}</small>
                ) : (
                  <small>Henüz moderatör atanmamış</small>
                )}
                {report.matchId || report.evidenceUrl ? (
                  <div className="ac-report-history">
                    <strong>Kanıt ve maç kaydı</strong>
                    {report.matchId ? (
                      <a
                        href={"/tr/replays?matchId=" + encodeURIComponent(report.matchId)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        İlgili maçı replay üzerinden izle
                        {report.roomId ? " · " + report.roomId.toUpperCase() : ""}
                      </a>
                    ) : null}
                    {report.evidenceUrl ? (
                      <a href={report.evidenceUrl} target="_blank" rel="noreferrer">
                        Oyuncunun gönderdiği kanıt bağlantısı
                      </a>
                    ) : null}
                  </div>
                ) : null}
                {report.appeal ? (
                  <div className="ac-report-history">
                    <strong>Oyuncu karara itiraz etti</strong>
                    <small>{report.appeal.message}</small>
                    <small>{date(report.appeal.createdAt)}</small>
                  </div>
                ) : null}
                {report.targetHistory.length ? (
                  <div className="ac-report-history">
                    <strong>Hedef oyuncunun önceki raporları</strong>
                    {report.targetHistory.slice(0, 4).map((history) => (
                      <small key={history.id}>
                        {history.category} · {reportLabels[history.status as AdminReport["status"]] ?? history.status} · {date(history.createdAt)}
                      </small>
                    ))}
                  </div>
                ) : null}
                {report.chatMuted && (
                  <small className="ac-muted-warning">
                    Sohbet yasağı aktif · Bitiş: {date(report.chatMuteExpiresAt)}
                  </small>
                )}
                {report.workflow.internalNote ? (
                  <div className="ac-report-history">
                    <strong>Admin iç notu</strong>
                    <small>{report.workflow.internalNote}</small>
                  </div>
                ) : null}
              </div>
              <div className="ac-report-actions">
                <label className="ac-filter-label">
                  Atanan moderatör
                  <select
                    value={draft.assignedToUserId}
                    onChange={(event) =>
                      props.setWorkflowDrafts((current) => ({
                        ...current,
                        [report.id]: {
                          ...draft,
                          assignedToUserId: event.target.value,
                        },
                      }))
                    }
                  >
                    <option value="">Atama yok</option>
                    {props.assignees.map((assignee) => (
                      <option key={assignee.id} value={assignee.id}>
                        {(assignee.publicName ?? assignee.email) +
                          " · " + assignee.roles.join(", ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ac-filter-label">
                  Öncelik
                  <select
                    value={draft.priority}
                    onChange={(event) =>
                      props.setWorkflowDrafts((current) => ({
                        ...current,
                        [report.id]: {
                          ...draft,
                          priority: event.target.value,
                        },
                      }))
                    }
                  >
                    <option value="low">Düşük</option>
                    <option value="normal">Normal</option>
                    <option value="high">Yüksek</option>
                    <option value="urgent">Acil</option>
                  </select>
                </label>
                <label className="ac-filter-label">
                  Admin iç notu
                  <textarea
                    rows={3}
                    value={draft.internalNote}
                    onChange={(event) =>
                      props.setWorkflowDrafts((current) => ({
                        ...current,
                        [report.id]: {
                          ...draft,
                          internalNote: event.target.value,
                        },
                      }))
                    }
                  />
                </label>
                <button
                  className="ac-button ac-button-secondary"
                  type="button"
                  disabled={props.busy === "report-workflow:" + report.id}
                  onClick={() => props.onWorkflowSave(report)}
                >
                  İş akışını kaydet
                </button>
                {props.canResolve && report.targetUserId && (
                  <button
                    className="ac-button ac-button-secondary"
                    type="button"
                    onClick={() => props.onChat(report)}
                    disabled={Boolean(props.busy)}
                  >
                    {report.chatMuted
                      ? "Sohbet yasağını kaldır"
                      : "Sohbeti yönet"}
                  </button>
                )}
                {props.canResolve &&
                  report.status !== "resolved" &&
                  report.status !== "dismissed" && (
                    <>
                      {report.status === "open" && (
                        <button
                          className="ac-button ac-button-quiet"
                          type="button"
                          disabled={props.busy === "report:" + report.id}
                          onClick={() => props.onStatus(report, "reviewing")}
                        >
                          İncelemeye al
                        </button>
                      )}
                      <button
                        className="ac-button ac-button-quiet"
                        type="button"
                        disabled={props.busy === "report:" + report.id}
                        onClick={() => props.onStatus(report, "resolved")}
                      >
                        Çözüldü
                      </button>
                      <button
                        className="ac-button ac-button-quiet is-danger"
                        type="button"
                        disabled={Boolean(props.busy)}
                        onClick={() => {
                          setClosingReportId(report.id);
                          setCloseReviewed(true);
                          setCloseReason("no_violation");
                          setCloseNote("");
                        }}
                      >
                        Çözülmeden Kapat
                      </button>
                      <button
                        className="ac-button ac-button-quiet is-danger"
                        type="button"
                        disabled={Boolean(props.busy)}
                        onClick={() => {
                          setClosingReportId(report.id);
                          setCloseReviewed(false);
                          setCloseReason("wrong_report");
                          setCloseNote("");
                        }}
                      >
                        İncelemeden Kapat
                      </button>
                    </>
                  )}
                {closingReportId === report.id && (
                  <form
                    className="ac-report-history"
                    onSubmit={(event) => {
                      event.preventDefault();
                      props.onClose(report, closeReviewed, closeReason, closeNote);
                      setClosingReportId("");
                    }}
                  >
                    <strong>
                      {closeReviewed ? "Şikâyeti inceleyerek kapat" : "Şikâyeti incelemeden kapat"}
                    </strong>
                    <label className="ac-filter-label">
                      Kapatılma gerekçesi
                      <select
                        value={closeReason}
                        onChange={(event) => setCloseReason(event.target.value)}
                        required
                      >
                        <option value="wrong_report">Yanlışlıkla oluşturulmuş şikâyet</option>
                        <option value="no_violation" disabled={!closeReviewed}>Kural ihlali bulunmadı</option>
                        <option value="insufficient_evidence" disabled={!closeReviewed}>Yetersiz delil</option>
                        <option value="duplicate">Mükerrer şikâyet</option>
                        <option value="other">Diğer</option>
                      </select>
                    </label>
                    <label className="ac-filter-label">
                      Ek açıklama {closeReason === "other" ? "(zorunlu)" : "(isteğe bağlı)"}
                      <textarea
                        rows={3}
                        value={closeNote}
                        onChange={(event) => setCloseNote(event.target.value)}
                        maxLength={2000}
                        required={closeReason === "other"}
                      />
                    </label>
                    <div className="ac-report-actions">
                      <button
                        className="ac-button ac-button-secondary"
                        type="button"
                        onClick={() => setClosingReportId("")}
                      >
                        Vazgeç
                      </button>
                      <button
                        className="ac-button ac-button-primary"
                        type="submit"
                        disabled={Boolean(props.busy) || (closeReason === "other" && closeNote.trim().length < 5)}
                      >
                        Kapatmayı Onayla
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </article>
          );
        })}
        {!props.reports.length && (
          <div className="ac-empty-state">
            <Flag size={25} />
            <strong>Bu filtrede rapor yok</strong>
            <p>Yeni raporlar geldiğinde burada görünecek.</p>
          </div>
        )}
      </div>
    </section>
  );
}


function ReportPenaltyRefundForm(props: {
  currentAdmin: { publicName: string | null; membershipNumber: number | null } | null;
  busy: boolean;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="ac-report-history"
      onSubmit={(event) => {
        event.preventDefault();
        if (reason.trim().length < 5) return;
        props.onSubmit(reason.trim());
      }}
    >
      <strong>Gold cezasını iade et</strong>
      <small>
        İşlemi yapan yetkili: {props.currentAdmin?.membershipNumber ?? props.currentAdmin?.publicName ?? "Oturum açmış yetkili"}
      </small>
      <label className="ac-filter-label">
        İade gerekçesi
        <textarea
          rows={2}
          minLength={5}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          required
        />
      </label>
      <button
        className="ac-button ac-button-secondary"
        type="submit"
        disabled={props.busy || reason.trim().length < 5}
      >
        {props.busy ? "İade ediliyor..." : "Gold Cezasını İade Et"}
      </button>
    </form>
  );
}

function ReportPenaltyForm(props: {
  report: AdminReport;
  currentAdmin: { publicName: string | null; membershipNumber: number | null } | null;
  busy: boolean;
  onSubmit: (amount: number, reason: string) => void;
}) {
  const [amount, setAmount] = useState("100");
  const [reason, setReason] = useState("");
  const balance = props.report.targetGoldBalance ?? 0;
  const numericAmount = Number(amount);
  return (
    <form
      className="ac-report-history"
      onSubmit={(event) => {
        event.preventDefault();
        if (!Number.isSafeInteger(numericAmount) || numericAmount < 1 || numericAmount > balance || reason.trim().length < 5) return;
        props.onSubmit(numericAmount, reason.trim());
      }}
    >
      <strong>Gold cezası</strong>
      <small>
        Hedef oyuncu: {props.report.targetMembershipNumber ?? props.report.targetName ?? "—"}
        {" · "}Mevcut bakiye: {number(balance)} Gold
      </small>
      <small>
        İşlemi yapan yetkili: {props.currentAdmin?.membershipNumber ?? props.currentAdmin?.publicName ?? "Oturum açmış yetkili"}
      </small>
      <label className="ac-filter-label">
        Kesilecek Gold
        <input
          type="number"
          min={1}
          max={Math.min(balance, 1_000_000)}
          step={1}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          required
        />
      </label>
      <label className="ac-filter-label">
        Ceza gerekçesi
        <textarea
          rows={2}
          minLength={5}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          required
        />
      </label>
      <button
        className="ac-button ac-button-secondary is-danger"
        type="submit"
        disabled={props.busy || !Number.isSafeInteger(numericAmount) || numericAmount < 1 || numericAmount > balance || reason.trim().length < 5}
      >
        {props.busy ? "Ceza uygulanıyor..." : "Gold Cezasını Uygula"}
      </button>
    </form>
  );
}

function SkinsSection(props: {
  skins: PendingSkin[];
  canModerate: boolean;
  canUpload: boolean;
  busy: string;
  onModerate: (skin: PendingSkin, decision: "approve" | "reject") => void;
  onUpload: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="ac-stack">
      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">İNCELEME SIRASI</span>
            <h2>
              Bekleyen skinler{" "}
              <span className="ac-inline-count">{props.skins.length}</span>
            </h2>
            <p>Görseli, sahibini ve ilan bilgisini değerlendir.</p>
          </div>
        </div>
        <div className="ac-skin-grid">
          {props.skins.map((skin) => (
            <article className="ac-skin-card" key={skin.id}>
              <div className="ac-skin-preview">
                <img src={skin.imageUrl} alt={skin.name} loading="lazy" />
              </div>
              <div className="ac-skin-info">
                <strong>{skin.name}</strong>
                <span>{skin.ownerName ?? "Bilinmeyen oyuncu"}</span>
                <small>
                  {number(skin.priceGold)} Gold · {date(skin.createdAt)}
                </small>
              </div>
              {props.canModerate ? (
                <div className="ac-skin-actions">
                  <button
                    className="ac-button ac-button-primary"
                    type="button"
                    disabled={props.busy === "skin:" + skin.id}
                    onClick={() => props.onModerate(skin, "approve")}
                  >
                    <Check size={14} /> Onayla
                  </button>
                  <button
                    className="ac-button ac-button-secondary is-danger"
                    type="button"
                    disabled={props.busy === "skin:" + skin.id}
                    onClick={() => props.onModerate(skin, "reject")}
                  >
                    Reddet
                  </button>
                </div>
              ) : (
                <span className="ac-state-pill is-warning">
                  İnceleme bekliyor
                </span>
              )}
            </article>
          ))}
          {!props.skins.length && (
            <div className="ac-empty-state">
              <Sparkles size={25} />
              <strong>Onay bekleyen skin yok</strong>
              <p>Yeni gönderiler geldiğinde bu kuyruğa eklenecek.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}


function AuditSection(props: {
  entries: ActivityEntry[];
  overview: Overview | null;
  offset: number;
  hasMore: boolean;
  onPage: (offset: number) => void;
}) {
  return (
    <div className="ac-stack">
      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">HESAP HAREKETLERİ</span>
            <h2>Aktivite akışı</h2>
            <p>
              Son kullanıcı ve hesap işlemleri; ayrıntıları satırları açarak
              görüntüle.
            </p>
          </div>
          <span className="ac-count">{props.entries.length} kayıt</span>
        </div>
        <div className="ac-audit-list">
          {props.entries.map((entry) => (
            <article className="ac-audit-row" key={entry.id}>
              <span
                className={
                  "ac-audit-icon " +
                  (entry.outcome === "success" ? "is-good" : "is-danger")
                }
              >
                {entry.outcome === "success" ? (
                  <Check size={15} />
                ) : (
                  <X size={15} />
                )}
              </span>
              <div className="ac-audit-copy">
                <strong>{actionLabel(entry.action)}</strong>
                <span>
                  {entry.actorName ?? entry.actorEmail ?? "Silinmiş hesap"}
                  {entry.actorMembershipNumber ? " (#" + number(entry.actorMembershipNumber) + ")" : ""}
                  {entry.targetType
                    ? " → " + auditTargetLabel(entry.targetType)
                    : ""}
                  {entry.targetId
                    ? " · " +
                      (entry.subjectUserId === entry.targetId &&
                      entry.subjectName
                        ? entry.subjectName +
                          (entry.subjectMembershipNumber
                            ? " (#" +
                              number(entry.subjectMembershipNumber) +
                              ")"
                            : "")
                        : auditTargetIdLabel(entry.targetId))
                    : ""}
                </span>
                <small>
                  {entry.outcome === "success" ? "Başarılı" : "Başarısız"}
                  {entry.source ? " · " + auditSourceLabel(entry.source) : ""}
                  {entry.subjectUserId
                    ? " · Hesap: " +
                      (entry.subjectName
                        ? entry.subjectName +
                          (entry.subjectMembershipNumber
                            ? " (#" +
                              number(entry.subjectMembershipNumber) +
                              ")"
                            : "")
                        : (entry.subjectEmail ?? entry.subjectUserId))
                    : ""}
                </small>
                {(entry.beforeState ||
                  entry.afterState ||
                  Object.keys(entry.metadata ?? {}).length > 0) && (
                  <details>
                    <summary>İşlem ayrıntıları</summary>
                    <div className="ac-audit-json">
                      {entry.beforeState && (
                        <pre>Önce: {auditJson(entry.beforeState)}</pre>
                      )}
                      {entry.afterState && (
                        <pre>Sonra: {auditJson(entry.afterState)}</pre>
                      )}
                      {Object.keys(entry.metadata ?? {}).length > 0 && (
                        <pre>Ek bilgi: {auditJson(entry.metadata)}</pre>
                      )}
                    </div>
                  </details>
                )}
              </div>
              <time>{date(entry.createdAt)}</time>
            </article>
          ))}
          {!props.entries.length && (
            <div className="ac-empty-state">
              <History size={25} />
              <strong>Aktivite kaydı yok</strong>
              <p>Yeni hesap işlemleri burada görünecek.</p>
            </div>
          )}
        </div>
        <div className="ac-pagination">
          <button
            className="ac-button ac-button-secondary"
            type="button"
            disabled={props.offset === 0}
            onClick={() => props.onPage(Math.max(0, props.offset - 50))}
          >
            <ChevronLeft size={15} /> Önceki
          </button>
          <span>Sayfa {Math.floor(props.offset / 50) + 1}</span>
          <button
            className="ac-button ac-button-secondary"
            type="button"
            disabled={!props.hasMore}
            onClick={() => props.onPage(props.offset + 50)}
          >
            Sonraki <ChevronRight size={15} />
          </button>
        </div>
      </section>
      {props.overview?.audit && props.overview.audit.length > 0 && (
        <section className="ac-panel">
          <div className="ac-panel-heading">
            <div>
              <span className="ac-eyebrow">YÖNETİCİ KAYITLARI</span>
              <h2>Hassas işlemler</h2>
              <p>Yönetici tarafından yapılan değişikliklerin özeti.</p>
            </div>
          </div>
          <div className="ac-audit-list">
            {props.overview.audit.map((entry) => (
              <article className="ac-audit-row" key={entry.id}>
                <span className="ac-audit-icon is-info">
                  <ShieldCheck size={15} />
                </span>
                <div className="ac-audit-copy">
                  <strong>{actionLabel(entry.action)}</strong>
                  <span>
                    {entry.actorName ?? entry.actorEmail ?? "Silinmiş hesap"}
                    {entry.actorMembershipNumber ? " (#" + number(entry.actorMembershipNumber) + ")" : ""}
                    {" → " + auditTargetLabel(entry.targetType)}
                    {" · " +
                      (entry.targetName
                        ? entry.targetName +
                          (entry.targetMembershipNumber
                            ? " (#" + number(entry.targetMembershipNumber) + ")"
                            : "")
                        : (entry.targetEmail ??
                          auditTargetIdLabel(entry.targetId)))}
                  </span>
                  <small>{entry.reason ?? "Gerekçe belirtilmedi"}</small>
                </div>
                <time>{date(entry.createdAt)}</time>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function UserActionModal(props: {
  modal: Exclude<UserModal, null>;
  busy: string;
  banReason: string;
  setBanReason: (value: string) => void;
  banMode: "hours" | "until" | "permanent";
  setBanMode: (value: "hours" | "until" | "permanent") => void;
  banHours: string;
  setBanHours: (value: string) => void;
  banUntil: string;
  setBanUntil: (value: string) => void;
  membershipNumber: string;
  setMembershipNumber: (value: string) => void;
  profileReason: string;
  setProfileReason: (value: string) => void;
  goldOperation: "credit" | "debit";
  setGoldOperation: (value: "credit" | "debit") => void;
  goldAmount: string;
  setGoldAmount: (value: string) => void;
  goldReason: string;
  setGoldReason: (value: string) => void;
  banHistory: BanRecord[];
  wallet: WalletResponse | null;
  chatReason: string;
  setChatReason: (value: string) => void;
  chatHours: string;
  setChatHours: (value: string) => void;
  onClose: () => void;
  onBan: (event: FormEvent<HTMLFormElement>) => void;
  onProfile: (event: FormEvent<HTMLFormElement>) => void;
  onGold: (event: FormEvent<HTMLFormElement>) => void;
  onChat: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const user = props.modal.kind === "chat" ? null : props.modal.user;
  const title =
    props.modal.kind === "ban"
      ? "Oyuncuyu yasakla"
      : props.modal.kind === "profile"
        ? "Hesap numarasını ve profil adresini düzenle"
        : props.modal.kind === "gold"
          ? "Gold bakiyesini düzenle"
          : props.modal.kind === "wallet"
            ? "Gold işlem geçmişi"
            : props.modal.kind === "bans"
              ? "Ban geçmişi"
              : props.modal.report.chatMuted
                ? "Sohbet yasağını kaldır"
                : "Sohbet yasağı uygula";
  const submit =
    props.modal.kind === "ban"
      ? props.onBan
      : props.modal.kind === "profile"
        ? props.onProfile
        : props.modal.kind === "gold"
          ? props.onGold
          : props.modal.kind === "chat"
            ? props.onChat
            : undefined;
  return (
    <div
      className="ac-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
    >
      <section
        className="ac-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ac-modal-title"
      >
        <div className="ac-modal-heading">
          <div>
            <span className="ac-eyebrow">HESAP İŞLEMİ</span>
            <h2 id="ac-modal-title">{title}</h2>
            {user && (
              <p>
                {user.publicName} · {user.email ?? "E-posta yok"}
              </p>
            )}
            {props.modal.kind === "chat" && (
              <p>{props.modal.report.targetName ?? "Hedef oyuncu"}</p>
            )}
          </div>
          <button
            className="ac-button ac-button-icon"
            type="button"
            onClick={props.onClose}
            aria-label="Kapat"
          >
            <X size={18} />
          </button>
        </div>
        {props.modal.kind === "ban" && (
          <form className="ac-modal-form" onSubmit={props.onBan}>
            <label>
              Ban türü
              <select
                value={props.banMode}
                onChange={(event) =>
                  props.setBanMode(event.target.value as typeof props.banMode)
                }
              >
                <option value="hours">Süre (saat)</option>
                <option value="until">Bitiş tarihi</option>
                <option value="permanent">Süresiz</option>
              </select>
            </label>
            {props.banMode === "hours" && (
              <label>
                Süre (saat)
                <input
                  type="number"
                  min="1"
                  max="8760"
                  value={props.banHours}
                  onChange={(event) => props.setBanHours(event.target.value)}
                  required
                />
              </label>
            )}
            {props.banMode === "until" && (
              <label>
                Bitiş tarihi ve saati
                <input
                  type="datetime-local"
                  value={props.banUntil}
                  onChange={(event) => props.setBanUntil(event.target.value)}
                  required
                />
              </label>
            )}
            <label>
              Yasaklama gerekçesi
              <textarea
                rows={4}
                minLength={5}
                maxLength={500}
                value={props.banReason}
                onChange={(event) => props.setBanReason(event.target.value)}
                required
              />
            </label>
            <div className="ac-modal-actions">
              <button
                className="ac-button ac-button-secondary"
                type="button"
                onClick={props.onClose}
              >
                Vazgeç
              </button>
              <button
                className="ac-button ac-button-danger"
                type="submit"
                disabled={
                  props.busy.startsWith("ban:") ||
                  props.banReason.trim().length < 5
                }
              >
                {props.busy.startsWith("ban:")
                  ? "Uygulanıyor..."
                  : "Yasağı uygula"}
              </button>
            </div>
          </form>
        )}
        {props.modal.kind === "profile" && (
          <form className="ac-modal-form" onSubmit={props.onProfile}>
            <label>
              Yeni hesap numarası
              <input
                type="number"
                min={1}
                max={Number.MAX_SAFE_INTEGER}
                step={1}
                value={props.membershipNumber}
                onChange={(event) =>
                  props.setMembershipNumber(event.target.value)
                }
                required
              />
            </label>
            <label>
              İşlem gerekçesi
              <textarea
                rows={3}
                minLength={5}
                maxLength={240}
                value={props.profileReason}
                onChange={(event) => props.setProfileReason(event.target.value)}
                required
              />
            </label>
            <p className="ac-modal-hint">
              Bu işlem yalnızca hesap numarasını ve buna bağlı /home/ profil
              adresini değiştirir.
            </p>
            <div className="ac-modal-actions">
              <button
                className="ac-button ac-button-secondary"
                type="button"
                onClick={props.onClose}
              >
                Vazgeç
              </button>
              <button
                className="ac-button ac-button-primary"
                type="submit"
                disabled={props.busy.startsWith("profile:")}
              >
                Kaydet
              </button>
            </div>
          </form>
        )}
        {props.modal.kind === "gold" && (
          <form className="ac-modal-form" onSubmit={props.onGold}>
            <label>
              İşlem
              <select
                value={props.goldOperation}
                onChange={(event) =>
                  props.setGoldOperation(
                    event.target.value as typeof props.goldOperation,
                  )
                }
              >
                <option value="credit">Gold ekle</option>
                <option value="debit">Gold düş</option>
              </select>
            </label>
            <label>
              Miktar
              <input
                type="number"
                min="1"
                max="1000000"
                value={props.goldAmount}
                onChange={(event) => props.setGoldAmount(event.target.value)}
                required
              />
            </label>
            <label>
              İşlem gerekçesi
              <textarea
                rows={3}
                minLength={5}
                maxLength={240}
                value={props.goldReason}
                onChange={(event) => props.setGoldReason(event.target.value)}
                required
              />
            </label>
            <div className="ac-modal-actions">
              <button
                className="ac-button ac-button-secondary"
                type="button"
                onClick={props.onClose}
              >
                Vazgeç
              </button>
              <button
                className="ac-button ac-button-primary"
                type="submit"
                disabled={props.busy.startsWith("gold:")}
              >
                İşlemi kaydet
              </button>
            </div>
          </form>
        )}
        {props.modal.kind === "chat" && (
          <form className="ac-modal-form" onSubmit={props.onChat}>
            {props.modal.report.chatMuted ? (
              <p className="ac-modal-hint">
                Bu oyuncunun aktif sohbet yasağı kaldırılacak.
              </p>
            ) : (
              <>
                <label>
                  Yasak süresi (saat)
                  <input
                    type="number"
                    min="1"
                    max="720"
                    value={props.chatHours}
                    onChange={(event) => props.setChatHours(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Gerekçe
                  <textarea
                    rows={3}
                    minLength={5}
                    maxLength={500}
                    value={props.chatReason}
                    onChange={(event) =>
                      props.setChatReason(event.target.value)
                    }
                    required
                  />
                </label>
              </>
            )}
            <div className="ac-modal-actions">
              <button
                className="ac-button ac-button-secondary"
                type="button"
                onClick={props.onClose}
              >
                Vazgeç
              </button>
              <button
                className={
                  props.modal.report.chatMuted
                    ? "ac-button ac-button-primary"
                    : "ac-button ac-button-danger"
                }
                type="submit"
                disabled={
                  props.busy.startsWith("chat:") ||
                  (!props.modal.report.chatMuted &&
                    props.chatReason.trim().length < 5)
                }
              >
                {props.modal.report.chatMuted
                  ? "Yasağı kaldır"
                  : "Sohbeti yasakla"}
              </button>
            </div>
          </form>
        )}
        {props.modal.kind === "bans" && (
          <div className="ac-history-list">
            {props.banHistory.map((ban) => (
              <article key={ban.id}>
                <span
                  className={
                    "ac-state-pill " +
                    (ban.state === "active" ? "is-danger" : "is-muted")
                  }
                >
                  {ban.state === "active"
                    ? "Aktif"
                    : ban.state === "expired"
                      ? "Süresi doldu"
                      : "Kaldırıldı"}
                </span>
                <strong>{ban.reason}</strong>
                <small>
                  {ban.actorName} · {date(ban.createdAt)}
                </small>
                <small>Bitiş: {date(ban.expiresAt)}</small>
              </article>
            ))}
            {!props.banHistory.length && (
              <div className="ac-empty-state">Bu hesap için ban kaydı yok.</div>
            )}
          </div>
        )}
        {props.modal.kind === "wallet" && (
          <div className="ac-wallet-history">
            <div className="ac-wallet-balance">
              <small>Güncel Gold</small>
              <strong>{number(props.wallet?.balance.gold)}</strong>
              <span>Bonus: {number(props.wallet?.balance.bonusGold)}</span>
            </div>
            {props.wallet?.history.map((entry) => (
              <article key={entry.id}>
                <div>
                  <strong>{entry.entryType}</strong>
                  <small>{entry.reason}</small>
                </div>
                <div className="ac-wallet-amount">
                  {entry.amount > 0 ? "+" : ""}
                  {number(entry.amount)}
                  <small>Bakiye {number(entry.balanceAfter)}</small>
                </div>
                <time>{date(entry.createdAt)}</time>
              </article>
            ))}
            {!props.wallet?.history.length && (
              <p className="ac-modal-hint">
                Bu hesap için Gold hareketi bulunmuyor.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
