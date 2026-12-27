import type { ReactNode } from "react";
import AdminThemeProvider from "./admin-theme-provider";
import AdminWorkspaceShell from "./admin-workspace-shell";
import "./admin.css";
import "./admin-console.css";
import "./admin-workspace.css";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminThemeProvider>
      <AdminWorkspaceShell>{children}</AdminWorkspaceShell>
    </AdminThemeProvider>
  );
}
