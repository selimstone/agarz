import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@agarz/database", "@agarz/game-core", "@agarz/protocol"],
};

export default nextConfig;
