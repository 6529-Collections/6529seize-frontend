// Copied from 6529-Collections/6529-provenance-app src/governance.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import {
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  concat,
  decodeFunctionData,
  encodeFunctionData,
  getAddress,
  hexToNumber,
  isAddressEqual,
  keccak256,
  numberToHex,
  recoverAddress,
  size,
  slice,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { provenanceRegistryAbi as abi } from "./abi/provenanceRegistry";
import { decodeAction, describeAction, encodeAction, literalProblem, type Action } from "./actions";
import { cidProblem } from "./cid";
import { buildForCodeHash } from "./config/builds";
import { assertChain } from "./registry";
import type { RegistryPin } from "./config/registries";
import {
  decodeMultiSendTransactions,
  encodeMultiSendTransactions,
  multiSendAbi,
  MULTISEND_CALL_ONLY_141,
  proposalBody,
  proposalUrl,
  safeAbi,
  safeTxHash,
  safeTxFor,
  SAFE_TX_TYPES,
  type SafeTx,
} from "./safe";
import { freezeDeep } from "./freeze";

/**
 * Governance: the calls the owner Safe signs. Publishing (openRelease, publish, sealRelease) is
 * not governance; a publisher key sends it as ordinary transactions (see publish.ts).
 *
 * The rules match the SafeTx schema 6529 Desktop's wallet forwarding enforces:
 * - the deletes, freeze, declareSuccessor, transferOwnership and acceptOwnership are single-call
 *   SafeTxs, operation 0 to the registry;
 * - other calls go 2 to 16 at a time through MultiSendCallOnly, operation 1;
 * - value, safeTxGas, baseGas and gasPrice are 0, and gasToken and refundReceiver are the zero
 *   address;
 * - the nonce fits in 2^53 - 1, and the typed data is at most 16 Ki characters of JSON.
 */

export type GovernanceRisk = "high" | "normal";

const GOVERNANCE_KINDS = new Set<Action["kind"]>([
  "registerCanonicalization",
  "registerRecordType",
  "registerSchema",
  "setPublisher",
  "deleteVersion",
  "deleteVersions",
  "deleteSubject",
  "freeze",
  "declareSuccessor",
  "transferOwnership",
  "acceptOwnership",
]);

/** Largest eth_signTypedData_v4 JSON, in characters, that the Desktop signing schema accepts. */
export const MAX_TYPED_DATA_CHARS = 16 * 1024;
export const MAX_BATCH_CALLS = 16;
export const MIN_BATCH_CALLS = 2;
const MAX_NONCE = 2n ** 53n - 1n;

const ZERO32 = `0x${"00".repeat(32)}`;

/** Calls that must be a SafeTx of their own, never inside a batch. */
export const SINGLE_CALL_ONLY: ReadonlySet<Action["kind"]> = new Set([
  "deleteVersion",
  "deleteVersions",
  "deleteSubject",
  "freeze",
  "declareSuccessor",
  "transferOwnership",
  "acceptOwnership",
]);

/**
 * High impact: deletions, freeze, successor, ownership, and granting a publisher key. Granting a
 * key is high impact but may share a batch; the other high-impact calls are single-call only.
 */
export function riskOf(a: Action): GovernanceRisk {
  if (a.kind === "setPublisher") return a.authorized ? "high" : "normal";
  return a.kind.startsWith("register") ? "normal" : "high";
}

/** Why a call cannot go in a governance SafeTx, or undefined when it can. */
export function governanceCallProblem(a: Action): string | undefined {
  if (!GOVERNANCE_KINDS.has(a.kind)) {
    return `${a.kind} is publishing, not governance: a publisher key sends it as an ordinary transaction.`;
  }
  switch (a.kind) {
    case "registerCanonicalization":
      return literalProblem(a.literal) ?? specCidProblem(a.specCid);
    case "registerRecordType":
      return literalProblem(a.literal);
    case "registerSchema":
      if (literalProblem(a.literal)) return literalProblem(a.literal);
      if (a.documentHash.algorithm !== 1 && a.documentHash.algorithm !== 2)
        return "The document hash algorithm is 1 or 2.";
      if (a.documentHash.digest.toLowerCase() === ZERO32) return "The document digest is zero.";
      // REG-4 needs a CID or a stored document, and a SafeTx never carries the document.
      if (size(a.cid) === 0) return "A schema registered from a SafeTx needs its CID.";
      if (cidProblem(a.cid)) return `Schema CID: ${cidProblem(a.cid)}`;
      if (a.document !== "0x")
        return "Register the schema by hash and CID only; its document is not stored on-chain from a SafeTx.";
      return undefined;
    case "setPublisher":
      return isAddressEqual(a.publisher, zeroAddress) ? "The publisher is the zero address." : undefined;
    case "deleteVersion":
      if (a.subjectId.toLowerCase() === ZERO32) return "The subject ID is zero.";
      return a.version === 0 ? "Versions are numbered from 1." : undefined;
    case "deleteVersions":
      if (a.subjectId.toLowerCase() === ZERO32) return "The subject ID is zero.";
      if (a.fromVersion === 0 || a.toVersion === 0) return "Versions are numbered from 1.";
      return a.fromVersion > a.toVersion ? "The first version is after the last." : undefined;
    case "deleteSubject":
      return a.subjectId.toLowerCase() === ZERO32 ? "The subject ID is zero." : undefined;
    case "declareSuccessor":
      return isAddressEqual(a.successor, zeroAddress) ? "The successor is the zero address." : undefined;
    default:
      return undefined;
  }
}

function specCidProblem(cid: Hex): string | undefined {
  const p = cidProblem(cid);
  return p ? `Specification CID: ${p}` : undefined;
}

export interface GovernanceSafeTx {
  tx: SafeTx;
  hash: Hex;
  actions: Action[];
  risk: GovernanceRisk;
}

/**
 * Turns governance calls into SafeTxs for one pinned registry, in order, with consecutive nonces
 * from `nonce`. A single-call-only call always gets a SafeTx of its own. Other consecutive calls
 * share a MultiSendCallOnly batch while it stays within 16 calls and 16 Ki characters of typed
 * data; a lone call goes directly. Throws on a call that is not governance or breaks a rule.
 */
export function buildGovernanceSafeTxs(
  pin: RegistryPin,
  actions: readonly Action[],
  nonce: bigint,
): GovernanceSafeTx[] {
  if (nonce < 0n || nonce > MAX_NONCE) throw new Error(`The nonce ${nonce} is outside 0 to 2^53 - 1.`);
  actions.forEach((a, i) => {
    const p = governanceCallProblem(a);
    if (p) throw new Error(`Call ${i + 1} (${a.kind}): ${p}`);
  });
  const groups: Action[][] = [];
  let batch: Action[] = [];
  const flush = () => {
    if (batch.length) groups.push(batch);
    batch = [];
  };
  for (const a of actions) {
    if (SINGLE_CALL_ONLY.has(a.kind)) {
      flush();
      groups.push([a]);
      continue;
    }
    const next = [...batch, a];
    if (next.length > MAX_BATCH_CALLS || typedDataChars(pin, next) > MAX_TYPED_DATA_CHARS) flush();
    batch.push(a);
    if (typedDataChars(pin, batch) > MAX_TYPED_DATA_CHARS) {
      throw new Error(`${describeAction(a)} alone is over ${MAX_TYPED_DATA_CHARS} characters of typed data.`);
    }
  }
  flush();
  if (nonce + BigInt(groups.length) - 1n > MAX_NONCE)
    throw new Error(`${groups.length} SafeTxs from nonce ${nonce} pass the largest nonce, 2^53 - 1.`);
  return groups.map((g, i) => {
    const tx = safeTxFor(
      g.map((a) => ({ to: pin.registry, value: 0n, data: encodeAction(a) })),
      nonce + BigInt(i),
    );
    return {
      tx,
      hash: safeTxHash(pin.chainId, pin.safe, tx),
      actions: g,
      risk: g.some((a) => riskOf(a) === "high") ? "high" : "normal",
    };
  });
}

// Measured with the largest nonce the schema allows, so a SafeTx that fits here fits at any nonce.
function typedDataChars(pin: RegistryPin, actions: readonly Action[]): number {
  const tx = safeTxFor(
    actions.map((a) => ({ to: pin.registry, value: 0n, data: encodeAction(a) })),
    MAX_NONCE,
  );
  return safeTxTypedDataJson(pin.chainId, pin.safe, tx).length;
}

export interface DecodedCall {
  action: Action;
  description: string;
  risk: GovernanceRisk;
  functionName: string;
  args: readonly unknown[];
}

/** Every rule of the Desktop SafeTx schema that a SafeTx breaks. Empty when it passes. */
export function checkGovernanceSafeTx(pin: RegistryPin, tx: SafeTx): string[] {
  const out: string[] = [];
  if (tx.value !== 0n) out.push("value is not 0");
  if (tx.safeTxGas !== 0n || tx.baseGas !== 0n || tx.gasPrice !== 0n)
    out.push("safeTxGas, baseGas and gasPrice must be 0");
  if (!isAddressEqual(tx.gasToken, zeroAddress) || !isAddressEqual(tx.refundReceiver, zeroAddress)) {
    out.push("gasToken and refundReceiver must be the zero address");
  }
  if (tx.nonce < 0n || tx.nonce > MAX_NONCE) out.push("nonce is outside 0 to 2^53 - 1");
  const chars = safeTxTypedDataJson(pin.chainId, pin.safe, tx).length;
  if (chars > MAX_TYPED_DATA_CHARS)
    out.push(`the typed data is ${chars} characters, over ${MAX_TYPED_DATA_CHARS}`);
  try {
    decodeGovernanceSafeTx(pin, tx);
  } catch (e) {
    out.push((e as Error).message);
  }
  return out;
}

/**
 * Decodes a governance SafeTx into named registry calls with their arguments, for the signing
 * screen. Throws when the SafeTx is not a well-formed governance SafeTx for the pin.
 */
export function decodeGovernanceSafeTx(pin: RegistryPin, tx: SafeTx): DecodedCall[] {
  const decodeOne = (data: Hex): DecodedCall => {
    const { functionName, args } = decodeFunctionData({ abi, data });
    const action = decodeAction(data);
    const problem = governanceCallProblem(action);
    if (problem) throw new Error(problem);
    if (encodeAction(action).toLowerCase() !== data.toLowerCase())
      throw new Error(`${functionName}: calldata is not in canonical ABI encoding`);
    return {
      action,
      description: describeAction(action),
      risk: riskOf(action),
      functionName,
      args: args ?? [],
    };
  };
  if (tx.operation === 0) {
    if (!isAddressEqual(tx.to, pin.registry)) throw new Error("operation 0 must call the pinned registry");
    return [decodeOne(tx.data)];
  }
  if (tx.operation !== 1) throw new Error(`operation ${tx.operation} is neither call nor delegatecall`);
  if (!isAddressEqual(tx.to, MULTISEND_CALL_ONLY_141))
    throw new Error("operation 1 must delegatecall MultiSendCallOnly v1.4.1");
  const { functionName, args } = decodeFunctionData({ abi: multiSendAbi, data: tx.data });
  if (functionName !== "multiSend") throw new Error("data is not multiSend(bytes)");
  if (encodeFunctionData({ abi: multiSendAbi, functionName, args }).toLowerCase() !== tx.data.toLowerCase())
    throw new Error("the multiSend calldata is not in canonical ABI encoding");
  const inner = decodeMultiSendTransactions(args[0]);
  if (inner.length < MIN_BATCH_CALLS || inner.length > MAX_BATCH_CALLS) {
    throw new Error(`a batch holds 2 to 16 calls; this one holds ${inner.length}`);
  }
  if (encodeMultiSendTransactions(inner).toLowerCase() !== args[0].toLowerCase())
    throw new Error("the packed transactions do not re-encode to the same bytes");
  const calls = inner.map((c, i) => {
    if (c.operation !== 0) throw new Error(`inner call ${i + 1} is not a CALL`);
    if (!isAddressEqual(c.to, pin.registry))
      throw new Error(`inner call ${i + 1} does not target the pinned registry`);
    if (c.value !== 0n) throw new Error(`inner call ${i + 1} sends value`);
    return decodeOne(c.data);
  });
  const single = calls.find((c) => SINGLE_CALL_ONLY.has(c.action.kind));
  if (single) throw new Error(`${single.functionName} must be a SafeTx of its own`);
  return calls;
}

/**
 * The typed data a signer's wallet signs with eth_signTypedData_v4, as the JSON string the RPC
 * method takes. The domain is exactly {chainId, verifyingContract} with the Safe's EIP-55 address.
 */
export function safeTxTypedDataJson(chainId: number, safe: Address, tx: SafeTx): string {
  // Built by hand so chainId stays a JSON number and every uint256 in the message is a decimal
  // string, the form the Desktop signing schema matches.
  return JSON.stringify({
    types: {
      EIP712Domain: [
        { name: "chainId", type: "uint256" },
        { name: "verifyingContract", type: "address" },
      ],
      SafeTx: SAFE_TX_TYPES.SafeTx,
    },
    primaryType: "SafeTx",
    domain: { chainId, verifyingContract: getAddress(safe) },
    message: {
      to: getAddress(tx.to),
      value: tx.value.toString(),
      data: tx.data,
      operation: tx.operation,
      safeTxGas: tx.safeTxGas.toString(),
      baseGas: tx.baseGas.toString(),
      gasPrice: tx.gasPrice.toString(),
      gasToken: getAddress(tx.gasToken),
      refundReceiver: getAddress(tx.refundReceiver),
      nonce: tx.nonce.toString(),
    },
  });
}

export interface Eip1193Provider {
  request(args: { method: string; params?: readonly unknown[] | object }): Promise<unknown>;
  /** EIP-1193 events. `eip1193Sender` listens for `chainChanged` while it prepares a send. */
  on?(event: string, listener: (...args: unknown[]) => void): unknown;
  removeListener?(event: string, listener: (...args: unknown[]) => void): unknown;
}

/**
 * Asks an EIP-1193 wallet (browser, WalletConnect, Desktop forwarding) for the owner's SafeTx
 * signature. It checks nothing: use `signCheckedSafeTx`, which runs `checkBeforeSigning` on the
 * same SafeTx first, unless the caller has just run those checks itself.
 */
export async function signSafeTx(
  provider: Eip1193Provider,
  signer: Address,
  chainId: number,
  safe: Address,
  tx: SafeTx,
): Promise<Hex> {
  return (await provider.request({
    method: "eth_signTypedData_v4",
    params: [signer, safeTxTypedDataJson(chainId, safe, tx)],
  })) as Hex;
}

/**
 * What `checkBeforeSigning` checked: copies of the pin, the signer and the SafeTx made before its
 * first read, and the SafeTx's hash for that pin. `signCheckedSafeTx` sends the wallet the typed
 * data of exactly this SafeTx and recovers the signature against this hash, so a caller that
 * changes its own objects while the checks run changes nothing that is signed. A signing screen
 * shows `safeTxHash` and `GovernanceCheck.decoded`.
 */
export interface CheckedSafeTx {
  readonly pin: Readonly<RegistryPin>;
  readonly signer: Address;
  readonly safeTx: Readonly<GovernanceSafeTx>;
  readonly safeTxHash: Hex;
}

/**
 * A deep, frozen copy of a governance SafeTx, its calls included. The checks, the wallet's typed
 * data and the signature recovery all read one such copy.
 */
export function snapshotGovernanceSafeTx(g: GovernanceSafeTx): Readonly<GovernanceSafeTx> {
  const t = g.tx;
  const tx: SafeTx = {
    to: t.to,
    value: t.value,
    data: t.data,
    operation: t.operation,
    safeTxGas: t.safeTxGas,
    baseGas: t.baseGas,
    gasPrice: t.gasPrice,
    gasToken: t.gasToken,
    refundReceiver: t.refundReceiver,
    nonce: t.nonce,
  };
  return freezeDeep({ tx, hash: g.hash, actions: structuredClone(g.actions), risk: g.risk });
}

function snapshotChecked(pin: RegistryPin, signer: Address, g: GovernanceSafeTx): CheckedSafeTx {
  const p = freezeDeep({ chainId: pin.chainId, registry: pin.registry, safe: pin.safe, name: pin.name });
  const safeTx = snapshotGovernanceSafeTx(g);
  return freezeDeep({ pin: p, signer, safeTx, safeTxHash: safeTxHash(p.chainId, p.safe, safeTx.tx) });
}

export interface GovernanceCheck {
  /** The pin, signer and SafeTx that were checked, copied before the first read. */
  checked: CheckedSafeTx;
  /** The chain the client's endpoint answered with. */
  chainId: number;
  /** The block every read was made at. */
  block: bigint;
  /**
   * The calls `g.tx` makes, decoded from its calldata, or empty when it does not decode. A signing
   * screen shows these, never `g.actions`, which the caller supplies and the hash does not cover.
   */
  decoded: DecodedCall[];
  /** The risk of the decoded calls. */
  risk: GovernanceRisk;
  /** The registry's runtime code matches a build in `knownBuilds`. */
  knownBuild: boolean;
  /**
   * The Safe's VERSION(), or undefined when it cannot be read: a revert, no data, or data that
   * does not decode.
   */
  safeVersion?: string | undefined;
  ownerIsPinnedSafe: boolean;
  signerIsSafeOwner: boolean;
  safeNonce: bigint;
  nonce: "current" | "queued" | "used";
  pendingOwnerIsSafe?: boolean;
  /** For a declareSuccessor call: what the successor's address holds at `block`. */
  successor?: SuccessorTarget;
  /** For a transferOwnership call to a non-zero address: what that address holds at `block`. */
  newOwner?: NewOwnerTarget;
  problems: string[];
}

/** The successor a declareSuccessor call names, read at the check's block. */
export interface SuccessorTarget {
  address: Address;
  hasCode: boolean;
  /** The name of the known build its runtime code matches, or undefined when it matches none. */
  build?: string | undefined;
  /**
   * Its owner(), or undefined when it cannot be read: a revert, no data, or data that
   * does not decode.
   */
  owner?: Address | undefined;
  /**
   * Its frozen(), or undefined when it cannot be read: a revert, no data, or data that
   * does not decode.
   */
  frozen?: boolean | undefined;
}

/** The new owner a transferOwnership call names, read at the check's block. */
export interface NewOwnerTarget {
  address: Address;
  hasCode: boolean;
  /**
   * Its code is an EIP-7702 delegation designator, 0xef0100 and an address: the account is one a
   * private key controls, whatever code it delegates to.
   */
  delegated: boolean;
  /**
   * Its VERSION(), or undefined when it cannot be read: a revert, no data, or data that
   * does not decode.
   */
  safeVersion?: string | undefined;
}

/** Whether a Safe VERSION() string such as "1.4.1" is at least 1.3.0. */
export function safeVersionAtLeast130(version: string | undefined): boolean {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? "");
  if (!m) return false;
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return major > 1 || (major === 1 && minor >= 3);
}

/**
 * The checks before a signer signs. Any RPC failure throws: governance is not urgent, so the page
 * blocks instead of signing unchecked. The client must be on the pin's chain, since a Safe and a
 * registry can sit at the same addresses on two chains; on another chain this throws
 * ChainMismatchError before reading anything else.
 *
 * Everything is decided from `g.tx`, the SafeTx whose hash is signed: its calls are decoded from
 * its calldata, and whether it accepts ownership, its risk and the calls a screen shows come from
 * that decoding. `g.actions` and `g.risk` are only compared with it: when they differ, `problems`
 * says so. For acceptOwnership the registry's pendingOwner must be the Safe in place of its owner.
 *
 * `problems` also lists: a SafeTx hash that is not the hash of `g.tx` for the pin, registry code
 * that matches no known build, and a Safe whose VERSION() is below 1.3.0, the first version whose
 * EIP-712 domain is {chainId, verifyingContract}, the domain the typed data uses.
 *
 * It reads the address a call points to as well. declareSuccessor names a successor once, and the
 * registry checks only that it holds code and is not the registry itself (rule AUT-5), so
 * `problems` lists a successor with no code, code that matches no known build, an owner() that
 * cannot be read or is not the pinned Safe, and a frozen() that is true or cannot be read. The
 * decoded call's description names the successor's build and owner. For transferOwnership to a
 * non-zero address, `problems` lists a new owner that is already the registry's owner, has no
 * code, has an EIP-7702 delegation, or has a VERSION() below 1.3.0 or that cannot be read. Any
 * contract can return a version string, so that check does not prove the new owner is a Safe.
 */
export async function checkBeforeSigning(
  client: PublicClient,
  pin: RegistryPin,
  signer: Address,
  g: GovernanceSafeTx,
): Promise<GovernanceCheck> {
  // Copied before the first await: everything below reads the copy, never the caller's objects.
  return checkChecked(client, snapshotChecked(pin, signer, g));
}

async function checkChecked(client: PublicClient, checked: CheckedSafeTx): Promise<GovernanceCheck> {
  const { pin, signer, safeTx: g } = checked;
  await assertChain(client, pin.chainId);
  let decoded: DecodedCall[] = [];
  try {
    decoded = decodeGovernanceSafeTx(pin, g.tx);
  } catch {
    // checkGovernanceSafeTx below reports why it does not decode.
  }
  const accepting = decoded.some((c) => c.action.kind === "acceptOwnership");
  const risk: GovernanceRisk = decoded.some((c) => c.risk === "high") ? "high" : "normal";
  let successorAddress: Address | undefined;
  let newOwnerAddress: Address | undefined;
  for (const { action: a } of decoded) {
    if (a.kind === "declareSuccessor") successorAddress = a.successor;
    if (a.kind === "transferOwnership" && !isAddressEqual(a.newOwner, zeroAddress))
      newOwnerAddress = a.newOwner;
  }
  const block = await client.getBlockNumber({ cacheTime: 0 });
  const read = { blockNumber: block } as const;
  const [owner, pendingOwner, owners, safeNonce, code, safeVersion, successor, newOwner] = await Promise.all([
    client.readContract({ address: pin.registry, abi, functionName: "owner", ...read }),
    client.readContract({ address: pin.registry, abi, functionName: "pendingOwner", ...read }),
    client.readContract({ address: pin.safe, abi: safeAbi, functionName: "getOwners", ...read }),
    client.readContract({ address: pin.safe, abi: safeAbi, functionName: "nonce", ...read }),
    client.getCode({ address: pin.registry, ...read }),
    undefinedOnRevert(
      client.readContract({ address: pin.safe, abi: safeAbi, functionName: "VERSION", ...read }),
    ),
    successorAddress ? readSuccessor(client, successorAddress, block) : undefined,
    newOwnerAddress ? readNewOwner(client, newOwnerAddress, block) : undefined,
  ]);
  const knownBuild = Boolean(code && code !== "0x" && buildForCodeHash(keccak256(code)));
  const ownerIsPinnedSafe = isAddressEqual(owner as Address, pin.safe);
  const pendingOwnerIsSafe = isAddressEqual(pendingOwner as Address, pin.safe);
  const signerIsSafeOwner = (owners as readonly Address[]).some((o) => isAddressEqual(o, signer));
  const nonce = g.tx.nonce < (safeNonce as bigint) ? "used" : g.tx.nonce === safeNonce ? "current" : "queued";
  const problems: string[] = [...checkGovernanceSafeTx(pin, g.tx)];
  if (decoded.length) {
    const said = g.actions.map((a) => encodeAction(a).toLowerCase());
    const real = decoded.map((c) => encodeAction(c.action).toLowerCase());
    if (said.length !== real.length || said.some((d, i) => d !== real[i]))
      problems.push("The calls listed with the SafeTx are not the calls its calldata makes.");
    if (g.risk !== risk) problems.push(`The SafeTx is marked ${g.risk} risk; its calls are ${risk} risk.`);
  }
  const hash = checked.safeTxHash;
  if (hash.toLowerCase() !== g.hash.toLowerCase())
    problems.push(`The SafeTx hash ${g.hash} is not the hash of this SafeTx, ${hash}.`);
  if (!knownBuild) problems.push("The registry's code matches no known ProvenanceRegistry build.");
  if (!safeVersionAtLeast130(safeVersion))
    problems.push(`The Safe's version is ${shownVersion(safeVersion)}; the typed data needs 1.3.0 or later.`);
  if (accepting ? !pendingOwnerIsSafe : !ownerIsPinnedSafe) {
    problems.push(
      accepting
        ? "The registry's pending owner is not the pinned Safe."
        : "The registry's owner is not the pinned Safe.",
    );
  }
  if (!signerIsSafeOwner) problems.push("You are not a signer of this Safe.");
  if (nonce === "used") problems.push(`Nonce ${g.tx.nonce} is already used; the Safe is at ${safeNonce}.`);
  if (successor) problems.push(...successorProblems(successor, pin.safe));
  if (newOwner) problems.push(...newOwnerProblems(newOwner, owner as Address | undefined));
  if (successor) {
    // The successor is named once and for good, so the screen shows its build and who owns it.
    const owns = `its owner is ${successor.owner ?? "unreadable"}`;
    const said = !successor.hasCode
      ? "the successor has no code"
      : successor.build
        ? `the successor runs ${successor.build}, and ${owns}`
        : `the successor's code matches no known build, and ${owns}`;
    decoded = decoded.map((c) =>
      c.action.kind === "declareSuccessor" ? { ...c, description: `${c.description}; ${said}` } : c,
    );
  }
  return {
    checked,
    chainId: pin.chainId,
    block,
    decoded,
    risk,
    knownBuild,
    safeVersion,
    ownerIsPinnedSafe,
    signerIsSafeOwner,
    safeNonce: safeNonce as bigint,
    nonce,
    pendingOwnerIsSafe,
    ...(successor ? { successor } : {}),
    ...(newOwner ? { newOwner } : {}),
    problems,
  };
}

async function readSuccessor(
  client: PublicClient,
  address: Address,
  blockNumber: bigint,
): Promise<SuccessorTarget> {
  const [code, owner, frozen] = await Promise.all([
    client.getCode({ address, blockNumber }),
    undefinedOnRevert(client.readContract({ address, abi, functionName: "owner", blockNumber })),
    undefinedOnRevert(client.readContract({ address, abi, functionName: "frozen", blockNumber })),
  ]);
  const hasCode = code !== undefined && code !== "0x";
  return {
    address,
    hasCode,
    build: hasCode ? buildForCodeHash(keccak256(code))?.name : undefined,
    owner: owner as Address | undefined,
    frozen: frozen as boolean | undefined,
  };
}

async function readNewOwner(
  client: PublicClient,
  address: Address,
  blockNumber: bigint,
): Promise<NewOwnerTarget> {
  const [code, safeVersion] = await Promise.all([
    client.getCode({ address, blockNumber }),
    undefinedOnRevert(client.readContract({ address, abi: safeAbi, functionName: "VERSION", blockNumber })),
  ]);
  const hasCode = code !== undefined && code !== "0x";
  const delegated = hasCode && size(code) === 23 && code.toLowerCase().startsWith("0xef0100");
  return { address, hasCode, delegated, safeVersion };
}

function successorProblems(s: SuccessorTarget, pinnedSafe: Address): string[] {
  // The registry would revert for an address with no code; the other reads say nothing then.
  if (!s.hasCode) return [`The successor ${s.address} has no code.`];
  const out: string[] = [];
  if (!s.build) out.push("The successor's code matches no known ProvenanceRegistry build.");
  // Anyone can deploy a known build and own it, so the successor must be the pinned Safe's.
  if (s.owner === undefined) out.push("The successor's owner() cannot be read.");
  else if (!isAddressEqual(s.owner, pinnedSafe))
    out.push(`The successor's owner is ${s.owner}, not the pinned Safe ${pinnedSafe}.`);
  if (s.frozen === undefined) out.push("The successor's frozen() cannot be read.");
  else if (s.frozen) out.push("The successor registry is frozen, so it cannot publish.");
  return out;
}

function newOwnerProblems(o: NewOwnerTarget, currentOwner: Address | undefined): string[] {
  if (currentOwner !== undefined && isAddressEqual(o.address, currentOwner))
    return ["The new owner is already the registry's owner."];
  if (!o.hasCode) return [`The new owner ${o.address} has no code, so it is not a Safe.`];
  if (o.delegated)
    return [`The new owner ${o.address} has an EIP-7702 delegation, so a private key controls it.`];
  return safeVersionAtLeast130(o.safeVersion)
    ? []
    : [`The new owner's version is ${shownVersion(o.safeVersion)}; it must be a Safe of 1.3.0 or later.`];
}

/** A version string a contract returned, quoted and cut to 32 characters, for a problem's text. */
function shownVersion(v: string | undefined): string {
  if (v === undefined) return "unreadable";
  const quoted = JSON.stringify(v.length > 32 ? v.slice(0, 32) : v).replace(
    // Bidirectional controls would reorder the text a signer reads; show them as escapes.
    /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
  return v.length > 32 ? `${quoted}…` : quoted;
}

/** Thrown by `signCheckedSafeTx` when the checks before signing find a problem. */
export class GovernanceCheckError extends Error {
  constructor(readonly check: GovernanceCheck) {
    super(`Not signing: ${check.problems.join("; ")}`);
    this.name = "GovernanceCheckError";
  }
}

/**
 * Signs a governance SafeTx only after `checkBeforeSigning` passes, and only the SafeTx that was
 * checked. The pin, signer and SafeTx are copied once, before the first read
 * (`GovernanceCheck.checked`); the checks read the copy, the wallet is sent the typed data of the
 * copy, and the signature is recovered against the copy's hash. Changing `pin`, `signer` or `g`
 * while this runs changes nothing that is checked or signed. A nonce already used, or any other
 * problem, throws GovernanceCheckError with the full check, and nothing reaches the wallet.
 *
 * The wallet's answer goes through `checkSafeTxSignature`: a signature by another account, or one
 * that does not recover, throws SafeTxSignatureError. The signature returned has v as 27 or 28,
 * and is the signer's signature of `check.checked.safeTxHash`.
 */
export async function signCheckedSafeTx(
  client: PublicClient,
  provider: Eip1193Provider,
  pin: RegistryPin,
  signer: Address,
  g: GovernanceSafeTx,
): Promise<{ signature: Hex; check: GovernanceCheck }> {
  const checked = snapshotChecked(pin, signer, g);
  const check = await checkChecked(client, checked);
  if (check.problems.length) throw new GovernanceCheckError(check);
  const { pin: p, safeTx } = checked;
  const returned = await signSafeTx(provider, checked.signer, p.chainId, p.safe, safeTx.tx);
  const signature = await checkSafeTxSignature(p.chainId, p.safe, safeTx.tx, checked.signer, returned);
  return { signature, check };
}

/** Thrown when a signature is not the expected owner's ECDSA signature of a SafeTx's hash. */
export class SafeTxSignatureError extends Error {
  constructor(
    message: string,
    readonly expected: Address,
    readonly recovered?: Address | undefined,
  ) {
    super(message);
    this.name = "SafeTxSignatureError";
  }
}

/**
 * Checks that `signature` is `signer`'s ECDSA signature of the SafeTx's hash for this chain and
 * Safe, the form `eth_signTypedData_v4` returns, and returns it with v as 27 or 28: the form Safe
 * and the Safe Transaction Service read as an owner's signature. A v of 0 or 1, which some
 * hardware wallets return, becomes 27 or 28. Throws SafeTxSignatureError for a signature that is
 * not 65 bytes of hex, has another v, does not recover, or recovers to another address.
 */
export async function checkSafeTxSignature(
  chainId: number,
  safe: Address,
  tx: SafeTx,
  signer: Address,
  signature: Hex,
): Promise<Hex> {
  // Exactly 130 hex digits: `size` rounds an odd count up, so 129 digits would pass as 65 bytes.
  if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(signature))
    throw new SafeTxSignatureError(
      `The wallet returned ${JSON.stringify(signature)?.slice(0, 80)}, not a 65-byte signature.`,
      signer,
    );
  let v = hexToNumber(slice(signature, 64, 65));
  if (v === 0 || v === 1) v += 27;
  if (v !== 27 && v !== 28)
    throw new SafeTxSignatureError(`The signature's v is ${v}; a typed-data signature has 27 or 28.`, signer);
  const normalized = concat([slice(signature, 0, 64), numberToHex(v, { size: 1 })]);
  let recovered: Address;
  try {
    recovered = await recoverAddress({ hash: safeTxHash(chainId, safe, tx), signature: normalized });
  } catch (e) {
    throw new SafeTxSignatureError(
      `The signature does not recover to an address: ${(e as Error).message}`,
      signer,
    );
  }
  if (!isAddressEqual(recovered, signer))
    throw new SafeTxSignatureError(
      `The signature is by ${recovered}, not by ${signer}; Safe would not count it as that owner's.`,
      signer,
      recovered,
    );
  return normalized;
}

function isRevert(e: unknown): boolean {
  return (
    e instanceof ContractFunctionExecutionError &&
    (e.cause instanceof ContractFunctionRevertedError || e.cause instanceof ContractFunctionZeroDataError)
  );
}

// The errors viem raises when a call succeeded but its return data does not decode as the ABI says,
// such as a bytes32 where a string is expected. An RPC or transport failure is not one of them.
const DECODE_ERRORS: ReadonlySet<string> = new Set([
  "AbiDecodingDataSizeTooSmallError",
  "AbiDecodingDataSizeInvalidError",
  "AbiDecodingSizeLimitExceededError",
  "BytesSizeMismatchError",
  "IntegerOutOfRangeError",
  "InvalidAbiDecodingTypeError",
  "InvalidBytesBooleanError",
  "InvalidHexBooleanError",
  "NegativeOffsetError",
  "PositionOutOfBoundsError",
  "RecursiveReadLimitExceededError",
  "SizeExceedsPaddingSizeError",
  "SliceOffsetOutOfBoundsError",
]);

function isUndecodable(e: unknown): boolean {
  return (
    e instanceof ContractFunctionExecutionError && e.cause instanceof Error && DECODE_ERRORS.has(e.cause.name)
  );
}

/**
 * A read that resolves to undefined when the call reverts, returns no data, or returns data that
 * does not decode, so the caller lists the value as unreadable. Other errors throw.
 */
function undefinedOnRevert<T>(p: Promise<T>): Promise<T | undefined> {
  return p.catch((e: unknown) => {
    if (isRevert(e) || isUndecodable(e)) return undefined;
    throw e;
  });
}

export interface ProposeInput {
  serviceUrl: string;
  pin: RegistryPin;
  g: GovernanceSafeTx;
  sender: Address;
  signature: Hex;
  /** Sent as a bearer token to the service URL only. Some service hosts need one. */
  apiKey?: string;
  origin?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Posts a signed governance SafeTx to the Safe Transaction Service, where the other signers find
 * it. Before anything is sent, it checks the SafeTx's shape and hash, and checks with
 * `checkSafeTxSignature` that `signature` is `sender`'s signature of that hash; a failure throws
 * and nothing is posted. The service gets the signature with v as 27 or 28, and every address in
 * EIP-55 checksum form (`proposalUrl`, `proposalBody`). The request asks fetch not to follow a
 * redirect, and a redirect throws: outside a browser the error names the target, and in a browser,
 * which hides it, it does not. A `fetchImpl` that follows a redirect anyway can send the proposal
 * and the API key on before the package sees the answer: the call throws if the response says it
 * was redirected, and cannot tell otherwise.
 */
export async function proposeToTxService(input: ProposeInput): Promise<void> {
  // Copied before the first await, so the SafeTx checked is the SafeTx posted.
  const c = snapshotChecked(input.pin, input.sender, input.g);
  const p = { ...input, pin: c.pin, g: c.safeTx, sender: c.signer };
  const problems = checkGovernanceSafeTx(p.pin, p.g.tx);
  const hash = c.safeTxHash;
  if (hash.toLowerCase() !== p.g.hash.toLowerCase())
    problems.push(`the hash ${p.g.hash} is not the SafeTx's hash, ${hash}`);
  if (problems.length) throw new Error(`Not a valid governance SafeTx: ${problems.join("; ")}`);
  const signature = await checkSafeTxSignature(p.pin.chainId, p.pin.safe, p.g.tx, p.sender, input.signature);
  const f = p.fetchImpl ?? fetch;
  const url = proposalUrl(p.serviceUrl, p.pin.safe);
  const res = await f(url, {
    method: "POST",
    // A followed redirect would post to a URL the caller did not name, and fetch drops the
    // authorization header when the redirect crosses origins.
    redirect: "manual",
    headers: {
      "content-type": "application/json",
      ...(p.apiKey ? { authorization: `Bearer ${p.apiKey}` } : {}),
    },
    body: JSON.stringify(proposalBody(p.g.tx, hash, p.sender, signature, p.origin ?? "6529 Provenance")),
  });
  // A redirect's body is never read. Cancelling it frees the connection, which Node's fetch
  // otherwise keeps busy until the response is garbage-collected. The cancel is started, not
  // awaited, and nothing it does reaches the caller: a fetchImpl's body need not be a WHATWG
  // stream, and the cancel of one branch of a tee waits for the other branch.
  const cancelBody = () => {
    try {
      void Promise.resolve(res.body?.cancel()).catch(() => undefined);
    } catch {
      // A body with no cancel(), or a cancel that throws; .catch above takes one that rejects. The
      // error below says what happened.
    }
  };
  // A fetchImpl that ignores redirect: "manual" has already sent the request on, so this can only
  // report it.
  if (res.redirected) {
    cancelBody();
    throw new Error(
      `The request to the Safe Transaction Service at ${url} followed a redirect` +
        (res.url ? ` to ${res.url}` : "") +
        `, so the fetch in use does not honor redirect: "manual". The proposal and any API key may have reached that URL; check the queue there before proposing again.`,
    );
  }
  // A browser gives a manual redirect as type "opaqueredirect", with status 0, no headers and no
  // body, and does not follow it.
  if (res.type === "opaqueredirect")
    throw new Error(
      `The Safe Transaction Service at ${url} answered with a redirect that does not show its target. Nothing was sent past the redirect, and nothing was proposed. Pass the service's current URL as serviceUrl.`,
    );
  // Here the package knows only that the response does not say it was redirected.
  const to = res.headers.get("location");
  if (res.status >= 300 && res.status < 400 && !to) {
    cancelBody();
    throw new Error(
      `The Safe Transaction Service at ${url} answered with a redirect (HTTP ${res.status}) that does not show its target. The fetch in use does not report following a redirect, but a fetchImpl that ignores redirect: "manual" can follow one without saying so. Pass the service's current URL as serviceUrl.`,
    );
  }
  if (res.status >= 300 && res.status < 400) {
    cancelBody();
    throw new Error(
      `The Safe Transaction Service at ${url} answered with a redirect (HTTP ${res.status}) to ${to}. The package does not follow it, so nothing was proposed. Pass the service's current URL as serviceUrl.`,
    );
  }
  if (!res.ok)
    throw new Error(
      `The Safe Transaction Service answered HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
}
