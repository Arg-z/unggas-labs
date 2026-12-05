import type { NextConfig } from "next";
import path from "node:path";

const e2eFixtures = process.env.NEXT_PUBLIC_E2E_FIXTURES === "1";
const emptyFixtures = path.resolve(process.cwd(), "src/data/feed/e2e-fixtures.empty.ts");

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const config: NextConfig = {
  output: "standalone",
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  poweredByHeader: false,
  ...(e2eFixtures
    ? {}
    : {
        turbopack: {
          resolveAlias: {
            "@/data/feed/e2e-fixtures": "./src/data/feed/e2e-fixtures.empty.ts",
          },
        },
        webpack: (webpackConfig) => {
          webpackConfig.resolve.alias["@/data/feed/e2e-fixtures"] = emptyFixtures;
          return webpackConfig;
        },
      }),
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default config;
