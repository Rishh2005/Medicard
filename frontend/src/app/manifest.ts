import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MediCard — Clinical & Traveler Aid",
    short_name: "MediCard",
    description:
      "Offline-ready emergency traveler aid, show-to-doctor phrasebook, medical card, and clinical coordination workspace.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#090c12",
    theme_color: "#090c12",
    categories: ["medical", "health", "travel", "productivity"],
    icons: [
      {
        src: "/pwa-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Traveler aid",
        short_name: "Travel Aid",
        description: "Open emergency numbers, phrasebook, and offline medical card",
        url: "/travel-kit",
        icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
