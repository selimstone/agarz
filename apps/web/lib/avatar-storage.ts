const AVATAR_BUCKET = "profile-avatars";
const SIGNED_URL_TTL_SECONDS = 600;

function isLegacyServiceRoleKey(value: string) {
  const payload = value.split(".")[1];
  if (!payload) return false;

  try {
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { role?: string };
    return claims.role === "service_role";
  } catch {
    return false;
  }
}

function storageConfig() {
  const baseUrl = (
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  )?.replace(/\/$/, "");
  // Supabase's current key name is SUPABASE_SECRET_KEY. Keep the legacy
  // variable as a fallback so existing deployments continue to work.
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!baseUrl || !serviceKey) return null;

  const isSecretKey = serviceKey.startsWith("sb_secret_");
  if (!isSecretKey && !isLegacyServiceRoleKey(serviceKey)) {
    throw new Error(
      "Storage için SUPABASE_SECRET_KEY (sb_secret_...) veya eski service_role anahtarı gerekli. Publishable/anon anahtarı kullanılamaz.",
    );
  }

  return { baseUrl, serviceKey };
}

function authHeaders(serviceKey: string): Record<string, string> {
  // New Supabase secret keys are opaque API keys, not JWTs. They must be sent
  // on apikey only; legacy service_role keys are JWTs and use both headers.
  if (serviceKey.startsWith("sb_secret_")) return { apikey: serviceKey };
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };
}

function encodeObjectPath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

export async function signAvatarUrl(value: string | null | undefined) {
  if (!value) return null;
  if (/^https:\/\//i.test(value)) return value;

  const config = storageConfig();
  if (!config) return null;
  const objectPath = value.replace(/^\\/+/, "");
  if (!objectPath || objectPath.includes("..")) return null;
  const bucket = objectPath.startsWith(PRIVATE_SKIN_BUCKET + "/")
    ? PRIVATE_SKIN_BUCKET
    : AVATAR_BUCKET;
  const bucketPath =
    bucket === PRIVATE_SKIN_BUCKET
      ? objectPath.slice(PRIVATE_SKIN_BUCKET.length + 1)
      : objectPath;

  try {
    const response = await fetch(
      `${config.baseUrl}/storage/v1/object/sign/${bucket}/${encodeObjectPath(bucketPath)}`,
      {
        method: "POST",
        headers: {
          ...authHeaders(config.serviceKey),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expiresIn: SIGNED_URL_TTL_SECONDS }),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { signedURL?: string };
    if (!data.signedURL) return null;
    if (data.signedURL.startsWith("http")) return data.signedURL;
    const signedPath = data.signedURL.startsWith("/storage/v1/")
      ? data.signedURL
      : "/storage/v1" +
        (data.signedURL.startsWith("/") ? "" : "/") +
        data.signedURL;
    return config.baseUrl + signedPath;
  } catch {
    return null;
  }
}

export async function uploadAvatarObject(
  userId: string,
  objectName: string,
  bytes: Uint8Array,
  contentType: string,
) {
  const config = storageConfig();
  if (!config) {
    throw new Error(
      "Profil fotoğrafı için SUPABASE_URL ve SUPABASE_SECRET_KEY yapılandırılmalı.",
    );
  }
  const objectPath = `${userId}/${objectName}`;
  const response = await fetch(
    `${config.baseUrl}/storage/v1/object/${AVATAR_BUCKET}/${encodeObjectPath(objectPath)}`,
    {
      method: "POST",
      headers: {
        ...authHeaders(config.serviceKey),
        "Content-Type": contentType,
        "x-upsert": "false",
        "cache-control": "3600",
      },
      body: Buffer.from(bytes),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      detail.slice(0, 300) || "Profil fotoğrafı Storage alanına yüklenemedi.",
    );
  }
  return objectPath;
}

export async function deleteAvatarObject(value: string | null | undefined) {
  if (!value || /^https:\/\//i.test(value)) return;
  const config = storageConfig();
  if (!config) return;
  const objectPath = value.replace(/^\\/+/, "");
  if (
    !objectPath ||
    objectPath.includes("..") ||
    objectPath.startsWith(PRIVATE_SKIN_BUCKET + "/")
  )
    return;
  await fetch(`${config.baseUrl}/storage/v1/object/${AVATAR_BUCKET}`, {
    method: "DELETE",
    headers: {
      ...authHeaders(config.serviceKey),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: [objectPath] }),
    cache: "no-store",
  }).catch(() => undefined);
}

const CLAN_MEDIA_BUCKET = "clan-media";

export async function signClanImageUrl(value: string | null | undefined) {
  if (!value) return null;
  if (/^https:\/\//i.test(value)) return value;
  const config = storageConfig();
  if (!config) return null;
  const normalized = value.replace(/^\\/+/, "");
  const prefix = normalized.startsWith(PRIVATE_SKIN_BUCKET + "/")
    ? PRIVATE_SKIN_BUCKET + "/"
    : CLAN_MEDIA_BUCKET + "/";
  if (!normalized.startsWith(prefix)) return null;
  const bucket =
    prefix === PRIVATE_SKIN_BUCKET + "/"
      ? PRIVATE_SKIN_BUCKET
      : CLAN_MEDIA_BUCKET;
  const objectPath = normalized.slice(prefix.length);
  if (!objectPath || objectPath.includes("..")) return null;

  try {
    const response = await fetch(
      config.baseUrl +
        "/storage/v1/object/sign/" +
        bucket +
        "/" +
        encodeObjectPath(objectPath),
      {
        method: "POST",
        headers: {
          ...authHeaders(config.serviceKey),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expiresIn: 3_600 }),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { signedURL?: string };
    if (!data.signedURL) return null;
    if (data.signedURL.startsWith("http")) return data.signedURL;
    const signedPath = data.signedURL.startsWith("/storage/v1/")
      ? data.signedURL
      : "/storage/v1" +
        (data.signedURL.startsWith("/") ? "" : "/") +
        data.signedURL;
    return config.baseUrl + signedPath;
  } catch {
    return null;
  }
}

export async function uploadClanImageObject(
  clanId: string,
  objectName: string,
  bytes: Uint8Array,
  contentType: string,
) {
  const config = storageConfig();
  if (!config) {
    throw new Error(
      "Klan görseli için SUPABASE_URL ve SUPABASE_SECRET_KEY yapılandırılmalı.",
    );
  }
  const path = clanId + "/" + objectName;
  const response = await fetch(
    config.baseUrl +
      "/storage/v1/object/" +
      CLAN_MEDIA_BUCKET +
      "/" +
      encodeObjectPath(path),
    {
      method: "POST",
      headers: {
        ...authHeaders(config.serviceKey),
        "Content-Type": contentType,
        "x-upsert": "false",
        "cache-control": "3600",
      },
      body: Buffer.from(bytes),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      detail.slice(0, 300) || "Klan görseli Storage'a yüklenemedi.",
    );
  }
  return CLAN_MEDIA_BUCKET + "/" + path;
}

export async function deleteClanImageObject(value: string | null | undefined) {
  if (!value) return;
  const config = storageConfig();
  if (!config) return;
  const normalized = value.replace(/^\/+/, "");
  const prefix = CLAN_MEDIA_BUCKET + "/";
  if (!normalized.startsWith(prefix)) return;
  const path = normalized.slice(prefix.length);
  if (!path || path.includes("..")) return;
  await fetch(config.baseUrl + "/storage/v1/object/" + CLAN_MEDIA_BUCKET, {
    method: "DELETE",
    headers: {
      ...authHeaders(config.serviceKey),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: [path] }),
    cache: "no-store",
  }).catch(() => undefined);
}

const PRIVATE_SKIN_BUCKET = "private-skins";

async function ensurePrivateSkinBucket(config: {
  baseUrl: string;
  serviceKey: string;
}) {
  const headers = {
    ...authHeaders(config.serviceKey),
    "Content-Type": "application/json",
  };
  const lookup = await fetch(
    config.baseUrl + "/storage/v1/bucket/" + PRIVATE_SKIN_BUCKET,
    { headers, cache: "no-store" },
  );
  if (lookup.ok) return;
  if (lookup.status !== 404) {
    const detail = await lookup.text().catch(() => "");
    throw new Error(
      detail.slice(0, 240) || "Supabase private-skins bucket doğrulanamadı.",
    );
  }
  const created = await fetch(config.baseUrl + "/storage/v1/bucket", {
    method: "POST",
    headers,
    body: JSON.stringify({
      id: PRIVATE_SKIN_BUCKET,
      name: PRIVATE_SKIN_BUCKET,
      public: false,
      file_size_limit: 5 * 1024 * 1024,
      allowed_mime_types: ["image/jpeg", "image/png", "image/webp"],
    }),
    cache: "no-store",
  });
  if (!created.ok && created.status !== 409) {
    const detail = await created.text().catch(() => "");
    throw new Error(
      detail.slice(0, 240) || "Supabase private-skins bucket oluşturulamadı.",
    );
  }
}

export async function signPrivateSkinUrl(value: string | null | undefined) {
  if (!value) return null;
  if (/^https:\/\//i.test(value)) return value;
  const config = storageConfig();
  if (!config) return null;
  const objectPath = value.replace(/^\/+/, "");
  if (!objectPath.startsWith(PRIVATE_SKIN_BUCKET + "/")) return value;
  const path = objectPath.slice(PRIVATE_SKIN_BUCKET.length + 1);
  if (!path || path.includes("..")) return null;
  try {
    const response = await fetch(
      config.baseUrl +
        "/storage/v1/object/sign/" +
        PRIVATE_SKIN_BUCKET +
        "/" +
        encodeObjectPath(path),
      {
        method: "POST",
        headers: {
          ...authHeaders(config.serviceKey),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expiresIn: 3_600 }),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { signedURL?: string };
    if (!data.signedURL) return null;
    if (data.signedURL.startsWith("http")) {
      const signedUrl = new URL(data.signedURL);
      if (!signedUrl.pathname.startsWith("/storage/v1/")) {
        signedUrl.pathname = "/storage/v1" + signedUrl.pathname;
      }
      return signedUrl.toString();
    }
    const signedPath = data.signedURL.startsWith("/storage/v1/")
      ? data.signedURL
      : "/storage/v1" +
        (data.signedURL.startsWith("/") ? "" : "/") +
        data.signedURL;
    return config.baseUrl + signedPath;
  } catch {
    return null;
  }
}

export async function uploadPrivateSkinObject(
  userId: string,
  objectName: string,
  bytes: Uint8Array,
  contentType: string,
) {
  const config = storageConfig();
  if (!config) {
    throw new Error(
      "Özel skin yüklemek için SUPABASE_URL ve SUPABASE_SECRET_KEY yapılandırılmalı.",
    );
  }
  await ensurePrivateSkinBucket(config);
  const path = userId + "/" + objectName;
  const response = await fetch(
    config.baseUrl +
      "/storage/v1/object/" +
      PRIVATE_SKIN_BUCKET +
      "/" +
      encodeObjectPath(path),
    {
      method: "POST",
      headers: {
        ...authHeaders(config.serviceKey),
        "Content-Type": contentType,
        "x-upsert": "false",
        "cache-control": "3600",
      },
      body: Buffer.from(bytes),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail.slice(0, 300) || "Özel skin Storage'a yüklenemedi.");
  }
  return PRIVATE_SKIN_BUCKET + "/" + path;
}

export async function deletePrivateSkinObject(
  value: string | null | undefined,
) {
  if (!value) return;
  const config = storageConfig();
  if (!config) return;
  const normalized = value.replace(/^\/+/, "");
  if (!normalized.startsWith(PRIVATE_SKIN_BUCKET + "/")) return;
  const path = normalized.slice(PRIVATE_SKIN_BUCKET.length + 1);
  if (!path || path.includes("..")) return;
  await fetch(config.baseUrl + "/storage/v1/object/" + PRIVATE_SKIN_BUCKET, {
    method: "DELETE",
    headers: {
      ...authHeaders(config.serviceKey),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: [path] }),
    cache: "no-store",
  }).catch(() => undefined);
}
