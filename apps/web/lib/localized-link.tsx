"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";

type LinkProps = ComponentProps<typeof NextLink>;
type LinkHref = LinkProps["href"];

function localizePath(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//")) return value;

  const suffixIndex = value.search(/[?#]/);
  const pathname = suffixIndex === -1 ? value : value.slice(0, suffixIndex);
  const suffix = suffixIndex === -1 ? "" : value.slice(suffixIndex);

  if (pathname === "/tr") return "/tr/" + suffix;
  if (pathname === "/tr/" || pathname.startsWith("/tr/")) return value;
  if (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/_next" ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml"
  ) {
    return value;
  }

  return pathname === "/" ? "/tr/" + suffix : "/tr" + pathname + suffix;
}

function localizedHref(href: LinkHref): LinkHref {
  if (typeof href === "string") return localizePath(href);

  const pathname = href.pathname;
  if (!pathname) return href;

  const localized = localizePath(pathname);
  return localized === pathname ? href : { ...href, pathname: localized };
}

export default function LocalizedLink(props: LinkProps) {
  const { href, ...rest } = props;
  return <NextLink {...rest} href={localizedHref(href)} />;
}
