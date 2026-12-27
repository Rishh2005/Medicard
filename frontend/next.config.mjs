import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/** @type {(phase: string) => import('next').NextConfig} */
export default function nextConfig(phase) {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
    poweredByHeader: false,
    reactStrictMode: true,
    async headers() {
      return [
        {
          source: "/(.*)",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
            { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
            { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }
          ]
        },
        {
          source: "/sw.js",
          headers: [
            { key: "Content-Type", value: "application/javascript; charset=utf-8" },
            { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
            { key: "Service-Worker-Allowed", value: "/" }
          ]
        },
        {
          source: "/manifest.webmanifest",
          headers: [
            { key: "Cache-Control", value: "no-cache" }
          ]
        }
      ];
    }
  };
}
