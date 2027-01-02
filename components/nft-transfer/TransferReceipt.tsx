import TransferIdentity from "./TransferIdentity";
import type { TransferArtwork, TxEntry } from "./TransferModal.types";
import Image from "next/image";
import {
  ArrowUpRightIcon,
  CheckIcon,
  DocumentDuplicateIcon,
} from "@heroicons/react/24/outline";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import { useDropClipboardCopyFeedback } from "@/hooks/drops/useDropClipboardCopyFeedback";
import { selectCountKey } from "@/i18n/count-key";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/transfer";
import { t } from "@/i18n/messages";
import ButtonLink from "@/components/utils/button/ButtonLink";

export function formatCopies(locale: SupportedLocale, quantity: number) {
  return t(
    locale,
    selectCountKey(locale, quantity, {
      one: "transfer.modal.copies.one",
      other: "transfer.modal.copies.other",
    }),
    { count: formatInteger(locale, quantity) }
  );
}

export function ArtworkRow({
  item,
  locale,
}: {
  readonly item: TransferArtwork;
  readonly locale: SupportedLocale;
}) {
  const [collection = "", token = ""] = item.key.split(":");
  const label = `${collection} #${token}`;
  return (
    <div className="tw-flex tw-items-center tw-gap-3 tw-py-3">
      <div className="tw-relative tw-size-12 tw-shrink-0 tw-overflow-hidden tw-rounded-md tw-bg-iron-800">
        {item.thumbUrl && (
          <Image
            src={item.thumbUrl}
            alt=""
            fill
            sizes="48px"
            className="tw-object-contain"
            quality={90}
          />
        )}
      </div>
      <div className="tw-min-w-0 tw-flex-1 [overflow-wrap:anywhere]">
        <bdi className="tw-block tw-text-sm tw-font-semibold tw-text-white">
          {item.title?.trim() ? item.title : label}
        </bdi>
        {item.title && item.title !== label && (
          <bdi dir="ltr" className="tw-block tw-text-xs tw-text-iron-300">
            {label}
          </bdi>
        )}
      </div>
      <span className="tw-max-w-[38%] tw-text-end tw-text-sm tw-tabular-nums tw-text-iron-200 [overflow-wrap:anywhere]">
        {formatCopies(locale, item.qty)}
      </span>
    </div>
  );
}

function AddressRow({
  label,
  copyLabel,
  address,
  locale,
}: {
  readonly label: string;
  readonly copyLabel: string;
  readonly address: string;
  readonly locale: SupportedLocale;
}) {
  const { status, statusMessage, copyToClipboard } =
    useDropClipboardCopyFeedback();
  const Icon = status === "copied" ? CheckIcon : DocumentDuplicateIcon;
  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-2 tw-gap-y-1 tw-py-2 tw-text-xs tw-text-iron-300">
      <span>{label}</span>
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-1">
        <bdi
          dir="ltr"
          className="tw-select-text tw-break-all tw-font-mono tw-text-[13px] tw-leading-5 tw-text-iron-100"
        >
          {address}
        </bdi>
        <button
          type="button"
          className="tw-inline-flex tw-size-8 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-text-iron-200 hover:tw-bg-iron-700 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300"
          aria-label={copyLabel}
          onClick={() => void copyToClipboard(() => address)}
        >
          <Icon aria-hidden="true" className="tw-size-4" />
        </button>
      </div>
      <output
        className={
          status === "failed" ? "tw-w-full tw-text-error" : "tw-sr-only"
        }
      >
        {statusMessage}
      </output>
    </div>
  );
}

function ContractRow({
  origin,
  locale,
}: {
  readonly origin: string;
  readonly locale: SupportedLocale;
}) {
  const [kind, address] = origin.split(":");
  if (origin === "erc721")
    return <div className="tw-py-2 tw-text-xs tw-text-iron-300">ERC-721</div>;
  if (!address) return null;
  return (
    <AddressRow
      label={t(
        locale,
        kind === "ext" ? "transfer.modal.extension" : "transfer.modal.contract"
      )}
      copyLabel={t(
        locale,
        kind === "ext"
          ? "transfer.modal.copyExtension"
          : "transfer.modal.copyContract"
      )}
      address={address}
      locale={locale}
    />
  );
}

function Status({
  tx,
  locale,
}: {
  readonly tx: TxEntry;
  readonly locale: SupportedLocale;
}) {
  switch (tx.state) {
    case "error":
      return (
        <span className="tw-text-error">
          {t(locale, "transfer.modal.status.error", {
            message: tx.error?.trim()
              ? tx.error
              : t(locale, "transfer.modal.status.failedFallback"),
          })}
        </span>
      );
    case "success":
      return (
        <span className="tw-text-success">
          {t(locale, "transfer.modal.status.success")}
        </span>
      );
    case "submitted":
      return <span>{t(locale, "transfer.modal.status.submitted")}</span>;
    case "awaiting_approval":
      return <span>{t(locale, "transfer.modal.status.awaitingApproval")}</span>;
    case "pending":
      return <span>{t(locale, "transfer.modal.status.pending")}</span>;
  }
}

export function TransactionLink({
  tx,
  explorer,
  locale,
  inline = false,
}: {
  readonly tx: TxEntry;
  readonly explorer: string | undefined;
  readonly locale: SupportedLocale;
  readonly inline?: boolean;
}) {
  if (!tx.hash || !explorer) return null;
  return (
    <ButtonLink
      href={`${explorer}/tx/${tx.hash}`}
      target="_blank"
      rel="noopener noreferrer"
      variant={inline ? "ghost" : "tertiaryOutline"}
      size={inline ? "xs" : "md"}
      className={
        inline
          ? "!tw-text-primary-300"
          : "tw-min-h-11 tw-flex-auto !tw-whitespace-normal tw-text-center"
      }
    >
      {t(locale, "transfer.modal.viewTransaction")}{" "}
      <ArrowUpRightIcon className="tw-size-4 tw-shrink-0" aria-hidden="true" />
    </ButtonLink>
  );
}

export function TransferReceipt({
  txs,
  locale,
  profile,
  wallet,
  explorer,
}: {
  readonly txs: readonly TxEntry[];
  readonly locale: SupportedLocale;
  readonly profile: CommunityMemberMinimal | null;
  readonly wallet: string | null;
  readonly explorer: string | undefined;
}) {
  const multiple = txs.length > 1;
  const recipient = (
    <>
      {profile && (
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-py-3">
          <TransferIdentity profile={profile} locale={locale} />
          <span className="tw-text-xs tw-text-iron-300">
            {t(locale, "recipientSelector.label")}
          </span>
        </div>
      )}
      {wallet && (
        <AddressRow
          label={t(locale, "transfer.modal.destination")}
          copyLabel={t(locale, "transfer.modal.copyDestination")}
          address={wallet}
          locale={locale}
        />
      )}
    </>
  );
  return (
    <div className="tw-space-y-3">
      {multiple && (
        <div className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-iron-700 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-px-3 sm:tw-px-4">
          {recipient}
        </div>
      )}
      {txs.map((tx, index) => (
        <section
          key={tx.id}
          aria-label={t(locale, "transfer.modal.transactionPosition", {
            position: formatInteger(locale, index + 1),
            label: tx.label,
          })}
          className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-iron-700 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-px-3 sm:tw-px-4"
        >
          {tx.artworks?.map((item) => (
            <ArtworkRow key={item.key} item={item} locale={locale} />
          )) ?? <div className="tw-py-3 tw-font-semibold">{tx.label}</div>}
          {!multiple && recipient}
          <ContractRow origin={tx.originKey} locale={locale} />
          {(multiple || tx.state === "error") && (
            <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-1 tw-py-2 tw-text-sm tw-font-medium tw-text-primary-300 [overflow-wrap:anywhere]">
              <Status tx={tx} locale={locale} />
              {multiple && (
                <TransactionLink
                  tx={tx}
                  explorer={explorer}
                  locale={locale}
                  inline
                />
              )}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
