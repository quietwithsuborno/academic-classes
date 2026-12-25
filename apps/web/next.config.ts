import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

// Upload করা ছবির ঠিকানা (API-র `STORAGE_PUBLIC_URL`)। next/image শুধু এই ঠিকানার ছবি নেয়। নিজের computer-এর storage
// হলে তবেই local IP-র অনুমতি: server-এ সেটা দিলে বাইরের কেউ ভেতরের network-এর ছবি চাইতে পারত।
const storage = process.env.STORAGE_PUBLIC_URL ? new URL(`${process.env.STORAGE_PUBLIC_URL}/**`) : null;

const nextConfig: NextConfig = {
  // শুধু Docker image-এ (`Dockerfile`): server চালাতে যা লাগে তা এক folder-এ। Vercel আর `pnpm start`-এ লাগে না।
  ...(process.env.NEXT_OUTPUT === "standalone" && {
    output: "standalone",
    outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  }),
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Browser শুধু নিজের ঠিকানার /api ডাকে, তাই cookie আর CORS-এর ঝামেলা নেই। Server-এ (production) এই কাজ
  // hosting-ও করতে পারে। API_ORIGIN না থাকলে (Vercel-এর demo) mock login।
  async rewrites() {
    const api = process.env.API_ORIGIN;
    return api ? [{ source: "/api/v1/:path*", destination: `${api}/api/v1/:path*` }] : [];
  },
  images: storage
    ? {
        remotePatterns: [storage],
        dangerouslyAllowLocalIP: /^(127\.0\.0\.1|(.+\.)?localhost)$/.test(storage.hostname),
      }
    : undefined,
  // Title আর description সবার জন্য page পাঠানোর আগে তৈরি হয়, শুধু bot-এর জন্য না: নইলে তথ্য API থেকে আসার আগেই 200 চলে
  // যেত, আর নেই এমন কোর্সে আসল 404 বা পুরোনো ঠিকানায় আসল redirect দেওয়া যেত না।
  htmlLimitedBots: /.*/,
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