"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
export default function ProfileRedirectClient() {
  const router = useRouter();
  const [message, setMessage] = useState("Profilin açılıyor...");
  useEffect(() => {
    let active = true;
    fetch("/api/profile", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (r.status === 401) {
          router.replace("/?auth=login");
          return;
        }
        if (!r.ok) throw new Error(d?.error ?? "Profil açılamadı");
        router.replace("/home/" + d.profile.membershipNumber);
      })
      .catch((e) => {
        if (active)
          setMessage(e instanceof Error ? e.message : "Profil açılamadı");
      });
    return () => {
      active = false;
    };
  }, [router]);
  return (
    <main className="agarz-white-page">
      <section className="agarz-white-heading">
        <h1>{message}</h1>
      </section>
    </main>
  );
}
