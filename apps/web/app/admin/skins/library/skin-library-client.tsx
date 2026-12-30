"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ImageOff,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

type SkinItem = {
  id: string;
  name: string;
  imageUrl: string | null;
  source: string;
  visibility: "private" | "public";
  moderationStatus: "pending" | "approved" | "rejected";
  isActive: boolean;
  priceGold: number;
  ownerUserId: string;
  ownerName: string | null;
  createdAt: string;
};

async function readResponse<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as
    (T & { error?: string }) | null;
  if (!response.ok) throw new Error(data?.error ?? "İşlem tamamlanamadı.");
  return data as T;
}

export default function SkinLibraryClient() {
  const [skins, setSkins] = useState<SkinItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editedName, setEditedName] = useState("");
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editedPrice, setEditedPrice] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [uploadName, setUploadName] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [uploading, setUploading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await readResponse<{ skins: SkinItem[] }>(
        await fetch("/api/admin/skins/library", { cache: "no-store" }),
      );
      setSkins(data.skins ?? []);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Skin listesi alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!uploadFile) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(uploadFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [uploadFile]);

  async function uploadCatalogSkin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!uploadFile || uploadName.trim().length < 2) {
      setError("Skin adı ve görsel dosyası gerekli.");
      return;
    }
    setUploading(true);
    setNotice("");
    setError("");
    try {
      const form = new FormData();
      form.set("name", uploadName.trim());
      form.set("skin", uploadFile);
      await readResponse(
        await fetch("/api/admin/skins/upload", { method: "POST", body: form }),
      );
      setUploadName("");
      setUploadFile(null);
      setNotice("Skin genel kataloğa yüklendi ve yayına alındı.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Skin yüklenemedi.");
    } finally {
      setUploading(false);
    }
  }

  async function updateSkin(
    skin: SkinItem,
    body: { name?: string; isActive?: boolean; priceGold?: number },
  ) {
    setBusy(skin.id);
    setNotice("");
    setError("");
    try {
      await readResponse(
        await fetch("/api/admin/skins/library/" + skin.id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
      setEditingId(null);
      setEditingPriceId(null);
      setNotice(
        body.name !== undefined
          ? "Skin adı güncellendi."
          : body.priceGold !== undefined
            ? "Skin fiyatı güncellendi."
            : body.isActive
              ? "Skin yeniden etkinleştirildi."
              : "Skin geçici olarak kaldırıldı.",
      );
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Skin güncellenemedi.");
    } finally {
      setBusy("");
    }
  }

  async function permanentlyDelete(skin: SkinItem) {
    if (
      !window.confirm(
        '"' +
          skin.name +
          '" skinini kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz.',
      )
    )
      return;
    setBusy(skin.id);
    setNotice("");
    setError("");
    try {
      await readResponse(
        await fetch("/api/admin/skins/library/" + skin.id, {
          method: "DELETE",
        }),
      );
      setNotice("Skin kalıcı olarak silindi.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Skin silinemedi.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="ac-page">
      <div className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">KATALOG VE YAYIN YÖNETİMİ</span>
          <h1>Yüklenmiş skinler</h1>
          <p>
            Onaylanmış ve kataloğa eklenmiş skinleri yeniden adlandır, geçici
            olarak kaldır veya kalıcı olarak sil.
          </p>
        </div>
        <button
          className="ac-button ac-button-secondary"
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? "ac-spin" : ""} /> Yenile
        </button>
      </div>

      <form
        className="ac-card ac-skin-library-upload"
        onSubmit={uploadCatalogSkin}
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1fr) minmax(0,1.4fr) auto",
          gap: 12,
          alignItems: "end",
          padding: 16,
          marginBottom: 20,
        }}
      >
        <label style={{ display: "grid", gap: 6 }}>
          Skin adı
          <input
            value={uploadName}
            onChange={(event) => setUploadName(event.target.value)}
            minLength={2}
            maxLength={48}
            required
          />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          Görsel (JPG, PNG, WebP · 5 MB)
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)}
            required
          />
        </label>
        <button
          className="ac-button ac-button-primary"
          type="submit"
          disabled={uploading || uploadName.trim().length < 2 || !uploadFile}
        >
          {uploading ? "Yükleniyor..." : "Kataloğa yükle"}
        </button>
        {previewUrl && (
          <div
            style={{
              gridColumn: "1 / -1",
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <Image
              src={previewUrl}
              alt="Skin önizlemesi"
              width={96}
              height={96}
              unoptimized
              style={{ objectFit: "contain", borderRadius: 12 }}
            />
            <span>{uploadFile?.name}</span>
          </div>
        )}
      </form>

      <div className="ac-skin-library-summary">
        <span>
          <strong>{skins.length.toLocaleString("tr-TR")}</strong> kayıtlı skin
        </span>
        <span>
          <strong>
            {skins
              .filter((skin) => skin.isActive)
              .length.toLocaleString("tr-TR")}
          </strong>{" "}
          etkin
        </span>
        <span>
          <strong>
            {skins
              .filter((skin) => !skin.isActive)
              .length.toLocaleString("tr-TR")}
          </strong>{" "}
          geçici kaldırılmış
        </span>
      </div>

      {notice && (
        <div className="ac-feedback" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="ac-feedback is-error" role="alert">
          {error}
        </div>
      )}

      {loading && !skins.length ? (
        <div className="ac-loading">
          <span className="ac-loader" />
          <strong>Skinler yükleniyor</strong>
          <p>Katalog kayıtları ve görseller alınıyor.</p>
        </div>
      ) : skins.length ? (
        <div className="ac-skin-library-grid">
          {skins.map((skin) => (
            <article
              className={
                "ac-skin-library-card" + (!skin.isActive ? " is-inactive" : "")
              }
              key={skin.id}
            >
              <div className="ac-skin-library-preview">
                {skin.imageUrl ? (
                  <Image
                    src={skin.imageUrl}
                    alt={skin.name}
                    width={160}
                    height={160}
                    unoptimized
                  />
                ) : (
                  <span>
                    <ImageOff size={25} /> Görsel alınamadı
                  </span>
                )}
                <span
                  className={
                    "ac-state-pill " + (skin.isActive ? "is-good" : "is-muted")
                  }
                >
                  {skin.isActive ? "Etkin" : "Geçici kaldırıldı"}
                </span>
              </div>
              <div className="ac-skin-library-body">
                {editingId === skin.id ? (
                  <form
                    className="ac-skin-library-edit"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void updateSkin(skin, { name: editedName });
                    }}
                  >
                    <input
                      value={editedName}
                      onChange={(event) => setEditedName(event.target.value)}
                      minLength={2}
                      maxLength={48}
                      autoFocus
                      required
                      aria-label="Yeni skin adı"
                    />
                    <button
                      className="ac-button ac-button-icon"
                      type="submit"
                      disabled={
                        busy === skin.id || editedName.trim().length < 2
                      }
                      aria-label="Adı kaydet"
                    >
                      <Check size={15} />
                    </button>
                    <button
                      className="ac-button ac-button-icon"
                      type="button"
                      onClick={() => setEditingId(null)}
                      disabled={busy === skin.id}
                      aria-label="Vazgeç"
                    >
                      <X size={15} />
                    </button>
                  </form>
                ) : (
                  <div className="ac-skin-library-title">
                    <strong>{skin.name}</strong>
                    <button
                      className="ac-button ac-button-icon"
                      type="button"
                      onClick={() => {
                        setEditingId(skin.id);
                        setEditedName(skin.name);
                      }}
                      aria-label="Skin adını değiştir"
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                )}
                <div className="ac-skin-library-meta">
                  <span>
                    {skin.source === "admin_catalog"
                      ? "Ortak katalog"
                      : "Oyuncunun yüklediği"}
                  </span>
                  <span>{skin.ownerName ?? "Silinmiş hesap"}</span>
                  <span>
                    {skin.moderationStatus === "approved"
                      ? "Onaylandı"
                      : skin.moderationStatus === "pending"
                        ? "Onay bekliyor"
                        : "Reddedildi"}
                  </span>
                </div>
                {skin.source === "admin_catalog" && (
                  <div className="ac-skin-library-price">
                    {editingPriceId === skin.id ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          const nextPrice = Number(editedPrice);
                          if (
                            !Number.isSafeInteger(nextPrice) ||
                            nextPrice < 0 ||
                            nextPrice > 100_000_000
                          ) {
                            setError(
                              "Fiyat 0 ile 100.000.000 Gold arasında tam sayı olmalı.",
                            );
                            return;
                          }
                          void updateSkin(skin, { priceGold: nextPrice });
                        }}
                      >
                        <label htmlFor={"skin-price-" + skin.id}>
                          Satış fiyatı (Gold)
                        </label>
                        <div className="ac-skin-library-price-form">
                          <input
                            id={"skin-price-" + skin.id}
                            type="number"
                            min={0}
                            max={100_000_000}
                            step={1}
                            value={editedPrice}
                            onChange={(event) =>
                              setEditedPrice(event.target.value)
                            }
                            disabled={busy === skin.id}
                            required
                          />
                          <button
                            className="ac-button ac-button-icon"
                            type="submit"
                            disabled={
                              busy === skin.id || editedPrice.trim() === ""
                            }
                            aria-label="Skin fiyatını kaydet"
                          >
                            <Check size={15} />
                          </button>
                          <button
                            className="ac-button ac-button-icon"
                            type="button"
                            onClick={() => setEditingPriceId(null)}
                            disabled={busy === skin.id}
                            aria-label="Fiyat düzenlemesini iptal et"
                          >
                            <X size={15} />
                          </button>
                        </div>
                        <small>0 girilirse skin mağazada listelenmez.</small>
                      </form>
                    ) : (
                      <div className="ac-skin-library-price-current">
                        <span>Satış fiyatı</span>
                        <strong>
                          {skin.priceGold.toLocaleString("tr-TR")} Gold
                        </strong>
                        <button
                          className="ac-button ac-button-secondary"
                          type="button"
                          disabled={busy === skin.id}
                          onClick={() => {
                            setEditingPriceId(skin.id);
                            setEditedPrice(String(skin.priceGold));
                          }}
                        >
                          Fiyatı değiştir
                        </button>
                      </div>
                    )}
                  </div>
                )}
                <div className="ac-skin-library-actions">
                  <button
                    className="ac-button ac-button-secondary"
                    type="button"
                    disabled={busy === skin.id}
                    onClick={() =>
                      void updateSkin(skin, { isActive: !skin.isActive })
                    }
                  >
                    {skin.isActive ? (
                      <>
                        <Pause size={13} /> Geçici kaldır
                      </>
                    ) : (
                      <>
                        <Play size={13} /> Yeniden etkinleştir
                      </>
                    )}
                  </button>
                  <button
                    className="ac-button ac-button-secondary is-danger"
                    type="button"
                    disabled={busy === skin.id}
                    onClick={() => void permanentlyDelete(skin)}
                  >
                    <Trash2 size={13} /> Kalıcı sil
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="ac-empty-state">
          <ImageOff size={24} />
          <strong>Henüz skin bulunmuyor</strong>
          <p>Kataloğa yüklenen veya onaylanan skinler burada listelenecek.</p>
        </div>
      )}
    </main>
  );
}
