import type { Metadata, Viewport } from "next";
import { MediCardProvider } from "@/components/MediCardProvider";
import "./globals.css";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#090c12",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "MediCard | Clinical coordination",
  description:
    "Offline-ready traveler emergency aid, clinical coordination, scheduling, and clinician-reviewed workflow routing.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MediCard",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const mapsApiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    "";

  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <MediCardProvider mapsApiKey={mapsApiKey}>{children}</MediCardProvider>
      </body>
    </html>
  );
}
