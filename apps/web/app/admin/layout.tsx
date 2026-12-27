import type { ReactNode } from "react";
import AdminThemeProvider from "./admin-theme-provider";
import "./admin.css";
import "./admin-console.css";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminThemeProvider>{children}</AdminThemeProvider>;
}
