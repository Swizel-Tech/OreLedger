import type { MetadataRoute } from "next";
import { appConfig } from "@/config/app";

/** Lets phones install the app to the home screen, where it opens full screen like any other app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: appConfig.name,
    short_name: appConfig.name,
    description: "Mineral shed records: goods in, stock, invoices, receipts, salaries and investors.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b2545",
    theme_color: "#0b2545",
    lang: "en-NG",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Receive goods", short_name: "Receive goods", url: "/lots/new" },
      { name: "Daily register", short_name: "Register", url: "/payroll/labour" },
      { name: "Payments", short_name: "Payments", url: "/payments" },
    ],
  };
}
