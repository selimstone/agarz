export function adminRoomLabel(roomId: string | null | undefined) {
  if (!roomId) return "Oda belirtilmedi";
  const match = roomId.match(/^(ffa|safe-zone)-(\d+)$/i);
  const tournament = roomId.match(/^tournament-(\d+)$/i);
  if (tournament) return "Turnuva " + tournament[1];
  if (match) {
    return (match[1].toLowerCase() === "ffa" ? "FFA " : "Güvenli Alan ") + match[2];
  }
  return roomId.replace(/[._-]+/g, " ");
}

export function adminRecordReference(value: string | null | undefined) {
  if (!value) return "Kayıt belirtilmedi";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    return "Kayıt #" + value.slice(0, 8).toUpperCase();
  }
  return value.replace(/[._-]+/g, " ");
}

export const adminRoleLabels: Record<string, string> = {
  owner: "Kurucu",
  administrator: "Yönetici",
  moderator: "Moderatör",
  support: "Destek ekibi",
};

export const adminReportCategoryLabels: Record<string, string> = {
  cheating: "Hile",
  harassment: "Oyuncuyu rahatsız etme",
  "inappropriate-name": "Uygunsuz oyuncu adı",
  bug: "Oyun hatası",
  other: "Diğer",
};

export const adminDatabaseValueLabels: Record<string, string> = {
  open: "Açık",
  reviewing: "İnceleniyor",
  resolved: "Çözüldü",
  dismissed: "Kapatıldı",
  pending: "Bekliyor",
  verified: "Doğrulandı",
  void: "Geçersiz",
  registration: "Kayıt alınıyor",
  running: "Devam ediyor",
  completed: "Tamamlandı",
  cancelled: "İptal edildi",
  active: "Aktif",
  inactive: "Pasif",
  suspended: "Askıya alındı",
  deleted: "Silinmiş",
  owner: "Kurucu",
  administrator: "Yönetici",
  moderator: "Moderatör",
  support: "Destek ekibi",
  leader: "Klan lideri",
  officer: "Klan yetkilisi",
  member: "Üye",
  critical: "Kritik",
  warning: "Uyarı",
  info: "Bilgi",
  approved: "Onaylandı",
  rejected: "Reddedildi",
  public: "Herkese açık",
  private: "Gizli",
  gold: "Gold",
  bonus_gold: "Bonus Gold",
  credit: "Eklendi",
  debit: "Harcanan",
  transfer: "Aktarılan",
  adjustment: "Düzeltme",
};
