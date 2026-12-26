import type { Metadata } from "next";
import "./globals.css";
import "../components/ui/ui.css";
import "./pq6-overrides.css";
import "./lobby-v2.css";
import "./reference-lobby.css";
import "./play/play.css";
import "./admin/admin-v2.css";
import "./admin/admin-light.css";
import "./theme.css";
import ThemeProvider from "./theme-provider";

export const metadata: Metadata = {
  title: "AGARZ REPLICA — Cell Arena",
  description: "A real-time multiplayer cell arena.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" data-theme="light">
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
