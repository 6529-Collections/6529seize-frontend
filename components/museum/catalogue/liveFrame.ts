import { museumMediaUrl } from "@/lib/museum/catalogue/media";

/**
 * The address of a live generator or an HTML work when the Museum can show
 * it in a sandboxed frame: https on Art Blocks or on an Arweave or IPFS
 * gateway, the hosts the CSP allows in `frame-src`.
 */
export function liveFrameUrl(url: string | null): string | null {
  return url === null ? null : museumMediaUrl(url);
}
