import type { SaleSummary } from "./reads";
import { AUCTION_STATE, isZeroAddress } from "./state";

/**
 * How the works page arranges sales: by what a visitor cares about, not by the
 * auction's state machine. Live sales first, then sold works, then works that
 * ended without a buyer, then ended sales anyone can finish.
 */

/** Names operators gave flow and probe runs ("r1 flows #3", "Copy Test"). */
const TEST_NAME = /(?:^r\d+\b)|(?:\b(?:test|tests|flow|flows|probe|smoke)\b)/i;

/**
 * The operator wallets that run the test flows on these pages. A test-run name
 * hides a work only when one of them made it, so an artist's own title with
 * "test" or "flow" in it stays in the grids.
 */
const OPERATOR_WALLETS: readonly string[] = [
  "0x1e6078f7d688591823f77b0c1104d66ae1a442b5",
  "0x625a35f75ab095d331b189b0df59c46717fa1ea2",
  "0x8ad6488f23176914fa2b43ccfd4fa99b07d50fa7",
];

/**
 * A work kept out of the main grids: one whose art was read and is not on
 * chain, or one an operator wallet made under a test-run name. `hasArt` is
 * null while unknown (not read yet, or the read failed): such a work stays in
 * the grids.
 */
export function isTestWork(work: {
  readonly name: string | null;
  readonly hasArt: boolean | null;
  readonly artist: string | null;
}): boolean {
  if (work.hasArt === false) return true;
  const byOperator = work.artist !== null && OPERATOR_WALLETS.includes(work.artist.toLowerCase());
  return byOperator && work.name !== null && TEST_NAME.test(work.name);
}

type ShelfName = "live" | "sold" | "unsold" | "finish";

const SOLD_SHOWN = 12;
const UNSOLD_SHOWN = 8;

function isLive(sale: SaleSummary, now: number): boolean {
  return sale.state === AUCTION_STATE.ACTIVE && Number(sale.endTime) > now;
}

function shelfOf(sale: SaleSummary, now: number): ShelfName {
  if (isLive(sale, now)) return "live";
  if (sale.state === AUCTION_STATE.SETTLED) return isZeroAddress(sale.bidder) ? "unsold" : "sold";
  if (sale.state === AUCTION_STATE.CANCELLED) return "unsold";
  // Ended (or past its end, or paused): waiting for someone to finish it.
  return "finish";
}

export function arrangeShelves(sales: readonly SaleSummary[], now: number): Record<ShelfName, SaleSummary[]> {
  const shelves: Record<ShelfName, SaleSummary[]> = { live: [], sold: [], unsold: [], finish: [] };
  for (const sale of sales) shelves[shelfOf(sale, now)].push(sale);
  const newestEnd = (a: SaleSummary, b: SaleSummary) => Number(b.endTime - a.endTime);
  return {
    // Ending soonest first: the sale a visitor can still lose.
    live: shelves.live.sort((a, b) => Number(a.endTime - b.endTime)),
    sold: shelves.sold.sort(newestEnd).slice(0, SOLD_SHOWN),
    unsold: shelves.unsold.sort(newestEnd).slice(0, UNSOLD_SHOWN),
    finish: shelves.finish.sort((a, b) => Number(a.endTime - b.endTime)),
  };
}

/** A sale's standing bid; without a bidder the bid field holds the reserve, which is no bid. */
function standingBid(sale: SaleSummary): bigint {
  return isZeroAddress(sale.bidder) ? 0n : sale.bid;
}

/** The work to show large: the live sale with the highest bid, else the most recently sold work. */
export function pickFeatured(sales: readonly SaleSummary[], now: number): SaleSummary | null {
  const live = sales.filter((sale) => isLive(sale, now));
  if (live.length > 0) {
    return [...live].sort((a, b) => {
      const bidA = standingBid(a);
      const bidB = standingBid(b);
      if (bidA !== bidB) return bidA > bidB ? -1 : 1;
      return Number(a.endTime - b.endTime);
    })[0]!;
  }
  const sold = sales.filter((sale) => shelfOf(sale, now) === "sold");
  return sold.sort((a, b) => Number(b.endTime - a.endTime))[0] ?? null;
}
