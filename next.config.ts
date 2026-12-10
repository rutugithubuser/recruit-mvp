import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Several Indian ISPs (Jio, Airtel, ACT) block *.supabase.co, so login from phones fails.
  // The browser talks to Supabase through our own domain instead: /sb/... is forwarded by Vercel.
  async rewrites() {
    const target = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return target ? [{ source: "/sb/:path*", destination: `${target.replace(/\/$/, "")}/:path*` }] : [];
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
