import { moveToStreamTypedData, walletProof, type MoveToStream } from "@6529-collections/stream-sdk";
import { hashTypedData, toHex } from "viem";

import { packageRegistryAbi, saleStarterAbi } from "./abis";
import { batchRequest, CALL_GAS, manifestGas, pieceGas } from "./batch";
import { chainDeadline, deadlineStillUsable } from "./chainTime";
import { getStreamClient } from "./clientSource";
import { toStoredFile } from "./content";
import type { CreateIo, SigningIo } from "./create";
import { assertSignedBy, CreateRunError } from "./createErrors";
import { callsBeforeStart, sendCurated, storeCuratedArt } from "./curatedBatch";
import { ensurePrepared, mintedTokenOf, type CuratedWorkContext } from "./curatedCreate";
import { getStreamInstance, streamSigningDomains } from "./instances";
import { encodeStreamMint } from "./item";
import { CURATED_START_FILE_MIME, encodeCuratedStartFile } from "./startFile";
import { streamTx } from "./streamTx";

/**
 * How long a stored start request stays valid. The artist signs the move once,
 * and anyone can start the sale until it expires.
 */
const SHELF_LIFETIME_S = 30 * 86_400;

/**
 * The signed start is stored as a small file (about 2 KB). Its gas is set
 * aside when the art is grouped into transactions, before it is signed.
 */
export const SHELF_FILE_GAS = pieceGas(3_000) + manifestGas(1);

/**
 * The 30-day move for "let anyone start the sale", with a random high nonce
 * (so later runs, which take the first unused nonce, never spend it). One kept
 * from an earlier try in this run is reused while it is unused and not close
 * to its deadline.
 */
async function shelfMove(context: CuratedWorkContext, io: SigningIo, packageRoot: `0x${string}`, itemHash: `0x${string}`) {
  const client = getStreamClient();
  const registry = getStreamInstance().addresses.packageRegistry;
  const held = context.heldShelf;
  if (held?.move.packageRoot === packageRoot && held.move.itemHash === itemHash && (await deadlineStillUsable(held.move.deadline))) {
    return held;
  }
  const nonce = (1n << 64n) + BigInt(toHex(crypto.getRandomValues(new Uint8Array(8))));
  const move: MoveToStream = { packageRoot, itemHash, nonce, deadline: await chainDeadline(SHELF_LIFETIME_S) };
  const typedData = moveToStreamTypedData(streamSigningDomains().packageRegistry, move);
  const expected = await client.readContract({
    address: registry,
    abi: packageRegistryAbi,
    functionName: "moveDigest",
    args: [packageRoot, itemHash, nonce, move.deadline],
  });
  if (hashTypedData(typedData) !== expected) {
    throw new CreateRunError("digestMismatch", "MoveToStream typed data does not match the contract");
  }
  const signature = await io.signTypedData(typedData);
  await assertSignedBy({ ...typedData, signature } as never, io.account);
  context.heldShelf = { move, signature };
  return context.heldShelf;
}

/** Stores the art that needs transactions of its own, before the start is signed. */
export function storeShelvedArt(context: CuratedWorkContext, io: CreateIo): Promise<boolean> {
  return storeCuratedArt([context], io, { start: false, reserveGas: SHELF_FILE_GAS });
}

/**
 * "Let anyone start the sale": instead of starting now, the artist signs the
 * acceptance and a 30-day move, and one transaction registers the files and
 * the package, accepts it and stores the signed start request as a public
 * curated start file. Anyone can then start the sale with one click
 * (SaleStarter.start). Before anything is sent the page simulates that start
 * after the calls it depends on, so a start that would fail is never stored.
 */
export async function shelveCuratedStart(context: CuratedWorkContext, io: SigningIo): Promise<boolean> {
  const { item, mediaList, itemHash, packageRoot } = await ensurePrepared(context, io.account);
  if ((await mintedTokenOf(context, item)) > 0n) return false;
  const instance = getStreamInstance();
  const { move, signature } = await shelfMove(context, io, packageRoot, itemHash);
  const request = encodeStreamMint({
    packageRoot,
    item,
    proof: context.proof ?? [],
    nonce: move.nonce,
    deadline: move.deadline,
    signature: walletProof(io.account, signature),
  });
  const start = {
    gas: CALL_GAS.curatedStart,
    request: streamTx({
      address: instance.addresses.saleStarter,
      abi: saleStarterAbi,
      functionName: "start",
      args: [instance.addresses.englishAuction, instance.addresses.stream, request, mediaList],
    }),
  };
  // Stored only if the start would go through once the package is registered and accepted.
  const before = await callsBeforeStart(context, io);
  await getStreamClient().simulateContract({ ...batchRequest([...before, start]), account: io.account } as never);
  const file = await toStoredFile(encodeCuratedStartFile(request, mediaList), CURATED_START_FILE_MIME);
  await sendCurated([context], io, { start: false, extraFiles: [file] });
  return true;
}
