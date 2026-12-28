import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  reactStrictMode: true,
  // Preserve the required /tr/ home URL without Next.js stripping its slash.
  trailingSlash: true,
  transpilePackages: ["@agarz/database", "@agarz/game-core", "@agarz/protocol"],
};

export default nextConfig;
