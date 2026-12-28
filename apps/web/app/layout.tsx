import type { Metadata } from "next";
import "./globals.css";
import "./pq6-overrides.css";
import "./lobby-v2.css";
import "./reference-lobby.css";
import "./play/play.css";
import "./theme.css";
import "./halloffame.css";
import ThemeProvider from "./theme-provider";
import InternalLinksNewTab from "./internal-links-new-tab";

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
        <InternalLinksNewTab />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
