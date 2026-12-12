import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { MISSING_NEXT_ASSET_ROUTE } from "../lib/proxy/plainResponses";

/**
 * Where the API docs site is served. It must equal `API_DOCS_BASE_PATH` in
 * `standalone/api-docs/docs.config.mjs`, the path the docs are built for.
 */
export const API_DOCS_BASE_PATH = "/tools/api";

type Rewrite = { source: string; destination: string };
type Rewrites = {
  beforeFiles: Rewrite[];
  afterFiles: Rewrite[];
  fallback: Rewrite[];
};

// Rewrite sources are path patterns; page names never need its syntax.
const PAGE_SEGMENT = /^[A-Za-z0-9][\w.-]*$/;

/**
 * The page files of the docs export under `dir`, as URL segments. Next's own
 * files (`_next/`, `_not-found`) and the 404 page are not pages.
 */
function listPages(dir: string, prefix: readonly string[] = []): string[][] {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- read at build time, inside the app's own public/ folder.
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith("_")) return [];
    if (entry.isDirectory()) {
      return listPages(path.join(dir, entry.name), [...prefix, entry.name]);
    }
    if (!entry.name.endsWith(".html") || entry.name === "404.html") return [];
    return [[...prefix, entry.name.slice(0, -".html".length)]];
  });
}

/**
 * `6529 run api-docs:bundle` copies the docs export into
 * `public/tools/api/` before a deploy build. Next serves those files as they
 * are, but a page is `concepts.html` while its URL is `/tools/api/concepts`,
 * so each page gets a rewrite. The docs' router loads a page's payload from its
 * URL plus `.txt`, which for the home page is `/tools/api.txt`; the export
 * writes that one as `index.txt`. Any other docs path that is not a real file
 * answers a plain 404 instead of falling through to the profile routes.
 */
export function getApiDocsRewrites(publicDir: string): Rewrite[] {
  const exportDir = path.join(
    publicDir,
    ...API_DOCS_BASE_PATH.split("/").filter(Boolean)
  );
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- read at build time, inside the app's own public/ folder.
  const pages = existsSync(exportDir) ? listPages(exportDir) : [];
  const hasHome = pages.some(
    (segments) => segments.length === 1 && segments[0] === "index"
  );
  return [
    ...pages.map((segments) => {
      const bad = segments.find((segment) => !PAGE_SEGMENT.test(segment));
      if (bad !== undefined) {
        throw new Error(
          `API docs page ${segments.join("/")}.html has a name that cannot be a URL ("${bad}").`
        );
      }
      const isIndex = segments.length === 1 && segments[0] === "index";
      return {
        source: isIndex
          ? API_DOCS_BASE_PATH
          : `${API_DOCS_BASE_PATH}/${segments.join("/")}`,
        destination: `${API_DOCS_BASE_PATH}/${segments.join("/")}.html`,
      };
    }),
    ...(hasHome
      ? [
          {
            source: `${API_DOCS_BASE_PATH}.txt`,
            destination: `${API_DOCS_BASE_PATH}/index.txt`,
          },
        ]
      : []),
    {
      source: `${API_DOCS_BASE_PATH}/:path*`,
      destination: MISSING_NEXT_ASSET_ROUTE,
    },
  ];
}

function toRewrites(
  value: Awaited<ReturnType<NonNullable<NextConfig["rewrites"]>>> | undefined
): Rewrites {
  if (value === undefined) {
    return { beforeFiles: [], afterFiles: [], fallback: [] };
  }
  if (Array.isArray(value)) {
    return { beforeFiles: [], afterFiles: value as Rewrite[], fallback: [] };
  }
  return {
    beforeFiles: (value.beforeFiles ?? []) as Rewrite[],
    afterFiles: (value.afterFiles ?? []) as Rewrite[],
    fallback: (value.fallback ?? []) as Rewrite[],
  };
}

/**
 * Adds the docs rewrites to the app's own. They run after real files, so the
 * docs' scripts, styles and search index are served as they are.
 */
export function withApiDocsRewrites(
  config: Pick<NextConfig, "rewrites">,
  publicDir: string = path.join(process.cwd(), "public")
): Pick<NextConfig, "rewrites"> {
  return {
    rewrites: async () => {
      const own = toRewrites(await config.rewrites?.());
      return {
        ...own,
        afterFiles: [...getApiDocsRewrites(publicDir), ...own.afterFiles],
      };
    },
  };
}
