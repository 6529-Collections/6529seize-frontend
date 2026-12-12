import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMDX } from "fumadocs-mdx/next";
import { API_DOCS_BASE_PATH } from "./docs.config.mjs";

const docsDir = path.dirname(fileURLToPath(import.meta.url));

/** @type {import("next").NextConfig} */
const nextConfig = {
  output: "export",
  basePath: API_DOCS_BASE_PATH,
  // Pages export as `concepts.html`, served at `/tools/api/concepts` by the
  // app's rewrites (config/apiDocs.ts). The app has no trailing slashes.
  trailingSlash: false,
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_API_DOCS_BASE_PATH: API_DOCS_BASE_PATH,
  },
  // This folder has its own lockfile; keep Turbopack from adopting the app's.
  turbopack: { root: docsDir },
};

export default createMDX()(nextConfig);
