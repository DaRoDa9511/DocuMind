import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Parsers run only on the server; keep them out of the bundle.
  serverExternalPackages: ["mammoth", "unpdf"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
