import { encodeAbiParameters, hexToBytes, isAddressEqual, type Address } from "viem";

import { independentRegistryAbi } from "./abis";
import { getStreamClient } from "./client";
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

/**
 * A collaborator consents to an approved item at its approved royalty rate:
 * checks the approval, signs, checks the signature recovers to this wallet,
 * and stores it as a public consent file. False when one is stored already.
 */
export async function signIndependentConsent(args: {
  readonly token: Address;
  readonly item: PackageItem;
  readonly io: SigningIo;
}): Promise<boolean> {
  const { token, item, io } = args;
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
  const existing = await findConsent({ token, itemHash, royaltyRate: approval.royaltyRate, collaborator: io.account });
  if (existing) return false;
  const typedData = consentTypedData(independentConsentWhat(itemHash, approval.royaltyRate), token);
  const signature = await io.signTypedData(typedData);
  await assertSignedBy({ ...typedData, signature } as never, io.account);
  const bytes = hexToBytes(
    encodeAbiParameters(CONSENT_FILE_PARAMS, [token, itemHash, approval.royaltyRate, io.account, signature])
  );
  await storeFile(await toStoredFile(bytes, CONSENT_FILE_MIME), io);
  return true;
}

