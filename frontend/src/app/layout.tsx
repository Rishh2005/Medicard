import type { Metadata } from "next";
import { MediCardProvider } from "@/components/MediCardProvider";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "MediCard | Clinical coordination",
  description: "Secure clinical coordination, scheduling, and clinician-reviewed workflow routing.",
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
