import {
  decodeAbiParameters,
  encodeAbiParameters,
  getAbiItem,
  isAddressEqual,
  keccak256,
  recoverTypedDataAddress,
  toBytes,
  type Address,
  type Hex,
} from "viem";

import { contentStoreAbi } from "./abis";
import { getStreamClient } from "./client";
import { CreateRunError } from "./createErrors";
import { consentTypedData, walletProof } from "./independent";
import { getStreamInstance } from "./instances";
import { itemHashOf, type PackageItem } from "./item";
import { scanLogs } from "./reads";

/**
 * Collaborators on an Independent Stream work. The registry needs one consent
 * per collaborator, in party order, in the start request: each an Accounts
 * `Consent(subject = the token contract, what = independentConsent(itemHash,
 * royaltyRate))` signed by that collaborator. Same rule and names as the SDK
 * (`independentConsent`, `signIndependentConsent`).
 *
 * A signature is not a transaction, so the pages pass it on as a small public
 * consent file (TEST-PAGE CONVENTION, NOT PROTOCOL). Every file is untrusted:
 * a consent is used only if it recovers to the collaborator it names, for this
 * token, item and rate.
 */
export const CONSENT_FILE_MIME = "application/vnd.6529.stream-consent";

export const CONSENT_FILE_PARAMS = [{ type: "address" }, { type: "bytes32" }, { type: "uint24" }, { type: "address" }, { type: "bytes" }] as const;

/** `Core.independentConsent`: what a collaborator consents to, the item at its royalty rate (r10 on). */
export function independentConsentWhat(itemHash: Hex, royaltyRate: number): Hex {
  const label = getStreamInstance().naming.independentConsentLabel;
  if (!label) throw new CreateRunError("failed", "this instance does not take Independent collaborators on these pages");
  return keccak256(
    encodeAbiParameters([{ type: "bytes32" }, { type: "bytes32" }, { type: "uint24" }], [keccak256(toBytes(label)), itemHash, royaltyRate])
  );
}

/** The collaborators of an item: every party after the lead, in party order. */
export function collaboratorsOf(item: PackageItem): Address[] {
  return item.parties.slice(1).map((party) => party.account);
}

const MANIFEST_REGISTERED = getAbiItem({ abi: contentStoreAbi, name: "ManifestRegistered" });

/** A collaborator's stored consent for this token, item and rate, checked; the wallet proof the start carries, or null. */
export async function findConsent(args: {
  readonly token: Address;
  readonly itemHash: Hex;
  readonly royaltyRate: number;
  readonly collaborator: Address;
}): Promise<Hex | null> {
  const all = await consentsFor(args.token, args.itemHash, args.royaltyRate);
  return all.get(args.collaborator.toLowerCase()) ?? null;
}

/** Every valid stored consent for a token, item and rate, by collaborator (lowercase). */
async function consentsFor(token: Address, itemHash: Hex, royaltyRate: number): Promise<Map<string, Hex>> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const manifests = await scanLogs({ address: instance.addresses.contentStore, event: MANIFEST_REGISTERED });
  const files = manifests.filter((log) => log.args.mimeType === CONSENT_FILE_MIME && log.args.length <= 1_024n);
  const what = independentConsentWhat(itemHash, royaltyRate);
  const found = new Map<string, Hex>();
  await Promise.all(
    files.map(async (log) => {
      const data = await client
        .readContract({ address: instance.addresses.contentStore, abi: contentStoreAbi, functionName: "read", args: [log.args.fileId, 0n, log.args.length] })
        .catch(() => null);
      if (!data) return;
      try {
        const [fileToken, fileItem, fileRate, collaborator, signature] = decodeAbiParameters(CONSENT_FILE_PARAMS, data);
        if (!isAddressEqual(fileToken, token) || fileItem !== itemHash || fileRate !== royaltyRate) return;
        const signer = await recoverTypedDataAddress({ ...consentTypedData(what, token), signature } as never);
        if (isAddressEqual(signer, collaborator)) found.set(collaborator.toLowerCase(), walletProof(collaborator, signature));
      } catch {
        // A file that does not decode or verify is skipped.
      }
    })
  );
  return found;
}

/**
 * The consents a start of this item needs, in party order, or which
 * collaborators are still missing. An item by one artist needs none.
 */
export async function gatherConsents(token: Address, item: PackageItem, royaltyRate: number): Promise<{ consents: Hex[]; missing: Address[] }> {
  const collaborators = collaboratorsOf(item);
  if (collaborators.length === 0) return { consents: [], missing: [] };
  const found = await consentsFor(token, itemHashOf(item), royaltyRate);
  const missing = collaborators.filter((account) => !found.has(account.toLowerCase()));
  const consents = missing.length === 0 ? collaborators.map((account) => found.get(account.toLowerCase())!) : [];
  return { consents, missing };
}
