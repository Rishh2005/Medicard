"use client";

import { useEffect } from "react";

const WARM_ROUTES = [
  "/",
  "/travel-kit",
  "/offline",
  "/scheduling",
  "/clinical",
  "/care-network",
  "/data-fabric",
  "/assistant",
];

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let cancelled = false;

    const warmRoutes = (registration: ServiceWorkerRegistration) => {
      if (!navigator.onLine) return;
      const target = registration.active || registration.waiting || registration.installing;
      target?.postMessage({ type: "CACHE_URLS", urls: WARM_ROUTES });
    };

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });

        if (cancelled) return;

        if (registration.active) {
          warmRoutes(registration);
        } else {
          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            installing?.addEventListener("statechange", () => {
              if (installing.state === "activated" && !cancelled) {
                warmRoutes(registration);
              }
            });
          });
        }
      } catch {
        // Service worker registration may fail in restricted frames; app remains functional
      }
    };

    void register();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
