import type { NextConfig } from "next";

// Product photos in src/lib/shop.ts. One line per shop, down to its own folder,
// so our image route can't be used to resize anyone else's pictures.
const SHOP_PHOTOS = [
  "https://cdn.shopify.com/s/files/1/0723/6871/7869/files/**", // Flite Test
  "https://cdn.shopify.com/s/files/1/1778/6615/files/**", // BETAFPV
  "https://cdn.shopify.com/s/files/1/0701/8066/7584/files/**", // RadioMaster
  "https://cdn.shopify.com/s/files/1/1285/4651/files/**", // RaceDayQuads
  "https://cdn.shopify.com/s/files/1/0322/0783/1175/files/**", // Progressive RC
  "https://cdn.shopify.com/s/files/1/0617/7190/7253/files/**", // LilyGO
  "https://cdn.shopify.com/s/files/1/0565/3066/5546/files/**", // Megahobby
  "https://cdn.shopify.com/s/files/1/0506/1689/3647/files/**", // Arduino
  "https://cdn.shopify.com/s/files/1/0661/4856/5211/files/**", // TOMLOV
  "https://cdn.shopify.com/s/files/1/0694/8310/2426/files/**", // FNIRSI
  "https://cdn.shopify.com/s/files/1/0195/1344/2404/files/**", // Vilros
  "https://cdn.shopify.com/s/files/1/0781/7248/7963/files/**", // Sennheiser
  "https://cdn.shopify.com/s/files/1/0627/5940/3778/files/**", // Sub250
  "https://cdn.shopify.com/s/files/1/0123/4406/6148/files/**", // Rotor Riot
  "https://cdn.shopify.com/s/files/1/0036/3921/4169/files/**", // CaddxFPV
  "https://cdn.shopify.com/s/files/1/0587/1563/5868/files/**", // Altex
  "https://cdn.shopify.com/s/files/1/0548/7299/7945/files/**", // Polymaker
  "https://www.skyrc.com/image/catalog/product/**",
  "https://cdn-shop.adafruit.com/970x728/**",
  "https://cdn11.bigcommerce.com/s-m5qljysoqy/products/**", // ASA, pilot supplies
  "https://cdn11.bigcommerce.com/s-s0bffw770m/images/stencil/1280x1280/products/**", // WWII Museum
  "https://cdn11.bigcommerce.com/s-46jufh/images/stencil/1280x1280/products/**", // SPW Industrial
  "https://assets.corsair.com/image/upload/c_pad,q_85,h_1280,w_1280,f_auto/products/**",
  "https://storage-asset.msi.com/global/picture/product/**",
  "https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/macbook-neo-color-unselect-202603-gallery-1?wid=1200&hei=630&fmt=jpeg&qlt=95",
  "https://se-cdn.djiits.com/tpc/uploads/spu/cover/**",
  "https://store.bblcdn.com/s7/default/**", // Bambu Lab
  "https://pine64.com/wp-content/uploads/**",
  "https://img.bricklink.com/ItemImage/**",
  "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/410340/**",
];

// How long browsers (and Cloudflare, where it's allowed to) keep our own pictures and
// clips. To change one sooner, give the new file a new name.
const PICTURE_SECONDS = 24 * 60 * 60;

const nextConfig: NextConfig = {
  // The Dockerfile sets BUILD_STANDALONE for a small self-contained server
  // (Coolify, Orchard). Vercel and `next start` use the normal output.
  output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    // The second one is uploaded covers and journal photos on R2 (see lib/picture-src.ts).
    remotePatterns: [...SHOP_PHOTOS, "https://throttle.hackclub-assets.com/photos/**"].map((url) => new URL(url)),
    minimumCacheTTL: PICTURE_SECONDS,
  },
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
      {
        source: "/:folder(art|memes|showcase)/:file*",
        headers: [
          { key: "Cache-Control", value: `public, max-age=${PICTURE_SECONDS}, stale-while-revalidate=604800` },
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
