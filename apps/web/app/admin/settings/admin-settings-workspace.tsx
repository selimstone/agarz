"use client";

import { useState } from "react";
import AdminControlCenter from "../admin-control-center";
import AdminSystemClient from "../system/admin-system-client";

type SettingsTab = "general" | "rooms";

export default function AdminSettingsWorkspace({
  canAccessGeneral = true,
}: {
  canAccessGeneral?: boolean;
}) {
  const [tab, setTab] = useState<SettingsTab>(
    canAccessGeneral ? "general" : "rooms",
  );

  return (
    <div className="ac-stack">
      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">TEK YÖNETİM ALANI</span>
            <h1>Ayarlar</h1>
            <p>Genel platform ayarları ve FFA oda yönetimi aynı sayfada.</p>
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            {canAccessGeneral && (
              <button
                className={
                  "ac-button " +
                  (tab === "general"
                    ? "ac-button-primary"
                    : "ac-button-secondary")
                }
                type="button"
                aria-pressed={tab === "general"}
                onClick={() => setTab("general")}
              >
                Genel Ayarlar
              </button>
  
            )}
            <button
              className={
                "ac-button " +
                (tab === "rooms" ? "ac-button-primary" : "ac-button-secondary")
              }
              type="button"
              aria-pressed={tab === "rooms"}
              onClick={() => setTab("rooms")}
            >
              FFA ve Odalar
            </button>
          </div>
        </div>
      </section>
      {tab === "general" && canAccessGeneral ? (
        <AdminControlCenter section="settings" />
      ) : (
        <AdminSystemClient />
      )}
    </div>
  );
}
