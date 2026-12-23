import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Browser শুধু নিজের ঠিকানার /api ডাকে, তাই cookie আর CORS-এর ঝামেলা নেই। Server-এ (production) এই কাজ
  // hosting-ও করতে পারে। API_ORIGIN না থাকলে (Vercel-এর demo) mock login।
  async rewrites() {
    const api = process.env.API_ORIGIN;
    return api ? [{ source: "/api/v1/:path*", destination: `${api}/api/v1/:path*` }] : [];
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

export default withNextIntl(nextConfig);