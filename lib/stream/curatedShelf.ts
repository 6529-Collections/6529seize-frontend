import { moveToStreamTypedData, walletProof, type MoveToStream } from "@6529-collections/stream-sdk";
import { hashTypedData, toHex } from "viem";

import { packageRegistryAbi, saleStarterAbi } from "./abis";
import { chainDeadline } from "./chainTime";
import { getStreamClient } from "./clientSource";
import { toStoredFile } from "./content";
import { storeFile, type SigningIo } from "./create";
import { assertSignedBy, CreateRunError } from "./createErrors";
import { ensurePrepared, mintedTokenOf, type CuratedWorkContext } from "./curatedCreate";
import { getStreamInstance, streamSigningDomains } from "./instances";
import { encodeStreamMint } from "./item";
import { CURATED_START_FILE_MIME, encodeCuratedStartFile } from "./startFile";

/**
 * How long a stored start request stays valid. The artist signs the move once,
 * and anyone can start the sale until it expires.
 */
const SHELF_LIFETIME_S = 30 * 86_400;

/**
 * "Let anyone start the sale": instead of starting now, the artist signs the
 * move with a 30-day deadline and a random high nonce (so later runs, which take
 * the first unused nonce, never spend it), and the signed start request is
 * stored as a public curated start file. Anyone can then start the sale with
 * one click (SaleStarter.start); the page checks it by simulating that call.
 */
export async function shelveCuratedStart(context: CuratedWorkContext, io: SigningIo): Promise<boolean> {
  const { item, mediaList, itemHash, packageRoot } = await ensurePrepared(context, io.account);
  if ((await mintedTokenOf(context, item)) > 0n) return false;
  const instance = getStreamInstance();
  const client = getStreamClient();
  const nonce = (1n << 64n) + BigInt(toHex(crypto.getRandomValues(new Uint8Array(8))));
  const move: MoveToStream = { packageRoot, itemHash, nonce, deadline: await chainDeadline(SHELF_LIFETIME_S) };
  const typedData = moveToStreamTypedData(streamSigningDomains().packageRegistry, move);
  const expected = await client.readContract({
    address: instance.addresses.packageRegistry,
    abi: packageRegistryAbi,
    functionName: "moveDigest",
    args: [packageRoot, itemHash, nonce, move.deadline],
  });
  if (hashTypedData(typedData) !== expected) {
    throw new CreateRunError("digestMismatch", "MoveToStream typed data does not match the contract");
  }
  const signature = await io.signTypedData(typedData);
  await assertSignedBy({ ...typedData, signature } as never, io.account);
  const request = encodeStreamMint({ packageRoot, item, proof: context.proof ?? [], nonce, deadline: move.deadline, signature: walletProof(io.account, signature) });
  // Stored only if the start would go through now.
  await client.simulateContract({
    address: instance.addresses.saleStarter,
    abi: saleStarterAbi,
    functionName: "start",
    args: [instance.addresses.englishAuction, instance.addresses.stream, request, mediaList],
    account: io.account,
  });
  const file = await toStoredFile(encodeCuratedStartFile(request, mediaList), CURATED_START_FILE_MIME);
  await storeFile(file, io);
  return true;
}
