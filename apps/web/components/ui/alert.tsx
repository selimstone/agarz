import type { HTMLAttributes } from "react";

export type AlertTone = "info" | "success" | "warning" | "danger";

export function Alert({
  tone = "info",
  role,
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: AlertTone }) {
  return (
    <div
      {...props}
      role={role ?? (tone === "danger" ? "alert" : "status")}
      data-tone={tone}
      className={["ui-alert", "ui-alert--" + tone, className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
