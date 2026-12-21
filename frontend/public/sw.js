const CACHE_VERSION = "medicard-offline-v1";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const PAGES_CACHE = `${CACHE_VERSION}-pages`;
const FONTS_CACHE = `${CACHE_VERSION}-fonts`;

const PRECACHE_ASSETS = [
  "/icon.svg",
  "/pwa-192x192.png",
  "/pwa-512x512.png",
  "/apple-touch-icon.png",
  "/images/medicard-signin-hero.jpg",
  "/manifest.webmanifest",
];

const PRECACHE_ROUTES = ["/offline", "/travel-kit", "/"];

function isCacheableResponse(response) {
  if (!response || response.status !== 200) return false;
  if (response.type !== "basic" && response.type !== "cors") return false;
  const cc = response.headers.get("cache-control") || "";
  if (cc.toLowerCase().includes("no-store")) return false;
  return true;
}

function shouldNeverCache(url) {
  const { origin, pathname } = url;

  if (origin === self.location.origin) {
    if (pathname.startsWith("/api/")) return true;
    if (pathname.startsWith("/_next/webpack-hmr")) return true;
    if (pathname === "/sw.js") return true;
    return false;
  }

  // Only allow Google Fonts cross-origin caching; never cache auth, DB, AI, or OAuth APIs.
  if (
    origin === "https://fonts.googleapis.com" ||
    origin === "https://fonts.gstatic.com"
  ) {
    return false;
  }

  return true;
}

const EMERGENCY_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="theme-color" content="#090c12" />
  <title>MediCard Offline</title>
  <style>
    body{margin:0;background:#090c12;color:#e5edf7;font-family:system-ui,-apple-system,sans-serif;padding:24px;line-height:1.5}
    .card{max-width:460px;margin:10vh auto;padding:24px;border:1px solid #1f2a3d;border-radius:12px;background:#0f141d}
    h1{font-size:20px;margin:0 0 8px}
    p{color:#94a3b8;font-size:14px;margin:0 0 18px}
    .row{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px}
    a,button{display:inline-flex;align-items:center;justify-content:center;padding:10px 14px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;border:1px solid #2b3a55;background:#102538;color:#38bdf8;cursor:pointer}
    .primary{background:#0284c7;border-color:#0284c7;color:#fff}
  </style>
</head>
<body>
  <div class="card">
    <h1>You are offline</h1>
    <p>MediCard cannot reach the network right now. Universal emergency numbers still work on cellular voice:</p>
    <div class="row">
      <a href="tel:112">Call 112 (Global)</a>
      <a href="tel:911">Call 911 (US/CA)</a>
      <a href="tel:119">Call 119 (JP/KR)</a>
    </div>
    <div class="row">
      <button class="primary" onclick="location.reload()">Retry connection</button>
      <a href="/travel-kit">Open Traveler aid</a>
    </div>
  </div>
</body>
</html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const staticCache = await caches.open(STATIC_CACHE);
      await Promise.allSettled(
        PRECACHE_ASSETS.map(async (asset) => {
          try {
            const res = await fetch(asset, { cache: "reload" });
            if (res.ok) await staticCache.put(asset, res);
          } catch {
            // Skip unavailable asset during install
          }
        })
      );

      const pagesCache = await caches.open(PAGES_CACHE);
      await Promise.allSettled(
        PRECACHE_ROUTES.map(async (route) => {
          try {
            const res = await fetch(route, { credentials: "same-origin" });
            if (res.ok) await pagesCache.put(route, res);
          } catch {
            // Will cache opportunistically on first online navigation
          }
        })
      );

      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const expected = new Set([STATIC_CACHE, PAGES_CACHE, FONTS_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => !expected.has(key)).map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (data.type === "CACHE_URLS" && Array.isArray(data.urls)) {
    event.waitUntil(
      (async () => {
        const pagesCache = await caches.open(PAGES_CACHE);
        await Promise.allSettled(
          data.urls
            .filter((u) => typeof u === "string" && u.startsWith("/") && !u.startsWith("/api/"))
            .map(async (route) => {
              try {
                const res = await fetch(route, { credentials: "same-origin" });
                if (res.ok && isCacheableResponse(res)) {
                  await pagesCache.put(route, res);
                }
              } catch {
                // Ignore offline warm-up failures
              }
            })
        );
      })()
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldNeverCache(url)) return;

  // 1. Google Fonts: CacheFirst
  if (
    url.origin === "https://fonts.googleapis.com" ||
    url.origin === "https://fonts.gstatic.com"
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(FONTS_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && (response.status === 200 || response.type === "opaque")) {
            await cache.put(request, response.clone());
          }
          return response;
        } catch {
          return new Response("", { status: 504 });
        }
      })()
    );
    return;
  }

  // 2. HTML Navigations: NetworkFirst with cached page -> /offline -> /travel-kit -> inline fallback
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const pagesCache = await caches.open(PAGES_CACHE);
        try {
          const networkResponse = await fetch(request);
          if (networkResponse.ok) {
            const copy = networkResponse.clone();
            // Cache by pathname so query tweaks or reloads still resolve offline
            await pagesCache.put(url.pathname, copy).catch(() => {});
          }
          return networkResponse;
        } catch {
          const cachedExact = await pagesCache.match(request);
          if (cachedExact) return cachedExact;
          const cachedPath = await pagesCache.match(url.pathname);
          if (cachedPath) return cachedPath;
          const cachedOffline = await pagesCache.match("/offline");
          if (cachedOffline) return cachedOffline;
          const cachedTravel = await pagesCache.match("/travel-kit");
          if (cachedTravel) return cachedTravel;
          return new Response(EMERGENCY_FALLBACK_HTML, {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        }
      })()
    );
    return;
  }

  // 3. Immutable Next static bundles & images: CacheFirst
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    PRECACHE_ASSETS.includes(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (isCacheableResponse(response)) {
            await cache.put(request, response.clone());
          }
          return response;
        } catch {
          return new Response("", { status: 504 });
        }
      })()
    );
    return;
  }

  // 4. Other same-origin GET assets (RSC payloads, JS, CSS): NetworkFirst with cache fallback
  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      try {
        const response = await fetch(request);
        if (isCacheableResponse(response)) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        return new Response("", { status: 504 });
      }
    })()
  );
});
