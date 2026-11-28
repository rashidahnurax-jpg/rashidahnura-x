import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: __dirname,
  outputFileTracingExcludes: {
    "/*": ["./assets/highlights/**/*"],
  },
  async redirects() {
    return [
      {
        source: "/flagship",
        destination: "/g/intentional-intelligence",
        permanent: false,
      },
    ];
  },
  serverExternalPackages: ["sharp"],
  images: { unoptimized: true },
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
  },
};

export default nextConfig;
