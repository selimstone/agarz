"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";
import { useRouter } from "next/navigation";

type Member = {
  userId: string;
  publicName: string;
  role: "leader" | "officer" | "member";
};
type JoinRequest = {
  id: string;
  userId?: string;
  publicName?: string;
  createdAt: string;
  clanName?: string;
  tag?: string;
};
type Clan = {
  id: string;
  clanNumber: string;
  name: string;
  tag: string;
  imageUrl: string | null;
  ownerUserId: string;
  ownerName: string;
  members: Member[];
  memberCount: number;
};
type ClanInvitation = {
  id: string;
  createdAt: string;
  clanNumber: string;
  clanName: string;
  clanTag: string;
  inviterName: string;
};
type ClanData = {
  clans: Clan[];
  myMembership: { clanId: string; userId: string; role: Member["role"] } | null;
  incomingRequests: JoinRequest[];
  outgoingRequests: JoinRequest[];
  receivedInvitations: ClanInvitation[];
};

export default function ClansManagementClient({
  membershipNumber,
  embedded = false,
  redirectToPublic = false,
  onBack,
}: {
  membershipNumber: string;
  embedded?: boolean;
  redirectToPublic?: boolean;
  onBack?: () => void;
}) {
  const router = useRouter();
  const [data, setData] = useState<ClanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [joinTag, setJoinTag] = useState("");
  const [editClanName, setEditClanName] = useState("");
  const [editClanTag, setEditClanTag] = useState("");
  const [inviteMembershipNumber, setInviteMembershipNumber] = useState("");
  const [invitationBusyId, setInvitationBusyId] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const profileResponse = await fetch("/api/profile", {
        cache: "no-store",
      });
      if (profileResponse.status === 401) {
        router.replace("/?auth=login");
        return;
      }
      const profileData = await profileResponse.json().catch(() => null);
      if (!profileResponse.ok)
        throw new Error(profileData?.error ?? "Profil doğrulanamadı.");
      if (String(profileData.profile.membershipNumber) !== membershipNumber) {
        router.replace("/home/" + membershipNumber);
        return;
      }
      const [response, invitationResponse] = await Promise.all([
        fetch("/api/clans", { cache: "no-store" }),
        fetch("/api/clans/invitations", { cache: "no-store" }),
      ]);
      const [result, invitationData] = await Promise.all([
        response.json().catch(() => null),
        invitationResponse.json().catch(() => null),
      ]);
      if (redirectToPublic && response.ok && result?.clans?.[0]?.clanNumber) {
        router.replace("/tr/clans/" + result.clans[0].clanNumber);
        return;
      }
      if (!response.ok)
        throw new Error(result?.error ?? "Klan verileri alınamadı.");
      if (!invitationResponse.ok)
        throw new Error(invitationData?.error ?? "Klan davetleri alınamadı.");
      setData({
        ...result,
        receivedInvitations: invitationData.invitations ?? [],
      });
      setEditClanName(result.clans?.[0]?.name ?? "");
      setEditClanTag(result.clans?.[0]?.tag ?? "");
      setNotice("");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Klan verileri alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, [membershipNumber, router, redirectToPublic]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function updateClanName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("edit-clan");
    setNotice("");
    try {
      const response = await fetch("/api/clans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editClanName, tag: editClanTag }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Klan adı güncellenemedi.");
      await refresh();
      if (embedded) window.dispatchEvent(new Event("agarz:clans-updated"));
      setNotice("Klan adı ve TAG bilgisi güncellendi.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Klan adı güncellenemedi.",
      );
    } finally {
      setBusy("");
    }
  }

  async function uploadClanImage(file?: File) {
    if (!file) return;
    setImageUploading(true);
    setNotice("");
    try {
      const form = new FormData();
      form.append("image", file);
      const response = await fetch("/api/clans/image", {
        method: "POST",
        body: form,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Klan görseli yüklenemedi.");
      await refresh();
      if (embedded) window.dispatchEvent(new Event("agarz:clans-updated"));
      setNotice("Klan kapak görseli güncellendi.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Klan görseli yüklenemedi.",
      );
    } finally {
      setImageUploading(false);
    }
  }

  async function submit(
    event: FormEvent<HTMLFormElement>,
    mode: "create" | "join",
  ) {
    event.preventDefault();
    setBusy(mode);
    setNotice("");
    try {
      const response = await fetch(
        "/api/clans/" + (mode === "create" ? "create" : "join"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "create" ? { name, tag } : { tag: joinTag },
          ),
        },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Klan işlemi tamamlanamadı.");
      setName("");
      setTag("");
      setJoinTag("");
      setNotice(
        result?.message ??
          (mode === "create"
            ? "Klan oluşturuldu."
            : "Katılma talebin iletildi."),
      );
      await refresh();
      if (embedded) window.dispatchEvent(new Event("agarz:clans-updated"));
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Klan işlemi tamamlanamadı.",
      );
    } finally {
      setBusy("");
    }
  }

  async function requestAction(
    id: string,
    decision: "accepted" | "rejected" | "cancelled",
  ) {
    setBusy(id);
    setNotice("");
    try {
      const response = await fetch("/api/clans/requests/" + id, {
        method: decision === "cancelled" ? "DELETE" : "PATCH",
        ...(decision === "cancelled"
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ decision }),
            }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? "Talep işlenemedi.");
      setNotice(
        decision === "accepted"
          ? "Oyuncu klana kabul edildi."
          : decision === "rejected"
            ? "Talep reddedildi."
            : "Talep iptal edildi.",
      );
      await refresh();
      if (embedded) window.dispatchEvent(new Event("agarz:clans-updated"));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Talep işlenemedi.");
    } finally {
      setBusy("");
    }
  }

  async function sendClanInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const membership = Number(inviteMembershipNumber);
    if (!Number.isSafeInteger(membership) || membership < 1) {
      setNotice("Geçerli bir üyelik numarası gir.");
      return;
    }
    setBusy("invite");
    setNotice("");
    try {
      const response = await fetch("/api/clans/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipNumber: membership }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Klan daveti gönderilemedi.");
      setInviteMembershipNumber("");
      setNotice(result.message ?? "Klan daveti gönderildi.");
      await refresh();
      if (embedded) window.dispatchEvent(new Event("agarz:clans-updated"));
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Klan daveti gönderilemedi.",
      );
    } finally {
      setBusy("");
    }
  }

  async function respondToInvitation(
    invitationId: string,
    decision: "accepted" | "rejected",
  ) {
    setInvitationBusyId(invitationId);
    setNotice("");
    try {
      const response = await fetch("/api/clans/invitations/" + invitationId, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Klan daveti yanıtlanamadı.");
      setNotice(result.message ?? "Klan daveti yanıtlandı.");
      await refresh();
      if (embedded) window.dispatchEvent(new Event("agarz:clans-updated"));
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Klan daveti yanıtlanamadı.",
      );
    } finally {
      setInvitationBusyId("");
    }
  }

  async function memberAction(
    userId: string,
    action: "officer" | "member" | "remove",
  ) {
    setBusy(userId);
    setNotice("");
    try {
      const response = await fetch("/api/clans/members/" + userId, {
        method: action === "remove" ? "DELETE" : "PATCH",
        ...(action === "remove"
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ role: action }),
            }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Üye işlemi tamamlanamadı.");
      await refresh();
      if (embedded) window.dispatchEvent(new Event("agarz:clans-updated"));
      setNotice(
        action === "remove"
          ? "Üye klandan çıkarıldı."
          : "Üye yetkisi güncellendi.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Üye işlemi başarısız.",
      );
    } finally {
      setBusy("");
    }
  }

  async function clanAction(action: "leave" | "disband") {
    if (
      !window.confirm(
        action === "leave"
          ? "Klandan ayrılmak istediğine emin misin?"
          : "Klanı kalıcı olarak dağıtmak istediğine emin misin?",
      )
    )
      return;
    setBusy(action);
    setNotice("");
    try {
      const response = await fetch("/api/clans/" + action, { method: "POST" });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Klan işlemi başarısız.");
      await refresh();
      if (embedded) window.dispatchEvent(new Event("agarz:clans-updated"));
      setNotice(action === "leave" ? "Klandan ayrıldın." : "Klan dağıtıldı.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Klan işlemi başarısız.",
      );
    } finally {
      setBusy("");
    }
  }

  const clan = data?.clans?.[0] ?? null;
  const role = data?.myMembership?.role ?? null;
  const canManage = role === "leader" || role === "officer";
  const isLeader = role === "leader";

  const Root = embedded ? "section" : "main";

  return (
    <Root className={embedded ? "agarz-clan-embedded" : "agarz-white-page"}>
      {!embedded && (
        <header className="agarz-white-header">
          {embedded && onBack ? (
            <button type="button" onClick={onBack}>
              Klan profiline dön
            </button>
          ) : null}
          <Link href="/" className="agarz-white-brand">
            AGARZ
          </Link>
          <nav>
            <Link href={"/home/" + membershipNumber}>Sayfam</Link>
            <Link href={"/home/" + membershipNumber + "/skins"}>
              Özel Skinler
            </Link>
            <Link href="/bestplayers">En İyi Oyuncular</Link>
          </nav>
        </header>
      )}
      <div
        className={
          embedded ? "agarz-clan-embedded-content" : "agarz-white-content"
        }
      >
        <div className="agarz-white-heading">
          <p>OYUNCU TOPLULUĞU</p>
          <h1>Klan Yönetimi</h1>
          <span>
            Klanını oluştur, katılma taleplerini yönet ve üyelerini düzenle.
          </span>
        </div>
        {notice && (
          <p className="agarz-white-state" role="status">
            {notice}
          </p>
        )}
        {loading && (
          <p className="agarz-white-state">Klan bilgileri yükleniyor...</p>
        )}
        {!loading && !clan && (
          <>
            {!!data?.receivedInvitations?.length && (
              <section className="agarz-clan-requests agarz-clan-invitations">
                <h2>Gelen Klan Davetleri</h2>
                {data.receivedInvitations.map((invitation) => (
                  <article key={invitation.id}>
                    <div>
                      <strong>
                        [{invitation.clanTag}] {invitation.clanName}
                      </strong>
                      <small>
                        Davet eden: {invitation.inviterName} ·{" "}
                        {new Date(invitation.createdAt).toLocaleString("tr-TR")}
                      </small>
                    </div>
                    <div>
                      <button
                        type="button"
                        disabled={invitationBusyId === invitation.id}
                        onClick={() =>
                          void respondToInvitation(invitation.id, "accepted")
                        }
                      >
                        Kabul Et
                      </button>
                      <button
                        type="button"
                        className="danger"
                        disabled={invitationBusyId === invitation.id}
                        onClick={() =>
                          void respondToInvitation(invitation.id, "rejected")
                        }
                      >
                        Reddet
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}
            <div className="agarz-clan-forms">
              <form onSubmit={(e) => void submit(e, "create")}>
                <h2>Yeni Klan Oluştur</h2>
                <label>
                  Klan adı
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    minLength={3}
                    maxLength={48}
                    required
                  />
                </label>
                <label>
                  Klan TAG
                  <input
                    value={tag}
                    onChange={(e) =>
                      setTag(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, "")
                          .slice(0, 12),
                      )
                    }
                    pattern="[A-Z0-9]{1,12}"
                    minLength={1}
                    maxLength={12}
                    placeholder="Örn. 123TEST"
                    required
                  />
                </label>
                <button type="submit" disabled={Boolean(busy)}>
                  {busy === "create" ? "Oluşturuluyor..." : "Klan Oluştur"}
                </button>
              </form>
              <form onSubmit={(e) => void submit(e, "join")}>
                <h2>Mevcut Klana Katıl</h2>
                <label>
                  Klan TAG
                  <input
                    value={joinTag}
                    onChange={(e) =>
                      setJoinTag(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, "")
                          .slice(0, 12),
                      )
                    }
                    pattern="[A-Z0-9]{1,12}"
                    minLength={1}
                    maxLength={12}
                    placeholder="Klan TAG kodu"
                    required
                  />
                </label>
                <button type="submit" disabled={Boolean(busy)}>
                  {busy === "join"
                    ? "Gönderiliyor..."
                    : "Katılma Talebi Gönder"}
                </button>
              </form>
              {!!data?.outgoingRequests?.length && (
                <section className="agarz-clan-requests">
                  <h2>Bekleyen Taleplerim</h2>
                  {data.outgoingRequests.map((req) => (
                    <article key={req.id}>
                      <span>
                        [{req.tag}] {req.clanName}
                      </span>
                      <button
                        disabled={Boolean(busy)}
                        onClick={() => void requestAction(req.id, "cancelled")}
                      >
                        Talebi İptal Et
                      </button>
                    </article>
                  ))}
                </section>
              )}
            </div>
          </>
        )}
        {clan && (
          <div className="agarz-clan-manager">
            <section className="agarz-clan-summary">
              <span>
                KLAN · #{clan.clanNumber} · TAG {clan.tag}
              </span>
              {clan.imageUrl && (
                <img
                  className="agarz-clan-cover"
                  src={clan.imageUrl}
                  alt={clan.name + " klan görseli"}
                />
              )}
              <h2>{clan.name}</h2>
              <p>
                Klan lideri: {clan.ownerName} · {clan.memberCount}/50 üye
              </p>
              {!embedded && (
                <p>
                  <Link href={"/tr/clans/" + clan.clanNumber}>
                    Klan profilini görüntüle
                  </Link>
                </p>
              )}
              {canManage && (
                <form
                  className="agarz-clan-invite-form"
                  onSubmit={(event) => void sendClanInvite(event)}
                >
                  <label>
                    Üyelik numarası ile davet et
                    <input
                      type="number"
                      min={1}
                      value={inviteMembershipNumber}
                      onChange={(event) =>
                        setInviteMembershipNumber(event.target.value)
                      }
                      required
                    />
                  </label>
                  <button type="submit" disabled={busy === "invite"}>
                    {busy === "invite"
                      ? "Gönderiliyor..."
                      : "Klan daveti gönder"}
                  </button>
                </form>
              )}
              {isLeader && (
                <div className="agarz-clan-edit-tools">
                  <form onSubmit={(event) => void updateClanName(event)}>
                    <label>
                      Klan adını düzenle
                      <input
                        value={editClanName}
                        onChange={(event) =>
                          setEditClanName(event.target.value)
                        }
                        minLength={3}
                        maxLength={48}
                        required
                      />
                    </label>
                    <label>
                      Klan TAG bilgisi
                      <input
                        value={editClanTag}
                        onChange={(event) =>
                          setEditClanTag(
                            event.target.value
                              .toUpperCase()
                              .replace(/[^A-Z0-9]/g, "")
                              .slice(0, 12),
                          )
                        }
                        minLength={1}
                        maxLength={12}
                        pattern="[A-Z0-9]{1,12}"
                        required
                      />
                    </label>
                    <button type="submit" disabled={busy === "edit-clan"}>
                      {busy === "edit-clan" ? "Kaydediliyor..." : "Adı kaydet"}
                    </button>
                  </form>
                  <label>
                    Klan kapak görseli
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={imageUploading}
                      onChange={(event) =>
                        void uploadClanImage(event.target.files?.[0])
                      }
                    />
                  </label>
                </div>
              )}
              <div className="agarz-clan-actions">
                {role !== "leader" && (
                  <button
                    onClick={() => void clanAction("leave")}
                    disabled={Boolean(busy)}
                  >
                    Klandan Ayrıl
                  </button>
                )}
                {isLeader && (
                  <button
                    className="danger"
                    onClick={() => void clanAction("disband")}
                    disabled={Boolean(busy)}
                  >
                    Klanı Dağıt
                  </button>
                )}
              </div>
            </section>
            {canManage && (
              <section className="agarz-clan-requests">
                <h2>Gelen Katılma Talepleri</h2>
                {data?.incomingRequests?.length ? (
                  data.incomingRequests.map((req) => (
                    <article key={req.id}>
                      <span>
                        <strong>{req.publicName}</strong>
                        <small>
                          {new Date(req.createdAt).toLocaleString("tr-TR")}
                        </small>
                      </span>
                      <div>
                        <button
                          disabled={Boolean(busy)}
                          onClick={() => void requestAction(req.id, "accepted")}
                        >
                          Kabul Et
                        </button>
                        <button
                          className="danger"
                          disabled={Boolean(busy)}
                          onClick={() => void requestAction(req.id, "rejected")}
                        >
                          Reddet
                        </button>
                      </div>
                    </article>
                  ))
                ) : (
                  <p>Bekleyen katılma talebi yok.</p>
                )}
              </section>
            )}
            <section className="agarz-clan-members">
              <h2>Klan Üyeleri</h2>
              {clan.members.map((member) => (
                <article key={member.userId}>
                  <div>
                    <strong>{member.publicName}</strong>
                    <small>
                      {member.role === "leader"
                        ? "Lider"
                        : member.role === "officer"
                          ? "Yetkili"
                          : "Üye"}
                    </small>
                  </div>
                  {member.role !== "leader" &&
                    member.userId !== data?.myMembership?.userId && (
                      <div>
                        {isLeader && (
                          <button
                            disabled={Boolean(busy)}
                            onClick={() =>
                              void memberAction(
                                member.userId,
                                member.role === "officer"
                                  ? "member"
                                  : "officer",
                              )
                            }
                          >
                            {member.role === "officer"
                              ? "Yetkiyi Kaldır"
                              : "Yetkili Yap"}
                          </button>
                        )}
                        {canManage && (
                          <button
                            className="danger"
                            disabled={Boolean(busy)}
                            onClick={() =>
                              void memberAction(member.userId, "remove")
                            }
                          >
                            Üyeyi Çıkar
                          </button>
                        )}
                      </div>
                    )}
                </article>
              ))}
            </section>
          </div>
        )}
      </div>
      {!embedded && (
        <footer className="agarz-white-footer">
          <span>© 2026 AGARZ</span>
          <span>Klan üyeliği ve yetki yönetimi</span>
        </footer>
      )}
    </Root>
  );
}
