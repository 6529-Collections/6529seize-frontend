import {
  artistRegistrationTypedData,
  consentTypedData as sdkConsentTypedData,
  encodeIndependent721Config,
  encodeIndependentEditionsConfig,
  LISTING_STATUS,
  listingSubject as sdkListingSubject,
  PRODUCT,
} from "@6529-collections/stream-sdk";
import { testProfile } from "@6529-collections/stream-sdk/testing";
import { bytesToHex, type Address, type Hex } from "viem";

import { economicsAbi, independentRegistryAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import { CreateRunError } from "./createErrors";
import { getStreamInstance, streamProtocol, streamSigningDomains } from "./instances";

/** IIndependentStreamRegistry.Status ACTIVE (the SDK's `LISTING_STATUS`). */
export const LISTING_ACTIVE = LISTING_STATUS.ACTIVE;

/** Deploy config of an artist's own 1/1 contract: owned by the artist, with the instance's renderer. */
export function independent721Config(args: {
  readonly name: string;
  readonly symbol: string;
  readonly artist: Address;
  /** The artist's account ID (read from Accounts; a new account's is its address). */
  readonly artistId: bigint;
}): Hex {
  const { addresses } = getStreamInstance();
  return encodeIndependent721Config({
    name: args.name,
    symbol: args.symbol,
    workFacts: addresses.workFacts,
    streamDirectory: addresses.streamDirectory,
    artistId: args.artistId,
    owner: args.artist,
    renderer: addresses.renderer,
  });
}

/** Deploy config of the editions contract that partners an artist's 1/1 contract. */
export function independentEditionsConfig(args: {
  readonly name: string;
  readonly symbol: string;
  readonly master: Address;
  readonly artist: Address;
  readonly artistId: bigint;
}): Hex {
  return encodeIndependentEditionsConfig({
    name: args.name,
    symbol: args.symbol,
    master: args.master,
    streamDirectory: getStreamInstance().addresses.streamDirectory,
    artistId: args.artistId,
    owner: args.artist,
  });
}

/** A short ticker from a collection name: letters only, upper case, at most 8. */
export function symbolFromName(name: string): string {
  const letters = name.replace(/[^a-z0-9]/gi, "").toUpperCase();
  return letters.slice(0, 8) || "STREAM";
}

export function randomSalt(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * EIP-712: the account agrees to the identity the Independent Stream module
 * creates for it, with the test profile fields a new account registers with.
 */
export function registrationTypedData(account: Address, deadline: bigint) {
  return artistRegistrationTypedData(streamSigningDomains().accounts, { account, ...testProfile(account), deadline });
}

/**
 * An Accounts `Consent(subject, what)`: by default the listing consent, whose
 * subject is the registry; an Independent collaborator's consent names the
 * token contract as its subject.
 */
export function consentTypedData(what: Hex, subject?: Address) {
  return sdkConsentTypedData(streamSigningDomains().accounts, {
    subject: subject ?? getStreamInstance().addresses.independentRegistry,
    what,
  });
}

/** What a listing consent covers: the contract, its form, its partner, the network's share and a deadline. */
export async function listingSubject(args: {
  readonly token: Address;
  readonly form: number;
  readonly partner: Address;
  readonly deadline: bigint;
}): Promise<{ subject: Hex; feeShare: number }> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const economics = await client.readContract({
    address: instance.addresses.economics,
    abi: economicsAbi,
    functionName: "economics",
    args: [PRODUCT.INDEPENDENT],
  });
  // The subject the artist signs is computed here from what the page shows; the registry's
  // own answer must agree, so a wallet never signs a value only an RPC supplied.
  const subject = sdkListingSubject(streamProtocol(), { ...args, feeShare: economics.feeShare });
  const registrySubject = await client.readContract({
    address: instance.addresses.independentRegistry,
    abi: independentRegistryAbi,
    functionName: "listingSubject",
    args: [args.token, args.form, args.partner, economics.feeShare, args.deadline],
  });
  if (registrySubject !== subject) {
    throw new CreateRunError("digestMismatch", "the registry's listing subject differs from the page's");
  }
  return { subject, feeShare: economics.feeShare };
}

/**
 * Whether a contract is an Independent Stream contract in good standing: its
 * listing in the registry is active. A work page shows only such contracts.
 * Any contract can answer `workOf` and `tokenURI`, so an unlisted one could
 * pose as a Stream work by a real artist.
 */
export async function isListedIndependent(token: Address): Promise<boolean> {
  const listing = await getStreamClient().readContract({
    address: getStreamInstance().addresses.independentRegistry,
    abi: independentRegistryAbi,
    functionName: "listingOf",
    args: [token],
  });
  return listing.status === LISTING_ACTIVE;
}
