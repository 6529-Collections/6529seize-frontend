import { encodeAbiParameters, hexToBytes, isAddressEqual, type Address, type Hex } from "viem";

import { independentRegistryAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import { toStoredFile } from "./content";
import { storeFile, type SigningIo } from "./create";
import { assertSignedBy, CreateRunError } from "./createErrors";
import { consentTypedData } from "./independent";
import {
  CONSENT_FILE_MIME,
  CONSENT_FILE_PARAMS,
  collaboratorsOf,
  findConsent,
  independentConsentWhat,
} from "./independentConsentRead";
import { getStreamInstance } from "./instances";
import { itemHashOf, type PackageItem } from "./item";

/** A signed consent kept after a failed store, so "Continue" does not ask the wallet again. */
export interface ConsentHolder {
  heldConsent?: { readonly what: Hex; readonly account: Address; readonly signature: Hex };
}

/**
 * A collaborator consents to an approved item at the royalty rate the page
 * showed: checks the approval is at exactly that rate (the rate is not part
 * of the item, and the artist may change it until the mint), signs, checks
 * the signature, and stores it as a public consent file. False when one is
 * stored already.
 */
export async function signIndependentConsent(args: {
  readonly token: Address;
  readonly item: PackageItem;
  /** The rate shown to the collaborator; the consent is for this rate only. */
  readonly royaltyRate: number;
  readonly io: SigningIo;
  readonly keep?: ConsentHolder | undefined;
}): Promise<boolean> {
  const { token, item, io, royaltyRate, keep } = args;
  if (!collaboratorsOf(item).some((account) => isAddressEqual(account, io.account))) {
    throw new CreateRunError("wrongAccount", "this wallet is not a collaborator of this work");
  }
  const itemHash = itemHashOf(item);
  const approval = await getStreamClient().readContract({
    address: getStreamInstance().addresses.independentRegistry,
    abi: independentRegistryAbi,
    functionName: "itemOf",
    args: [token, itemHash],
  });
  if (!approval.approved || approval.used) throw new CreateRunError("notApproved", "the artist has not approved this item, or it was minted");
  if (approval.royaltyRate !== royaltyRate) throw new CreateRunError("rateChanged", "the artist approved this work at another royalty rate");
  const existing = await findConsent({ token, itemHash, royaltyRate, collaborator: io.account });
  if (existing) return false;
  const what = independentConsentWhat(itemHash, royaltyRate);
  const typedData = consentTypedData(what, token);
  const held = keep?.heldConsent;
  const reuse = held?.what === what && isAddressEqual(held.account, io.account);
  const signature = reuse ? held.signature : await io.signTypedData(typedData);
  await assertSignedBy({ ...typedData, signature } as never, io.account);
  if (keep) keep.heldConsent = { what, account: io.account, signature };
  const bytes = hexToBytes(encodeAbiParameters(CONSENT_FILE_PARAMS, [token, itemHash, royaltyRate, io.account, signature]));
  await storeFile(await toStoredFile(bytes, CONSENT_FILE_MIME), io);
  if (keep) delete keep.heldConsent;
  return true;
}

