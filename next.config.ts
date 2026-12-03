import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : null;

const supabaseImagePatterns = supabaseHost
  ? [
      {
        protocol: "https" as const,
        hostname: supabaseHost,
        pathname: "/storage/v1/object/public/avatars/**",
      },
      {
        protocol: "https" as const,
        hostname: supabaseHost,
        pathname: "/storage/v1/object/public/cards/**",
      },
      {
        protocol: "https" as const,
        hostname: supabaseHost,
        pathname: "/storage/v1/object/public/catalog/**",
      },
    ]
  : [];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Індикатор dev-режиму за замовчуванням зліва знизу — там меню користувача в сайдбарі.
  devIndicators: { position: "bottom-right" },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com", pathname: "/**" },
      ...supabaseImagePatterns,
    ],
  },
  async redirects() {
    // Форма нової картки переїхала у вкладку «Додати» (query-параметри пробрасуються).
    return [
      { source: "/cards/new", destination: "/add", permanent: false },
      // Старі посилання на гурт друга: /groups/<id>?user=<username> -> /u/<username>/groups/<id>.
      {
        source: "/groups/:id",
        // Next сам обгортає value у ^…$, тож `?user=ann!!` не збігається.
        has: [{ type: "query", key: "user", value: "(?<user>[A-Za-z0-9_]{3,20})" }],
        destination: "/u/:user/groups/:id",
        permanent: false,
      },
    ];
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
