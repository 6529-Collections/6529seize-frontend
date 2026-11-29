import { publicEnv } from "@/config/env";

/**
 * The site's own origin (`https://6529.io`), from its configured base
 * address: the origin the standards' documents name, so a manifest written
 * on the server and one written in the browser are the same document.
 */
export function museumSiteOrigin(): string {
  try {
    return new URL(publicEnv.BASE_ENDPOINT).origin;
  } catch {
    return "https://6529.io";
  }
}
