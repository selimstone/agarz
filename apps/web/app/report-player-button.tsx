"use client";

import { useRef, useState } from "react";

export default function ReportPlayerButton({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const idempotencyKey = useRef<string | null>(null);

  async function reportPlayer() {
    if (busy) return;

    setBusy(true);
    setNotice("");
    idempotencyKey.current ??= crypto.randomUUID();

    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "harassment",
          details: "Oyuncu profili üzerinden şikâyet edildi.",
          targetMembershipNumber: Number(membershipNumber),
          idempotencyKey: idempotencyKey.current,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error ?? "Şikâyet gönderilemedi.");
      }

      idempotencyKey.current = null;
      setNotice("Şikâyetin alındı. Yetkili ekip tarafından incelenecek.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Şikâyet gönderilemedi.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{ display: "grid", justifyItems: "center", gap: 10 }}>
      <button
        type="button"
        className="agarz-account-button is-danger"
        style={{ minWidth: 190, minHeight: 44, fontWeight: 700 }}
        onClick={() => void reportPlayer()}
        disabled={busy}
      >
        {busy ? "Gönderiliyor..." : "Şikâyet Et"}
      </button>
      {notice && (
        <p role="status" style={{ margin: 0, textAlign: "center" }}>
          {notice}
        </p>
      )}
    </section>
  );
}
