import type { Hex } from "viem";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { groupPredicateMode } from "@/lib/chain-waves/groupPredicateMode";
import type { NetworkWavePolicy } from "./checkValues";
import { getJson, ID, isRecord, type Json } from "./gatewayJson";
import { configuredNetworkId } from "./networkId";
import { NETWORK_FEE_ASSET } from "./table";

export interface ChatSigner {
  readonly wallet: string;
  readonly principal: Hex;
  readonly maxFee: bigint;
}

type ReviewedBlock = Pick<Snapshot, "key" | "height" | "time">;

export interface ChatChange {
  readonly head: ReviewedBlock;
  readonly finalized: ReviewedBlock;
  readonly field: "postGroup";
  readonly before: string;
  readonly after: string;
  readonly groupVersion: number;
  readonly waveVersion: number;
  readonly proof: string;
}

const zero = /^0x0{64}$/;
const id = (x: unknown): x is string =>
  typeof x === "string" && ID.test(x) && !zero.test(x);
const count = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const validGroup = (ref: unknown): ref is Json =>
  isRecord(ref) &&
  ref["version"] === 0 &&
  typeof ref["groupId"] === "string" &&
  ID.test(ref["groupId"]);

function continues(before: ReviewedBlock, after: ReviewedBlock): boolean {
  if (before.height === after.height) return before.key === after.key;
  return after.height > before.height && after.time >= before.time;
}

export function sameChatReview(before: ChatChange, after: ChatChange): boolean {
  return (
    before.proof === after.proof &&
    (before.head.height !== after.finalized.height ||
      before.head.key === after.finalized.key) &&
    continues(before.head, after.head) &&
    continues(before.finalized, after.finalized)
  );
}

function clauseBound(value: unknown): bigint | null {
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  if (typeof value === "string" && /^-?0*\d{1,19}$/.test(value)) {
    return BigInt(value);
  }
  return null;
}

const INT64_LIMIT = 1n << 63n;

function validRange(clause: Json): boolean {
  const min = clauseBound(clause["min"]);
  const max = clauseBound(clause["max"]);
  return (
    min !== null &&
    max !== null &&
    min >= -INT64_LIMIT &&
    min <= max &&
    max < INT64_LIMIT
  );
}

function restricted(definition: unknown, version: number): boolean {
  if (
    !isRecord(definition) ||
    definition["version"] !== version ||
    !id(definition["defHash"]) ||
    !Array.isArray(definition["clauses"])
  )
    return false;
  const clauses: readonly unknown[] = definition["clauses"];
  const mode = groupPredicateMode(definition["predicateMode"]);
  if (mode === "list_only") return clauses.length === 0;
  return (
    mode === "all_clauses" &&
    clauses.length > 0 &&
    clauses.every(
      (clause) =>
        isRecord(clause) &&
        typeof clause["metric"] === "string" &&
        ["tdh", "rep", "nic", "level"].includes(clause["metric"]) &&
        validRange(clause)
    )
  );
}

interface Snapshot {
  readonly key: string;
  readonly data: Json;
  readonly time: number;
  readonly height: number;
  readonly finalized: number;
  readonly head: number;
}

function sameStamp(a: Snapshot, b: Snapshot) {
  return a.key === b.key && a.head === b.head && a.finalized === b.finalized;
}

type Side = "head" | "finalized";

function atSide(
  response: Json | null,
  network: string,
  side: Side
): Snapshot | null {
  const read = response?.["read"];
  const data = response?.["data"];
  if (
    !isRecord(read) ||
    !isRecord(data) ||
    read["network"] !== network ||
    read["at"] !== side ||
    !count(read["time"]) ||
    !count(read["height"]) ||
    !count(read["headHeight"]) ||
    !count(read["finalizedHeight"]) ||
    read["finalizedHeight"] > read["headHeight"] ||
    read["height"] !==
      (side === "head" ? read["headHeight"] : read["finalizedHeight"]) ||
    !id(read["root"])
  )
    return null;
  return {
    key: [network, read["root"], read["height"], read["time"]].join("/"),
    data,
    time: read["time"],
    height: read["height"],
    head: read["headHeight"],
    finalized: read["finalizedHeight"],
  };
}

// Each side has one block. A later review may advance if the action
// and the authority stay the same.
async function readAt(
  side: Side,
  signed: NetworkWavePolicy,
  actor: ChatSigner,
  expectedPost: string,
  signal: AbortSignal
) {
  const base = getChainGatewayUrl();
  const network = configuredNetworkId();
  const groupId = signed.adminGroup.groupId;
  if (
    !base ||
    !id(network) ||
    !id(signed.waveId) ||
    !id(groupId) ||
    !ID.test(expectedPost) ||
    !id(actor.principal) ||
    !/^0x[0-9a-f]{40}$/.test(actor.wallet) ||
    actor.maxFee <= 0n ||
    signed.readGroup.version !== 0 ||
    signed.adminGroup.version !== 0 ||
    signed.postGroup.version !== 0 ||
    signed.postGroup.groupId !== groupId ||
    expectedPost === groupId
  )
    return null;
  const path = (p: string) =>
    getJson(base + "/v1/" + p + "?at=" + side, signal).then((answer) =>
      answer === null ? undefined : atSide(answer, network, side)
    );
  const [w, g, m, b, ops] = await Promise.all([
    path("waves/" + signed.waveId),
    path("groups/" + groupId),
    path("groups/" + groupId + "/members/" + actor.principal),
    path("identities/by-wallet/" + actor.wallet),
    side === "head" ? path("ops") : null,
  ]);
  // A missing reply can be checked again. A received but invalid snapshot
  // cannot authorize the request, even when the remaining records match.
  if (
    w === undefined ||
    g === undefined ||
    m === undefined ||
    b === undefined ||
    ops === undefined
  )
    return "unavailable" as const;
  if (
    signal.aborted ||
    !w ||
    !g ||
    !m ||
    !b ||
    (side === "head" && ops?.data["currencyAsset"] !== NETWORK_FEE_ASSET) ||
    b.data["status"] !== "active" ||
    b.data["principalId"] !== actor.principal
  )
    return null;
  const wave = w.data;
  const read = wave["readGroup"];
  const post = wave["postGroup"];
  const admin = wave["adminGroup"];
  if (
    wave["waveId"] !== signed.waveId ||
    wave["status"] !== "open" ||
    wave["version"] !== signed.expectedVersion ||
    !id(wave["controller"]) ||
    wave["metadataCid"] !== signed.metadataCid ||
    !validGroup(read) ||
    read["groupId"] !== signed.readGroup.groupId ||
    !validGroup(post) ||
    post["groupId"] !== expectedPost ||
    !validGroup(admin) ||
    admin["groupId"] !== groupId
  )
    return null;
  const group = g.data;
  const definition = group["definition"];
  const version = group["version"];
  const member = m.data;
  if (
    group["groupId"] !== groupId ||
    group["visibility"] !== "public" ||
    !count(group["activeFrom"]) ||
    group["activeFrom"] > g.time ||
    !count(version) ||
    version < 1 ||
    version > 0xffffffff ||
    !isRecord(definition) ||
    !restricted(definition, version) ||
    member["principalId"] !== actor.principal ||
    member["groupId"] !== groupId ||
    member["version"] !== version ||
    member["active"] !== true ||
    typeof member["member"] !== "boolean" ||
    (actor.principal !== wave["controller"] && member["member"] !== true)
  )
    return null;
  const change = {
    field: "postGroup" as const,
    before: expectedPost,
    after: groupId,
    groupVersion: version,
    waveVersion: signed.expectedVersion,
    proof: JSON.stringify([
      network,
      actor.wallet,
      actor.principal,
      actor.maxFee.toString(),
      signed.waveId,
      signed.expectedVersion,
      signed.metadataCid,
      wave["controller"],
      signed.readGroup.groupId,
      expectedPost,
      groupId,
      version,
      definition["defHash"],
      member["member"],
      group["activeFrom"],
    ]),
  };
  const records = ops ? [w, g, m, b, ops] : [w, g, m, b];
  return { change, stamp: w, records };
}

// A block may advance between reads. A fork at one height is never a retry.
function consistentBlocks(records: readonly Snapshot[]): boolean {
  const observed = new Map<number, string>();
  for (const row of records) {
    const key = observed.get(row.height);
    if (key !== undefined && key !== row.key) return false;
    observed.set(row.height, row.key);
  }
  return true;
}

async function sample(
  signed: NetworkWavePolicy,
  actor: ChatSigner,
  expectedPost: string,
  signal: AbortSignal
) {
  const [head, final] = await Promise.all([
    readAt("head", signed, actor, expectedPost, signal),
    readAt("finalized", signed, actor, expectedPost, signal),
  ]);
  if (signal.aborted || head === null || final === null) return null;
  if (head === "unavailable" || final === "unavailable")
    return "unavailable" as const;
  if (head.change.proof !== final.change.proof) return null;
  const h = head.stamp;
  const f = final.stamp;
  const records = [...head.records, ...final.records];
  if (!consistentBlocks(records)) return null;
  const coherent =
    head.records.every((row) => sameStamp(h, row)) &&
    final.records.every((row) => sameStamp(f, row)) &&
    h.finalized === f.height &&
    h.height === f.head;
  if (coherent && h.time < f.time) return null;
  const block = ({ key, height, time }: Snapshot) => ({ key, height, time });
  return {
    change: { ...head.change, head: block(h), finalized: block(f) },
    coherent,
    records,
  };
}

/** Only signing waits for agreement. Activity keeps using completed blocks. */
export async function readAdminChat(
  signed: NetworkWavePolicy,
  actor: ChatSigner,
  expectedPost: string,
  signal: AbortSignal
): Promise<ChatChange | "unavailable" | null> {
  const first = await sample(signed, actor, expectedPost, signal);
  if (first === null) return null;
  if (first === "unavailable") return first;
  if (first.coherent) return first.change;
  // Retry the entire pair once, never just the lagging record. Missing data,
  // revocation, changed terms and rollback must still stop the handoff.
  const next = await sample(signed, actor, expectedPost, signal);
  if (signal.aborted || next === null) return null;
  if (next === "unavailable") return next;
  if (
    !sameChatReview(first.change, next.change) ||
    !consistentBlocks([...first.records, ...next.records])
  )
    return null;
  if (!next.coherent) return "unavailable";
  const head = next.change.head.height;
  const finalized = next.change.finalized.height;
  if (first.records.some((r) => r.head > head || r.finalized > finalized))
    return null;
  return next.change;
}
