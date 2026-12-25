import {
  CURRENCY_ETH,
  isEcdsaSignature,
  recoverTypedDataSigner,
  releaseAuthorizationTypedData as sdkReleaseAuthorizationTypedData,
  vaultAddress as sdkVaultAddress,
  ZERO_HASH,
  type Payee,
  type ReleaseAuthorization,
  type SignedRelease,
} from "@6529-collections/stream-sdk";
import { decodeAbiParameters, encodeAbiParameters, getAbiItem, hashTypedData, hexToBytes, isAddressEqual, toHex, type Address, type Hex } from "viem";

import { contentStoreAbi, splitLedgerAbi } from "./abis";
import { chainDeadline } from "./chainTime";
import { getStreamClient } from "./clientSource";
import { toStoredFile } from "./content";
import { storeFile, type SigningIo } from "./create";
import { assertSignedBy, CreateRunError } from "./createErrors";
import { getStreamInstance, streamSigningDomains } from "./instances";
import { payoutOf } from "./money";
import { scanLogs } from "./reads";

export type { ReleaseAuthorization, SignedRelease } from "@6529-collections/stream-sdk";

/**
 * A payee's signed release (6529 Stream): the payee signs that anyone may send
 * its share of a vault to a recipient it names, and anyone sends it with
 * `SplitLedger.releaseWithAuthorization`. The types, the typed data and the
 * vault address are the SDK's; the signing step sends through the site's sender.
 *
 * The signature is passed on as a small public release file, a convention of
 * these test pages that is not part of the 6529 Stream protocol. Every file is
 * untrusted: a release is offered
 * only if its vault follows from its payees here, it recovers to the payee in
 * the contracts' signature form, its signer is who the payee is paid to now,
 * its nonce is unused, it has not expired, and the ledger would accept it.
 */

const ALL_RELEASABLE = 2n ** 256n - 1n;

/** A signed release lives this long; the payee can sign a new one after. */
const RELEASE_LIFETIME_S = 7 * 86_400;

const RELEASE_FILE_MIME = "application/vnd.6529.stream-release";

const PAYEES_PARAM = {
  type: "tuple[]",
  components: [
    { name: "artistId", type: "uint256" },
    { name: "account", type: "address" },
    { name: "share", type: "uint32" },
  ],
} as const;

const AUTHORIZATION_PARAM = {
  type: "tuple",
  components: [
    { name: "wallet", type: "address" },
    { name: "asset", type: "address" },
    { name: "payee", type: "uint256" },
    { name: "account", type: "address" },
    { name: "recipient", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

const RELEASE_FILE_PARAMS = [PAYEES_PARAM, AUTHORIZATION_PARAM, { type: "bytes" }] as const;

function assertSignedReleases(): void {
  if (!getStreamInstance().signedReleases) {
    throw new CreateRunError("failed", "this instance does not offer signed releases on these pages");
  }
}

/** The vault of a payee list on this instance, computed here (the SDK's `vaultAddress`), never taken from an RPC. */
function vaultAddress(payees: readonly Payee[]): Address {
  assertSignedReleases();
  return sdkVaultAddress(getStreamInstance().sdk, payees);
}

/** `ReleaseAuthorization` in the current instance's SplitLedger domain. */
export function releaseAuthorizationTypedData(authorization: ReleaseAuthorization) {
  assertSignedReleases();
  return sdkReleaseAuthorizationTypedData(streamSigningDomains().splitLedger, authorization);
}

const ledger = () => ({ address: getStreamInstance().addresses.splitLedger, abi: splitLedgerAbi }) as const;

/** A release file's bytes: the payees, the authorization and the signature. */
function encodeReleaseFile(release: SignedRelease): Uint8Array {
  return hexToBytes(encodeAbiParameters(RELEASE_FILE_PARAMS, [release.payees, release.authorization, release.signature]));
}

function decodeReleaseFile(data: Hex): SignedRelease | null {
  try {
    const [payees, authorization, signature] = decodeAbiParameters(RELEASE_FILE_PARAMS, data);
    return { payees, authorization, signature };
  } catch {
    return null;
  }
}

/** A signed release kept after a failed store, so "Continue" does not ask the wallet again. */
export interface ReleaseHolder {
  heldRelease?: SignedRelease;
}

/**
 * The payee signs that anyone may send its whole share of the vault to
 * `recipient`, and the signature is stored as a public release file. The
 * connected wallet must be who the payee is paid to now. The vault address is
 * derived here; the digest is checked against the ledger's own before the
 * wallet is asked.
 */
export async function signReleaseAuthorization(args: {
  readonly payees: readonly Payee[];
  readonly index: number;
  readonly recipient: Address;
  readonly io: SigningIo;
  readonly keep?: ReleaseHolder | undefined;
}): Promise<boolean> {
  const { payees, index, recipient, io, keep } = args;
  const payee = payees[index];
  if (!payee) throw new CreateRunError("failed", `the vault has no payee ${index}`);
  const paidTo = await payoutOf(payee);
  if (!paidTo || !isAddressEqual(paidTo, io.account)) {
    throw new CreateRunError("wrongAccount", "only the wallet this share is paid to can sign its release");
  }
  let release = keep?.heldRelease;
  // A kept signature is reused only for exactly this vault, payee, signer and recipient, while it lives.
  const block = await getStreamClient().getBlock({ blockTag: "latest" });
  const reusable =
    !!release &&
    isAddressEqual(release.authorization.wallet, vaultAddress(payees)) &&
    isAddressEqual(release.authorization.account, io.account) &&
    isAddressEqual(release.authorization.recipient, recipient) &&
    release.authorization.payee === BigInt(index) &&
    release.authorization.deadline > block.timestamp + 600n;
  if (!release || !reusable) {
    const authorization: ReleaseAuthorization = {
      wallet: vaultAddress(payees),
      asset: CURRENCY_ETH,
      payee: BigInt(index),
      account: io.account,
      recipient,
      amount: ALL_RELEASABLE,
      // A random 64-bit nonce: a used one only makes the release fail, it cannot change what is signed.
      nonce: BigInt(toHex(crypto.getRandomValues(new Uint8Array(8)))),
      deadline: await chainDeadline(RELEASE_LIFETIME_S),
    };
    const typedData = releaseAuthorizationTypedData(authorization);
    const onChain = await getStreamClient().readContract({ ...ledger(), functionName: "releaseDigest", args: [authorization] });
    if (onChain !== hashTypedData(typedData)) throw new CreateRunError("digestMismatch", "the ledger computes another digest for this release");
    const signature = await io.signTypedData(typedData);
    await assertSignedBy({ ...typedData, signature } as never, io.account);
    release = { authorization, signature, payees };
    if (keep) keep.heldRelease = release;
  }
  await storeFile(await toStoredFile(encodeReleaseFile(release), RELEASE_FILE_MIME), io);
  if (keep) delete keep.heldRelease;
  return true;
}

/** Why a stored release is not offered, or null when anyone can send it now. */
async function releaseProblem(release: SignedRelease, now: bigint): Promise<string | null> {
  const { authorization, payees, signature } = release;
  const payee = payees[Number(authorization.payee)];
  if (!payee) return "no such payee";
  if (!isAddressEqual(vaultAddress(payees), authorization.wallet)) return "vault does not follow from the payees";
  if (!isAddressEqual(authorization.asset, CURRENCY_ETH)) return "not ETH";
  if (!isEcdsaSignature(signature)) return "signature form";
  if (authorization.deadline <= now) return "expired";
  const signer = await recoverTypedDataSigner(releaseAuthorizationTypedData(authorization), signature);
  if (!signer || !isAddressEqual(signer, authorization.account)) return "signature";
  const paidTo = await payoutOf(payee);
  if (!paidTo || !isAddressEqual(paidTo, authorization.account)) return "signer is not who the payee is paid to";
  const client = getStreamClient();
  const [used, releasable] = await Promise.all([
    client.readContract({ ...ledger(), functionName: "nonceUsed", args: [authorization.account, authorization.nonce] }),
    client.readContract({ ...ledger(), functionName: "releasable", args: [payees, ZERO_HASH, CURRENCY_ETH, authorization.payee] }),
  ]);
  if (used) return "used";
  if (releasable === 0n || authorization.amount === 0n) return "nothing to release";
  // The ledger pays the signed amount unless it is "all"; one above what is releasable reverts.
  if (authorization.amount !== ALL_RELEASABLE && authorization.amount > releasable) return "more than releasable";
  return null;
}

const MANIFEST_REGISTERED = getAbiItem({ abi: contentStoreAbi, name: "ManifestRegistered" });

/** Releases found, and whether older release files were left unread (the read budget ran out). */
interface ReleaseList {
  readonly releases: PendingRelease[];
  readonly cut: boolean;
}

interface PendingRelease extends SignedRelease {
  /** What sending it would pay now: the signed amount, or everything releasable for "all". */
  readonly releasable: bigint;
}

/** Matching release files kept per lookup, and release files read at most to find them. */
const MAX_MATCHING_RELEASES = 200;
const MAX_RELEASE_READS = 1_000;

/**
 * Release files that match (a vault, or a signer), newest first, decoded.
 * The event cannot be filtered by vault or signer, so files are read newest
 * first in batches until enough match or the read budget is spent; `cut` says
 * whether older files were left unread, so the page can say so. Junk files can
 * use up the budget but never hide a newer genuine release.
 */
async function readReleaseFiles(match: (entry: SignedRelease) => boolean): Promise<{ entries: SignedRelease[]; cut: boolean }> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const manifests = await scanLogs({ address: instance.addresses.contentStore, event: MANIFEST_REGISTERED });
  const files = manifests.filter((log) => log.args.mimeType === RELEASE_FILE_MIME && log.args.length <= 2_048n).reverse();
  const entries: SignedRelease[] = [];
  let read = 0;
  while (read < files.length && read < MAX_RELEASE_READS && entries.length < MAX_MATCHING_RELEASES) {
    const batch = files.slice(read, Math.min(read + 50, MAX_RELEASE_READS));
    read += batch.length;
    const decoded = await Promise.all(
      batch.map(async (log) => {
        const data = await client
          .readContract({ address: instance.addresses.contentStore, abi: contentStoreAbi, functionName: "read", args: [log.args.fileId, 0n, log.args.length] })
          .catch(() => null);
        return data ? decodeReleaseFile(data) : null;
      })
    );
    for (const entry of decoded) if (entry && match(entry) && entries.length < MAX_MATCHING_RELEASES) entries.push(entry);
  }
  // Oldest first again, so the first valid file per signer and nonce wins.
  return { entries: entries.reverse(), cut: read < files.length };
}

/** Checked entries, one per signer and nonce, in log order. */
async function checkedReleases(entries: readonly SignedRelease[]): Promise<SignedRelease[]> {
  if (entries.length === 0) return [];
  const block = await getStreamClient().getBlock({ blockTag: "latest" });
  const checked = await Promise.all(entries.map(async (entry) => ((await releaseProblem(entry, block.timestamp)) === null ? entry : null)));
  const seen = new Set<string>();
  const offered: SignedRelease[] = [];
  for (const entry of checked) {
    if (!entry) continue;
    const key = `${entry.authorization.account.toLowerCase()}:${entry.authorization.nonce}`;
    if (seen.has(key)) continue;
    seen.add(key);
    offered.push(entry);
  }
  return offered;
}

async function withAmounts(entries: readonly SignedRelease[]): Promise<PendingRelease[]> {
  const client = getStreamClient();
  return Promise.all(
    entries.map(async (entry) => {
      const releasable = await client.readContract({ ...ledger(), functionName: "releasable", args: [entry.payees, ZERO_HASH, CURRENCY_ETH, entry.authorization.payee] });
      return { ...entry, releasable: entry.authorization.amount === ALL_RELEASABLE ? releasable : entry.authorization.amount };
    })
  );
}

/**
 * Stored releases anyone can send now, for one vault (its payee list): every
 * file is checked; then one per signer and nonce, in log order.
 */
export async function findSignedReleases(payees: readonly Payee[]): Promise<ReleaseList> {
  if (!getStreamInstance().signedReleases) return { releases: [], cut: false };
  const wallet = vaultAddress(payees);
  const { entries, cut } = await readReleaseFiles((entry) => isAddressEqual(entry.authorization.wallet, wallet));
  return { releases: await withAmounts(await checkedReleases(entries)), cut };
}

/**
 * The releases this wallet published that anyone can still send: checked as
 * any other (a file merely naming this wallet is not shown), with the time
 * each stops being usable. The wallet can withdraw one by spending its nonce.
 */
export async function findMyReleases(viewer: Address): Promise<ReleaseList> {
  if (!getStreamInstance().signedReleases) return { releases: [], cut: false };
  const { entries, cut } = await readReleaseFiles((entry) => isAddressEqual(entry.authorization.account, viewer));
  return { releases: await withAmounts(await checkedReleases(entries)), cut };
}

/** Withdraws a published release: spends its nonce, so nobody can send it (SplitLedger.revokeNonce). */
export function revokeReleaseRequest(nonce: bigint) {
  return { ...ledger(), functionName: "revokeNonce", args: [nonce] } as const;
}

/** Sends a payee's signed release; anyone may. The money goes to the recipient the payee named. */
export function releaseSignedRequest(release: SignedRelease) {
  return {
    ...ledger(),
    functionName: "releaseWithAuthorization",
    args: [release.payees, ZERO_HASH, release.authorization, release.signature],
  } as const;
}
