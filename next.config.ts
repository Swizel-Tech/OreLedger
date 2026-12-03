import type { NextConfig } from "next";

// OreLedger is a private, signed-in system: every page shows live data, so
// pages render on each request rather than being cached ahead of time.
const nextConfig: NextConfig = {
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
