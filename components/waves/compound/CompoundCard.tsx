import {
  LocalizedWaveStreamControlsCompoundV2Market,
  LocalizedWaveStreamControlsCompoundCTokenLabel,
  LocalizedWaveStreamControlsCompoundUnderlyingLabel,
  LocalizedWaveStreamControlsCompoundV3Market,
  LocalizedWaveStreamControlsBaseAsset,
  LocalizedWaveStreamControlsCompoundCometLabel,
  LocalizedWaveStreamControlsCompoundBaseLabel,
  LocalizedWaveStreamControlsCollateralAssets,
  LocalizedWaveStreamControlsCompoundAccount,
  LocalizedWaveStreamControlsCompoundV2Positions,
  LocalizedWaveStreamControlsCompoundV3Positions,
  LocalizedWaveStreamControlsCompoundTransaction,
} from "@/components/localized-static/sitewide-ui/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  formatNumber as formatLocalizedNumber,
  formatPercent as formatLocalizedPercent,
} from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/compound-actions";
import "@/i18n/namespaces/wave-link-previews";
import Link from "next/link";
import type { ReactElement } from "react";

import { LinkPreviewCardLayout } from "../OpenGraphPreview";
import {
  type CompoundAccountResponse,
  type CompoundMarketV2Response,
  type CompoundMarketV3Response,
  type CompoundResponse,
  type CompoundTxResponse,
  isCompoundAccount,
  isCompoundMarket,
  isCompoundResponse,
  isCompoundTx,
} from "./types";

interface CompoundCardProps {
  readonly href: string;
  readonly response: CompoundResponse;
}

const cardContainerClass =
  "tw-min-w-0 tw-[overflow-wrap:anywhere] tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-p-4 tw-flex tw-flex-col tw-gap-y-4";

function formatPercent(locale: SupportedLocale, value?: string): string {
  if (!value) {
    return "-";
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return value;
  }
  return formatLocalizedPercent(locale, numeric, 2);
}

function formatNumber(locale: SupportedLocale, value?: string): string {
  if (!value) {
    return "-";
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return value;
  }
  return formatLocalizedNumber(locale, numeric, {
    maximumFractionDigits: 6,
  });
}

function formatCurrency(locale: SupportedLocale, value?: string): string {
  if (!value) {
    return "-";
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return `$${value}`;
  }
  return formatLocalizedNumber(locale, numeric, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
}

function MarketStatsRow({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  return (
    <dl className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
      <dt className="tw-text-xs tw-uppercase tw-tracking-wide tw-text-iron-400">
        {label}
      </dt>
      <dd className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50">
        {value}
      </dd>
    </dl>
  );
}

function CompoundLink({
  href,
  action,
  locale,
}: {
  readonly href: string;
  readonly action: string;
  readonly locale: SupportedLocale;
}) {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t(locale, "waves.linkPreview.google.newTab", { action })}
      className="tw-inline-flex tw-min-h-6 tw-items-center tw-text-sm tw-font-semibold tw-text-primary-300 hover:tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
    >
      {action}
    </Link>
  );
}

function CompoundLinks({
  locale,
  marketUrl,
  etherscan,
}: {
  readonly locale: SupportedLocale;
  readonly marketUrl?: string | undefined;
  readonly etherscan?: string | undefined;
}) {
  return (
    <div className="tw-flex tw-flex-wrap tw-gap-4">
      {marketUrl && (
        <CompoundLink
          href={marketUrl}
          action={t(locale, "compoundActions.viewOnCompound")}
          locale={locale}
        />
      )}
      {etherscan && (
        <CompoundLink
          href={etherscan}
          action={t(locale, "desktopWalletRequest.explorer")}
          locale={locale}
        />
      )}
    </div>
  );
}

function renderMarketV2(
  response: CompoundMarketV2Response,
  locale: SupportedLocale
) {
  const { metrics, market, links } = response;
  return (
    <div className={cardContainerClass}>
      <div className="tw-flex tw-flex-col tw-gap-y-1">
        <span className="tw-text-xs tw-font-semibold tw-uppercase tw-text-primary-300">
          <LocalizedWaveStreamControlsCompoundV2Market />
        </span>
        <h3 className="tw-text-xl tw-font-semibold tw-text-white">
          {market.symbol}
          <span className="tw-ml-2 tw-text-sm tw-font-normal tw-text-iron-400">
            {market.underlying.symbol}
          </span>
        </h3>
        <div className="tw-flex tw-flex-wrap tw-gap-x-4 tw-text-xs tw-text-iron-400">
          <span>
            <LocalizedWaveStreamControlsCompoundCTokenLabel /> {market.cToken}
          </span>
          <span>
            <LocalizedWaveStreamControlsCompoundUnderlyingLabel />{" "}
            {market.underlying.address}
          </span>
        </div>
      </div>
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-2">
        <MarketStatsRow
          label={t(locale, "compoundActions.supplyApy")}
          value={formatPercent(locale, metrics.supplyApy)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.borrowApy")}
          value={formatPercent(locale, metrics.borrowApy)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.utilization")}
          value={formatPercent(locale, metrics.utilization)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.exchangeRate")}
          value={formatNumber(locale, metrics.exchangeRate)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.tvl", {
            symbol: market.underlying.symbol,
          })}
          value={formatNumber(locale, metrics.tvlUnderlying)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.tvl", { symbol: "USD" })}
          value={formatCurrency(locale, metrics.tvlUsd)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.collateralFactor")}
          value={formatPercent(locale, metrics.collateralFactor)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.reserveFactor")}
          value={formatPercent(locale, metrics.reserveFactor)}
        />
      </div>
      <CompoundLinks
        locale={locale}
        marketUrl={links.marketUrl}
        etherscan={links.etherscan}
      />
    </div>
  );
}

function renderMarketV3(
  response: CompoundMarketV3Response,
  locale: SupportedLocale
) {
  const { metrics, market, links } = response;
  return (
    <div className={cardContainerClass}>
      <div className="tw-flex tw-flex-col tw-gap-y-1">
        <span className="tw-text-xs tw-font-semibold tw-uppercase tw-text-primary-300">
          <LocalizedWaveStreamControlsCompoundV3Market />
        </span>
        <h3 className="tw-text-xl tw-font-semibold tw-text-white">
          {market.base.symbol}
          <span className="tw-ml-2 tw-text-sm tw-font-normal tw-text-iron-400">
            <LocalizedWaveStreamControlsBaseAsset />
          </span>
        </h3>
        <div className="tw-flex tw-flex-wrap tw-gap-x-4 tw-text-xs tw-text-iron-400">
          <span>
            <LocalizedWaveStreamControlsCompoundCometLabel /> {market.comet}
          </span>
          <span>
            <LocalizedWaveStreamControlsCompoundBaseLabel />{" "}
            {market.base.address}
          </span>
        </div>
      </div>
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-2">
        <MarketStatsRow
          label={t(locale, "compoundActions.supplyApy")}
          value={formatPercent(locale, metrics.supplyApy)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.borrowApy")}
          value={formatPercent(locale, metrics.borrowApy)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.utilization")}
          value={formatPercent(locale, metrics.utilization)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.totalSupply", {
            symbol: market.base.symbol,
          })}
          value={formatNumber(locale, metrics.totalSupplyBase)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.totalBorrow", {
            symbol: market.base.symbol,
          })}
          value={formatNumber(locale, metrics.totalBorrowBase)}
        />
        <MarketStatsRow
          label={t(locale, "compoundActions.tvl", { symbol: "USD" })}
          value={formatCurrency(locale, metrics.tvlUsd)}
        />
      </div>
      {market.collaterals.length > 0 && (
        <div className="tw-flex tw-flex-col tw-gap-y-2">
          <span className="tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400">
            <LocalizedWaveStreamControlsCollateralAssets />
          </span>
          <div className="tw-flex tw-flex-wrap tw-gap-3">
            {market.collaterals.map((collateral) => (
              <div
                key={collateral.address}
                className="tw-rounded-lg tw-border tw-border-iron-700 tw-bg-iron-900/60 tw-px-3 tw-py-2"
              >
                <div className="tw-text-sm tw-font-semibold tw-text-iron-100">
                  {collateral.symbol}
                </div>
                <div className="tw-text-xs tw-text-iron-400">
                  {t(locale, "compoundActions.collateralFactorValue", {
                    percent: formatPercent(locale, collateral.collateralFactor),
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <CompoundLinks
        locale={locale}
        marketUrl={links.marketUrl}
        etherscan={links.etherscan}
      />
    </div>
  );
}

function renderAccount(
  response: CompoundAccountResponse,
  locale: SupportedLocale
) {
  const { positions, risk, rewards, address, links } = response;
  const hasV2 = positions.v2.length > 0;
  const hasV3 = positions.v3.length > 0;
  return (
    <div className={cardContainerClass}>
      <div className="tw-flex tw-flex-col tw-gap-y-1">
        <span className="tw-text-xs tw-font-semibold tw-uppercase tw-text-primary-300">
          <LocalizedWaveStreamControlsCompoundAccount />
        </span>
        <h3 className="tw-text-xl tw-font-semibold tw-text-white">{address}</h3>
      </div>
      {risk && (
        <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-3">
          <MarketStatsRow
            label={t(locale, "compoundActions.liquidity")}
            value={formatCurrency(locale, risk.liquidityUsd)}
          />
          <MarketStatsRow
            label={t(locale, "compoundActions.shortfall")}
            value={formatCurrency(locale, risk.shortfallUsd)}
          />
          <MarketStatsRow
            label={t(locale, "compoundActions.health")}
            value={risk.healthLabel ?? "-"}
          />
        </div>
      )}
      {hasV2 && (
        <div className="tw-flex tw-flex-col tw-gap-y-2">
          <h4 className="tw-text-lg tw-font-semibold tw-text-iron-50">
            <LocalizedWaveStreamControlsCompoundV2Positions />
          </h4>
          <div className="tw-flex tw-flex-col tw-gap-2">
            {positions.v2.map((position) => (
              <div
                key={position.cToken}
                className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-iron-700 tw-bg-iron-900/60 tw-p-3"
              >
                <div className="tw-flex tw-justify-between tw-text-sm tw-font-semibold tw-text-iron-100">
                  <span>{position.symbol}</span>
                  <span>
                    {t(locale, "compoundActions.price", {
                      price: formatCurrency(locale, position.usdPrice),
                    })}
                  </span>
                </div>
                <div className="tw-grid tw-grid-cols-1 tw-gap-3 md:tw-grid-cols-3">
                  <MarketStatsRow
                    label={t(locale, "compoundActions.supplied")}
                    value={`${formatNumber(locale, position.supplyUnderlying)} ${position.symbol}`}
                  />
                  <MarketStatsRow
                    label={t(locale, "compoundActions.borrowed")}
                    value={`${formatNumber(locale, position.borrowUnderlying)} ${position.symbol}`}
                  />
                  <MarketStatsRow
                    label={t(locale, "compoundActions.collateralFactor")}
                    value={formatPercent(locale, position.collateralFactor)}
                  />
                  <MarketStatsRow
                    label={t(locale, "compoundActions.supplyApy")}
                    value={formatPercent(locale, position.supplyApy)}
                  />
                  <MarketStatsRow
                    label={t(locale, "compoundActions.borrowApy")}
                    value={formatPercent(locale, position.borrowApy)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {hasV3 && (
        <div className="tw-flex tw-flex-col tw-gap-y-2">
          <h4 className="tw-text-lg tw-font-semibold tw-text-iron-50">
            <LocalizedWaveStreamControlsCompoundV3Positions />
          </h4>
          <div className="tw-flex tw-flex-col tw-gap-2">
            {positions.v3.map((position) => (
              <div
                key={position.comet}
                className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-iron-700 tw-bg-iron-900/60 tw-p-3"
              >
                <div className="tw-flex tw-justify-between tw-text-sm tw-font-semibold tw-text-iron-100">
                  <span>{position.baseSymbol}</span>
                </div>
                <div className="tw-grid tw-grid-cols-1 tw-gap-3 md:tw-grid-cols-3">
                  <MarketStatsRow
                    label={t(locale, "compoundActions.supplied")}
                    value={`${formatNumber(locale, position.supplyBase)} ${position.baseSymbol}`}
                  />
                  <MarketStatsRow
                    label={t(locale, "compoundActions.borrowed")}
                    value={`${formatNumber(locale, position.borrowBase)} ${position.baseSymbol}`}
                  />
                  <MarketStatsRow
                    label={t(locale, "compoundActions.supplyApy")}
                    value={formatPercent(locale, position.supplyApy)}
                  />
                  <MarketStatsRow
                    label={t(locale, "compoundActions.borrowApy")}
                    value={formatPercent(locale, position.borrowApy)}
                  />
                </div>
                {position.collateral.length > 0 && (
                  <div className="tw-flex tw-flex-col tw-gap-y-2">
                    <span className="tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400">
                      {t(locale, "compoundActions.collateral")}
                    </span>
                    <div className="tw-flex tw-flex-wrap tw-gap-3">
                      {position.collateral.map((collateral) => (
                        <div
                          key={`${position.comet}-${collateral.asset}`}
                          className="tw-rounded-lg tw-border tw-border-iron-700 tw-bg-iron-900/80 tw-px-3 tw-py-2"
                        >
                          <div className="tw-text-sm tw-font-semibold tw-text-iron-100">
                            {collateral.asset}
                          </div>
                          <div className="tw-text-xs tw-text-iron-400">
                            {formatNumber(locale, collateral.amount)}
                          </div>
                          <div className="tw-text-xs tw-text-iron-400">
                            {t(
                              locale,
                              "compoundActions.collateralFactorValue",
                              {
                                percent: formatPercent(
                                  locale,
                                  collateral.collateralFactor
                                ),
                              }
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {rewards && (
        <div className="tw-flex tw-flex-wrap tw-gap-4">
          {rewards.v2CompAccrued && (
            <span className="tw-text-sm tw-text-iron-300">
              {t(locale, "compoundActions.accrued", {
                amount: formatNumber(locale, rewards.v2CompAccrued),
              })}
            </span>
          )}
          {rewards.v3Claimable && (
            <span className="tw-text-sm tw-text-iron-300">
              {t(locale, "compoundActions.rewards", {
                amount: formatNumber(locale, rewards.v3Claimable),
              })}
            </span>
          )}
        </div>
      )}
      <CompoundLinks locale={locale} etherscan={links?.etherscan} />
    </div>
  );
}

function transactionStatus(locale: SupportedLocale, status: string): string {
  switch (status) {
    case "success":
      return t(locale, "compoundActions.success");
    case "reverted":
      return t(locale, "compoundActions.reverted");
    case "pending":
      return t(locale, "compoundActions.pending");
    default:
      return status;
  }
}

function renderTx(response: CompoundTxResponse, locale: SupportedLocale) {
  const { summary, status, blockNumber, links, hash } = response;
  return (
    <div className={cardContainerClass}>
      <div className="tw-flex tw-flex-col tw-gap-y-1">
        <span className="tw-text-xs tw-font-semibold tw-uppercase tw-text-primary-300">
          <LocalizedWaveStreamControlsCompoundTransaction />
        </span>
        <h3 className="tw-text-lg tw-font-semibold tw-text-white">{hash}</h3>
      </div>
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-2">
        <MarketStatsRow
          label={t(locale, "compoundActions.status")}
          value={transactionStatus(locale, status)}
        />
        {blockNumber !== undefined && (
          <MarketStatsRow
            label={t(locale, "profileCms.walletGallery.blockNumber")}
            value={blockNumber.toString()}
          />
        )}
        {summary?.action && (
          <MarketStatsRow
            label={t(locale, "nftActivity.action")}
            value={summary.action}
          />
        )}
        {summary?.token && (
          <MarketStatsRow
            label={t(locale, "compoundActions.token")}
            value={summary.token}
          />
        )}
        {summary?.amount && (
          <MarketStatsRow
            label={t(locale, "browserConnector.tx.value")}
            value={formatNumber(locale, summary.amount)}
          />
        )}
        {summary?.market?.symbol && (
          <MarketStatsRow
            label={t(locale, "compoundActions.market")}
            value={summary.market.symbol}
          />
        )}
      </div>
      <CompoundLinks locale={locale} etherscan={links?.etherscan} />
    </div>
  );
}

export default function CompoundCard({ href, response }: CompoundCardProps) {
  const locale = useBrowserLocale();
  let content: ReactElement | null = null;

  if (isCompoundMarket(response)) {
    content =
      response.version === "v2"
        ? renderMarketV2(response, locale)
        : renderMarketV3(response, locale);
  } else if (isCompoundAccount(response)) {
    content = renderAccount(response, locale);
  } else if (isCompoundTx(response)) {
    content = renderTx(response, locale);
  }

  if (!content) {
    return null;
  }

  return <LinkPreviewCardLayout href={href}>{content}</LinkPreviewCardLayout>;
}

export function toCompoundResponse(
  response: unknown
): CompoundResponse | undefined {
  if (!isCompoundResponse(response)) {
    return undefined;
  }
  return response;
}
