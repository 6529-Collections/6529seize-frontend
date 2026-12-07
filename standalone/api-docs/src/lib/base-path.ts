/** The mount path from docs.config.mjs, baked in by next.config.mjs. */
export const BASE_PATH = process.env["NEXT_PUBLIC_API_DOCS_BASE_PATH"] ?? "";

/**
 * Next adds the base path to links but not to plain asset URLs or fetches,
 * so those go through this.
 */
export function withBasePath(assetPath: string): string {
  return `${BASE_PATH}${assetPath}`;
}
