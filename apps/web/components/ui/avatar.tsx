import { useState, type HTMLAttributes } from "react";

export type AvatarSize = "sm" | "md" | "lg";

export type AvatarProps = HTMLAttributes<HTMLSpanElement> & {
  src?: string | null;
  alt: string;
  fallback: string;
  size?: AvatarSize;
};

export function Avatar({
  src,
  alt,
  fallback,
  size = "md",
  className = "",
  ...props
}: AvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <span
      {...props}
      className={["ui-avatar", "ui-avatar--" + size, className]
        .filter(Boolean)
        .join(" ")}
      role="img"
      aria-label={alt}
    >
      {src && !imageFailed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      ) : (
        fallback.trim().slice(0, 2).toLocaleUpperCase("tr-TR")
      )}
    </span>
  );
}
