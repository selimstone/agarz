"use client";

import { useEffect } from "react";

type Theme = "light" | "dark";

function isLocalhost() {
  const hostname = window.location.hostname;
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

function readSavedTheme(): Theme {
  if (!isLocalhost()) return "light";
  try {
    const explicit = window.localStorage.getItem("agarz-theme");
    if (explicit === "dark" || explicit === "light") return explicit;

    const raw = window.localStorage.getItem("agarz-lobby-preferences");
    if (raw) {
      const preferences = JSON.parse(raw) as { theme?: unknown };
      if (preferences.theme === "dark" || preferences.theme === "light")
        return preferences.theme;
    }
  } catch {
    // Storage may be unavailable; fall back to the application default.
  }
  return "light";
}

function applyTheme() {
  const theme = isLocalhost() ? readSavedTheme() : "light";
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem("agarz-theme", theme);
    if (!isLocalhost()) {
      const raw = window.localStorage.getItem("agarz-lobby-preferences");
      if (raw) {
        const preferences = JSON.parse(raw) as Record<string, unknown>;
        window.localStorage.setItem(
          "agarz-lobby-preferences",
          JSON.stringify({ ...preferences, theme: "light" }),
        );
      }
    }
  } catch {
    // The selected theme still applies for this document session.
  }
}

export default function ThemeProvider({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  useEffect(() => {
    applyTheme();
    const handleStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === "agarz-theme" ||
        event.key === "agarz-lobby-preferences"
      )
        applyTheme();
    };
    const handleThemeChange = () => applyTheme();
    window.addEventListener("storage", handleStorage);
    window.addEventListener("agarz-theme-change", handleThemeChange);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("agarz-theme-change", handleThemeChange);
    };
  }, []);

  return <>{children}</>;
}
