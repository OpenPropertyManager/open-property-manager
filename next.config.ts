import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  // Next.js and the theme switch use small inline scripts. Everything else must come from this site.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  // The PDF reader runs in a worker, which the bundler starts from an address made by this page.
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** The demo as plain files, for GitHub Pages: `npm run build:pages`. */
const pages: NextConfig = {
  output: "export",
  experimental: { globalNotFound: true },
  basePath: process.env.PAGES_BASE_PATH || "",
  trailingSlash: true,
  // Pages are .tsx and server routes are .ts, so this leaves the server out.
  pageExtensions: ["tsx"],
  env: { NEXT_PUBLIC_STATIC_DEMO: "1", NEXT_PUBLIC_BASE_PATH: process.env.PAGES_BASE_PATH || "" },
};

const server: NextConfig = {
  poweredByHeader: false,
  experimental: { globalNotFound: true },
  // The app shows no optimised images. Leaving sharp out also keeps LGPL code out of the image.
  images: { unoptimized: true },
  outputFileTracingExcludes: { "*": ["node_modules/sharp/**", "node_modules/@img/**", "node_modules/@napi-rs/**"] },
  ...(process.env.BUILD_STANDALONE && { output: "standalone" as const }),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default process.env.STATIC_DEMO ? pages : server;
