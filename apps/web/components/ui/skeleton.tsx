import type { CSSProperties, HTMLAttributes } from "react";

export type SkeletonProps = HTMLAttributes<HTMLSpanElement> & {
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  rounded?: boolean;
};

export function Skeleton({
  width = "100%",
  height = "14px",
  rounded = false,
  className = "",
  style,
  ...props
}: SkeletonProps) {
  return (
    <span
      {...props}
      aria-hidden="true"
      className={["ui-skeleton", rounded ? "ui-skeleton--rounded" : "", className]
        .filter(Boolean)
        .join(" ")}
      style={{ width, height, ...style }}
    />
  );
}
