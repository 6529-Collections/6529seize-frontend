import { useAuth } from "@/components/auth/Auth";
import { useDropForgeMintingConfig } from "@/components/drop-forge/drop-forge-config";
import { MEMES_CONTRACT } from "@/constants/constants";
import {
  formatClaimCost,
  formatClaimStatus,
  formatEditionSize,
} from "@/helpers/manifold-display-helpers";
import { useDropForgeManifoldClaim } from "@/hooks/useDropForgeManifoldClaim";
import { useNftBalance } from "@/hooks/useNftBalance";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { faLayerGroup } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Tooltip } from "react-tooltip";
import NowMintingStatsItem from "./NowMintingStatsItem";

interface NowMintingStatsGridProps {
  readonly nftId: number;
  readonly floorPrice: number;
}

export default function NowMintingStatsGrid({
  nftId,
  floorPrice,
}: NowMintingStatsGridProps) {
  const locale = useBrowserLocale();
  const { claim: manifoldClaim, isError } = useDropForgeManifoldClaim(nftId);
  const { contract } = useDropForgeMintingConfig();
  const status = manifoldClaim?.status;

  const { connectedProfile } = useAuth();
  const { balance, isLoading: isBalanceLoading } = useNftBalance({
    consolidationKey: connectedProfile?.consolidation_key ?? null,
    contract: contract ?? MEMES_CONTRACT,
    tokenId: nftId,
  });

  const statusLabel = isError
    ? t(locale, "home.nowMinting.stats.unavailable")
    : manifoldClaim && formatClaimStatus(manifoldClaim, locale);
  const claimStatusTone = manifoldClaim?.isDropComplete ? "ended" : status;
  const statusTone = isError ? undefined : claimStatusTone;

  const editionSize = isError
    ? t(locale, "home.nowMinting.stats.unavailable")
    : manifoldClaim &&
      formatEditionSize(manifoldClaim, locale).replace(" / ", "/");
  const mintPrice = isError
    ? t(locale, "home.nowMinting.stats.unavailable")
    : manifoldClaim && formatClaimCost(manifoldClaim, locale);

  const hasFloor = Number.isFinite(floorPrice) && floorPrice > 0;
  const floor = hasFloor
    ? t(locale, "theMemes.detail.activity.volume.ethValue", {
        value: formatNumber(locale, Number(floorPrice.toFixed(5)), {
          maximumFractionDigits: 5,
        }),
      })
    : t(locale, "theMemes.detail.live.market.unavailable");

  const balanceLabel = formatInteger(locale, balance);
  const balanceTooltip =
    balance > 0
      ? t(locale, "home.nowMinting.stats.balance.seized", {
          count: balanceLabel,
        })
      : t(locale, "home.nowMinting.stats.balance.unseized");
  const showBalance = connectedProfile && !isBalanceLoading;

  const editionValue = (
    <span className="tw-flex tw-items-center tw-gap-2 sm:tw-flex-wrap">
      {editionSize}
      {showBalance && (
        <>
          <span
            data-tooltip-id={`balance-tooltip-${nftId}`}
            className="tw-flex tw-cursor-pointer tw-items-center tw-gap-1 tw-rounded tw-bg-iron-800 tw-p-1.5 tw-font-sans tw-leading-none"
          >
            <FontAwesomeIcon
              icon={faLayerGroup}
              className="tw-size-3 tw-text-iron-400"
            />
            <span className="tw-text-xs tw-font-medium tw-text-iron-300">
              {balanceLabel}
            </span>
          </span>
          <Tooltip
            id={`balance-tooltip-${nftId}`}
            content={balanceTooltip}
            place="top"
            border="1px solid rgba(255, 255, 255, 0.15)"
            style={{
              backgroundColor: "#26272B",
              color: "white",
              padding: "6px 10px",
              fontSize: "12px",
              fontWeight: 600,
              borderRadius: "6px",
              boxShadow: "0 4px 12px rgba(0, 0, 0, 0.5)",
            }}
          />
        </>
      )}
    </span>
  );

  return (
    <div className="tw-grid tw-grid-cols-2 tw-gap-x-8 tw-gap-y-5 sm:tw-grid-cols-[repeat(4,auto)] sm:tw-gap-x-3">
      <NowMintingStatsItem
        appearance="compact"
        compactLabelSize="large"
        label={t(locale, "home.nowMinting.stats.edition")}
        value={editionValue}
      />
      <NowMintingStatsItem
        appearance="compact"
        compactLabelSize="large"
        label={t(locale, "home.nowMinting.stats.status")}
        value={statusLabel ?? "—"}
        status={statusTone}
      />
      <NowMintingStatsItem
        appearance="compact"
        compactLabelSize="large"
        label={t(locale, "home.nowMinting.stats.mintPrice")}
        value={
          <span className="sm:tw-whitespace-normal">{mintPrice ?? "—"}</span>
        }
      />
      <NowMintingStatsItem
        appearance="compact"
        compactLabelSize="large"
        label={t(locale, "home.nowMinting.stats.floor")}
        value={
          <span
            className={`sm:tw-whitespace-normal ${!hasFloor ? "tw-text-iron-500" : ""}`}
          >
            {floor}
          </span>
        }
      />
    </div>
  );
}
