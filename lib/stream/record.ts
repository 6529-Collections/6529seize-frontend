import type { Address, Hex } from "viem";

import { accountsAbi, streamAbi, workFactsAbi, workRulesAbi } from "./abis";
import { getStreamClient } from "./clientSource";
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
  readonly parsed: {
    readonly name: string;
    readonly description: string;
    /** The whole record as stored, so an edit keeps the fields the editor does not show. */
    readonly raw: Readonly<Record<string, unknown>>;
  } | null;
  /** WorkRules.workStateHash when this was read: an edit is sent against it, so a change made since makes it fail. */
  readonly stateHash: Hex | null;
}

function workRules(): Address {
  const address = getStreamInstance().addresses.workRules;
  if (!address) throw new CreateRunError("failed", "this instance has no records module");
  return address;
}

function parseRecord(bytes: Uint8Array): RecordState["parsed"] {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const json = parsed as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    return { name: text(json["name"]), description: text(json["description"]), raw: json };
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
  const [file, current] = await Promise.all([
    readVerifiedFile({ fileId: facts.recordFileId, maxBytes: BigInt(MAX_RECORD_BYTES) }).catch(() => null),
    instance.addresses.workRules ? stateHash(token, tokenId).catch(() => null) : Promise.resolve(null),
  ]);
  return {
    finalized: facts.finalized,
    viewerIsArtist,
    recordFileId: facts.recordFileId,
    parsed: file ? parseRecord(file.bytes) : null,
    stateHash: current,
  };
}

async function stateHash(token: Address, tokenId: bigint): Promise<Hex> {
  return getStreamClient().readContract({ address: workRules(), abi: workRulesAbi, functionName: "workStateHash", args: [token, tokenId] });
}

/**
 * Replaces the record with a stored file, sent against the state hash the
 * artist saw when the edit began (`expectedStateHash`), so a change made since
 * (another edit, a license or royalty change) makes it fail instead of being
 * overwritten.
 */
export function setRecord(args: {
  readonly token: Address;
  readonly tokenId: bigint;
  readonly recordFileId: Hex;
  readonly expectedStateHash: Hex;
}): TxRequest {
  return streamTx({
    address: workRules(),
    abi: workRulesAbi,
    functionName: "setRecord",
    args: [args.token, args.tokenId, args.recordFileId, args.expectedStateHash],
  });
}

/** Makes the record final, at the state the artist saw: its file and renderer can never change again. */
export function finalizeRecord(args: { readonly token: Address; readonly tokenId: bigint; readonly expectedStateHash: Hex }): TxRequest {
  return streamTx({
    address: workRules(),
    abi: workRulesAbi,
    functionName: "finalize",
    args: [args.token, args.tokenId, args.expectedStateHash],
  });
}

/** The new record's bytes: the stored record with only its name and description replaced. */
export function editedRecordBytes(raw: Readonly<Record<string, unknown>>, name: string, description: string): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({ ...raw, name, description }));
}
