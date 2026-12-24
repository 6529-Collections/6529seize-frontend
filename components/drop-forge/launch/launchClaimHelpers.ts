import "@/i18n/namespaces/drop-forge";
import { isAddress, type Address, type Hash } from "viem";
import { getClaimSeason } from "@/components/drop-forge/claimTraitsData";
import {
  parseLocalDateTimeToUnixSeconds,
  type LaunchPhaseKey,
} from "@/components/drop-forge/launch/drop-forge-launch-claim-page-client.helpers";
import { NULL_MERKLE } from "@/constants/constants";
import type { MintingClaim } from "@/generated/models/MintingClaim";
import type { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";

export function isMissingRequiredLaunchInfo(claim: MintingClaim): boolean {
  const noImageLocation = !claim.image_location?.trim();
  const noMetadataLocation = !claim.metadata_location?.trim();
  const noSeason = getClaimSeason(claim).trim() === "";
  const noEditionSize = claim.edition_size == null || claim.edition_size <= 0;
  const noAttributes =
    !Array.isArray(claim.attributes) || claim.attributes.length === 0;
  const hasEmptyAttributeValue =
    Array.isArray(claim.attributes) &&
    claim.attributes.some((attribute) => {
      const value = attribute?.value;
      if (value == null) return true;
      if (typeof value === "string") return value.trim().length === 0;
      return false;
    });
  const animationRequiredButMissingLocation =
    !!claim.animation_url?.trim() && !claim.animation_location?.trim();

  return (
    noImageLocation ||
    noMetadataLocation ||
    noSeason ||
    noEditionSize ||
    noAttributes ||
    hasEmptyAttributeValue ||
    animationRequiredButMissingLocation
  );
}

export function getAirdropWritePayload(
  entries: ReadonlyArray<Partial<PhaseAirdrop>>
) {
  const parsedEntries = entries
    .map((entry) => ({
      wallet: (entry.wallet ?? "").trim(),
      amount: Number(entry.amount ?? 0),
    }))
    .filter(
      (entry) =>
        isAddress(entry.wallet) &&
        Number.isInteger(entry.amount) &&
        entry.amount > 0
    );
  if (!parsedEntries.length) return undefined;
  const recipients = parsedEntries.map((entry) => entry.wallet as Address);
  const amounts = parsedEntries.map((entry) => BigInt(entry.amount));
  return {
    recipients,
    amounts,
    airdrop: {
      quantity: amounts.reduce((sum, amount) => sum + amount, 0n).toString(),
      walletCount: new Set(recipients.map((wallet) => wallet.toLowerCase()))
        .size,
    },
  };
}

export type RepricedClaimTransaction = { original: Hash; replacement: Hash };

export function getAirdropReceiptHash(
  submittedHash: Hash,
  receiptHash: Hash | undefined,
  repriced: RepricedClaimTransaction | null
): Hash | undefined {
  if (receiptHash === submittedHash) return receiptHash;
  if (
    repriced?.original === submittedHash &&
    repriced.replacement === receiptHash
  )
    return receiptHash;
  return undefined;
}

export function getPhaseWriteConfig(
  window: { start: string; end: string } | undefined,
  phase: LaunchPhaseKey,
  root: string | null | undefined
):
  | {
      error:
        | "dropForge.feedback.invalidDates"
        | "dropForge.feedback.dateOrder"
        | "dropForge.feedback.missingRoot";
    }
  | { startDate: number; endDate: number; merkleRoot: string } {
  const startDate = parseLocalDateTimeToUnixSeconds(window?.start ?? "");
  const endDate = parseLocalDateTimeToUnixSeconds(window?.end ?? "");
  if (startDate === null || endDate === null) {
    return { error: "dropForge.feedback.invalidDates" };
  }
  if (endDate <= startDate) {
    return { error: "dropForge.feedback.dateOrder" };
  }
  const merkleRoot = phase === "publicphase" ? NULL_MERKLE : root;
  if (!merkleRoot) {
    return { error: "dropForge.feedback.missingRoot" };
  }
  return { startDate, endDate, merkleRoot };
}
