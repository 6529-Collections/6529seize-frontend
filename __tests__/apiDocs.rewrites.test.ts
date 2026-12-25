/**
 * @jest-environment node
 */

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getRewrittenUrl,
  isRewrite,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import {
  API_DOCS_BASE_PATH,
  getApiDocsRewrites,
  withApiDocsRewrites,
} from "@/config/apiDocs";
import {
  getMissingNextAssetRewriteConfig,
  MISSING_NEXT_ASSET_ROUTE,
} from "@/lib/proxy/plainResponses";

const ORIGIN = "https://staging.6529.io";

function writeFiles(root: string, files: readonly string[]): void {
  for (const file of files) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, "");
  }
}

async function rewriteOf(
  nextConfig: ReturnType<typeof withApiDocsRewrites>,
  url: string
): Promise<string | null> {
  const response = await unstable_getResponseFromNextConfig({
    url: `${ORIGIN}${url}`,
    nextConfig,
  });
  if (!isRewrite(response)) return null;
  return getRewrittenUrl(response)?.slice(ORIGIN.length) ?? null;
}

describe("API docs rewrites", () => {
  let publicDir: string;

  beforeEach(() => {
    publicDir = mkdtempSync(path.join(os.tmpdir(), "api-docs-public-"));
  });

  afterEach(() => {
    rmSync(publicDir, { recursive: true, force: true });
  });

  it("serves the path the docs are built for", () => {
    const docsConfig = readFileSync(
      path.join(process.cwd(), "standalone/api-docs/docs.config.mjs"),
      "utf8"
    );
    expect(docsConfig).toContain(
      `export const API_DOCS_BASE_PATH = "${API_DOCS_BASE_PATH}";`
    );
  });

  it("maps each bundled page to its .html file", async () => {
    writeFiles(path.join(publicDir, "tools/api"), [
      "index.html",
      "concepts.html",
      "concepts/__next._tree.txt",
      "reference/identities/get-identity-by-key.html",
      "404.html",
      "_not-found.html",
      "_next/static/chunks/app.js",
    ]);
    const nextConfig = withApiDocsRewrites(
      getMissingNextAssetRewriteConfig(PHASE_PRODUCTION_BUILD),
      publicDir
    );

    await expect(rewriteOf(nextConfig, "/tools/api")).resolves.toBe(
      "/tools/api/index.html"
    );
    await expect(rewriteOf(nextConfig, "/tools/api/concepts")).resolves.toBe(
      "/tools/api/concepts.html"
    );
    await expect(
      rewriteOf(
        nextConfig,
        "/tools/api/reference/identities/get-identity-by-key"
      )
    ).resolves.toBe("/tools/api/reference/identities/get-identity-by-key.html");
  });

  it("serves the home page's payload where the docs' router asks for it", async () => {
    writeFiles(path.join(publicDir, "tools/api"), [
      "index.html",
      "index.txt",
      "concepts.html",
      "concepts.txt",
    ]);
    const nextConfig = withApiDocsRewrites(
      getMissingNextAssetRewriteConfig(PHASE_PRODUCTION_BUILD),
      publicDir
    );

    await expect(rewriteOf(nextConfig, "/tools/api.txt")).resolves.toBe(
      "/tools/api/index.txt"
    );
    await expect(rewriteOf(nextConfig, "/tools/apis.txt")).resolves.toBeNull();
  });

  it("answers other docs paths with the plain 404 and keeps the app's rewrites", async () => {
    writeFiles(path.join(publicDir, "tools/api"), ["index.html", "404.html"]);
    const nextConfig = withApiDocsRewrites(
      getMissingNextAssetRewriteConfig(PHASE_PRODUCTION_BUILD),
      publicDir
    );

    for (const url of [
      "/tools/api/no-such-page",
      "/tools/api/404",
      "/tools/api/_not-found",
    ]) {
      await expect(rewriteOf(nextConfig, url)).resolves.toBe(
        MISSING_NEXT_ASSET_ROUTE
      );
    }
    await expect(
      rewriteOf(nextConfig, "/_next/static/chunks/old-build.js")
    ).resolves.toBe(MISSING_NEXT_ASSET_ROUTE);
    await expect(rewriteOf(nextConfig, "/waves")).resolves.toBeNull();
    await expect(rewriteOf(nextConfig, "/api/version")).resolves.toBeNull();
    // The other tools pages share the docs' parent segment.
    for (const url of ["/tools", "/tools/block-finder", "/tools/apis"]) {
      await expect(rewriteOf(nextConfig, url)).resolves.toBeNull();
    }
  });

  it("answers every docs path with the plain 404 when no docs are bundled", async () => {
    const nextConfig = withApiDocsRewrites({}, publicDir);

    await expect(rewriteOf(nextConfig, "/tools/api")).resolves.toBe(
      MISSING_NEXT_ASSET_ROUTE
    );
    await expect(rewriteOf(nextConfig, "/tools/api/concepts")).resolves.toBe(
      MISSING_NEXT_ASSET_ROUTE
    );
    await expect(rewriteOf(nextConfig, "/tools/api.txt")).resolves.toBeNull();
  });

  it("refuses a page name that cannot be a URL", () => {
    writeFiles(path.join(publicDir, "tools/api"), ["bad name.html"]);

    expect(() => getApiDocsRewrites(publicDir)).toThrow(
      'API docs page bad name.html has a name that cannot be a URL ("bad name").'
    );
  });
});
