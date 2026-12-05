import type { NextConfig } from "next";

// OreLedger is a private, signed-in system: every page shows live data, so
// pages render on each request rather than being cached ahead of time.
const nextConfig: NextConfig = {
  // The PDF library runs on the server as-is rather than being bundled.
  serverExternalPackages: ["@react-pdf/renderer"],
  // Invoice and receipt PDFs read their fonts from /assets at request time, so the
  // fonts must be shipped with that route on Vercel.
  outputFileTracingIncludes: {
    "/invoices/[id]/pdf": ["./assets/**/*"],
    "/payments/[id]/receipt": ["./assets/**/*"],
    "/investors/[id]/statement": ["./assets/**/*"],
  },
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
