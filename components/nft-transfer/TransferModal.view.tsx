import { selectCountKey } from "@/i18n/count-key";
import DesktopWalletTransactionGate from "@/components/desktop/DesktopWalletTransactionGate";
import {
  PaperAirplaneIcon,
  WalletIcon,
  CheckIcon,
  XMarkIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";
import {
  ArtworkRow,
  TransactionLink,
  TransferReceipt,
} from "./TransferReceipt";
import RecipientSelector from "@/components/common/RecipientSelector";
import Button from "@/components/utils/button/Button";

import type { CommunityMemberMinimal } from "@/entities/IProfile";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/transfer";
import "@/i18n/namespaces/collect";
import { t as translate } from "@/i18n/messages";
import {
  faAnglesDown,
  faAnglesUp,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { PublicClient } from "viem";
import type {
  FlowState,
  TxEntry,
  TransferArtwork,
} from "./TransferModal.types";

function computeFlowTitle(
  locale: SupportedLocale,
  total: number,
  successCount: number,
  errorCount: number
) {
  const allSuccess = total > 0 && successCount === total;
  const allFail = total > 0 && errorCount === total;

  if (total === 1 && allSuccess) {
    return {
      label: translate(locale, "transfer.modal.result.singleSuccess"),
      Icon: CheckIcon,
      color: "tw-bg-success/10 tw-text-success",
    };
  }
  if (total === 1 && allFail) {
    return {
      label: translate(locale, "transfer.modal.result.singleFailure"),
      Icon: XMarkIcon,
      color: "tw-bg-error/10 tw-text-error",
    };
  }
  if (total === 1) {
    return {
      label: translate(locale, "transfer.modal.result.singleComplete"),
      Icon: ExclamationTriangleIcon,
      color: "tw-bg-amber-400/10 tw-text-amber-300",
    };
  }
  if (allSuccess) {
    return {
      label: translate(locale, "transfer.modal.result.allSuccess", {
        count: formatInteger(locale, total),
      }),
      Icon: CheckIcon,
      color: "tw-bg-success/10 tw-text-success",
    };
  }
  if (allFail) {
    return {
      label: translate(locale, "transfer.modal.result.allFailure", {
        count: formatInteger(locale, total),
      }),
      Icon: XMarkIcon,
      color: "tw-bg-error/10 tw-text-error",
    };
  }
  return {
    label: translate(locale, "transfer.modal.result.mixed", {
      successCount: formatInteger(locale, successCount),
      errorCount: formatInteger(locale, errorCount),
    }),
    Icon: ExclamationTriangleIcon,
    color: "tw-bg-amber-400/10 tw-text-amber-300",
  };
}

function getHeading(flow: FlowState, txs: TxEntry[], locale: SupportedLocale) {
  const color = "tw-bg-primary-400/10 tw-text-primary-300";
  if (flow === "review")
    return {
      Icon: PaperAirplaneIcon,
      color,
      label: translate(locale, "transfer.modal.reviewTitle"),
    };
  if (anyTxsPending(txs)) {
    const single = txs.length === 1 ? txs[0] : undefined;
    if (single?.state === "awaiting_approval")
      return {
        Icon: WalletIcon,
        color,
        label: translate(locale, "transfer.modal.status.awaitingApproval"),
      };
    if (single?.state === "submitted")
      return {
        Icon: ArrowPathIcon,
        color,
        label: translate(locale, "interface.statusWaitingForConfirmation"),
      };
    return {
      Icon: ArrowPathIcon,
      color,
      label: translate(
        locale,
        selectCountKey(locale, txs.length, {
          one: "transfer.modal.executing.one",
          other: "transfer.modal.executing.many",
        }),
        { count: formatInteger(locale, txs.length) }
      ),
    };
  }
  return computeFlowTitle(
    locale,
    txs.length,
    txs.filter((tx) => tx.state === "success").length,
    txs.filter((tx) => tx.state === "error").length
  );
}

export function FlowTitle({
  flow,
  txs,
  locale,
}: {
  readonly flow: FlowState;
  readonly txs: TxEntry[];
  readonly locale: SupportedLocale;
}) {
  const { Icon, color, label } = getHeading(flow, txs, locale);
  return (
    <span className="tw-flex tw-items-center tw-gap-3">
      <span
        className={`tw-flex tw-size-10 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full ${color}`}
      >
        <Icon
          aria-hidden="true"
          className={
            Icon === ArrowPathIcon
              ? "tw-size-5 motion-safe:tw-animate-spin"
              : "tw-size-5"
          }
        />
      </span>
      <span>{label}</span>
    </span>
  );
}

function getSummaryMessageKey(nftCount: number, itemCount: number) {
  if (nftCount === 1 && itemCount === 1) {
    return "transfer.modal.summary.oneNftOneItem";
  }
  if (nftCount === 1) {
    return "transfer.modal.summary.oneNftManyItems";
  }
  if (itemCount === 1) {
    return "transfer.modal.summary.manyNftsOneItem";
  }
  return "transfer.modal.summary.manyNftsManyItems";
}

function SelectedSummaryList({
  items,
  leftListRef,
  leftHasOverflow,
  leftAtEnd,
  locale,
}: {
  readonly items: TransferArtwork[];
  readonly leftListRef: React.RefObject<HTMLUListElement | null>;
  readonly leftHasOverflow: boolean;
  readonly leftAtEnd: boolean;
  readonly locale: SupportedLocale;
}) {
  const totalUnits = items.reduce((sum, it) => sum + (it.qty || 0), 0);
  const summaryKey = getSummaryMessageKey(items.length, totalUnits);

  return (
    <div>
      <div
        id="transfer-artwork-summary"
        className={
          items.length > 1
            ? "tw-mb-2 tw-text-sm tw-font-semibold tw-text-iron-200"
            : "tw-sr-only"
        }
      >
        {translate(locale, summaryKey, {
          nftCount: formatInteger(locale, items.length),
          itemCount: formatInteger(locale, totalUnits),
        })}
      </div>
      <ul
        ref={leftListRef}
        aria-labelledby="transfer-artwork-summary"
        tabIndex={leftHasOverflow ? 0 : undefined}
        className="tw-m-0 tw-max-h-[max(8rem,28dvh)] tw-list-none tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-iron-700 tw-overflow-y-auto tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-px-3 focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-300 sm:tw-px-4"
      >
        {items.map((item) => (
          <li key={item.key}>
            <ArtworkRow item={item} locale={locale} />
          </li>
        ))}
      </ul>
      {leftHasOverflow && (
        <div className="tw-flex-shrink-0 tw-text-center tw-text-xs tw-opacity-75">
          <FontAwesomeIcon icon={leftAtEnd ? faAnglesUp : faAnglesDown} />{" "}
          {translate(locale, "transfer.modal.scrollForMore")}
        </div>
      )}
    </div>
  );
}

export function HeaderRight({
  flow,
  trxPending,
  onClose,
  locale,
}: {
  readonly flow: FlowState;
  readonly trxPending: boolean;
  readonly onClose: () => void;
  readonly locale: SupportedLocale;
}) {
  return (
    <div className="tw-flex tw-items-center tw-gap-3">
      {(flow === "review" || !trxPending) && (
        <button
          type="button"
          onClick={onClose}
          aria-label={translate(locale, "transfer.modal.closeAriaLabel")}
          className="tw-inline-flex tw-size-10 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-border-white/10 tw-bg-white/5 tw-p-0 tw-text-iron-300 tw-transition-colors hover:tw-border-white/20 hover:tw-bg-white/10 hover:tw-text-white focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-iron-950"
        >
          <FontAwesomeIcon icon={faXmark} className="tw-size-4" />
        </button>
      )}
    </div>
  );
}

export function FooterActions({
  flow,
  canConfirm,
  explorer,
  forwardable = false,
  onCancel,
  onConfirm,
  onClose,
  txs,
  locale,
}: {
  readonly flow: FlowState;
  readonly canConfirm: boolean;
  readonly explorer: string | undefined;
  /** Whether 6529 Desktop's browser-wallet forwarding sends this transfer. */
  readonly forwardable?: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
  readonly txs: TxEntry[];
  readonly locale: SupportedLocale;
}) {
  if (flow === "review") {
    return (
      <div className="tw-flex tw-w-full tw-flex-wrap tw-items-center tw-gap-3">
        <Button
          className="tw-min-h-11 tw-flex-1"
          type="button"
          onClick={onCancel}
          variant="secondary"
          size="md"
        >
          {translate(locale, "transfer.modal.cancel")}
        </Button>
        <DesktopWalletTransactionGate forwardable={forwardable}>
          <Button
            type="button"
            className="tw-min-h-11 tw-flex-1"
            disabled={!canConfirm}
            onClick={onConfirm}
            variant="primary"
            size="md"
          >
            {translate(locale, "transfer.modal.transfer")}
          </Button>
        </DesktopWalletTransactionGate>
      </div>
    );
  }

  const pending = anyTxsPending(txs);
  return (
    <>
      {txs.length === 1 && txs[0] && (
        <TransactionLink tx={txs[0]} explorer={explorer} locale={locale} />
      )}
      {!pending && (
        <Button
          type="button"
          className="tw-min-h-11 tw-flex-1"
          onClick={onClose}
          variant="primary"
          size="md"
        >
          {translate(locale, "collect.receipt.done")}
        </Button>
      )}
    </>
  );
}

export function BodyByFlow({
  flow,
  open,
  items,
  leftListRef,
  leftHasOverflow,
  leftAtEnd,
  selectedProfile,
  setSelectedProfile,
  setSelectedWallet,
  selectedWallet,
  publicClient,
  txs,
  locale,
}: {
  readonly flow: FlowState;
  readonly open: boolean;
  readonly items: TransferArtwork[];
  readonly leftListRef: React.RefObject<HTMLUListElement | null>;
  readonly leftHasOverflow: boolean;
  readonly leftAtEnd: boolean;
  readonly selectedProfile: CommunityMemberMinimal | null;
  readonly setSelectedProfile: (v: CommunityMemberMinimal | null) => void;
  readonly setSelectedWallet: (v: string | null) => void;
  readonly selectedWallet: string | null;
  readonly publicClient: PublicClient | undefined;
  readonly txs: TxEntry[];
  readonly locale: SupportedLocale;
}) {
  if (flow === "submission") {
    const anyPending = anyTxsPending(txs);

    return (
      <div className="tw-space-y-4">
        {anyPending && (
          <p className="tw-m-0 tw-text-sm tw-text-iron-300">
            {translate(locale, "transfer.modal.submission.pending")}
          </p>
        )}
        <TransferReceipt
          txs={txs}
          profile={selectedProfile}
          wallet={selectedWallet}
          explorer={publicClient?.chain?.blockExplorers?.default.url}
          locale={locale}
        />
      </div>
    );
  }
  return (
    <div className="tw-space-y-4">
      <SelectedSummaryList
        items={items}
        leftListRef={leftListRef}
        leftHasOverflow={leftHasOverflow}
        leftAtEnd={leftAtEnd}
        locale={locale}
      />
      <RecipientSelector
        transferLayout
        autoFocusSearch={false}
        open={open}
        selectedProfile={selectedProfile}
        selectedWallet={selectedWallet}
        onProfileSelect={setSelectedProfile}
        onWalletSelect={setSelectedWallet}
        locale={locale}
      />
    </div>
  );
}

export function anyTxsPending(txs: TxEntry[]) {
  return txs.some(
    (t) =>
      t.state === "pending" ||
      t.state === "awaiting_approval" ||
      t.state === "submitted"
  );
}
