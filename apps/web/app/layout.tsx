import type { Metadata } from "next";
import "./globals.css";
import "./lobby-v2.css";
import "./play/play.css";
import "./admin/admin-v2.css";
import "./content-v3.css";
import "./admin-v3.css";

export const metadata: Metadata = {
  title: "AGARZ — Çok Oyunculu Tarayıcı Oyunu",
  description: "AGARZ gerçek zamanlı çok oyunculu hücre arenası.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
