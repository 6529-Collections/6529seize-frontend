import { squiggleViewerFile } from "@/lib/museum/squiggle/viewer";
import {
  compareDigests,
  digestOf,
  fetchBytes,
  readDependencyScript,
  readProjectScript,
  readTokenHtml,
  type Bytes,
  type Comparison,
  type Digest,
  type ReadOptions,
} from "./chain";
import { KEPT_P5, KEPT_PAGE, KEPT_SCRIPT } from "./record";

/** One file read from Ethereum and from IPFS; null where a read failed. */
export interface ReadPair {
  readonly ethereum: Digest | null;
  readonly ipfs: Digest | null;
}

async function digestOrNull(
  read: () => Promise<Bytes>
): Promise<Digest | null> {
  try {
    return await digestOf(await read());
  } catch {
    return null;
  }
}

/**
 * The page Art Blocks' on-chain generator returns for #6529, read from
 * Ethereum, and the Museum's copy of it, read from IPFS.
 */
export async function checkGeneratorPage(
  options: ReadOptions = {}
): Promise<{ readonly page: ReadPair }> {
  const [ethereum, ipfs] = await Promise.all([
    digestOrNull(() =>
      readTokenHtml(
        KEPT_PAGE.generator,
        KEPT_PAGE.contract,
        KEPT_PAGE.tokenId,
        options
      )
    ),
    digestOrNull(() => fetchBytes(squiggleViewerFile(KEPT_PAGE.file), options)),
  ]);
  return { page: { ethereum, ipfs } };
}

/**
 * The script and p5.js 1.0.0, each read from Ethereum and from the files the
 * Museum's viewer runs on IPFS.
 */
export async function checkViewerFiles(options: ReadOptions = {}): Promise<{
  readonly script: ReadPair;
  readonly p5: ReadPair;
}> {
  const [scriptOnEthereum, scriptOnIpfs, p5OnEthereum, p5OnIpfs] =
    await Promise.all([
      digestOrNull(() =>
        readProjectScript(
          KEPT_SCRIPT.contract,
          KEPT_SCRIPT.project,
          KEPT_SCRIPT.index,
          options
        )
      ),
      digestOrNull(() =>
        fetchBytes(squiggleViewerFile(KEPT_SCRIPT.file), options)
      ),
      digestOrNull(async () => {
        const read = await readDependencyScript(
          KEPT_P5.registry,
          KEPT_P5.name,
          options
        );
        return read.script;
      }),
      digestOrNull(() => fetchBytes(squiggleViewerFile(KEPT_P5.file), options)),
    ]);
  return {
    script: { ethereum: scriptOnEthereum, ipfs: scriptOnIpfs },
    p5: { ethereum: p5OnEthereum, ipfs: p5OnIpfs },
  };
}

/** Different when any pair differs; else unread when any read failed. */
export function overallComparison(pairs: readonly ReadPair[]): Comparison {
  const results = pairs.map((pair) => compareDigests(pair.ethereum, pair.ipfs));
  if (results.includes("different")) return "different";
  if (results.includes("unread")) return "unread";
  return "same";
}
