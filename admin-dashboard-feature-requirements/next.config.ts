import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  allowedDevOrigins: ["*.e2b.app"],
  async rewrites() {
    return [
      {
        source: "/api/admin/:path*",
        destination: "http://127.0.0.1:8765/api/admin/:path*",
      },
      {
        source: "/api/checkup/:path*",
        destination: "http://127.0.0.1:8765/api/checkup/:path*",
      },
    ];
  },
};

export default nextConfig;
