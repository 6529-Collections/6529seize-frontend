import { hashTypedData, isAddress, isAddressEqual, zeroAddress, type Address, type Hex } from "viem";

import { accountsAbi, consolidationAdapterAbi } from "./abis";
import { chainDeadline } from "./chainTime";
import { getStreamClient } from "./client";
import type { SigningIo } from "./create";
import { assertSignedBy, CreateRunError, sendWithKeptSignature } from "./createErrors";
import { accountsDomain, walletProof } from "./independent";
import { getStreamInstance } from "./instances";
import { streamTx } from "./streamTx";

/**
 * An artist account on 6529 Stream (Accounts): its root wallet, payout address
 * and profile, the wallets that count as its own, and a change waiting to take
 * effect. Same names and shapes as the SDK (`ArtistIdentity`,
 * `PendingIdentityChange`, `identityChangeTypedData`, `stageIdentityChange`,
 * `executeIdentityChange`, `cancelIdentityChange`).
 *
 * An account's own change (a new payout address, root or profile) is signed by
 * a wallet of the account, waits 2 days, and is then applied by anyone. Any
 * wallet of the account can cancel it before then.
 */
export interface ArtistIdentity {
  readonly root: Address;
  readonly payout: Address;
  readonly profileId: Hex;
  readonly profileDocHash: Hex;
}

export interface PendingIdentityChange {
  /** "own": staged by the account itself. "replacement": the network replaces the root. */
  readonly kind: "own" | "replacement";
  readonly next: ArtistIdentity;
  /** Unix seconds from which anyone may apply it. */
  readonly executableAt: number;
  /** When a wallet of the account contested a replacement (Unix seconds), or 0. */
  readonly contestedAt: number;
}

export interface ArtistAccount {
  readonly artistId: bigint;
  readonly identity: ArtistIdentity;
  /** Unix seconds until which the account is frozen, or 0. */
  readonly frozenUntil: number;
  /** Whether the connected wallet is the root or a wallet consolidated with it (6529 delegation). */
  readonly viewerIsWallet: boolean;
  /**
   * Whether the connected wallet may cancel a pending change, or contest a
   * network replacement: the root, or a wallet consolidated with it, checked
   * directly as `cancelChange` does. While a replacement is pending,
   * `isWallet` answers false for everyone, so it cannot decide this.
   */
  readonly viewerCanCancel: boolean;
  readonly pending: PendingIdentityChange | null;
}

const accounts = () => ({ address: getStreamInstance().addresses.accounts, abi: accountsAbi }) as const;

/**
 * The account a wallet belongs to, or null when it has none. With `root`, it
 * returns the account rooted at that wallet instead, so a wallet consolidated
 * with the root can act for the account. `artistIdOf` does not resolve such a
 * wallet.
 */
export async function readArtistAccount(viewer: Address, root?: Address): Promise<ArtistAccount | null> {
  const client = getStreamClient();
  const artistId = await client.readContract({ ...accounts(), functionName: "artistIdOf", args: [root ?? viewer] });
  if (artistId === 0n) return null;
  const [[identity, frozenUntil], viewerIsWallet, pending] = await Promise.all([
    client.readContract({ ...accounts(), functionName: "artist", args: [artistId] }),
    client.readContract({ ...accounts(), functionName: "isWallet", args: [artistId, viewer] }),
    client.readContract({ ...accounts(), functionName: "pendingChange", args: [artistId] }),
  ]);
  const adapter = getStreamInstance().addresses.consolidationAdapter;
  const viewerCanCancel =
    isAddressEqual(identity.root, viewer) ||
    (!!adapter &&
      (await client.readContract({ address: adapter, abi: consolidationAdapterAbi, functionName: "isConsolidated", args: [identity.root, viewer] })));
  return {
    viewerCanCancel,
    artistId,
    identity: { root: identity.root, payout: identity.payout, profileId: identity.profileId, profileDocHash: identity.profileDocHash },
    frozenUntil,
    viewerIsWallet,
    pending:
      pending.kind === 0
        ? null
        : {
            kind: pending.kind === 1 ? "own" : "replacement",
            next: pending.next,
            executableAt: pending.executableAt,
            contestedAt: pending.contestedAt,
          },
  };
}

/** Whether a wallet counts as a wallet of an account: its root, or a wallet consolidated with the root. */
export function readIsAccountWallet(artistId: bigint, wallet: Address): Promise<boolean> {
  return getStreamClient().readContract({ ...accounts(), functionName: "isWallet", args: [artistId, wallet] });
}

/** `IdentityChange` in the Accounts domain. */
export function identityChangeTypedData(change: { readonly artistId: bigint; readonly next: ArtistIdentity; readonly nonce: bigint; readonly deadline: bigint }) {
  return {
    domain: accountsDomain(),
    types: {
      IdentityChange: [
        { name: "artistId", type: "uint256" },
        { name: "root", type: "address" },
        { name: "payout", type: "address" },
        { name: "profileId", type: "bytes32" },
        { name: "profileDocHash", type: "bytes32" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint64" },
      ],
    },
    primaryType: "IdentityChange",
    message: {
      artistId: change.artistId,
      root: change.next.root,
      payout: change.next.payout,
      profileId: change.next.profileId,
      profileDocHash: change.next.profileDocHash,
      nonce: change.nonce,
      deadline: change.deadline,
    },
  } as const;
}

/** A signed change kept after a failed send, so "Continue" does not ask the wallet again. */
export interface IdentityChangeHolder {
  heldChange?: {
    readonly artistId: bigint;
    readonly next: ArtistIdentity;
    readonly nonce: bigint;
    readonly deadline: bigint;
    readonly account: Address;
    readonly signature: Hex;
  };
}

/**
 * Stages a new payout address for the account. Everything signed comes from
 * what the page showed: `shown` is the identity as displayed, and only the
 * payout address changes, so a wrong RPC answer cannot slip another root or
 * profile into the signature. Refused before signing when the account's
 * identity on chain is not the one shown, the address is not allowed as a
 * payout address, or the connected wallet is not a wallet of the account.
 */
export async function stagePayoutChange(args: {
  readonly artistId: bigint;
  readonly shown: ArtistIdentity;
  readonly payout: Address;
  readonly io: SigningIo;
  readonly keep?: IdentityChangeHolder | undefined;
}): Promise<boolean> {
  const { artistId, shown, payout, io, keep } = args;
  if (!isAddress(payout) || isAddressEqual(payout, zeroAddress)) throw new CreateRunError("invalidPayout", "not an address");
  const client = getStreamClient();
  const [[current], isWallet, allowed, pending] = await Promise.all([
    client.readContract({ ...accounts(), functionName: "artist", args: [artistId] }),
    client.readContract({ ...accounts(), functionName: "isWallet", args: [artistId, io.account] }),
    client.readContract({ ...accounts(), functionName: "isPayoutAllowed", args: [payout] }),
    client.readContract({ ...accounts(), functionName: "pendingChange", args: [artistId] }),
  ]);
  if (!isWallet) throw new CreateRunError("wrongAccount", "this wallet is not a wallet of the account");
  if (!allowed) throw new CreateRunError("invalidPayout", "the network does not allow this payout address");
  if (pending.kind !== 0) throw new CreateRunError("changePending", "a change is already waiting");
  const unchanged =
    isAddressEqual(current.root, shown.root) &&
    isAddressEqual(current.payout, shown.payout) &&
    current.profileId === shown.profileId &&
    current.profileDocHash === shown.profileDocHash;
  if (!unchanged) throw new CreateRunError("accountChanged", "the account changed since this page loaded");
  if (isAddressEqual(shown.payout, payout)) return false;
  const next: ArtistIdentity = { ...shown, payout };
  let held = keep?.heldChange;
  // Reused only for this account, wallet and new identity, while its deadline is over 300 s past the latest block.
  const block = await client.getBlock({ blockTag: "latest" });
  const reusable =
    !!held &&
    held.artistId === artistId &&
    isAddressEqual(held.account, io.account) &&
    isAddressEqual(held.next.root, next.root) &&
    isAddressEqual(held.next.payout, next.payout) &&
    held.next.profileId === next.profileId &&
    held.next.profileDocHash === next.profileDocHash &&
    held.deadline > block.timestamp + 300n;
  if (!held || !reusable) {
    // The nonce is the account's counter. A wrong one makes the change fail; it cannot change what is signed for.
    const nonce = await client.readContract({ ...accounts(), functionName: "changeNonce", args: [artistId] });
    const deadline = await chainDeadline(3_600);
    const typedData = identityChangeTypedData({ artistId, next, nonce, deadline });
    const onChain = await client.readContract({ ...accounts(), functionName: "changeDigest", args: [artistId, next, nonce, deadline] });
    if (onChain !== hashTypedData(typedData)) throw new CreateRunError("digestMismatch", "Accounts computes another digest for this change");
    const signature = await io.signTypedData(typedData);
    await assertSignedBy({ ...typedData, signature } as never, io.account);
    held = { artistId, next, nonce, deadline, account: io.account, signature };
    if (keep) keep.heldChange = held;
  }
  const signed = held;
  await sendWithKeptSignature(
    () =>
      io.send(
        streamTx({
          ...accounts(),
          functionName: "stageChange",
          args: [artistId, signed.next, signed.deadline, walletProof(signed.account, signed.signature)],
        })
      ),
    () => delete keep?.heldChange
  );
  if (keep) delete keep.heldChange;
  return true;
}

/** Applies an account's due change; anyone may, from its `executableAt`. */
export function executeChangeRequest(artistId: bigint) {
  return streamTx({ ...accounts(), functionName: "executeChange", args: [artistId] });
}

/** A wallet of the account cancels its own pending change, or contests a replacement. */
export function cancelChangeRequest(artistId: bigint) {
  return streamTx({ ...accounts(), functionName: "cancelChange", args: [artistId] });
}
