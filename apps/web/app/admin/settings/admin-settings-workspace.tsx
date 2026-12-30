"use client";

import AdminControlCenter from "../admin-control-center";

export default function AdminSettingsWorkspace() {
  return (
    <div className="ac-stack">
      <section className="ac-panel">
        <div className="ac-panel-heading">
          <div>
            <span className="ac-eyebrow">PLATFORM CONFIGURATION</span>
            <h1>Oyun Ayarları</h1>
            <p>Genel oyun ve platform yapılandırmaları.</p>
          </div>
        </div>
      </section>
      <AdminControlCenter section="settings" />
    </div>
  );
}
