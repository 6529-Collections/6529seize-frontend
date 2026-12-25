import { Time } from "@/helpers/time";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/collection-controls";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import type { ManifoldClaim } from "@/hooks/useManifoldClaim";

const WEI_PER_ETH = 1_000_000_000_000_000_000n;

export function formatWeiToEth(
  wei: bigint,
  decimals = 5,
  locale: SupportedLocale = DEFAULT_LOCALE
): string {
  if (wei <= 0n) {
    return "0";
  }
  const scale = BigInt(10) ** BigInt(decimals);
  const roundedScaled = (wei * scale + WEI_PER_ETH / 2n) / WEI_PER_ETH;
  const integerPart = roundedScaled / scale;
  const fractionalPart = roundedScaled % scale;
  const fractionalRaw = fractionalPart.toString().padStart(decimals, "0");
  let trimmedLength = fractionalRaw.length;

  while (
    trimmedLength > 0 &&
    fractionalRaw.codePointAt(trimmedLength - 1) === 48
  ) {
    trimmedLength -= 1;
  }

  const trimmedFractional = fractionalRaw.slice(0, trimmedLength);
  if (!trimmedFractional) {
    return formatDecimalString(locale, integerPart.toString());
  }
  return formatDecimalString(locale, `${integerPart}.${trimmedFractional}`);
}

export function formatEditionSize(
  manifoldClaim: ManifoldClaim,
  locale: SupportedLocale = DEFAULT_LOCALE
): string {
  const total = formatInteger(locale, manifoldClaim.total);
  return manifoldClaim.isDropComplete
    ? total
    : `${total} / ${formatInteger(locale, manifoldClaim.totalMax)}`;
}

const statusMessages = {
  active: "collectionControls.mint.active",
  upcoming: "collectionControls.mint.upcoming",
  ended: "theMemes.mint.phaseCard.ended",
} as const;

export function formatClaimStatus(
  manifoldClaim: ManifoldClaim,
  locale: SupportedLocale = DEFAULT_LOCALE
): string {
  if (manifoldClaim.isDropComplete) {
    return manifoldClaim.remaining > 0
      ? t(locale, statusMessages.ended)
      : t(locale, "home.nowMinting.stats.soldOut");
  }
  if (manifoldClaim.isFinalized && manifoldClaim.nextMemePhase) {
    const now = Time.now();
    if (now.lt(manifoldClaim.nextMemePhase.start)) {
      return t(locale, statusMessages.upcoming);
    }
    if (now.lt(manifoldClaim.nextMemePhase.end)) {
      return t(locale, statusMessages.active);
    }
  }
  return t(locale, statusMessages[manifoldClaim.status]);
}

export function formatClaimCost(
  manifoldClaim: ManifoldClaim,
  locale: SupportedLocale = DEFAULT_LOCALE
): string {
  const costWei = manifoldClaim.costWei ?? 0n;
  return costWei > 0n
    ? t(locale, "theMemes.detail.activity.volume.ethValue", {
        value: formatWeiToEth(costWei, 5, locale),
      })
    : t(locale, "theMemes.detail.live.market.unavailable");
}

export function formatMintPhaseName(
  locale: SupportedLocale,
  name: string
): string {
  if (name === "Allowlist")
    return t(locale, "collectionControls.mint.allowlist");
  if (name === "Public Phase")
    return t(locale, "collectionControls.mint.public");
  const phase = /^Phase (\d+) \(Allowlist\)$/.exec(name)?.[1];
  return phase === undefined
    ? name
    : t(locale, "collectionControls.mint.allowlistPhase", { number: phase });
}
