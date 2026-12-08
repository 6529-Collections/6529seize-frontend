import { DEFAULT_MEDIA_RESOLVER_ENDPOINT } from "@/lib/media/decentralized-media";

/**
 * The Museum's Chromie Squiggle viewer on IPFS, pinned on 6529's node: a
 * folder holding the project 0 script exactly as the Art Blocks contract
 * stores it (`squiggle.js`), p5.js 1.0.0 as Art Blocks' DependencyRegistry
 * stores it on Ethereum, unzipped (`p5.min.js`), and a page that runs them
 * for the token and hash in its address (`index.html`, `token.js`). Beside
 * them, `ethereum/chromie-squiggle-6529.html` is the page Art Blocks'
 * on-chain generator returns for #6529, byte for byte.
 */
export const SQUIGGLE_VIEWER = {
  cid: "bafybeiffnn46qaminwytrocqgec653jcousbnqbab6fspolm6ctqjfx57a",
  /** SHA-256 of `squiggle.js`, the script's bytes as stored on chain. */
  scriptSha256:
    "d6e475f342854bcc8424867a97965e1bca31b79971c71a21456d8c1a9b230390",
  /** SHA-256 of `p5.min.js`. */
  p5Sha256: "74ba48f46284804fff0b4d602adbb7154891d02a879c82ca39e757f8f66c17a0",
  /** The page Art Blocks' on-chain generator returns for #6529. */
  generatorPage: "ethereum/chromie-squiggle-6529.html",
  /** SHA-256 and length of that page as read on 6 December 2026. */
  generatorPageSha256:
    "c3497515673550c31e2bcde210b0d4151a4a60c2561c9fc08517897c1722936a",
  generatorPageBytes: 229_398,
} as const;

/** Art Blocks' on-chain generator and its read for a token's page. */
export const ART_BLOCKS_ONCHAIN_GENERATOR =
  "0x953D288708bB771F969FCfD9BA0819eF506Ac718";
/** Art Blocks' DependencyRegistry, which stores p5.js 1.0.0 as "p5@1.0.0". */
export const ART_BLOCKS_DEPENDENCY_REGISTRY =
  "0x37861f95882ACDba2cCD84F5bFc4598e2ECDDdAF";

/** The viewer's address for one token on an IPFS path gateway. */
export function squiggleViewerUrl(
  tokenId: number,
  hash: string,
  gateway: string = DEFAULT_MEDIA_RESOLVER_ENDPOINT
): string {
  const params = new URLSearchParams({ token: String(tokenId), hash });
  return `${gateway}/ipfs/${SQUIGGLE_VIEWER.cid}/index.html#${params.toString()}`;
}

/** A file in the viewer's folder, such as `squiggle.js`. */
export function squiggleViewerFile(
  name: string,
  gateway: string = DEFAULT_MEDIA_RESOLVER_ENDPOINT
): string {
  return `${gateway}/ipfs/${SQUIGGLE_VIEWER.cid}/${name}`;
}

/** Art Blocks' own generator page for a Chromie Squiggle. */
export function artBlocksGeneratorUrl(tokenId: number): string {
  return `https://generator.artblocks.io/1/0x059edd72cd353df5106d2b9cc5ab83a52287ac3a/${tokenId}`;
}
