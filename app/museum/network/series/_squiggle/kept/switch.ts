import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";

/**
 * The address parameter that keeps Art Blocks' servers switched off for the
 * room: `?artblocks=off`. A shared or reloaded address opens in that state,
 * and the server leaves Art Blocks' frame out of the page it sends.
 */
export const ART_BLOCKS_PARAM = "artblocks";
const ART_BLOCKS_OFF = "off";

/** Whether a search parameter's value switches Art Blocks' servers off. */
export function artBlocksSwitchedOff(
  value: string | readonly string[] | undefined
): boolean {
  const first = typeof value === "string" ? value : value?.[0];
  return first === ART_BLOCKS_OFF;
}

/**
 * The path, query and fragment of `href` with the switch's state: the
 * parameter set when off, removed when on. Other parameters stay.
 */
export function addressWithArtBlocks(href: string, off: boolean): string {
  const url = new URL(href);
  if (off) url.searchParams.set(ART_BLOCKS_PARAM, ART_BLOCKS_OFF);
  else url.searchParams.delete(ART_BLOCKS_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * The Kept room's own address with the switch's state, so a link back into
 * the room (the Retry link when the token set can't be read) keeps Art
 * Blocks' servers off when the visitor had switched them off.
 */
export function keptRoomHref(off: boolean): string {
  const href = squiggleRoutes.room("kept");
  return off ? `${href}?${ART_BLOCKS_PARAM}=${ART_BLOCKS_OFF}` : href;
}
