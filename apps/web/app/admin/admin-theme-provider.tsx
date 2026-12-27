"use client";

import { createContext, useContext, type ReactNode } from "react";

export type AdminTheme = "dark" | "light";

type AdminThemeContextValue = {
  theme: AdminTheme;
  toggleTheme: () => void;
};

const AdminThemeContext = createContext<AdminThemeContextValue | null>(null);

export default function AdminThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const theme: AdminTheme = "dark";
  const toggleTheme = () => undefined;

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
  if (!value)
    throw new Error("useAdminTheme must be used inside AdminThemeProvider");
  return value;
}
