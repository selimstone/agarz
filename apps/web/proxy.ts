import { NextResponse, type NextRequest } from "next/server";

const NATIVE_TURKISH_ROUTES = [
  "/tr/bestclans",
  "/tr/bestplayers",
  "/tr/clans",
  "/tr/halloffame",
  "/tr/howtoplay",
  "/tr/isimara",
  "/tr/lastrecords",
  "/tr/lastupdates",
  "/tr/register",
  "/tr/resetpass",
];

function isNativeTurkishRoute(pathname: string) {
  return NATIVE_TURKISH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + "/"),
  );
}

function isInfrastructurePath(pathname: string) {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/_next" ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.webmanifest"
  );
}

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (isInfrastructurePath(pathname)) {
    return NextResponse.next();
  }

  if (pathname === "/tr") {
    const destination = request.nextUrl.clone();
    destination.pathname = "/tr/";
    return NextResponse.redirect(destination, 308);
  }

  if (pathname === "/tr/" || pathname.startsWith("/tr/")) {
    if (isNativeTurkishRoute(pathname)) {
      return NextResponse.next();
    }

    const destination = request.nextUrl.clone();
    destination.pathname = pathname === "/tr/" ? "/" : pathname.slice(3);
    return NextResponse.rewrite(destination);
  }

  const destination = request.nextUrl.clone();
  destination.pathname = pathname === "/" ? "/tr/" : "/tr" + pathname;
  return NextResponse.redirect(destination, 308);
}

export const config = {
  matcher: ["/:path*"],
};
