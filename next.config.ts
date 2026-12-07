import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A second copy (the devnet practice beside the main site) needs its own build folder to run at the same time.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  devIndicators: false,
  // World's team images (512px PNGs), its logo (1613px) and CASH's logo are resized here to the size shown, as WebP, and
  // kept a day.
  images: {
    remotePatterns: [new URL("https://m.world.xyz/**"), new URL("https://world.xyz/assets/**"), new URL("https://token-metadata.bridge.xyz/images/**")],
    minimumCacheTTL: 86400,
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
