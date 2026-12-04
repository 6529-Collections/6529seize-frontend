"use client";

import { MEMES_CONTRACT } from "@/constants/constants";
import type { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import type { ReactNode } from "react";
import { formatAirdropCounts } from "./ReviewDistributionPlanTableSubscription.utils";
import type { DistributionAirdropsPhase } from "./ReviewDistributionPlanTableSubscriptionFooterPhaseAirdrops";
import {
  ReviewDistributionPlanTableSubscriptionFooterAlertRow,
  ReviewDistributionPlanTableSubscriptionFooterLoadingRow,
  ReviewDistributionPlanTableSubscriptionFooterModal,
} from "./ReviewDistributionPlanTableSubscriptionFooterModal";

export function DistributionPhaseAirdropsViewerModal(
  props: Readonly<{
    phase: DistributionAirdropsPhase;
    show?: boolean;
    onAfterLeave?: () => void;
    confirmedTokenId: string;
    rows: PhaseAirdrop[];
    isLoading: boolean;
    error: string | null;
    handleClose(): void;
  }>
) {
  const locale = useBrowserLocale();
  const title = t(
    locale,
    props.phase === "artist"
      ? "emma.review.assetArtist"
      : "emma.review.assetTeam"
  );
  let body: ReactNode;

  if (props.isLoading) {
    body = (
      <ReviewDistributionPlanTableSubscriptionFooterLoadingRow>
        {t(locale, "emma.review.loadingAirdrops")}
      </ReviewDistributionPlanTableSubscriptionFooterLoadingRow>
    );
  } else if (props.error) {
    body = (
      <ReviewDistributionPlanTableSubscriptionFooterAlertRow variant="danger">
        {props.error}
      </ReviewDistributionPlanTableSubscriptionFooterAlertRow>
    );
  } else if (props.rows.length === 0) {
    body = (
      <ReviewDistributionPlanTableSubscriptionFooterAlertRow variant="secondary">
        {t(locale, "emma.review.emptyAirdrops")}
      </ReviewDistributionPlanTableSubscriptionFooterAlertRow>
    );
  } else {
    const total = props.rows.reduce((sum, { amount }) => sum + amount, 0);
    const wallets = new Set(
      props.rows.map(({ wallet }) => wallet.toLowerCase())
    ).size;

    body = (
      <>
        <p className="tw-mb-3 tw-text-sm tw-text-iron-400">
          {formatAirdropCounts(locale, wallets, total)}
        </p>
        <section
          tabIndex={props.rows.length > 8 ? 0 : undefined}
          aria-label={title}
          className="tw-max-h-[min(45dvh,22rem)] tw-overflow-y-auto tw-rounded-lg tw-border tw-border-solid tw-border-white/10 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          <table className="tw-w-full tw-border-separate tw-border-spacing-0 tw-text-left tw-text-sm">
            <thead className="tw-sticky tw-top-0 tw-bg-iron-800 tw-text-iron-200">
              <tr>
                <th scope="col" className="tw-px-3 tw-py-2 tw-font-medium">
                  {t(locale, "emma.review.walletColumn")}
                </th>
                <th
                  scope="col"
                  className="tw-px-3 tw-py-2 tw-text-right tw-font-medium"
                >
                  {t(locale, "emma.review.tokenColumn")}
                </th>
              </tr>
            </thead>
            <tbody>
              {props.rows.map(({ wallet, amount }, index) => (
                <tr key={wallet + "-" + index}>
                  <td className="tw-break-all tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/5 tw-px-3 tw-py-2 tw-font-mono tw-text-xs tw-text-iron-200">
                    {wallet}
                  </td>
                  <td className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/5 tw-px-3 tw-py-2 tw-text-right tw-tabular-nums">
                    {formatInteger(locale, amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </>
    );
  }

  return (
    <ReviewDistributionPlanTableSubscriptionFooterModal
      show={props.show ?? true}
      onAfterLeave={props.onAfterLeave}
      title={title}
      description={t(locale, "emma.review.modalContext", {
        contract: formatAddress(MEMES_CONTRACT),
        tokenId: props.confirmedTokenId,
      })}
      onClose={props.handleClose}
      size="lg"
      bodyTestId={props.phase + "-airdrops-viewer-modal"}
    >
      {body}
    </ReviewDistributionPlanTableSubscriptionFooterModal>
  );
}
