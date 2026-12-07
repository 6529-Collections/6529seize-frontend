import { createReadStream, existsSync, readdirSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { API_DOCS_BASE_PATH, API_DOCS_PREVIEW_PORT } from "../docs.config.mjs";
import { docsDir } from "./pnpm.mjs";

/**
 * A plain static file server for the export, mounted at the same path the
 * site is built for, that answers URLs the way the app does once the export
 * is bundled into its `public/`: files are served as they are, a page URL
 * such as `/tools/api/concepts` serves `concepts.html`, `/tools/api.txt`
 * serves the home page's `index.txt`, a page URL with a trailing slash
 * redirects to the URL without it, and anything else gets a plain-text 404.
 * Every URL it answers is listed from the export, again whenever
 * a URL is not in the list (so a rebuild's new files are found); a request
 * never names a file or a redirect target itself.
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

/**
 * URL → file for every exported file, and URL → { url, file } for pages.
 * Pages follow the app's rewrites (config/apiDocs.ts): Next's own files
 * (`_next/`, `_not-found`) and the 404 page are not pages.
 */
function indexExport() {
  const files = new Map();
  const pages = new Map();
  const exported = existsSync(outDir) ? listFiles(outDir) : [];
  for (const file of exported) {
    const segments = path.relative(outDir, file).split(path.sep);
    files.set(`${API_DOCS_BASE_PATH}/${segments.join("/")}`, file);
    const name = segments.at(-1);
    // The docs' router asks for the home page's payload at the base path
    // plus `.txt`.
    if (segments.length === 1 && name === "index.txt") {
      files.set(`${API_DOCS_BASE_PATH}.txt`, file);
    }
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
  return { files, pages };
}

let exportIndex = indexExport();

function lookUp(pathname) {
  const page = pathname.endsWith("/")
    ? exportIndex.pages.get(withoutTrailingSlashes(pathname))
    : undefined;
  return {
    file:
      exportIndex.files.get(pathname) ?? exportIndex.pages.get(pathname)?.file,
    redirect: page?.url,
  };
}

// A file can disappear while `api-docs:build` replaces the export: answer
// that request with a plain 404 and keep serving.
function sendFile(response, status, filePath) {
  const stream = createReadStream(filePath);
  stream.on("open", () => {
    response.writeHead(status, {
      "content-type":
        CONTENT_TYPES[path.extname(filePath)] ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    stream.pipe(response);
  });
  stream.on("error", () => {
    if (response.headersSent) response.destroy();
    else response.writeHead(404).end();
  });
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
  let found = lookUp(pathname);
  if (!found.file && !found.redirect) {
    try {
      exportIndex = indexExport();
    } catch {
      // A build is replacing the export; keep the previous list.
    }
    found = lookUp(pathname);
  }
  if (found.file) {
    sendFile(response, 200, found.file);
    return;
  }
  if (found.redirect) {
    response.writeHead(308, { location: found.redirect }).end();
    return;
  }
  response
    .writeHead(404, {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    })
    .end("Not Found");
});

server.listen(port, "127.0.0.1", () => {
  console.log(
    `API docs preview: http://localhost:${port}${API_DOCS_BASE_PATH} (Ctrl+C to stop)`
  );
});
