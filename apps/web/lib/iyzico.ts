import { createHmac, randomBytes } from "node:crypto";

export type IyzicoResponse = {
  status?: string;
  errorCode?: string;
  errorMessage?: string;
  conversationId?: string;
  token?: string;
  paymentPageUrl?: string;
  paymentStatus?: string;
  paymentId?: string;
  fraudStatus?: number;
  paidPrice?: number | string;
  currency?: string;
  [key: string]: unknown;
};

function getIyzicoConfig() {
  const apiKey = process.env.IYZICO_API_KEY;
  const secretKey = process.env.IYZICO_SECRET_KEY;
  const baseUrl = (
    process.env.IYZICO_BASE_URL ?? "https://sandbox-api.iyzipay.com"
  ).replace(/\/+$/, "");
  if (!apiKey || !secretKey)
    throw new Error("IYZICO_API_KEY and IYZICO_SECRET_KEY are required.");
  if (!baseUrl.startsWith("https://"))
    throw new Error("IYZICO_BASE_URL must use HTTPS.");
  return { apiKey, secretKey, baseUrl };
}

export function isIyzicoConfigured(): boolean {
  return Boolean(
    process.env.IYZICO_API_KEY &&
    process.env.IYZICO_SECRET_KEY &&
    process.env.IYZICO_CALLBACK_URL?.startsWith("https://"),
  );
}

export async function iyzicoRequest(
  path: string,
  payload: Record<string, unknown>,
): Promise<IyzicoResponse> {
  const { apiKey, secretKey, baseUrl } = getIyzicoConfig();
  if (!path.startsWith("/payment/") || path.includes("?"))
    throw new Error("Invalid iyzico API path.");

  const randomKey = randomBytes(16).toString("hex");
  const body = JSON.stringify(payload);
  const signature = createHmac("sha256", secretKey)
    .update(randomKey + path + body)
    .digest("hex");
  const authorizationContent = [
    "apiKey:" + apiKey,
    "randomKey:" + randomKey,
    "signature:" + signature,
  ].join("&");
  const authorization =
    "IYZWSv2 " + Buffer.from(authorizationContent, "utf8").toString("base64");

  const response = await fetch(baseUrl + path, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "x-iyzi-rnd": randomKey,
      "Content-Type": "application/json",
    },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const result = (await response
    .json()
    .catch(() => null)) as IyzicoResponse | null;
  if (!response.ok || !result) {
    throw new Error("iyzico API request failed with HTTP " + response.status);
  }
  return result;
}

export type GoldBundle = {
  id: string;
  name: string;
  gold: number;
  amountKurus: number;
};

export function readGoldBundles(): GoldBundle[] {
  const raw = process.env.GOLD_PACKAGES_JSON;
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("GOLD_PACKAGES_JSON must be valid JSON.");
  }
  if (!Array.isArray(parsed) || parsed.length > 12)
    throw new Error(
      "GOLD_PACKAGES_JSON must be an array of up to 12 packages.",
    );

  const bundles = parsed.map((item) => {
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.id !== "string" ||
      !/^[a-z0-9-]{2,64}$/.test(candidate.id) ||
      typeof candidate.name !== "string" ||
      candidate.name.trim().length < 2 ||
      candidate.name.length > 80 ||
      !Number.isSafeInteger(candidate.gold) ||
      Number(candidate.gold) < 1 ||
      Number(candidate.gold) > 10_000_000 ||
      !Number.isSafeInteger(candidate.amountKurus) ||
      Number(candidate.amountKurus) < 100 ||
      Number(candidate.amountKurus) > 10_000_000
    ) {
      throw new Error(
        "Each Gold package needs an id, name, positive Gold amount and amountKurus.",
      );
    }
    return {
      id: candidate.id,
      name: candidate.name.trim(),
      gold: Number(candidate.gold),
      amountKurus: Number(candidate.amountKurus),
    };
  });
  if (new Set(bundles.map((bundle) => bundle.id)).size !== bundles.length) {
    throw new Error("Gold package ids must be unique.");
  }
  return bundles;
}
