import withPWA from "@ducanh2912/next-pwa";

const withPWAConfig = withPWA({
  dest: "public",
  register: true,
  disable: process.env.NODE_ENV === "development",
  // skipWaiting + clientsClaim: new SW activates immediately and claims all
  // open tabs, so the controllerchange event fires and our UpdatePrompt can
  // show the "reload" toast.
  workboxOptions: {
    skipWaiting: true,
    clientsClaim: true,
    disableDevLogs: true,
    runtimeCaching: [
      // ── Next.js static chunks ─────────────────────────────────────────────
      // Content-hashed → safe to cache forever.
      {
        urlPattern: /^https?:\/\/.*\/_next\/static\/.*/i,
        handler: "CacheFirst",
        options: {
          cacheName: "next-static-assets",
          expiration: {
            maxEntries: 256,
            maxAgeSeconds: 365 * 24 * 60 * 60, // 1 year
          },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ── Next.js Image Optimization ────────────────────────────────────────
      {
        urlPattern: /^https?:\/\/.*\/_next\/image\?.*/i,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "next-images",
          expiration: {
            maxEntries: 64,
            maxAgeSeconds: 24 * 60 * 60,
          },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ── Supabase Storage ──────────────────────────────────────────────────
      // Uploaded assets rarely change after creation.
      {
        urlPattern: /^https:\/\/[^/]+\.supabase\.co\/storage\/.*/i,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "supabase-storage",
          expiration: {
            maxEntries: 64,
            maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
          },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ── Backend API GET routes ────────────────────────────────────────────
      // Only GET requests are cached. Mutations (POST/PUT/PATCH/DELETE) always
      // go directly to the network — never cached.
      {
        urlPattern: /\/api\/v1\/.*/i,
        handler: "NetworkFirst",
        method: "GET",
        options: {
          cacheName: "api-get-cache",
          networkTimeoutSeconds: 10,
          expiration: {
            maxEntries: 128,
            maxAgeSeconds: 5 * 60, // 5 minutes max age offline
          },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ── App start URL ─────────────────────────────────────────────────────
      {
        urlPattern: /^https?:\/\/[^/]+(\/($|\?.*))?$/i,
        handler: "NetworkFirst",
        options: {
          cacheName: "start-url",
          expiration: { maxEntries: 1, maxAgeSeconds: 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ── All other page navigations ────────────────────────────────────────
      // NetworkFirst: serve fresh when online, cached shell when offline.
      {
        urlPattern: /^https?:\/\/.*/i,
        handler: "NetworkFirst",
        options: {
          cacheName: "pages",
          networkTimeoutSeconds: 10,
          expiration: {
            maxEntries: 32,
            maxAgeSeconds: 24 * 60 * 60,
          },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
    ],
  },
});

/** @type {import('next').NextConfig} */
const nextConfig = {};

export default withPWAConfig(nextConfig);
