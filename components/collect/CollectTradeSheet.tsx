"use client";

import {
  collectDisclosureOpenClassName,
  CollectDisclosureSummary,
} from "./CollectReviewPrimitives";
import { ApiMarketKind } from "@/generated/models/ApiMarketKind";
import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";

import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/collect";
import { t } from "@/i18n/messages";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import CollectPurchaseSummary from "./CollectPurchaseSummary";
import CollectOrderSummary from "./CollectOrderSummary";
import CollectReviewRecipient from "./CollectReviewRecipient";
import CollectReviewChangeDetails from "./CollectReviewChangeDetails";
import CollectTransactionReceipt from "./CollectTransactionReceipt";
import CollectSubmittedNotice from "./CollectSubmittedNotice";
import {
  hasCollectKnownApproval,
  isCollectReceiptOperation,
  type CollectKnownTransactionPurpose,
} from "./collect-receipt.helpers";
import styles from "./CollectTradeSheet.module.css";
import type { MarketReviewChangeNotice } from "./market-review-change-description";
import type {
  CollectReviewFact,
  CollectTradeReview,
  CollectTradeStage,
} from "./collect.types";

export type CollectTradePresentation = "dialog" | "contents";
interface CollectTradeSheetProps {
  readonly open: boolean;
  readonly review: CollectTradeReview | null;
  readonly stage: CollectTradeStage;
  readonly title?: string | undefined;
  readonly form?: ReactNode;
  readonly recoveryAction?: ReactNode;
  readonly message?: string | undefined;
  readonly knownTransactionHash?: string | undefined;
  readonly knownTransactionPurpose?: CollectKnownTransactionPurpose | undefined;
  readonly reviewChangeNotice?: MarketReviewChangeNotice | undefined;
  readonly onClose: () => void;
  readonly onRefresh: () => void | Promise<void>;
  readonly onConfirm: (reviewId: string, revision: string) => Promise<void>;
  readonly presentation?: CollectTradePresentation;
  readonly compact?: boolean;
  readonly orderChooser?: boolean;
  readonly recipientEditor?:
    | {
        readonly profile: ApiIdentity | null;
        readonly payingWallet: string;
        readonly disabled: boolean;
        readonly onApply: (
          address: string,
          acknowledgeExternal: boolean
        ) => Promise<boolean>;
      }
    | undefined;
}
export function CollectTradeDialog({
  open,
  title,
  onClose,
  children,
  fixedHeight,
}: Pick<CollectTradeSheetProps, "open" | "title" | "onClose"> & {
  readonly children: ReactNode;
  readonly fixedHeight?: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <MobileWrapperDialog
      title={title ?? t(locale, "collect.trade.title")}
      isOpen={open}
      onClose={onClose}
      tabletModal
      fixedHeight={fixedHeight}
      surfaceClassName={`tw-text-pretty tw-bg-iron-950 ${fixedHeight ? (styles["orderSheet"] ?? "") : ""}`}
      fitVisualViewport
      hideOnDesktopHover={false}
      enableDragToClose={false}
      maxWidthClass="md:tw-max-w-xl"
      headerClassName="!tw-px-5 tw-pb-4 md:!tw-px-7"
      focusTitleOnOpen
      showScrollbar
    >
      <div data-collect-dialog-content>{children}</div>
    </MobileWrapperDialog>
  );
}
function Facts({ facts }: { readonly facts: readonly CollectReviewFact[] }) {
  return (
    <dl className="tw-m-0 tw-space-y-3">
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-5 tw-gap-y-1"
        >
          <dt className="tw-text-[13px] tw-font-normal tw-leading-5 tw-text-iron-400">
            {fact.label}
          </dt>
          <dd className="tw-m-0 tw-max-w-full tw-text-right tw-text-sm tw-font-normal tw-tabular-nums tw-leading-5 tw-text-iron-100 [overflow-wrap:anywhere]">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function TradeReceipt({
  operation,
  review,
  knownTransactionHash,
  onClose,
}: {
  readonly operation: ApiMarketOperation;
  readonly review: CollectTradeReview;
  readonly knownTransactionHash: string | undefined;
  readonly onClose: () => void;
}) {
  const nftRecipient =
    operation.kind === ApiMarketKind.Buy
      ? (operation.nft_recipient ?? operation.recipient)
      : operation.nft_recipient;
  const names: Record<string, string> = {};
  if (review.purchase?.payerName)
    names[operation.wallet.toLowerCase()] = review.purchase.payerName;
  if (review.purchase?.recipientName)
    names[review.purchase.recipientAddress.toLowerCase()] =
      review.purchase.recipientName;
  if (review.orderReview?.walletName)
    names[operation.wallet.toLowerCase()] = review.orderReview.walletName;
  return (
    <CollectTransactionReceipt
      operation={operation}
      knownTransactionHash={knownTransactionHash}
      onClose={onClose}
      walletNames={names}
      artworks={[
        {
          assetKey: operation.asset_key,
          title: review.title,
          media: review.media,
          quantity: operation.quantity,
          orderHash: operation.order_hash ?? operation.order?.order_hash,
          recipients:
            nftRecipient &&
            (operation.kind === ApiMarketKind.Buy ||
              operation.kind === ApiMarketKind.Accept ||
              (operation.kind === ApiMarketKind.Offer &&
                operation.state.toString() === "CONFIRMED"))
              ? [{ address: nftRecipient, quantity: operation.quantity }]
              : [],
        },
      ]}
    />
  );
}
function pendingReceipt(
  operation: ApiMarketOperation,
  knownTransactionHash: string | undefined
) {
  return (
    ["SUBMITTED", "MINED"].includes(operation.state) ||
    Boolean(
      knownTransactionHash &&
      !["CONFIRMED", "LIVE", "CANCELLED"].includes(operation.state)
    )
  );
}
/** Execution refreshes and compares terms before any wallet request. */
export default function CollectTradeSheet(props: CollectTradeSheetProps) {
  const locale = useBrowserLocale();
  const [confirming, setConfirming] = useState(false);
  const [localError, setLocalError] = useState(false);
  const inFlight = useRef(false);
  const editingRecipient = useRef<string | null>(null);
  const recipientHost = useRef<HTMLDivElement>(null);
  const { review } = props;
  const recipientScope = JSON.stringify([
    review?.id,
    props.recipientEditor?.profile?.id,
    props.recipientEditor?.payingWallet.toLowerCase(),
  ]);
  const [recipientEditing, setRecipientEditing] = useState({
    scope: recipientScope,
    open: false,
  });
  if (recipientEditing.scope !== recipientScope) {
    setRecipientEditing({ scope: recipientScope, open: false });
  }
  useLayoutEffect(() => {
    editingRecipient.current = null;
  }, [recipientScope]);
  const canConfirm =
    review !== null &&
    props.stage === "review" &&
    !review.disabledReason &&
    !confirming &&
    !(recipientEditing.scope === recipientScope && recipientEditing.open);
  const confirm = async () => {
    if (
      !canConfirm ||
      inFlight.current ||
      editingRecipient.current === recipientScope
    )
      return;
    inFlight.current = true;
    setConfirming(true);
    setLocalError(false);
    try {
      await props.onConfirm(review.id, review.revision);
    } catch {
      setLocalError(true);
    } finally {
      inFlight.current = false;
      setConfirming(false);
    }
  };
  const message =
    props.message ??
    (localError ? t(locale, "collect.trade.stage.failed") : undefined);
  const showMessage =
    Boolean(message) &&
    !["confirmed", "live"].includes(props.stage) &&
    !(
      props.stage === "reconciling" &&
      message === t(locale, "collect.trade.broadcastUnknown")
    );
  const actionSlot = (
    <div data-collect-trade-status className="tw-space-y-3">
      {review && review.warnings.length > 0 && (
        <ul className="tw-m-0 tw-space-y-2 tw-pl-4 tw-text-[13px] tw-leading-5 tw-text-iron-300">
          {review.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      {review?.disabledReason && (
        <p className="tw-m-0 tw-text-[13px] tw-leading-5 tw-text-iron-300">
          {review.disabledReason}
        </p>
      )}
      {props.stage !== "review" && (
        <div
          role="status"
          className="tw-rounded-lg tw-bg-iron-900 tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-leading-5"
        >
          {t(locale, `collect.trade.stage.${props.stage}`)}
        </div>
      )}
      {review?.operation &&
        hasCollectKnownApproval(
          review.operation,
          props.knownTransactionHash,
          props.knownTransactionPurpose
        ) && <CollectSubmittedNotice approval />}
      {showMessage && (
        <p
          role="alert"
          className="tw-m-0 tw-text-[13px] tw-leading-5 tw-text-iron-300"
        >
          {message}
        </p>
      )}
      {showMessage && props.reviewChangeNotice && (
        <CollectReviewChangeDetails notice={props.reviewChangeNotice} />
      )}
      {review && props.stage === "review" && (
        <Button
          variant="action"
          size="lg"
          fullWidth
          disabled={!canConfirm}
          loading={confirming}
          className="tw-min-h-12 tw-text-sm tw-font-medium"
          onClick={() => {
            void confirm();
          }}
        >
          {t(locale, "collect.trade.continue")}
        </Button>
      )}
      {props.compact &&
        review &&
        (props.stage === "review" || props.stage === "confirmed") && (
          <Button
            variant="secondary"
            size="sm"
            className="tw-min-h-11 tw-text-[13px] tw-font-normal"
            disabled={confirming}
            onClick={props.onClose}
          >
            {t(
              locale,
              props.stage === "confirmed"
                ? "collect.buy.doneDelivery"
                : `collect.review.edit.${review.action}`
            )}
          </Button>
        )}
      {props.recoveryAction}
    </div>
  );
  const renderReview = () => {
    if (!review)
      return (
        <>
          {props.form}
          {actionSlot}
        </>
      );
    if (
      review.operation &&
      isCollectReceiptOperation(
        review.operation,
        props.knownTransactionHash,
        props.knownTransactionPurpose
      )
    ) {
      return (
        <TradeReceipt
          operation={review.operation}
          review={review}
          knownTransactionHash={props.knownTransactionHash}
          onClose={props.onClose}
        />
      );
    }
    if (review.purchase)
      return (
        <CollectPurchaseSummary
          purchase={review.purchase}
          title={review.title}
          media={review.media}
          actionSlot={actionSlot}
          deliverySlot={
            props.recipientEditor && (
              <div ref={recipientHost}>
                <CollectReviewRecipient
                  key={recipientScope}
                  address={review.purchase.recipientAddress}
                  name={review.purchase.recipientName}
                  recipientInProfile={review.purchase.recipientInProfile}
                  profile={props.recipientEditor.profile}
                  payingWallet={props.recipientEditor.payingWallet}
                  disabled={
                    props.recipientEditor.disabled ||
                    props.stage !== "review" ||
                    confirming
                  }
                  onEditingChange={(open) => {
                    editingRecipient.current = open ? recipientScope : null;
                    setRecipientEditing({ scope: recipientScope, open });
                  }}
                  onApply={async (address, acknowledgeExternal) => {
                    if (inFlight.current || !props.recipientEditor)
                      return false;
                    const updated = await props.recipientEditor.onApply(
                      address,
                      acknowledgeExternal
                    );
                    if (updated) {
                      requestAnimationFrame(() => {
                        recipientHost.current
                          ?.querySelector<HTMLButtonElement>(
                            "button[aria-expanded]"
                          )
                          ?.focus({ preventScroll: true });
                      });
                    }
                    return updated;
                  }}
                />
              </div>
            )
          }
        />
      );
    if (review.orderReview)
      return <CollectOrderSummary review={review} actionSlot={actionSlot} />;
    return (
      <>
        {!props.compact && (
          <div className="tw-flex tw-items-center tw-gap-3">
            {review.media !== null && review.media !== undefined && (
              <div className="tw-relative tw-flex tw-size-16 tw-shrink-0 tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-lg tw-bg-iron-900 [&_img]:tw-max-h-full [&_img]:tw-object-contain">
                {review.media}
              </div>
            )}
            <div className="tw-min-w-0">
              <h2 className="tw-m-0 tw-break-words tw-text-lg tw-font-semibold tw-leading-6 tw-tracking-tight">
                {review.title}
              </h2>
              <p className="tw-mb-0 tw-mt-1 tw-text-xs tw-text-iron-400">
                {t(locale, `collect.action.${review.action}`)}
              </p>
            </div>
          </div>
        )}
        <Facts facts={review.facts} />
        <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-5">
          <p className="tw-m-0 tw-text-sm tw-text-iron-300">
            {t(locale, `collect.review.total.${review.action}`)}
          </p>
          <p className="tw-m-0 tw-text-2xl tw-font-medium tw-tabular-nums tw-tracking-tight">
            {review.totalLabel}
          </p>
        </div>
        {(review.action === "list" || review.action === "offer") && (
          <p className="tw-m-0 tw-text-[13px] tw-leading-5 tw-text-iron-400">
            {t(locale, "collect.trade.orderWarning")}
          </p>
        )}
        {review.action === "cancel" && (
          <p className="tw-m-0 tw-text-[13px] tw-leading-5 tw-text-iron-400">
            {t(locale, "collect.trade.cancelWarning")}
          </p>
        )}
        {actionSlot}
        {review.technicalFacts.length > 0 && (
          <details
            className={`tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-2 ${collectDisclosureOpenClassName}`}
          >
            <CollectDisclosureSummary className="tw-cursor-pointer tw-rounded tw-py-3 tw-text-sm tw-font-medium tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
              {t(locale, "collect.trade.details")}
            </CollectDisclosureSummary>
            <div className="tw-py-3">
              <Facts facts={review.technicalFacts} />
            </div>
          </details>
        )}
      </>
    );
  };
  const content = (
    <div
      data-collect-trade-content
      className={`tw-w-full tw-space-y-6 tw-text-iron-100 ${props.compact ? "" : "tw-px-5 md:tw-px-7"}`}
    >
      {renderReview()}
    </div>
  );
  if (props.presentation === "contents") return content;
  let dialogTitle = props.title;
  if (
    review?.operation &&
    isCollectReceiptOperation(
      review.operation,
      props.knownTransactionHash,
      props.knownTransactionPurpose
    )
  ) {
    dialogTitle = t(
      locale,
      pendingReceipt(review.operation, props.knownTransactionHash)
        ? "collect.receipt.dialogProgress"
        : "collect.receipt.dialogReceipt"
    );
  }
  return (
    <CollectTradeDialog
      open={props.open}
      title={dialogTitle}
      onClose={props.onClose}
      fixedHeight={props.orderChooser === true && !review}
    >
      {content}
    </CollectTradeDialog>
  );
}
