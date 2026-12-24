import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { InstallPrompt, RegisterServiceWorker } from "@/components/pwa";
import { appConfig } from "@/config/app";
import "@fontsource-variable/fraunces/opsz.css";
import "./globals.css";

// Where the site lives, so shared links carry a full address for the preview picture.
// NEXT_PUBLIC_SITE_URL wins if set; otherwise Vercel's own production address is used.
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

const shareTitle = `${appConfig.name} | ${appConfig.tagline}`;
const shareDescription = `${appConfig.promise} Goods in, separation, stock, invoices and investors in one private system.`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: appConfig.name, template: `%s · ${appConfig.name}` },
  description: shareDescription,
  applicationName: appConfig.name,
  robots: { index: false, follow: false },
  openGraph: {
    type: "website",
    siteName: appConfig.name,
    title: shareTitle,
    description: shareDescription,
    locale: "en_NG",
    url: "/",
  },
  twitter: { card: "summary_large_image", title: shareTitle, description: shareDescription },
  // iPhone: open full screen from the home screen, under the product's name.
  appleWebApp: { capable: true, title: appConfig.name, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eaf3fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0b2545" },
  ],
  width: "device-width",
  initialScale: 1,
  // Lets the app draw into the notch and home-bar areas; the layout pads itself to stay clear of them.
  viewportFit: "cover",
};

// Applies the saved light/dark choice and the narrow-menu choice before first paint, so the page never flashes or jumps.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark");if(localStorage.getItem("side-menu")==="narrow")document.documentElement.classList.add("side-rail")}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        {children}
        <RegisterServiceWorker />
        <InstallPrompt />
      </body>
    </html>
  );
}
