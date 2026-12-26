"use client";

import { useEffect, useState } from "react";

export default function ProfileRedirect() {
  const [message, setMessage] = useState("Profilin açılıyor...");
  useEffect(() => {
    let active = true;
    fetch("/api/profile", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (response.status === 401) {
          window.location.replace("/?auth=login");
          return;
        }
        if (!response.ok || !data?.profile?.membershipNumber) {
          throw new Error(data?.error ?? "Profil bulunamadı.");
        }
        window.location.replace("/home/" + data.profile.membershipNumber);
      })
      .catch((error) => {
        if (active)
          setMessage(
            error instanceof Error ? error.message : "Profil açılamadı.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="white-data-page">
      <p className="white-data-state">{message}</p>
    </main>
  );
}
