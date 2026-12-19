import { cpSync, existsSync, mkdirSync } from "node:fs";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// On-device OCR (My material): serve Tesseract's worker and WASM engine from our own origin, so the CSP never has to
// allow scripts from a CDN. Copied from node_modules on dev/build; only the language data comes from jsDelivr.
const OCR_FILES = [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
];
for (const f of OCR_FILES) {
  const from = `node_modules/${f}`;
  if (!existsSync(from)) continue;
  mkdirSync("public/tesseract", { recursive: true });
  cpSync(from, `public/tesseract/${f.split("/").pop()}`);
}

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self' https://cdn.jsdelivr.net/npm/@tesseract.js-data/${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Native/WASM database drivers are loaded from node_modules at runtime rather than bundled.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  output: "standalone",
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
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
