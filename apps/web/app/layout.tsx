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

const siteUrl = new URL(
  process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
);

export const metadata: Metadata = {
  metadataBase: siteUrl,
  applicationName: "AGARZ",
  title: {
    default: "AGARZ — Çok Oyunculu Hücre Arenası",
    template: "%s | AGARZ",
  },
  description:
    "AGARZ'da gerçek zamanlı FFA hücre arenasına katıl, arkadaşlarınla oyna, klanını kur ve turnuvalarda yarış.",
  keywords: [
    "AGARZ",
    "çok oyunculu oyun",
    "FFA",
    "hücre arenası",
    "multiplayer",
    "turnuva",
  ],
  openGraph: {
    type: "website",
    siteName: "AGARZ",
    locale: "tr_TR",
    title: "AGARZ — Çok Oyunculu Hücre Arenası",
    description:
      "Gerçek zamanlı FFA arenasına katıl, arkadaşlarınla oyna ve rekabet et.",
    url: siteUrl,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "AGARZ multiplayer arena" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AGARZ — Çok Oyunculu Hücre Arenası",
    description: "Gerçek zamanlı çok oyunculu FFA hücre arenası.",
    images: ["/opengraph-image"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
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
