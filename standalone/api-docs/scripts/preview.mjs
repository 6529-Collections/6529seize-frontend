import { createReadStream, existsSync, readdirSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { API_DOCS_BASE_PATH, API_DOCS_PREVIEW_PORT } from "../docs.config.mjs";
import { docsDir } from "./pnpm.mjs";

/**
 * A plain static file server for the export, mounted at the same path the
 * site is built for, that answers URLs the way the app does once the export
 * is bundled into its `public/`: files are served as they are, a page URL
 * such as `/api/docs/concepts` serves `concepts.html`, a page URL with a
 * trailing slash redirects to the URL without it, and anything else gets the
 * 404 page. Every URL it answers is listed from the export when it starts;
 * a request never names a file or a redirect target itself.
 */
const outDir = path.join(docsDir, "out");
const port = Number(
  process.env["API_DOCS_PREVIEW_PORT"] ?? API_DOCS_PREVIEW_PORT
);

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

if (!existsSync(path.join(outDir, "index.html"))) {
  console.error("No export found. Run `6529 run api-docs:build` first.");
  process.exit(1);
}

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
  });
}

// URL → file for every exported file, and URL → { url, file } for pages.
// Pages follow the app's rewrites (config/apiDocs.ts): Next's own files
// (`_next/`, `_not-found`) and the 404 page are not pages.
const files = new Map();
const pages = new Map();
for (const file of listFiles(outDir)) {
  const segments = path.relative(outDir, file).split(path.sep);
  files.set(`${API_DOCS_BASE_PATH}/${segments.join("/")}`, file);
  const name = segments.at(-1);
  if (
    !name.endsWith(".html") ||
    name === "404.html" ||
    segments.some((segment) => segment.startsWith("_"))
  ) {
    continue;
  }
  const page = segments.join("/").slice(0, -".html".length);
  const url =
    page === "index" ? API_DOCS_BASE_PATH : `${API_DOCS_BASE_PATH}/${page}`;
  pages.set(url, { url, file });
}
const notFoundPage = path.join(outDir, "404.html");

function sendFile(response, status, filePath) {
  response.writeHead(status, {
    "content-type":
      CONTENT_TYPES[path.extname(filePath)] ?? "application/octet-stream",
    "cache-control": "no-store",
  });
  createReadStream(filePath).pipe(response);
}

function withoutTrailingSlashes(pathname) {
  let end = pathname.length;
  while (end > 1 && pathname[end - 1] === "/") end -= 1;
  return pathname.slice(0, end);
}

const server = http.createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(
      new URL(request.url ?? "/", "http://localhost").pathname
    );
  } catch {
    response.writeHead(400).end();
    return;
  }

  if (pathname === "/") {
    response.writeHead(308, { location: API_DOCS_BASE_PATH }).end();
    return;
  }
  const file = files.get(pathname) ?? pages.get(pathname)?.file;
  if (file) {
    sendFile(response, 200, file);
    return;
  }
  const page = pathname.endsWith("/")
    ? pages.get(withoutTrailingSlashes(pathname))
    : undefined;
  if (page) {
    response.writeHead(308, { location: page.url }).end();
    return;
  }
  sendFile(response, 404, notFoundPage);
});

server.listen(port, "127.0.0.1", () => {
  console.log(
    `API docs preview: http://localhost:${port}${API_DOCS_BASE_PATH} (Ctrl+C to stop)`
  );
});
