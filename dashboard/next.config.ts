import type { NextConfig } from "next";

const apiBase =
  process.env.API_BASE_URL ||
  (process.env.VERCEL || process.env.NODE_ENV === "production"
    ? "https://bookmyrecords-api.onrender.com"
    : "http://127.0.0.1:8765");

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  allowedDevOrigins: ["*.e2b.app"],
  async rewrites() {
    return [
      {
        source: "/api/admin/:path*",
        destination: `${apiBase}/api/admin/:path*`,
      },
      {
        source: "/api/checkup/:path*",
        destination: `${apiBase}/api/checkup/:path*`,
      },
    ];
  },
};

export default nextConfig;
