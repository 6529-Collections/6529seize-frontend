import type { Address, Hex } from "viem";

import { accountsAbi, streamAbi, workFactsAbi, workRulesAbi } from "./abis";
import { getStreamClient } from "./client";
import { CreateRunError } from "./createErrors";
import { readVerifiedFile } from "./files";
import { getStreamInstance } from "./instances";
import { streamTx, type StreamTxRequest as TxRequest } from "./streamTx";

/**
 * A work's descriptive record, after it was minted: read it, replace it while
 * it is not final, and finalize it. Through WorkRules (the records module),
 * with the SDK's names (`setRecord`, `finalizeRecord` in 6529-stream-sdk
 * `src/actions/record.ts`). The record is the artist's own text: render it as
 * text only.
 */

/** WorkRules accepts a record file of one chunk, stored as is, up to this size. */
export const MAX_RECORD_BYTES = 12_288;

export interface RecordState {
  /** The record can no longer change (finalized). */
  readonly finalized: boolean;
  /** The viewer is a wallet of the work's lead artist account, so it may edit and finalize. */
  readonly viewerIsArtist: boolean;
  readonly recordFileId: Hex;
  /** The record's known fields, when the file could be read and checked. */
  readonly parsed: { readonly name: string; readonly description: string; readonly artists: readonly string[]; readonly year: number | null } | null;
}

function workRules(): Address {
  const address = getStreamInstance().addresses.workRules;
  if (!address) throw new CreateRunError("failed", "this instance has no records module");
  return address;
}

function parseRecord(bytes: Uint8Array): RecordState["parsed"] {
  try {
    const json = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    return {
      name: text(json["name"]),
      description: text(json["description"]),
      artists: Array.isArray(json["artists"]) ? json["artists"].filter((value): value is string => typeof value === "string") : [],
      year: typeof json["year"] === "number" ? json["year"] : null,
    };
  } catch {
    return null;
  }
}

/** The record's state for a viewer: final or not, whether the viewer may change it, and its fields. */
export async function readRecordState(token: Address, tokenId: bigint, viewer: Address | undefined): Promise<RecordState> {
  const client = getStreamClient();
  const instance = getStreamInstance();
  const [facts, work] = await Promise.all([
    client.readContract({ address: instance.addresses.workFacts, abi: workFactsAbi, functionName: "factsOf", args: [token, tokenId] }),
    client.readContract({ address: token, abi: streamAbi, functionName: "workOf", args: [tokenId] }),
  ]);
  const viewerIsArtist = viewer
    ? await client
        .readContract({ address: instance.addresses.accounts, abi: accountsAbi, functionName: "isWallet", args: [BigInt(work.artistId), viewer] })
        .catch(() => false)
    : false;
  const file = await readVerifiedFile({ fileId: facts.recordFileId, maxBytes: BigInt(MAX_RECORD_BYTES) }).catch(() => null);
  return {
    finalized: facts.finalized,
    viewerIsArtist,
    recordFileId: facts.recordFileId,
    parsed: file ? parseRecord(file.bytes) : null,
  };
}

async function stateHash(token: Address, tokenId: bigint): Promise<Hex> {
  return getStreamClient().readContract({ address: workRules(), abi: workRulesAbi, functionName: "workStateHash", args: [token, tokenId] });
}

/**
 * Replaces the record with a stored file. Sent against the state the page just
 * read (`workStateHash`), so a change made meanwhile makes it fail instead of
 * being overwritten.
 */
export async function setRecord(args: { readonly token: Address; readonly tokenId: bigint; readonly recordFileId: Hex }): Promise<TxRequest> {
  return streamTx({
    address: workRules(),
    abi: workRulesAbi,
    functionName: "setRecord",
    args: [args.token, args.tokenId, args.recordFileId, await stateHash(args.token, args.tokenId)],
  });
}

/** Makes the record final: its file and renderer can never change again. */
export async function finalizeRecord(args: { readonly token: Address; readonly tokenId: bigint }): Promise<TxRequest> {
  return streamTx({
    address: workRules(),
    abi: workRulesAbi,
    functionName: "finalize",
    args: [args.token, args.tokenId, await stateHash(args.token, args.tokenId)],
  });
}
