import { DENOMINATOR, readSaleTerms as sdkReadSaleTerms } from "@6529-collections/stream-sdk";

import { getStreamClient } from "./clientSource";
import { getStreamInstance } from "./instances";

/** The 1/1 auction's terms on this instance, read from the contracts (never hard-coded). */
interface SaleTerms {
  /** How long a sale runs, in seconds. */
  readonly duration: number;
  /** A bid this close to the end moves the end to this long after the bid, in seconds. */
  readonly extensionWindow: number;
  /** Each bid must beat the last by at least this fraction (0.05 = 5%). */
  readonly bidStep: number;
  /** The opening bid in wei (ETH). */
  readonly openingBid: bigint;
  /** An edition sale closes this long after its 1/1, in seconds (`CLOSE_OFFSET`), by product. */
  readonly editionCloseOffset: { readonly curated: number; readonly independent: number };
}

/** The terms a new sale would get, from the SDK's `readSaleTerms`, in the fields the terms panel shows. */
export async function readSaleTerms(): Promise<SaleTerms> {
  const terms = await sdkReadSaleTerms(getStreamClient(), getStreamInstance().sdk);
  return {
    duration: Number(terms.duration),
    extensionWindow: Number(terms.extensionWindow),
    bidStep: Number(terms.incrementShare) / DENOMINATOR,
    openingBid: terms.openingBid,
    editionCloseOffset: { curated: Number(terms.editionCloseOffset.curated), independent: Number(terms.editionCloseOffset.independent) },
  };
}
