import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Dockerfile sets BUILD_STANDALONE for a small self-contained server
  // (Coolify, Orchard). Vercel and `next start` use the normal output.
  output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // No one may embed Throttle in a frame (clickjacking of the review buttons).
          { key: "X-Frame-Options", value: "DENY" },
          // Directives that don't depend on which scripts the page loads. The
          // sign-in form submits to us and we redirect to Hack Club Auth; browsers
          // check that redirect against form-action too, so it has to be listed.
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://auth.hackclub.com; object-src 'none'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Journal links shouldn't tell other sites which project page you came from.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
    ];
  },
  // PGlite loads its wasm/data files from its own package dir at runtime.
  serverExternalPackages: ["@electric-sql/pglite"],
  async redirects() {
    return [
      { source: "/docs", destination: "/#faq", permanent: false },
      { source: "/docs/:path*", destination: "/#faq", permanent: false },
    ];
  },
  experimental: {
    serverActions: {
      // Files never go through actions: the browser uploads them first via
      // /api/upload (a presigned PUT to R2 in production) and actions only get URLs.
      bodySizeLimit: "2mb",
    },
  },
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
