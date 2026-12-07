import {
  MUSEUM_TOKEN,
  SQUIGGLE_CONTRACT,
} from "@/lib/museum/squiggle/tokenSet";
import {
  ART_BLOCKS_DEPENDENCY_REGISTRY,
  ART_BLOCKS_ONCHAIN_GENERATOR,
  SQUIGGLE_VIEWER,
} from "@/lib/museum/squiggle/viewer";

/**
 * Where #6529's bytes are kept, as read from Ethereum on `KEPT_READ_ON`
 * through rpc1.6529.io and confirmed against the Museum's IPFS folder. The
 * lengths and chunk count are not in the token set; the room's checks read
 * them again in the visitor's browser.
 */
export const KEPT_READ_ON = "2026-12-06";

/** Snowfro's script for project 0 on the original Art Blocks contract. */
export const KEPT_SCRIPT = {
  contract: SQUIGGLE_CONTRACT,
  project: 0,
  index: 0,
  characters: 5_519,
  sha256: SQUIGGLE_VIEWER.scriptSha256,
  /** The file in the viewer's folder that holds the same bytes. */
  file: "squiggle.js",
} as const;

/** p5.js 1.0.0 in Art Blocks' DependencyRegistry. */
export const KEPT_P5 = {
  registry: ART_BLOCKS_DEPENDENCY_REGISTRY,
  name: "p5@1.0.0",
  chunks: 10,
  /** Length of the script once base64-decoded and unzipped. */
  bytes: 623_012,
  sha256: SQUIGGLE_VIEWER.p5Sha256,
  file: "p5.min.js",
} as const;

/** The page Art Blocks' on-chain generator returns for #6529. */
export const KEPT_PAGE = {
  generator: ART_BLOCKS_ONCHAIN_GENERATOR,
  contract: SQUIGGLE_CONTRACT,
  tokenId: MUSEUM_TOKEN,
  bytes: SQUIGGLE_VIEWER.generatorPageBytes,
  sha256: SQUIGGLE_VIEWER.generatorPageSha256,
  file: SQUIGGLE_VIEWER.generatorPage,
} as const;
