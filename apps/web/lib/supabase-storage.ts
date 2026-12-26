const BUCKET = "player-avatars";
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function storageConfig() {
  const baseUrl =
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    throw new Error(
      "Profil fotoğrafı için SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY yapılandırılmalı.",
    );
  }
  const parsed = new URL(baseUrl);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
    throw new Error("Supabase Storage adresi HTTPS olmalı.");
  }
  return { baseUrl: parsed.origin, serviceKey };
}

function objectPath(path: string) {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export async function createAvatarSignedUrl(path: string | null | undefined) {
  if (!path) return null;
  if (/^https:\/\//i.test(path)) return path;
  let config: ReturnType<typeof storageConfig>;
  try {
    config = storageConfig();
  } catch (error) {
    console.warn("Avatar Storage is not configured", error);
    return null;
  }
  const response = await fetch(
    config.baseUrl +
      "/storage/v1/object/sign/" +
      BUCKET +
      "/" +
      objectPath(path),
    {
      method: "POST",
      headers: {
        apikey: config.serviceKey,
        Authorization: "Bearer " + config.serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expiresIn: 3600 }),
      cache: "no-store",
    },
  );
  const data = (await response.json().catch(() => null)) as {
    signedURL?: string;
    signedUrl?: string;
    message?: string;
  } | null;
  if (!response.ok) {
    console.error("Avatar signed URL failed", data?.message);
    return null;
  }
  const signed = data?.signedURL ?? data?.signedUrl;
  if (!signed) return null;
  if (/^https:\/\//i.test(signed)) return signed;
  return config.baseUrl + "/storage/v1/" + signed.replace(/^\/+/, "");
}

export async function uploadAvatarObject(
  userId: string,
  file: File,
): Promise<string> {
  if (file.size < 1 || file.size > MAX_AVATAR_BYTES) {
    throw new Error("Profil fotoğrafı 5 MB veya daha küçük olmalı.");
  }
  const extensionByType: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const extension = extensionByType[file.type];
  if (!extension)
    throw new Error("Yalnızca JPG, PNG veya WebP görseller kabul edilir.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;
  const isWebp =
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (
    (file.type === "image/png" && !isPng) ||
    (file.type === "image/jpeg" && !isJpeg) ||
    (file.type === "image/webp" && !isWebp)
  ) {
    throw new Error("Görsel dosyasının içeriği türüyle eşleşmiyor.");
  }
  const config = storageConfig();
  const path = userId + "/avatar." + extension;
  const response = await fetch(
    config.baseUrl + "/storage/v1/object/" + BUCKET + "/" + objectPath(path),
    {
      method: "POST",
      headers: {
        apikey: config.serviceKey,
        Authorization: "Bearer " + config.serviceKey,
        "Content-Type": file.type,
        "x-upsert": "true",
      },
      body: file,
      cache: "no-store",
    },
  );
  const result = (await response.json().catch(() => null)) as {
    message?: string;
    error?: string;
  } | null;
  if (!response.ok)
    throw new Error(
      result?.message ?? result?.error ?? "Fotoğraf yüklenemedi.",
    );
  return path;
}
