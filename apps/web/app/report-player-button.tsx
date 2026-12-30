"use client";

import { useRef, useState, type FormEvent } from "react";

export default function ReportPlayerButton({
  membershipNumber,
}: {
  membershipNumber: string;
}) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState("");
  const [category, setCategory] = useState("harassment");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const idempotencyKey = useRef<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || details.trim().length < 10) return;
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
          category,
          details: details.trim(),
          targetMembershipNumber: Number(membershipNumber),
          idempotencyKey: idempotencyKey.current,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error ?? "Şikâyet gönderilemedi.");
      idempotencyKey.current = null;
      setDetails("");
      setCategory("harassment");
      setOpen(false);
      setNotice("Şikâyetin alındı. Yetkili ekip tarafından incelenecek.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Şikâyet gönderilemedi.");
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
        onClick={() => setOpen((value) => !value)}
      >
        Şikâyet Et
      </button>
      {notice && (
        <p role="status" style={{ margin: 0, textAlign: "center" }}>
          {notice}
        </p>
      )}
      {open && (
        <form
          onSubmit={submit}
          style={{
            width: "min(100%, 520px)",
            display: "grid",
            gap: 12,
            padding: 16,
            border: "1px solid var(--agarz-border, #d8dce5)",
            borderRadius: 14,
            background: "var(--agarz-panel, #fff)",
            textAlign: "left",
          }}
        >
          <strong>Oyuncuyu neden şikâyet ediyorsun?</strong>
          <label style={{ display: "grid", gap: 6 }}>
            Şikâyet türü
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="harassment">Hakaret / taciz</option>
              <option value="cheating">Hile şüphesi</option>
              <option value="inappropriate-name">Uygunsuz oyuncu adı</option>
              <option value="other">Diğer</option>
            </select>
          </label>
          <textarea
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            minLength={10}
            maxLength={2000}
            rows={4}
            required
            placeholder="Olayı ve varsa yaklaşık zamanı kısaca açıkla."
            aria-label="Şikâyet açıklaması"
          />
          <p style={{ margin: 0, fontSize: 12, opacity: 0.72 }}>
            Şikâyet gönderildiğinde bu günün kaydedilmiş Genel, Team ve Clan sohbet mesajları delil olarak dondurulur.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}>
            <button
              type="button"
              className="agarz-account-button"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="agarz-account-button is-primary"
              disabled={busy || details.trim().length < 10}
            >
              {busy ? "Gönderiliyor..." : "Şikâyeti Gönder"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
