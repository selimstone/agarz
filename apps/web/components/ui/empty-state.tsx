import type { ReactNode, HTMLAttributes } from "react";

export type EmptyStateProps = HTMLAttributes<HTMLDivElement> & {
  title: string;
  description?: string;
  action?: ReactNode;
};

export function EmptyState({
  title,
  description,
  action,
  className = "",
  children,
  ...props
}: EmptyStateProps) {
  return (
    <div
      {...props}
      className={["ui-empty", className].filter(Boolean).join(" ")}
    >
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {children}
      {action ? <div className="ui-empty__action">{action}</div> : null}
    </div>
  );
}
