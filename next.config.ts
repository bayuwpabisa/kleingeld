import type { NextConfig } from "next";

import { securityHeaders } from "./lib/security-headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // CSP and the other security headers, on every path (lib/security-headers.ts).
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    return [{ source: "/(.*)", headers: securityHeaders(isDev) }];
  },
  // Dev only. Bottom-left covered the sidebar "Keluar" and the desktop toast;
  // top-left only covers the logo (measured at 390/1024/1440).
  devIndicators: { position: "top-left" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
