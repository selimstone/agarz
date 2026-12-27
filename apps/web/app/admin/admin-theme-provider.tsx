"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type AdminTheme = "dark" | "light";

type AdminThemeContextValue = {
  theme: AdminTheme;
  toggleTheme: () => void;
};

const AdminThemeContext = createContext<AdminThemeContextValue | null>(null);
const STORAGE_KEY = "agarz-admin-theme";
const COOKIE_KEY = "agarz-admin-theme";

export default function AdminThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [theme, setTheme] = useState<AdminTheme>("dark");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      const cookie = document.cookie
        .split("; ")
        .find((entry) => entry.startsWith(COOKIE_KEY + "="))
        ?.split("=")[1];
      const saved = stored ?? cookie;
      if (saved === "dark" || saved === "light") setTheme(saved);
    } catch {
      // Keep the dark default when browser storage is unavailable.
    }
  }, []);

  const toggleTheme = () => {
    setTheme((current) => {
      const next: AdminTheme = current === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
        document.cookie =
          COOKIE_KEY +
          "=" +
          next +
          "; Path=/admin; Max-Age=31536000; SameSite=Lax";
      } catch {
        // The in-memory preference still applies for this session.
      }
      return next;
    });
  };

  return (
    <AdminThemeContext.Provider value={{ theme, toggleTheme }}>
      <div className="agarz-admin-root" data-admin-theme={theme}>
        {children}
      </div>
    </AdminThemeContext.Provider>
  );
}

export function useAdminTheme() {
  const value = useContext(AdminThemeContext);
  if (!value) {
    throw new Error("useAdminTheme must be used inside AdminThemeProvider");
  }
  return value;
}
