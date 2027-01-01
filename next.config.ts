import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  reactStrictMode: true,
  // Set NEXT_PUBLIC_BASE_PATH=/repo-name when hosting under a sub-path (e.g. GitHub Pages).
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  experimental: { optimizePackageImports: ["@phosphor-icons/react"] },
};

export default config;
