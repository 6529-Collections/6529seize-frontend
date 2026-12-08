/**
 * Where the docs site is mounted. The Next build, the preview server, asset
 * URLs and the search index all read it from here, so moving the site (for
 * example to `/docs`) is a one-line change followed by a rebuild.
 */
export const API_DOCS_BASE_PATH = "/tools/api";

/** Port of `6529 run api-docs:preview`, overridable with API_DOCS_PREVIEW_PORT. */
export const API_DOCS_PREVIEW_PORT = 3529;
