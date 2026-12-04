import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { API_DOCS_BASE_PATH, API_DOCS_PREVIEW_PORT } from "../docs.config.mjs";
import { docsDir } from "./pnpm.mjs";

/**
 * A plain static file server for the export, mounted at the same path the
 * site is built for, that answers URLs the way the app does once the export
 * is bundled into its `public/`: files are served as they are, a page URL
 * such as `/api/docs/concepts` serves `concepts.html`, a trailing slash
 * redirects to the URL without it, and anything else gets the 404 page.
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

function sendFile(response, status, filePath) {
  response.writeHead(status, {
    "content-type":
      CONTENT_TYPES[path.extname(filePath)] ?? "application/octet-stream",
    "cache-control": "no-store",
  });
  createReadStream(filePath).pipe(response);
}

function redirect(response, location) {
  response.writeHead(308, { location }).end();
}

function fileType(filePath) {
  try {
    const stats = statSync(filePath);
    if (stats.isFile()) return "file";
    if (stats.isDirectory()) return "directory";
  } catch {
    // Missing paths fall through to the 404 page.
  }
  return "missing";
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }

  if (pathname === "/") {
    redirect(response, API_DOCS_BASE_PATH);
    return;
  }
  if (pathname.length > 1 && pathname.endsWith("/")) {
    redirect(response, `${pathname.replace(/\/+$/, "")}${url.search}`);
    return;
  }
  if (
    pathname !== API_DOCS_BASE_PATH &&
    !pathname.startsWith(`${API_DOCS_BASE_PATH}/`)
  ) {
    sendFile(response, 404, path.join(outDir, "404.html"));
    return;
  }

  const filePath = path.join(outDir, pathname.slice(API_DOCS_BASE_PATH.length));
  if (filePath !== outDir && !filePath.startsWith(`${outDir}${path.sep}`)) {
    sendFile(response, 404, path.join(outDir, "404.html"));
    return;
  }

  if (fileType(filePath) === "file") {
    sendFile(response, 200, filePath);
    return;
  }
  const page =
    filePath === outDir ? path.join(outDir, "index.html") : `${filePath}.html`;
  if (fileType(page) === "file") {
    sendFile(response, 200, page);
    return;
  }
  sendFile(response, 404, path.join(outDir, "404.html"));
});

server.listen(port, "127.0.0.1", () => {
  console.log(
    `API docs preview: http://localhost:${port}${API_DOCS_BASE_PATH} (Ctrl+C to stop)`
  );
});
